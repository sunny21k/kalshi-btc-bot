import csv
import fcntl
import os
import tempfile
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

from trade_sizing import contracts_for_budget as size_contracts
from entry_context import append_entry_context


TRADE_FILE = "data/paper_trades.csv"
DUAL_TRADE_FILE = "data/dual_paper_trades.csv"
DIRECTION_TRADE_FILE = "data/direction_paper_trades.csv"
PAPER_TRADE_BUDGET = Decimal("100")
DEFAULT_PAPER_STOP_LOSS_CENTS = Decimal("13")
PAPER_STOP_LOSS_ENV = "KALSHI_PAPER_STOP_LOSS_CENTS"
FIELDNAMES = [
    "timestamp",
    "trade_id",
    "ticker",
    "side",
    "prediction",
    "entry_price",
    "model_probability",
    "edge",
    "strategy_name",
    "seconds_remaining",
    "contracts",
    "cost",
    "actual_result",
    "profit_loss",
    "correct",
]
EXIT_FIELDS = ["status", "stop_loss_cents", "exit_price", "closed_at", "exit_reason"]


def parse_paper_stop_loss_cents(value):
    try:
        cents = Decimal(str(value))
        if not cents.is_finite() or not 0 <= cents <= 100 or cents != cents.quantize(Decimal('.01')):
            raise ValueError('Paper stop loss must be 0–100 cents, with at most two decimal places')
        return cents
    except InvalidOperation as exc:
        raise ValueError('Enter a valid paper stop loss in cents') from exc


def paper_trade_closed(row):
    return row.get('status') == 'CLOSED' and row.get('exit_price') not in (None, '') and row.get('profit_loss') not in (None, '')


def paper_trade_completed(row):
    return row.get('actual_result') in ('YES', 'NO') or paper_trade_closed(row)


def paper_trade_won(row):
    if paper_trade_closed(row):
        return Decimal(row['profit_loss']) > 0
    correct = row.get('correct')
    return correct == 'True' if correct not in (None, '') else row.get('side') == row.get('actual_result')


@contextmanager
def paper_ledger_lock(trade_file=None):
    trade_file = trade_file or TRADE_FILE
    Path(trade_file).parent.mkdir(parents=True, exist_ok=True)
    with open(f"{trade_file}.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def initialize_trade_file(trade_file=None, *, with_exits=False):
    trade_file = trade_file or TRADE_FILE
    with paper_ledger_lock(trade_file):
        _initialize_trade_file(trade_file, with_exits=with_exits)


def _initialize_trade_file(trade_file, *, with_exits=False):
    os.makedirs(os.path.dirname(trade_file) or ".", exist_ok=True)

    if not os.path.exists(trade_file) or os.path.getsize(trade_file) == 0:
        _write_trade_rows([], trade_file, fieldnames=FIELDNAMES + EXIT_FIELDS if with_exits else FIELDNAMES)
        return

    with open(trade_file, "r", newline="") as file:
        reader = csv.DictReader(file)
        rows = list(reader)

    with_exits = with_exits or any(field in (reader.fieldnames or []) for field in EXIT_FIELDS)
    fieldnames = FIELDNAMES + EXIT_FIELDS if with_exits else FIELDNAMES
    if reader.fieldnames == fieldnames and all(row.get("trade_id") for row in rows):
        return

    migrated_rows = [normalize_trade_row(row, with_exits=with_exits) for row in rows]
    _write_trade_rows(migrated_rows, trade_file, fieldnames=fieldnames)


def write_trade_rows(rows, trade_file=None):
    trade_file = trade_file or TRADE_FILE
    with paper_ledger_lock(trade_file):
        _write_trade_rows(rows, trade_file)


def _write_trade_rows(rows, trade_file, *, fieldnames=None):
    if fieldnames is None:
        with_exits = any(any(key in row for key in EXIT_FIELDS) for row in rows)
        if not with_exits and Path(trade_file).exists():
            with open(trade_file, newline='') as existing:
                header = next(csv.reader(existing), [])
                with_exits = any(field in header for field in EXIT_FIELDS)
        fieldnames = FIELDNAMES + EXIT_FIELDS if with_exits else FIELDNAMES
    fd, temporary_path = tempfile.mkstemp(dir=Path(trade_file).parent, prefix=".paper-trades-")
    try:
        with os.fdopen(fd, "w", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)
        os.replace(temporary_path, trade_file)
    finally:
        if os.path.exists(temporary_path):
            os.unlink(temporary_path)


def read_trade_rows(trade_file=None):
    trade_file = trade_file or TRADE_FILE
    with paper_ledger_lock(trade_file):
        _initialize_trade_file(trade_file)
        with open(trade_file, "r", newline="") as file:
            return list(csv.DictReader(file))


def normalize_trade_row(row, *, with_exits=False):
    prediction = row.get("prediction") or row.get("signal") or ""
    side = row.get("side") or side_from_prediction(prediction)
    entry_price = normalize_price(row.get("entry_price") or row.get("yes_ask") or "")
    contracts = row.get("contracts", "")

    normalized = {
        "timestamp": row.get("timestamp", ""),
        "trade_id": row.get("trade_id") or legacy_trade_id("paper", row),
        "ticker": row.get("ticker", ""),
        "side": side,
        "prediction": prediction,
        "entry_price": entry_price,
        "model_probability": row.get("model_probability", ""),
        "edge": row.get("edge", ""),
        "strategy_name": row.get("strategy_name", ""),
        "seconds_remaining": row.get("seconds_remaining", ""),
        "contracts": contracts,
        "cost": calculate_cost(entry_price, contracts),
        "actual_result": row.get("actual_result") or row.get("result") or "",
        "profit_loss": row.get("profit_loss") or row.get("pnl") or "",
        "correct": normalize_correct(row),
    }
    if with_exits:
        normalized.update({field: row.get(field, '') for field in EXIT_FIELDS})
        normalized['status'] = row.get('status') or ('SETTLED' if normalized['actual_result'] in ('YES', 'NO') else 'OPEN')
    return normalized


def legacy_trade_id(prefix, row):
    source = "|".join([
        row.get("timestamp", ""),
        row.get("ticker", ""),
        row.get("side", ""),
        row.get("prediction", ""),
    ])
    return f"{prefix}-{uuid.uuid5(uuid.NAMESPACE_URL, source)}"


def calculate_cost(entry_price, contracts):
    if entry_price in (None, "") or contracts in (None, ""):
        return ""

    return f"{Decimal(str(entry_price)) * int(contracts):.4f}"


def normalize_price(value):
    if value in (None, ""):
        return ""

    price = Decimal(str(value))
    if price > Decimal("1"):
        price = price / Decimal("100")

    return f"{price:.4f}"


def normalize_correct(row):
    if row.get("correct") not in (None, ""):
        return str(row["correct"])

    side = row.get("side") or side_from_prediction(row.get("prediction") or row.get("signal"))
    actual_result = row.get("actual_result") or row.get("result")
    if side in ["YES", "NO"] and actual_result in ["YES", "NO"]:
        return str(side == actual_result)

    return ""


def side_from_prediction(prediction):
    if prediction == "UP":
        return "YES"
    if prediction == "DOWN":
        return "NO"
    return ""


def has_traded(ticker, trade_file=None):
    return any(row["ticker"] == ticker for row in read_trade_rows(trade_file))


def contracts_for_budget(entry_price, budget=PAPER_TRADE_BUDGET):
    return size_contracts(entry_price, budget)


def record_paper_trade(
    ticker,
    side,
    prediction,
    entry_price,
    model_probability,
    edge,
    strategy_name="",
    seconds_remaining="",
    contracts=1,
    *,
    trade_file=None,
    entry_context=None,
    stop_loss_cents=None,
):
    trade_file = trade_file or TRADE_FILE

    entry_price = Decimal(str(entry_price))
    model_probability = Decimal(str(model_probability))
    edge = Decimal(str(edge))
    contracts = int(contracts)
    cost = entry_price * contracts

    with paper_ledger_lock(trade_file):
        _initialize_trade_file(trade_file, with_exits=stop_loss_cents is not None)
        with open(trade_file, "r", newline="") as file:
            reader = csv.DictReader(file)
            if any(row["ticker"] == ticker for row in reader):
                return False
            fieldnames = reader.fieldnames
        row = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "trade_id": f"paper-{uuid.uuid4()}",
            "ticker": ticker,
            "side": side,
            "prediction": prediction,
            "entry_price": f"{entry_price:.4f}",
            "model_probability": f"{model_probability:.4f}",
            "edge": f"{edge:.4f}",
            "strategy_name": strategy_name,
            "seconds_remaining": (
                f"{Decimal(str(seconds_remaining)):.4f}"
                if seconds_remaining not in (None, "")
                else ""
            ),
            "contracts": contracts,
            "cost": f"{cost:.4f}",
            "actual_result": "",
            "profit_loss": "",
            "correct": "",
        }
        if 'status' in fieldnames:
            row.update(status='OPEN', stop_loss_cents=f'{parse_paper_stop_loss_cents(stop_loss_cents):.2f}' if stop_loss_cents is not None else '',
                       exit_price='', closed_at='', exit_reason='')
        if entry_context is not None:
            append_entry_context(trade_file, row, entry_context)
        with open(trade_file, "a", newline="") as file:
            csv.DictWriter(file, fieldnames=fieldnames).writerow(row)

    return True


def best_paper_bid(orderbook, side):
    """Only real order-book bid levels; missing liquidity is not a zero bid."""
    fp = orderbook.get('orderbook_fp') or {}
    legacy = orderbook.get('orderbook') or orderbook
    levels = fp.get(f'{side.lower()}_dollars')
    scale = Decimal(1)
    if levels is None:
        levels, scale = legacy.get(side.lower(), []), Decimal(100)
    prices = []
    for level in levels:
        try:
            price = Decimal(str(level.get('price') if isinstance(level, dict) else level[0])) / scale
            size = Decimal(str(level.get('quantity', level.get('count', level.get('size', 0))) if isinstance(level, dict) else level[1]))
            if price.is_finite() and size.is_finite() and 0 <= price <= 1 and size > 0:
                prices.append(price)
        except (InvalidOperation, ValueError, TypeError, IndexError):
            continue
    return max(prices) if prices else None


def check_paper_stop_losses(ticker, orderbook, *, stop_loss_cents, trade_file):
    cents = parse_paper_stop_loss_cents(stop_loss_cents)
    if cents == 0:
        return []
    bids = {side: best_paper_bid(orderbook, side) for side in ('YES', 'NO')}
    closed = []
    with paper_ledger_lock(trade_file):
        _initialize_trade_file(trade_file, with_exits=True)
        with open(trade_file, newline='') as file:
            rows = list(csv.DictReader(file))
        for row in rows:
            if row.get('ticker') != ticker or paper_trade_completed(row):
                continue
            bid = bids.get(row.get('side'))
            if bid is None:
                continue
            entry, contracts = Decimal(row['entry_price']), Decimal(row['contracts'])
            if not entry.is_finite() or not contracts.is_finite() or contracts <= 0:
                continue
            if bid > entry - cents / 100:
                continue
            profit = (bid - entry) * contracts
            row.update(status='CLOSED', stop_loss_cents=f'{cents:.2f}', exit_price=f'{bid:.4f}',
                       closed_at=datetime.now(timezone.utc).isoformat(), exit_reason='stop loss',
                       profit_loss=f'{profit:.4f}', correct=str(profit > 0))
            closed.append(dict(row))
        if closed:
            _write_trade_rows(rows, trade_file)
    return closed


def update_paper_trade_results(
    get_market_result, *, trade_file=None, on_error=None, should_stop=None, on_progress=None,
):
    trade_file = trade_file or TRADE_FILE
    rows = read_trade_rows(trade_file)
    updated_count = 0

    for row in rows:
        if should_stop is not None and should_stop():
            break
        if row.get("actual_result"):
            continue

        ticker = row.get("ticker")
        if not ticker:
            continue

        settled = 0
        try:
            result = get_market_result(ticker)
            if result in ("YES", "NO"):
                # Lookups run without the lock; only the saved row is merged.
                with paper_ledger_lock(trade_file):
                    with open(trade_file, "r", newline="") as file:
                        current_rows = list(csv.DictReader(file))
                    for current in current_rows:
                        if current.get("trade_id") == row["trade_id"] and not current.get("actual_result"):
                            current['actual_result'] = result
                            if not paper_trade_closed(current):
                                current.update(profit_loss=calculate_profit_loss(current, result), correct=str(current.get('side') == result))
                                if 'status' in current:
                                    current['status'] = 'SETTLED'
                            settled += 1
                    if settled:
                        _write_trade_rows(current_rows, trade_file)
                if settled:
                    print(f"Recorded paper market result {ticker} | {result}", flush=True)
        except Exception as exc:
            settled = 0
            message = f"Could not settle paper trade {ticker}: {exc}"
            print(message, flush=True)
            if on_error is not None:
                on_error(message)
        updated_count += settled
        if on_progress is not None:
            on_progress(settled)

    return updated_count


def calculate_profit_loss(row, actual_result):
    side = row["side"]
    entry_price = Decimal(str(row["entry_price"]))
    contracts = Decimal(str(row["contracts"]))

    if side == actual_result:
        profit_loss = (Decimal("1.00") - entry_price) * contracts
    else:
        profit_loss = -entry_price * contracts

    return f"{profit_loss:.4f}"
