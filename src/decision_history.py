"""Local decision explorer. Indexes recorded observations without contacting an exchange."""

import csv
import json
import math
import os
import sqlite3
import threading
import time
from collections import defaultdict
from contextlib import closing
from pathlib import Path

from entry_context import attach_entry_directions
from entry_rules import BOT_IDS
from live_execution import live_fill_status
from replay_index import instant
from trade_replay import LEDGERS

LEGACY_IDS = {'legacy_paper', 'legacy_live'}


def read_rows(path):
    if not path.exists():
        return []
    with path.open(newline='') as file:
        return list(csv.DictReader(file))


def normalize(row, bot_id):
    if not isinstance(row, dict) or not row.get('ticker') or len(str(row['ticker'])) > 120:
        return None
    stamp = instant(row.get('timestamp'))
    if stamp is None or not math.isfinite(stamp):
        return None
    if bot_id == 'legacy':
        if row.get('live_enabled') not in ('True', 'False'):
            return None
        bot_id = 'legacy_live' if row['live_enabled'] == 'True' else 'legacy_paper'
    elif row.get('bot_id') != bot_id:
        return None
    row = dict(row)
    row.update(bot_id=bot_id, side=row.get('side') if row.get('side') in ('YES', 'NO') else '')
    return stamp, row


class DecisionIndex:
    def __init__(self, root):
        self.root = Path(root)
        self.path = self.root / 'data' / 'decision_explorer' / 'index-v1.sqlite3'

    def connect(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.path, timeout=20)
        db.row_factory = sqlite3.Row
        db.execute('PRAGMA journal_mode=WAL')
        db.executescript('''
            CREATE TABLE IF NOT EXISTS sources(path TEXT PRIMARY KEY, device INT, inode INT, size INT, mtime INT, cursor INT, header TEXT);
            CREATE TABLE IF NOT EXISTS groups(source TEXT, bot TEXT, ticker TEXT, action TEXT, reason TEXT, side TEXT, strategy TEXT,
                first_at REAL, last_at REAL, count INT, sample TEXT,
                PRIMARY KEY(source,bot,ticker,action,reason,side,strategy));
            CREATE INDEX IF NOT EXISTS decision_market ON groups(bot,ticker,last_at);
            CREATE TABLE IF NOT EXISTS trades(bot TEXT, ticker TEXT, trade_id TEXT, state TEXT, data TEXT);
            CREATE INDEX IF NOT EXISTS decision_trade ON trades(bot,ticker);
            CREATE TABLE IF NOT EXISTS outcomes(ticker TEXT PRIMARY KEY, result TEXT);
            CREATE TABLE IF NOT EXISTS verified_results(ticker TEXT PRIMARY KEY, result TEXT, checked_at REAL);
        ''')
        return db

    def sources(self):
        sources = [(self.root / 'data' / 'shadow_signals.csv', 'legacy')]
        for bot_id in sorted(BOT_IDS):
            sources.extend((path, bot_id) for path in sorted((self.root / 'data' / 'replay' / bot_id).glob('*.jsonl')))
        return [(path, bot_id) for path, bot_id in sources if path.exists()]

    def update(self, progress=lambda **values: None):
        sources, processed = self.sources(), 0
        with closing(self.connect()) as db:
            active = {str(path) for path, _ in sources}
            for row in db.execute('SELECT path FROM sources').fetchall():
                if row['path'] not in active:
                    db.execute('DELETE FROM groups WHERE source=?', (row['path'],))
                    db.execute('DELETE FROM sources WHERE path=?', (row['path'],))
            db.commit()
            for index, (path, bot_id) in enumerate(sources):
                with path.open('rb') as file:
                    stat = os.fstat(file.fileno())
                    previous = db.execute('SELECT * FROM sources WHERE path=?', (str(path),)).fetchone()
                    reset = (not previous or (previous['device'], previous['inode']) != (stat.st_dev, stat.st_ino)
                             or stat.st_size < previous['size']
                             or stat.st_size == previous['size'] and stat.st_mtime_ns != previous['mtime'])
                    if reset:
                        db.execute('DELETE FROM groups WHERE source=?', (str(path),))
                        header, cursor = [], 0
                        if bot_id == 'legacy':
                            line = file.readline()
                            if not line.endswith(b'\n'):
                                continue
                            header, cursor = next(csv.reader([line.decode('utf-8-sig')])), file.tell()
                    else:
                        header, cursor = json.loads(previous['header']), previous['cursor']
                    file.seek(cursor)
                    batch = {}

                    def commit():
                        db.executemany('''INSERT INTO groups VALUES (?,?,?,?,?,?,?,?,?,?,?)
                            ON CONFLICT(source,bot,ticker,action,reason,side,strategy) DO UPDATE SET
                            first_at=min(first_at,excluded.first_at),
                            sample=CASE WHEN excluded.last_at>=last_at THEN excluded.sample ELSE sample END,
                            last_at=max(last_at,excluded.last_at), count=count+excluded.count''', batch.values())
                        db.execute('INSERT OR REPLACE INTO sources VALUES (?,?,?,?,?,?,?)',
                                   (str(path), stat.st_dev, stat.st_ino, stat.st_size, stat.st_mtime_ns, cursor, json.dumps(header)))
                        db.commit()
                        batch.clear()

                    while file.tell() < stat.st_size:
                        line = file.readline(stat.st_size - file.tell())
                        if not line.endswith(b'\n'):
                            break
                        cursor = file.tell()
                        try:
                            if bot_id == 'legacy':
                                values = next(csv.reader([line.decode()]))
                                if len(values) != len(header):
                                    continue
                                row = dict(zip(header, values))
                            else:
                                row = json.loads(line)
                            normalized = normalize(row, bot_id)
                        except (ValueError, UnicodeError, StopIteration, TypeError):
                            continue
                        if normalized:
                            at, row = normalized
                            key = (str(path), row['bot_id'], row['ticker'], str(row.get('decision') or ''),
                                   str(row.get('reason') or ''), row['side'], str(row.get('strategy_name') or ''))
                            if key not in batch:
                                batch[key] = [*key, at, at, 1, json.dumps(row)]
                            else:
                                value = batch[key]
                                value[7] = min(value[7], at)
                                value[9] += 1
                                if at >= value[8]:
                                    value[8], value[10] = at, json.dumps(row)
                            processed += 1
                        if processed and processed % 5000 == 0:
                            commit()
                            progress(observations=processed, files=index, totalFiles=len(sources))
                    commit()
                progress(observations=processed, files=index + 1, totalFiles=len(sources))
            self.update_ledgers(db)

    def update_ledgers(self, db):
        outcomes, trades = defaultdict(set), []
        for bot, name in LEDGERS.items():
            path = self.root / 'data' / name
            rows = attach_entry_directions(read_rows(path), path)
            by_id = {}
            for row in rows:
                if row.get('actual_result') in ('YES', 'NO'):
                    outcomes[row.get('ticker')].add(row['actual_result'])
                if name == 'live_trades.csv' and (row.get('bot_id') or 'btc15_live') != bot:
                    continue
                if not row.get('trade_id') or not row.get('ticker') or row.get('side') not in ('YES', 'NO'):
                    continue
                if bot == 'scalp_paper' and row.get('event') != 'OPEN':
                    continue
                by_id[row['trade_id']] = row
            for row in by_id.values():
                state = 'traded'
                if name == 'live_trades.csv':
                    try:
                        state = {'FILLED': 'traded', 'PARTIAL': 'traded', 'UNFILLED': 'unfilled', 'REJECTED': 'rejected'}.get(live_fill_status(row), 'unknown')
                    except (ValueError, ArithmeticError):
                        state = 'unknown'
                trades.append((bot, row['ticker'], row['trade_id'], state, json.dumps(row)))
        for row in read_rows(self.root / 'data' / 'prediction_results.csv'):
            if row.get('actual_result') in ('YES', 'NO'):
                outcomes[row.get('ticker')].add(row['actual_result'])
        with db:
            db.execute('DELETE FROM trades')
            db.executemany('INSERT INTO trades VALUES (?,?,?,?,?)', trades)
            for row in db.execute('SELECT ticker,result FROM verified_results'):
                outcomes[row['ticker']].add(row['result'])
            db.execute('DELETE FROM outcomes')
            db.executemany('INSERT INTO outcomes VALUES (?,?)', [(ticker, next(iter(values)) if len(values) == 1 else 'CONFLICT') for ticker, values in outcomes.items() if ticker])

    def markets(self, *, bot_id='', status='skipped', outcome='', search='', offset=0, limit=25):
        with closing(self.connect()) as db:
            trade_map = defaultdict(list)
            for row in db.execute('SELECT * FROM trades'):
                trade_map[(row['bot'], row['ticker'])].append(row)
            results = {row['ticker']: row['result'] for row in db.execute('SELECT * FROM outcomes')}
            groups = db.execute('''WITH ranked AS (
                SELECT *, ROW_NUMBER() OVER(PARTITION BY bot,ticker ORDER BY
                    CASE WHEN action IN ('BUY YES','BUY NO','SUBMITTED','RECORDED','OPEN') THEN 1 ELSE 0 END DESC, last_at DESC) AS n FROM groups)
                SELECT bot,ticker,min(first_at) AS first_at,max(last_at) AS last_at,sum(count) AS samples,
                    max(CASE WHEN action IN ('BUY YES','BUY NO','SUBMITTED','RECORDED','OPEN','HOLD','CLOSED')
                        OR lower(reason) LIKE '%already%market%' THEN 1 ELSE 0 END) AS entry_seen,
                    max(CASE WHEN n=1 THEN sample END) AS sample, group_concat(reason,' ') AS reason_text FROM ranked GROUP BY bot,ticker ORDER BY last_at DESC''').fetchall()
            seen = {(row['bot'], row['ticker']) for row in groups}
            # Actual attempts remain visible even if their observation log is unavailable.
            for (bot, ticker), trades in trade_map.items():
                if (bot, ticker) not in seen:
                    trade = json.loads(trades[-1]['data'])
                    at = instant(trade.get('timestamp'))
                    if at is not None:
                        groups.append(dict(bot=bot, ticker=ticker, first_at=at, last_at=at, samples=0, entry_seen=1,
                            sample=json.dumps(dict(timestamp=trade['timestamp'], reason=trade.get('entry_reason', ''),
                                side=trade.get('side', ''), strategy_name=trade.get('strategy_name', ''), decision='SUBMITTED' if 'live' in bot else 'RECORDED')), reason_text=trade.get('entry_reason', '')))
            rows, counts = [], defaultdict(int)
            for row in sorted(groups, key=lambda row: row['last_at'], reverse=True):
                if bot_id and row['bot'] != bot_id or search and search.lower() not in (row['ticker'] + ' ' + (row['reason_text'] or '')).lower():
                    continue
                result = results.get(row['ticker'], '')
                if outcome and (result != outcome if outcome != 'unknown' else result in ('YES', 'NO')):
                    continue
                trades = trade_map.get((row['bot'], row['ticker']), [])
                # Legacy logs cannot identify which bot generated an observation.
                state = ('traded' if any(trade['state'] == 'traded' for trade in trades) else trades[-1]['state']) if trades else 'signal' if row['entry_seen'] else 'skipped'
                counts[state] += 1
                if status and state != status:
                    continue
                sample = json.loads(row['sample'])
                order = json.loads(trades[-1]['data']) if trades else None
                if order and 'live' in row['bot']:
                    try:
                        order['fill_status'] = live_fill_status(order)
                    except (ValueError, ArithmeticError):
                        order['fill_status'] = 'UNKNOWN'
                rows.append(dict(botId=row['bot'], ticker=row['ticker'], firstAt=row['first_at'], lastAt=row['last_at'],
                    observationCount=row['samples'], state=state, result=result, sample=sample,
                    tradeCount=len(trades), source='legacy' if row['bot'] in LEGACY_IDS else 'recorded', order=order))
            return dict(rows=rows[offset:offset + limit], total=len(rows), counts=dict(counts), offset=offset, limit=limit)

    def detail(self, bot_id, ticker):
        with closing(self.connect()) as db:
            groups = [dict(firstAt=row['first_at'], lastAt=row['last_at'], count=row['count'], sample=json.loads(row['sample']))
                      for row in db.execute('SELECT * FROM groups WHERE bot=? AND ticker=? ORDER BY last_at DESC', (bot_id, ticker))]
            trades = []
            for item in db.execute('SELECT data,state FROM trades WHERE bot=? AND ticker=?', (bot_id, ticker)):
                row = json.loads(item['data'])
                if 'live' in bot_id:
                    try:
                        row['fill_status'] = live_fill_status(row)
                    except (ValueError, ArithmeticError):
                        row['fill_status'] = 'UNKNOWN'
                trades.append(row)
            if not groups and not trades:
                raise LookupError('No recorded observations for this bot and market')
            result = db.execute('SELECT result FROM outcomes WHERE ticker=?', (ticker,)).fetchone()
            return dict(groups=groups, trades=trades, result=result['result'] if result else '')


class DecisionService:
    def __init__(self, root):
        self.index = DecisionIndex(root)
        self.lock = threading.Lock()
        self.running, self.ready, self.error, self.updated_at = False, False, None, None
        self.progress = {}
        self.last_start = 0
        self.settlement_checks = {}

    def check_settlement(self, bot_id, ticker, get_result_fn=None):
        if not isinstance(bot_id, str) or bot_id not in set(BOT_IDS) | LEGACY_IDS or not isinstance(ticker, str) or not ticker.startswith('KXBTC15M-') or len(ticker) > 120 or not ticker.replace('-', '').isalnum():
            raise ValueError('A recorded BTC market and bot are required')
        self.index.detail(bot_id, ticker)  # Reject arbitrary, unobserved markets.
        with self.lock:
            previous = self.settlement_checks.get(ticker)
            if previous and (previous['running'] or time.time() - previous['at'] < 30):
                return dict(previous)
            self.settlement_checks[ticker] = dict(running=True, at=time.time(), error=None, result=None)
        threading.Thread(target=self._settlement, args=(ticker, get_result_fn), daemon=True, name='decision-settlement').start()
        return dict(running=True, error=None, result=None)

    def _settlement(self, ticker, get_result_fn):
        try:
            if get_result_fn is None:
                from outcome_tracker import get_market_result
                get_result_fn = get_market_result
            result = get_result_fn(ticker)
            if result in ('YES', 'NO'):
                with closing(self.index.connect()) as db:
                    with db:
                        db.execute('INSERT OR REPLACE INTO verified_results VALUES (?,?,?)', (ticker, result, time.time()))
                    self.index.update_ledgers(db)
            with self.lock:
                self.settlement_checks[ticker].update(running=False, result=result if result in ('YES', 'NO') else None)
        except Exception as exc:
            with self.lock:
                self.settlement_checks[ticker].update(running=False, error=str(exc)[:500])

    def refresh(self):
        with self.lock:
            if self.running or time.monotonic() - self.last_start < 5:
                return
            self.running, self.error, self.last_start = True, None, time.monotonic()
        threading.Thread(target=self._update, daemon=True, name='decision-explorer').start()

    def _update(self):
        try:
            self.index.update(lambda **values: self.progress.update(values))
            self.ready, self.updated_at = True, time.time()
        except Exception as exc:
            self.error = str(exc)[:500]
        finally:
            self.running = False

    def response(self, query):
        bot_id, status, outcome = (query.get(key, [''])[0] for key in ('botId', 'status', 'outcome'))
        if bot_id and bot_id not in set(BOT_IDS) | LEGACY_IDS:
            raise ValueError('Unknown bot filter')
        if status not in ('', 'skipped', 'signal', 'traded', 'unfilled', 'rejected', 'unknown'):
            raise ValueError('Unknown entry status')
        if outcome not in ('', 'YES', 'NO', 'unknown'):
            raise ValueError('Unknown outcome filter')
        offset = int(query.get('offset', ['0'])[0])
        if not 0 <= offset <= 1000000:
            raise ValueError('Invalid page offset')
        self.refresh()
        result = dict(rows=[], total=0, counts={}, offset=offset, limit=25)
        if self.ready:
            if ticker := query.get('ticker', [''])[0]:
                if not bot_id or len(ticker) > 120:
                    raise ValueError('A bot and market are required')
                result = self.index.detail(bot_id, ticker)
                result['settlementCheck'] = dict(self.settlement_checks.get(ticker, {}))
            else:
                result = self.index.markets(bot_id=bot_id, status=status, outcome=outcome,
                    search=query.get('search', [''])[0][:120], offset=offset)
        return {**result, 'loading': self.running, 'ready': self.ready, 'error': self.error,
                'updatedAt': self.updated_at, 'progress': dict(self.progress)}
