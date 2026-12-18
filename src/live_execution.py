import csv
import fcntl
import json
import os
import shutil
import tempfile
import uuid
import warnings
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_CEILING
from pathlib import Path

from kalshi_api import create_order, get_order_fills
from trade_sizing import contracts_for_budget, parse_trade_budget
from entry_context import append_entry_context


LIVE_TRADE_FILE = "data/live_trades.csv"
LEGACY_LIVE_BOT_ID = "btc15_live"
DUAL_LIVE_BOT_ID = "btc15_dual_live"
NO_LIVE_BOT_ID = "btc15_no_live"
LIVE_TIME_IN_FORCE = 'immediate_or_cancel'
DEFAULT_LIVE_TRADE_BUDGET = Decimal("1.00")


def parse_daily_live_trade_limit(value):
    text = str(value).strip()
    if not text.isascii() or not text.isdecimal():
        raise ValueError("Daily live order limit must be a whole number of 0 or greater (0 disables the cap)")
    return int(text)


MAX_LIVE_TRADES_PER_DAY = parse_daily_live_trade_limit(
    os.getenv("KALSHI_MAX_LIVE_TRADES_PER_DAY", "30")
)
FIELDNAMES = [
    "timestamp",
    "trade_id",
    "bot_id",
    "ticker",
    "side",
    "prediction",
    "entry_price",
    "trade_budget",
    "strategy_name",
    "seconds_remaining",
    "contracts",
    "submitted_count",
    "filled_count",
    "fill_status",
    "fill_cost",
    "fees_paid",
    "pnl_basis",
    "sync_error",
    "max_cost",
    "order_side",
    "order_price",
    "client_order_id",
    "status",
    "order_id",
    "actual_result",
    "profit_loss",
    "correct",
    "response",
    "error",
]


@contextmanager
def live_ledger_lock():
    Path(LIVE_TRADE_FILE).parent.mkdir(parents=True, exist_ok=True)
    with open(f"{LIVE_TRADE_FILE}.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def initialize_live_trade_file():
    with live_ledger_lock():
        _initialize_live_trade_file()


def _initialize_live_trade_file():
    if not os.path.exists(LIVE_TRADE_FILE) or os.path.getsize(LIVE_TRADE_FILE) == 0:
        _write_live_trade_rows([])
        return

    with open(LIVE_TRADE_FILE, "r", newline="") as file:
        reader = csv.DictReader(file)
        rows = list(reader)

    if reader.fieldnames == FIELDNAMES:
        return

    migrated_rows = [
        normalize_live_trade_row(row)
        for row in rows
    ]
    backup = f"{LIVE_TRADE_FILE}.backup-{uuid.uuid4().hex[:8]}"
    shutil.copy2(LIVE_TRADE_FILE, backup)
    _write_live_trade_rows(migrated_rows)


def normalize_live_trade_row(row):
    normalized = {field: row.get(field) or "" for field in FIELDNAMES}
    normalized["bot_id"] = normalized["bot_id"] or LEGACY_LIVE_BOT_ID
    if not normalized["trade_id"]:
        normalized["trade_id"] = legacy_trade_id("live", normalized)
    if normalized["side"] not in ("YES", "NO") or not normalized["ticker"]:
        normalized["error"] = normalized["error"] or "Malformed legacy row; see CSV backup"
    normalized["fill_status"] = live_fill_status(normalized)
    return normalized


def legacy_trade_id(prefix, row):
    source = "|".join([
        row.get("timestamp", ""),
        row.get("ticker", ""),
        row.get("side", ""),
        row.get("client_order_id", ""),
    ])
    return f"{prefix}-{uuid.uuid5(uuid.NAMESPACE_URL, source)}"


def write_live_trade_rows(rows):
    with live_ledger_lock():
        _write_live_trade_rows(rows)


def _write_live_trade_rows(rows):
    directory = Path(LIVE_TRADE_FILE).parent
    fd, temporary_path = tempfile.mkstemp(dir=directory, prefix=".live-trades-")
    try:
        with os.fdopen(fd, "w", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=FIELDNAMES)
            writer.writeheader()
            writer.writerows(rows)
        os.replace(temporary_path, LIVE_TRADE_FILE)
    finally:
        if os.path.exists(temporary_path):
            os.unlink(temporary_path)


def read_live_trade_rows():
    with live_ledger_lock():
        _initialize_live_trade_file()
        with open(LIVE_TRADE_FILE, "r", newline="") as file:
            return list(csv.DictReader(file))


def previous_live_trade(ticker):
    for row in reversed(read_live_trade_rows()):
        if row.get("ticker") == ticker:
            return row
    return None


def has_live_traded(ticker):
    return previous_live_trade(ticker) is not None


def parse_timestamp(value):
    timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if timestamp.tzinfo is None:
        raise ValueError("Live timestamp is missing a timezone")
    return timestamp.astimezone(timezone.utc)


def quarantined_non_order_fragment(row):
    return (
        str(row.get("error", "")).startswith("Malformed legacy row")
        and row.get("side") not in ("YES", "NO")
        and not any(row.get(field) for field in (
            "order_id", "client_order_id", "contracts", "submitted_count", "filled_count",
        ))
        and not any(str(value).startswith("KXBTC15M-") for value in row.values())
    )


def live_rows_for_day(day, *, now=None):
    rows = []
    ignored_fragments = 0
    for line_number, row in enumerate(read_live_trade_rows(), 2):
        try:
            timestamp = parse_timestamp(row.get("timestamp") or "")
        except (TypeError, ValueError) as exc:
            # Keep quarantined junk in the ledger, but never guess an order's date.
            if quarantined_non_order_fragment(row):
                ignored_fragments += 1
                continue
            raise RuntimeError(
                f"Live trading blocked: invalid timestamp at ledger row {line_number}; reconcile this order before trading"
            ) from exc
        if timestamp.date() == day:
            rows.append(row)

    if ignored_fragments:
        warnings.warn(
            f"Ignoring {ignored_fragments} quarantined non-order fragments in live ledger; original records retained",
            RuntimeWarning,
            stacklevel=2,
        )

    return rows


def live_trade_count_today(*, now=None):
    now = now or datetime.now(timezone.utc)
    return len(live_rows_for_day(now.date(), now=now))


def realized_live_profit_loss_today(*, now=None):
    now = now or datetime.now(timezone.utc)
    total = Decimal("0")

    for row in live_rows_for_day(now.date(), now=now):
        if str(row.get("error", "")).startswith("Malformed legacy row"):
            continue
        profit_loss = row.get("profit_loss")
        if profit_loss not in (None, ""):
            try:
                amount = Decimal(str(profit_loss))
                if not amount.is_finite():
                    raise ValueError("Non-finite P/L")
            except (InvalidOperation, ValueError) as exc:
                raise RuntimeError("Live trading blocked: invalid recorded P/L; reconcile the live ledger") from exc
            total += amount

    return total


def validate_live_risk_limits(*, now=None):
    now = now or datetime.now(timezone.utc)

    if MAX_LIVE_TRADES_PER_DAY > 0 and live_trade_count_today(now=now) >= MAX_LIVE_TRADES_PER_DAY:
        raise RuntimeError(
            f"Daily live trade limit reached ({MAX_LIVE_TRADES_PER_DAY} attempts per UTC day)"
        )

    # Still reject corrupt recorded amounts, but do not cap realized losses.
    realized_live_profit_loss_today(now=now)


def normalize_live_entry_price(entry_price):
    try:
        price = Decimal(str(entry_price))
    except InvalidOperation as exc:
        raise ValueError("Invalid live entry price") from exc
    if not price.is_finite() or not 0 < price <= 1:
        raise ValueError("Live entry price must be greater than $0 and at most $1")
    return price.quantize(Decimal("0.0001"), rounding=ROUND_CEILING)


def order_details_for_side(side, entry_price):
    entry_price = normalize_live_entry_price(entry_price)

    if side == "YES":
        return "bid", entry_price

    if side == "NO":
        return "ask", Decimal("1.00") - entry_price

    raise ValueError(f"Unsupported live trade side: {side}")


def extract_order_id(response):
    order = response.get("order", response)
    return str(order.get("order_id") or order.get("id") or "")


def extract_order_status(response):
    order = response.get("order", response)
    return str(order.get("status") or "")


def extract_count(response, *keys, default=""):
    order = response.get("order", response)
    for key in keys:
        value = order.get(key)
        if value not in (None, ""):
            return str(value)
    return default


def normalize_filled_count(response, submitted_count):
    filled_count = extract_count(
        response,
        "fill_count_fp",
        "filled_count_fp",
        "filled_count",
        "fill_count",
        "filled_contracts",
        "filled",
    )
    if filled_count:
        return filled_count

    status = extract_order_status(response).lower()
    if status in ("executed", "filled"):
        return str(submitted_count)

    return ""


def live_filled_count(row):
    value = row.get("filled_count")
    if value in (None, "") and row.get("status", "").lower() in ("executed", "filled"):
        value = row.get("submitted_count") or row.get("contracts")
    if value in (None, ""):
        return None
    try:
        count = Decimal(str(value))
    except InvalidOperation:
        return None
    return count if count.is_finite() and count >= 0 else None


def live_fill_status(row):
    if row.get("status") == "SUBMISSION_UNKNOWN":
        return "UNKNOWN"
    if row.get("error"):
        return "REJECTED"
    count = live_filled_count(row)
    if count is None:
        return "UNKNOWN"
    if not count:
        return "UNFILLED"
    submitted = Decimal(str(row.get("submitted_count") or row.get("contracts") or count))
    return "FILLED" if count >= submitted else "PARTIAL"


def append_live_trade_row(row, *, entry_context=None):
    with live_ledger_lock():
        _initialize_live_trade_file()
        if entry_context is not None:
            append_entry_context(LIVE_TRADE_FILE, row, entry_context)
        with open(LIVE_TRADE_FILE, "a", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=FIELDNAMES)
            writer.writerow(row)


def replace_live_trade_row(updated):
    with live_ledger_lock():
        with open(LIVE_TRADE_FILE, "r", newline="") as file:
            rows = list(csv.DictReader(file))
        _write_live_trade_rows([
            updated if row.get("trade_id") == updated["trade_id"] else row
            for row in rows
        ])


def place_live_trade(
    ticker,
    side,
    prediction,
    entry_price,
    *,
    strategy_name="",
    seconds_remaining="",
    contracts=1,
    exchange_index=None,
    create_order_fn=create_order,
    bot_id=LEGACY_LIVE_BOT_ID,
    trade_budget=DEFAULT_LIVE_TRADE_BUDGET,
    entry_context=None,
):
    if bot_id == NO_LIVE_BOT_ID and side != 'NO':
        raise ValueError('The NO-only live bot can only purchase NO contracts')
    trade_budget = parse_trade_budget(trade_budget)
    entry_price = normalize_live_entry_price(entry_price)
    max_contracts = contracts_for_budget(entry_price, trade_budget)
    try:
        quantity = Decimal(str(contracts))
    except InvalidOperation as exc:
        raise ValueError("Live contracts must be a positive whole number") from exc
    if not quantity.is_finite() or quantity <= 0 or quantity != quantity.to_integral_value():
        raise ValueError("Live contracts must be a positive whole number")
    if quantity > max_contracts:
        raise ValueError(f"Live trade cost exceeds ${trade_budget:.2f} budget")
    contracts = int(quantity)

    initialize_live_trade_file()

    prior = previous_live_trade(ticker)
    if prior is not None:
        print(
            f"LIVE ENTRY SKIPPED | {ticker} | already attempted by "
            f"{prior.get('bot_id') or LEGACY_LIVE_BOT_ID} | "
            f"{live_fill_status(prior)} | not retrying this market",
            flush=True,
        )
        return False

    validate_live_risk_limits()

    entry_price = Decimal(str(entry_price))
    max_cost = entry_price * contracts

    order_side, order_price = order_details_for_side(side, entry_price)
    trade_id = f"live-{uuid.uuid4()}"
    client_order_id = f"btc15m-{trade_id}"

    base_row = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "trade_id": trade_id,
        "bot_id": bot_id,
        "ticker": ticker,
        "side": side,
        "prediction": prediction,
        "entry_price": f"{entry_price:.4f}",
        "trade_budget": f"{trade_budget:.2f}",
        "strategy_name": strategy_name,
        "seconds_remaining": (
            f"{Decimal(str(seconds_remaining)):.4f}"
            if seconds_remaining not in (None, "")
            else ""
        ),
        "contracts": contracts,
        "submitted_count": contracts,
        "filled_count": "",
        "fill_status": "",
        "fill_cost": "",
        "fees_paid": "",
        "pnl_basis": "",
        "sync_error": "",
        "max_cost": f"{max_cost:.4f}",
        "order_side": order_side,
        "order_price": f"{order_price:.4f}",
        "client_order_id": client_order_id,
        "status": "SUBMITTING",
        "order_id": "",
        "actual_result": "",
        "profit_loss": "",
        "correct": "",
        "response": "",
        "error": "",
    }

    # Reserve the market before sending an order, including across restarts.
    context = dict(entry_context or {})
    try:
        evidence = json.loads(context.get('entry_order_context') or '{}')
        if not isinstance(evidence, dict):
            evidence = {}
    except (ValueError, TypeError):
        evidence = {}
    evidence.update(timeInForce=LIVE_TIME_IN_FORCE, limitPrice=str(entry_price), requestedContracts=contracts)
    context.update(bot_id=bot_id, entry_order_context=json.dumps(evidence))
    append_live_trade_row(base_row, entry_context=context)
    try:
        response = create_order_fn(
            ticker,
            side=order_side,
            count=contracts,
            price=order_price,
            client_order_id=client_order_id,
            time_in_force=LIVE_TIME_IN_FORCE,
            exchange_index=exchange_index,
        )
    except Exception as exc:
        failed_row = dict(base_row)
        response = getattr(exc, "response", None)
        status_code = getattr(response, "status_code", None)
        rejected = isinstance(status_code, int) and 400 <= status_code < 500 and status_code not in (408, 409, 429)
        failed_row["status"] = "REJECTED" if rejected else "SUBMISSION_UNKNOWN"
        failed_row["error"] = str(exc)
        failed_row["fill_status"] = live_fill_status(failed_row)
        replace_live_trade_row(failed_row)
        raise

    completed_row = dict(base_row)
    completed_row["status"] = extract_order_status(response)
    completed_row["order_id"] = extract_order_id(response)
    completed_row["filled_count"] = normalize_filled_count(response, contracts)
    completed_row["fill_status"] = live_fill_status(completed_row)
    completed_row["response"] = json.dumps(response, sort_keys=True)
    replace_live_trade_row(completed_row)
    print(
        f"LIVE ORDER {completed_row['fill_status']} | {ticker} | "
        f"requested={contracts} | filled={completed_row['filled_count'] or 'unverified'} | "
        f"order={completed_row['order_id'] or 'unverified'}",
        flush=True,
    )

    return True


def apply_order_fills(row, fills):
    count = Decimal("0")
    cost = Decimal("0")
    fees = Decimal("0")
    complete_fees = True
    for fill in fills:
        if fill.get("order_id") != row["order_id"]:
            raise ValueError("Fill does not match logged order")
        ticker = fill.get("ticker") or fill.get("market_ticker")
        if ticker != row["ticker"]:
            raise ValueError("Fill does not match logged market")
        quantity = Decimal(str(fill.get("count_fp", fill.get("count", ""))))
        price_key = row["side"].lower()
        price = fill.get(f"{price_key}_price_dollars")
        if price in (None, ""):
            price = Decimal(str(fill[f"{price_key}_price"])) / Decimal("100")
        price = Decimal(str(price))
        if not quantity.is_finite() or quantity <= 0 or not price.is_finite() or not 0 <= price <= 1:
            raise ValueError("Invalid fill quantity or price")
        count += quantity
        cost += quantity * price
        fee = fill.get("fee_cost")
        if fee in (None, ""):
            complete_fees = False
        else:
            fee = Decimal(str(fee))
            if not fee.is_finite():
                raise ValueError("Invalid fill fee")
            fees += fee

    row["filled_count"] = str(count)
    row["fill_cost"] = f"{cost:.4f}"
    row["fees_paid"] = f"{fees:.4f}" if complete_fees else ""
    row["fill_status"] = live_fill_status(row)
    row["sync_error"] = "" if complete_fees else "Fill fees unavailable; net P/L pending"


def update_live_trade_results(
    get_market_result, *, get_fills_fn=get_order_fills, on_error=None,
    should_stop=None, on_progress=None,
):
    rows = read_live_trade_rows()
    results = {}
    updated_count = 0

    for row in rows:
        if should_stop is not None and should_stop():
            break
        if row.get("error"):
            continue
        if row.get("pnl_basis") == "ACTUAL" and row.get("profit_loss") not in (None, ""):
            continue
        if not row.get("order_id") or row.get("side") not in ("YES", "NO"):
            continue

        original = dict(row)
        try:
            fills = get_fills_fn(row["order_id"], ticker=row["ticker"])
            if not fills and (live_filled_count(row) or Decimal("0")) > 0:
                raise ValueError("Recorded fill not found in exchange history; P/L unverified")
            apply_order_fills(row, fills)
            if row["sync_error"] and on_error is not None:
                on_error(f"Live order {row['order_id']}: {row['sync_error']}")
            row["profit_loss"] = ""
            row["correct"] = ""
            row["pnl_basis"] = ""
            row["actual_result"] = ""
            if not fills:
                row["profit_loss"] = "0.0000"
                row["pnl_basis"] = "NO_FILL"
            else:
                ticker = row["ticker"]
                if should_stop is not None and should_stop():
                    result = None
                elif ticker in results:
                    result = results[ticker]
                else:
                    results[ticker] = get_market_result(ticker)
                    result = results[ticker]
                if result in ("YES", "NO") and row["fees_paid"] != "":
                    row["actual_result"] = result
                    row["profit_loss"] = calculate_profit_loss(row, result)
                    row["correct"] = str(row["side"] == result)
                    row["pnl_basis"] = "ACTUAL"
        except Exception as exc:
            # A failed lookup must not turn an unknown fill into a fabricated P/L.
            row = original.copy()
            row["sync_error"] = str(exc)
            message = f"Could not reconcile live order {row['order_id']}: {exc}"
            print(message, flush=True)
            if on_error is not None:
                on_error(message)

        settled = 0
        if row != original:
            # Commit each check before starting another exchange lookup.
            with live_ledger_lock():
                with open(LIVE_TRADE_FILE, "r", newline="") as file:
                    current_rows = list(csv.DictReader(file))
                saved = False
                for index, current in enumerate(current_rows):
                    if current.get("trade_id") != row["trade_id"]:
                        continue
                    if current.get("pnl_basis") == "ACTUAL" and current.get("profit_loss") not in (None, ""):
                        continue
                    current_rows[index] = row
                    saved = True
                if saved:
                    _write_live_trade_rows(current_rows)
                    settled = int(row.get("pnl_basis") == "ACTUAL")
            if saved:
                print(
                    f"Updated live order {row['order_id']} | fees: {row['fees_paid'] or 'pending'} | "
                    f"net P/L: {row['profit_loss'] or 'pending'}",
                    flush=True,
                )
        updated_count += settled
        if on_progress is not None:
            on_progress(settled)

    return updated_count


def calculate_profit_loss(row, actual_result):
    count = live_filled_count(row)
    if count is None or row.get("fill_cost") in (None, "") or row.get("fees_paid") in (None, ""):
        return ""
    payout = count if row["side"] == actual_result else Decimal("0")
    profit_loss = payout - Decimal(row["fill_cost"]) - Decimal(row["fees_paid"])
    return f"{profit_loss:.4f}"


if __name__ == "__main__":
    from outcome_tracker import get_market_result

    print("Reconciling live fills and settled P/L...")
    count = update_live_trade_results(get_market_result)
    print(f"Live trades settled: {count}")
