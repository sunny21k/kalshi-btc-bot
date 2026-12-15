"""Demand-driven market-data monitor. This module cannot submit or manage orders."""

import csv
import json
import math
import threading
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path

from bot import get_current_market
from bot_telemetry import runtime_status
from btc_feed import get_btc_price
from entry_context import attach_entry_directions
from entry_rules import BOT_IDS
from kalshi_api import get_orderbook
from live_execution import live_fill_status
from replay_index import instant
from trade_replay import LEDGERS


def number(value, *, minimum=None, maximum=None):
    try:
        result = Decimal(str(value))
        if not result.is_finite() or minimum is not None and result < minimum or maximum is not None and result > maximum:
            return None
        return float(result) if math.isfinite(float(result)) else None
    except (InvalidOperation, ValueError, TypeError, OverflowError):
        return None


def orderbook_depth(payload):
    """Kalshi reports bids on each side; opposing bids imply asks at 1 - bid."""
    fp = payload.get('orderbook_fp') or {}
    legacy = payload.get('orderbook') or payload

    def levels(side):
        dollar_key = f'{side}_dollars'
        rows, divisor = (fp[dollar_key], 1) if dollar_key in fp else (legacy.get(side, []), 100)
        merged = {}
        for row in rows or []:
            if isinstance(row, dict):
                price = row.get('price')
                quantity = next((row[key] for key in ('quantity', 'count_fp', 'count', 'size') if key in row), None)
            elif isinstance(row, (list, tuple)) and len(row) >= 2:
                price, quantity = row[:2]
            else:
                continue
            price, quantity = number(price, minimum=0, maximum=divisor), number(quantity, minimum=0)
            if price is not None and quantity is not None and quantity > 0:
                probability = round(price / divisor, 4)
                merged[probability] = merged.get(probability, 0) + quantity
        return [dict(price=price, quantity=quantity) for price, quantity in sorted(merged.items(), reverse=True)]

    yes, no = levels('yes'), levels('no')
    crossed = bool(yes and no and yes[0]['price'] + no[0]['price'] > 1.00000001)
    if crossed:
        yes, no = [], []
    yes_asks = [dict(price=round(1 - row['price'], 4), quantity=row['quantity']) for row in no]
    no_asks = [dict(price=round(1 - row['price'], 4), quantity=row['quantity']) for row in yes]
    quotes = {key: rows[0]['price'] if rows else None for key, rows in
              (('yesBid', yes), ('yesAsk', yes_asks), ('noBid', no), ('noAsk', no_asks))}
    spread = round(quotes['yesAsk'] - quotes['yesBid'], 4) if quotes['yesAsk'] is not None and quotes['yesBid'] is not None else None
    return dict(yesBids=yes[:12], yesAsks=yes_asks[:12], noBids=no[:12], noAsks=no_asks[:12],
                **quotes, spread=spread, crossed=crossed)


def market_info(market):
    if not market or not market.get('ticker'):
        return None
    close = instant(market.get('close_time'))
    opened = instant(market.get('open_time'))
    if close is None:
        raise ValueError('Market close time is unavailable')
    return dict(ticker=market['ticker'], title=market.get('title') or 'Bitcoin · 15-minute market',
                openAt=(opened if opened is not None and close - 900 <= opened < close else close - 900) * 1000,
                closeAt=close * 1000, targetPrice=number(market.get('floor_strike'), minimum=Decimal('.01')))


def recent_recording(root, market, now):
    """Use one labeled bot source, never merge conflicting concurrent bot samples."""
    best, source = [], None
    dates = {datetime.fromtimestamp(value / 1000, timezone.utc).date().isoformat() for value in (market['openAt'], now * 1000)}
    for bot_id in BOT_IDS:
        points = {}
        for day in dates:
            path = root / 'data' / 'replay' / bot_id / f'{day}.jsonl'
            if not path.exists():
                continue
            try:
                with path.open('rb') as file:
                    size = file.seek(0, 2)
                    file.seek(max(0, size - 2_000_000))
                    if file.tell():
                        file.readline()
                    lines = file.readlines()
                for line in lines:
                    try:
                        row = json.loads(line)
                        if row.get('ticker') != market['ticker'] or row.get('bot_id') != bot_id or row.get('decision') == 'ERROR':
                            continue
                        at = instant(row.get('btc_observed_at') or row.get('timestamp'))
                        btc = number(row.get('btc_price'), minimum=Decimal('.01'))
                        if at is None or btc is None or not market['openAt'] <= at * 1000 <= min(now * 1000, market['closeAt']):
                            continue
                        points[at] = dict(time=at * 1000, btcPrice=btc, yesBid=None, yesAsk=None, noBid=None, noAsk=None,
                                          source=f'recorded:{bot_id}', ticker=market['ticker'])
                    except (ValueError, TypeError, AttributeError):
                        continue
            except OSError:
                continue
        if len(points) > len(best):
            best, source = sorted(points.values(), key=lambda row: row['time']), bot_id
    return best, source


def room_trades(root, ticker):
    rows, files = [], {}
    for bot_id, name in LEDGERS.items():
        if name not in files:
            path = root / 'data' / name
            try:
                with path.open(newline='') as file:
                    files[name] = attach_entry_directions([row for row in csv.DictReader(file) if row.get('ticker') == ticker], path)
            except FileNotFoundError:
                files[name] = []
        for original in files[name]:
            row = dict(original)
            if name == 'live_trades.csv' and (row.get('bot_id') or 'btc15_live') != bot_id:
                continue
            if not row.get('trade_id') or row.get('side') not in ('YES', 'NO') or instant(row.get('timestamp')) is None:
                continue
            if name == 'live_trades.csv':
                try:
                    row['fill_status'] = live_fill_status(row)
                except (ValueError, ArithmeticError):
                    row['fill_status'] = 'UNKNOWN'
            rows.append(dict(botId=bot_id, mode='live' if name == 'live_trades.csv' else 'paper', row=row))
    return sorted(rows, key=lambda item: instant(item['row']['timestamp']), reverse=True)[:200]


class LiveRoomService:
    POLL_SECONDS = 2
    IDLE_SECONDS = 25

    def __init__(self, root, *, btc_fn=None, market_fn=None, book_fn=None, clock=time.time):
        self.root, self.clock = Path(root), clock
        self.btc_fn = btc_fn or (lambda: get_btc_price(timeout=8))
        self.market_fn, self.book_fn = market_fn or get_current_market, book_fn or get_orderbook
        self.lock = threading.Lock()
        self.worker, self.last_seen = None, 0
        self.points = deque(maxlen=1500)
        self.seed, self.seed_source = [], None
        self.market, self.market_checked = None, 0
        self.btc, self.book = None, None
        self.errors = {}

    def touch(self):
        with self.lock:
            self.last_seen = self.clock()
            if self.worker is None or not self.worker.is_alive():
                self.worker = threading.Thread(target=self._run, daemon=True, name='live-market-room')
                self.worker.start()

    def _market_poll(self):
        now = self.clock()
        with self.lock:
            market, checked = self.market, self.market_checked
        if market is None or market['closeAt'] <= now * 1000 or now - checked >= 20:
            market = market_info(self.market_fn())
            checked = now
        book = orderbook_depth(self.book_fn(market['ticker'])) if market else None
        return market, checked, book, self.clock()

    def poll_once(self):
        """Read independent BTC and exchange feeds concurrently; publish atomically."""
        values, errors = {}, {}
        def received_btc():
            return self.btc_fn(), self.clock()
        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = {'btc': pool.submit(received_btc), 'market': pool.submit(self._market_poll)}
            for source, future in futures.items():
                try:
                    values[source] = future.result()
                except Exception as exc:
                    errors[source] = str(exc)[:500]
        now = self.clock()
        market_result = values.get('market')
        new_market = market_result[0] if market_result else None
        with self.lock:
            old_ticker = self.market['ticker'] if self.market else None
        seed, seed_source = (recent_recording(self.root, new_market, now) if new_market and new_market['ticker'] != old_ticker else (None, None))
        with self.lock:
            self.errors = errors
            if 'btc' in values:
                price = number(values['btc'][0], minimum=Decimal('.01'))
                if price is not None:
                    self.btc = dict(price=price, at=values['btc'][1] * 1000)
                else:
                    self.errors['btc'] = 'BTC feed returned an invalid price'
            if market_result:
                market, checked, book, book_at = market_result
                changed = (market['ticker'] if market else None) != old_ticker
                self.market, self.market_checked = market, checked
                self.book = {**book, 'at': book_at * 1000} if book else None
                if changed:
                    self.seed, self.seed_source = seed or [], seed_source
                if book and book['crossed']:
                    self.errors['market'] = 'Crossed order book; quotes are withheld until the next valid snapshot'
            if self.market:
                fresh_btc = ('btc' in values and 'btc' not in self.errors
                             and self.market['openAt'] <= self.btc['at'] <= self.market['closeAt'])
                fresh_book = bool(market_result and self.book)
                # Old feed values remain labeled stale, never copied into a new candle.
                if fresh_btc or fresh_book:
                    self.points.append(dict(time=self.btc['at'] if fresh_btc else self.book['at'], btcPrice=self.btc['price'] if fresh_btc else None,
                        quoteAt=self.book['at'] if fresh_book else None,
                        **{key: self.book.get(key) if fresh_book else None for key in ('yesBid', 'yesAsk', 'noBid', 'noAsk')},
                        source='room', ticker=self.market['ticker']))
            while self.points and self.points[0]['time'] < (now - 1800) * 1000:
                self.points.popleft()

    def _run(self):
        while True:
            with self.lock:
                if self.clock() - self.last_seen > self.IDLE_SECONDS:
                    # Clear under the same lock as touch(), avoiding a lost restart.
                    self.worker = None
                    return
            try:
                self.poll_once()
            except Exception as exc:
                with self.lock:
                    self.errors['monitor'] = str(exc)[:500]
            time.sleep(self.POLL_SECONDS)

    def response(self, *, start=True):
        if start:
            self.touch()
        now = self.clock()
        with self.lock:
            market = dict(self.market) if self.market else None
            btc, book = dict(self.btc) if self.btc else None, dict(self.book) if self.book else None
            points = [dict(point) for point in [*self.seed, *self.points] if market and point['ticker'] == market['ticker'] and market['openAt'] <= point['time'] <= min(market['closeAt'], now * 1000)]
            errors, seed_source = dict(self.errors), self.seed_source
        btc_age = max(0, now - btc['at'] / 1000) if btc else None
        book_age = max(0, now - book['at'] / 1000) if book else None
        closed = bool(market and market['closeAt'] <= now * 1000)
        state = 'connecting' if not market and not errors else 'degraded' if errors else 'live'
        if closed or btc_age is not None and btc_age > 15 or book_age is not None and book_age > 15:
            state = 'stale'
        elif not market and not errors:
            state = 'waiting' if self.market_checked else 'connecting'
        bots = []
        for bot_id in BOT_IDS:
            runtime = runtime_status(bot_id, now=datetime.fromtimestamp(now, timezone.utc), status_dir=self.root / 'data' / 'bot_status')
            bots.append(dict(id=bot_id, mode='live' if 'live' in bot_id else 'paper', runtime={key: value for key, value in runtime.items()
                if key in ('state', 'processAlive', 'heartbeatAt', 'heartbeatAgeSeconds', 'market', 'decision', 'lastError', 'ruleEvaluation', 'blockers')}))
        return dict(generatedAt=now * 1000, state=state, pollSeconds=self.POLL_SECONDS, market=market,
            btc={**btc, 'ageSeconds': btc_age} if btc else None, book={**book, 'ageSeconds': book_age} if book else None,
            points=points, seedSource=seed_source, errors=errors, bots=bots,
            trades=room_trades(self.root, market['ticker']) if market else [])
