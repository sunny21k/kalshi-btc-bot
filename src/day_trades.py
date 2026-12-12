"""Read a bot's complete daily ledger without making exchange requests."""

import csv
import re
from datetime import date
from pathlib import Path
from zoneinfo import ZoneInfo

from entry_context import attach_entry_directions
from entry_rules import LIVE_BOT_IDS
from live_execution import live_fill_status, quarantined_non_order_fragment
from performance_analytics import REPORTING_TIMEZONE, build_performance, dated_timestamp
from trade_replay import LEDGERS
from trade_direction_audit import REPORT_FILE, read_rows


def read_day_trades(root, bot_id, day):
    if bot_id not in LEDGERS:
        raise ValueError('Choose a known bot')
    if not isinstance(day, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', day):
        raise ValueError('Choose a date in YYYY-MM-DD format')
    date.fromisoformat(day)
    kind = 'live' if bot_id in LIVE_BOT_IDS else 'scalp' if bot_id == 'scalp_paper' else 'paper'
    path = Path(root) / 'data' / LEDGERS[bot_id]
    zone = ZoneInfo(REPORTING_TIMEZONE)
    selected = []
    if path.exists():
        with path.open(newline='') as file:
            for row in csv.DictReader(file):
                if row.get('side') not in ('YES', 'NO'):
                    continue
                if kind == 'live':
                    if (row.get('bot_id') or 'btc15_live') != bot_id or quarantined_non_order_fragment(row):
                        continue
                elif row.get('error'):
                    continue
                if kind == 'scalp' and (row.get('event') not in ('OPEN', 'CLOSE') or not str(row.get('trade_id', '')).startswith('scalp-')):
                    continue
                timestamp_field = ('closed_at' if row.get('event') == 'CLOSE' else 'opened_at') if kind == 'scalp' else 'timestamp'
                stamp = dated_timestamp(row.get(timestamp_field) or row.get('timestamp'))
                if stamp is None or stamp.astimezone(zone).date().isoformat() != day:
                    continue
                if kind == 'live':
                    row = {**row, 'bot_id': bot_id, 'fill_status': live_fill_status(row)}
                selected.append((stamp, row))
    # Keep the same duplicate precedence as the overview's ledger-order read.
    performance = build_performance([row for _, row in selected], kind=kind)
    rows = [row for _, row in sorted(selected, key=lambda item: item[0], reverse=True)]
    summary = next((item for item in performance['days'] if item['date'] == day), None)
    # Enrich only this day's rows; ledger files remain untouched.
    if kind != 'scalp':
        rows = attach_entry_directions(rows, path, read_rows(Path(root) / REPORT_FILE))
    return {'botId': bot_id, 'date': day, 'timezone': REPORTING_TIMEZONE,
            'kind': kind, 'dateBasis': 'event' if kind == 'scalp' else 'entry',
            'total': len(rows), 'rows': rows, 'summary': summary,
            'excluded': performance['excluded']}
