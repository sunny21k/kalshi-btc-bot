import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src'))
import dashboard
from day_trades import read_day_trades


class DailyLedgerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / 'data').mkdir()

    def ledger(self, name, rows):
        path = self.root / 'data' / name
        fields = list(dict.fromkeys(key for row in rows for key in row))
        with path.open('w', newline='') as file:
            writer = csv.DictWriter(file, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
        return path

    def paper(self, **values):
        return dict(timestamp='2026-11-04T15:00:00Z', trade_id='paper-test', ticker='TEST', side='NO',
                    entry_price='.85', contracts='1', cost='.85', actual_result='NO', profit_loss='.15', **values)

    def test_returns_complete_day_beyond_recent_twenty_and_keeps_pending_entries(self):
        rows = [{**self.paper(), 'trade_id': f'paper-{index}', 'timestamp': f'2026-11-04T15:{index:02}:00Z'} for index in range(30)]
        rows.append({**self.paper(), 'trade_id': 'pending', 'actual_result': '', 'profit_loss': ''})
        rows.append({**self.paper(), 'trade_id': 'previous-ny-date', 'timestamp': '2026-11-04T04:59:59Z'})
        path = self.ledger('paper_trades.csv', rows)
        before = path.read_bytes()
        result = read_day_trades(self.root, 'btc15_paper', '2026-11-04')
        self.assertEqual(31, result['total'])
        self.assertEqual('paper-29', result['rows'][0]['trade_id'])
        self.assertEqual(30, result['summary']['trades'])
        self.assertEqual('4.5000', result['summary']['profitLoss'])
        self.assertEqual(before, path.read_bytes())

    def test_shared_live_ledger_separates_bots_and_includes_rejections_without_counting_them_as_profit(self):
        common = {**self.paper(), 'bot_id': 'btc15_no_live', 'submitted_count': '1'}
        self.ledger('live_trades.csv', [
            {**common, 'trade_id': 'filled', 'filled_count': '1', 'pnl_basis': 'ACTUAL', 'fees_paid': '.01', 'fill_cost': '.85', 'profit_loss': '.14'},
            {**common, 'trade_id': 'rejected', 'filled_count': '', 'error': 'insufficient_balance', 'status': 'REJECTED', 'profit_loss': ''},
            {**common, 'trade_id': 'unfilled', 'filled_count': '0', 'profit_loss': '999'},
            {**common, 'trade_id': 'unverified', 'filled_count': '', 'profit_loss': '', 'status': 'SUBMISSION_UNKNOWN'},
            {**common, 'trade_id': 'other-bot', 'bot_id': 'btc15_dual_live', 'filled_count': '1'},
            {**common, 'trade_id': 'legacy', 'bot_id': '', 'filled_count': '1'},
        ])
        result = read_day_trades(self.root, 'btc15_no_live', '2026-11-04')
        self.assertEqual(4, result['total'])
        self.assertEqual({'filled': 'FILLED', 'rejected': 'REJECTED', 'unfilled': 'UNFILLED', 'unverified': 'UNKNOWN'}, {row['trade_id']: row['fill_status'] for row in result['rows']})
        self.assertEqual('0.1400', result['summary']['profitLoss'])
        self.assertEqual(1, result['summary']['trades'])
        self.assertEqual(1, read_day_trades(self.root, 'btc15_live', '2026-11-04')['total'])

    def test_pending_live_fees_never_become_verified_net_profit(self):
        self.ledger('live_trades.csv', [{**self.paper(), 'bot_id': 'btc15_no_live', 'filled_count': '1', 'pnl_basis': 'ESTIMATED', 'profit_loss': '100'}])
        result = read_day_trades(self.root, 'btc15_no_live', '2026-11-04')
        self.assertEqual(1, result['total'])
        self.assertIsNone(result['summary'])

    def test_duplicate_summary_uses_the_same_ledger_precedence_as_the_overview(self):
        self.ledger('paper_trades.csv', [
            self.paper(),
            {**self.paper(), 'timestamp': '2026-11-04T16:00:00Z', 'profit_loss': '-.85'},
        ])
        result = read_day_trades(self.root, 'btc15_paper', '2026-11-04')
        self.assertEqual(2, result['total'])
        self.assertEqual('0.1500', result['summary']['profitLoss'])
        self.assertEqual(1, result['excluded']['duplicates'])

    def test_historical_audit_context_retains_its_inferred_label_in_day_details(self):
        self.ledger('paper_trades.csv', [self.paper()])
        self.ledger('trade_direction_audit.csv', [dict(source_file='paper_trades.csv', trade_id='paper-test', ticker='TEST', side='NO', entry_direction='DOWN', entry_direction_basis='INFERRED')])
        row = read_day_trades(self.root, 'btc15_paper', '2026-11-04')['rows'][0]
        self.assertEqual('DOWN', row['entry_direction'])
        self.assertEqual('INFERRED', row['entry_direction_basis'])

    def test_scalp_events_use_their_own_day_and_close_profit_matches_calendar_basis(self):
        common = dict(trade_id='scalp-overnight', side='NO', ticker='TEST', entry_price='.4', cost='.4', contracts='1', opened_at='2026-11-04T04:59:00Z')
        self.ledger('scalp_paper_trades.csv', [
            {**common, 'event': 'OPEN', 'timestamp': common['opened_at'], 'profit_loss': ''},
            {**common, 'event': 'CLOSE', 'timestamp': '2026-11-04T05:01:00Z', 'closed_at': '2026-11-04T05:01:00Z', 'profit_loss': '.1'},
        ])
        opened = read_day_trades(self.root, 'scalp_paper', '2026-11-03')
        closed = read_day_trades(self.root, 'scalp_paper', '2026-11-04')
        self.assertEqual(['OPEN'], [row['event'] for row in opened['rows']])
        self.assertIsNone(opened['summary'])
        self.assertEqual(['CLOSE'], [row['event'] for row in closed['rows']])
        self.assertEqual('0.1000', closed['summary']['profitLoss'])
        self.assertEqual('event', closed['dateBasis'])

    def test_new_york_fall_back_day_includes_both_one_thirty_times_and_twenty_five_hours(self):
        stamps = ['2026-11-01T04:15:00Z', '2026-11-01T05:30:00Z', '2026-11-01T06:30:00Z', '2026-11-02T04:59:59Z', '2026-11-02T05:00:00Z']
        self.ledger('paper_trades.csv', [{**self.paper(), 'trade_id': f'dst-{index}', 'timestamp': stamp} for index, stamp in enumerate(stamps)])
        result = read_day_trades(self.root, 'btc15_paper', '2026-11-01')
        self.assertEqual(4, result['total'])
        self.assertEqual('America/New_York', result['timezone'])

    def test_saved_order_evidence_survives_daily_read_without_modifying_files(self):
        path = self.ledger('live_trades.csv', [{**self.paper(), 'bot_id': 'btc15_no_live', 'filled_count': '0'}])
        sidecar = Path(f'{path}.entries.jsonl')
        sidecar.write_text(json.dumps(dict(trade_id='paper-test', ticker='TEST', side='NO', entry_reason='Recorded rule passed', entry_order_context='{"visibleContractsAtLimit":3}')) + '\n')
        before = {file: file.read_bytes() for file in (path, sidecar)}
        row = read_day_trades(self.root, 'btc15_no_live', '2026-11-04')['rows'][0]
        self.assertEqual('Recorded rule passed', row['entry_reason'])
        self.assertEqual(3, json.loads(row['entry_order_context'])['visibleContractsAtLimit'])
        self.assertTrue(all(file.read_bytes() == content for file, content in before.items()))

    def test_missing_ledger_returns_empty_day_without_creating_any_files(self):
        result = read_day_trades(self.root, 'btc15_dual_paper', '2026-11-04')
        self.assertEqual([], result['rows'])
        self.assertIsNone(result['summary'])
        self.assertEqual([], list((self.root / 'data').iterdir()))

    def test_invalid_dates_and_bot_ids_are_rejected(self):
        for day in ('20261104', '2026-02-30', '../live_trades.csv', '', '2026-11-04T00:00:00Z'):
            with self.subTest(day=day), self.assertRaises(ValueError):
                read_day_trades(self.root, 'btc15_paper', day)
        for bot_id in ('../../secrets', 'shadow', 'unknown'):
            with self.subTest(bot=bot_id), self.assertRaises(ValueError):
                read_day_trades(self.root, bot_id, '2026-11-04')

    def test_get_route_reads_only_and_does_not_start_bots_or_reconcile_orders(self):
        handler = SimpleNamespace(path='/api/trades/day?botId=btc15_paper&date=2026-11-04')
        with patch.object(dashboard, 'ROOT', self.root), patch.object(dashboard, 'json_response') as respond, patch.object(dashboard, 'start_bot') as start, patch.object(dashboard, 'refresh_results') as refresh:
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual(0, respond.call_args.args[1]['total'])
            start.assert_not_called(); refresh.assert_not_called()
            handler.path = '/api/trades/day?botId=unknown&date=2026-11-04'
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual(400, respond.call_args.kwargs['status'])

    def test_unknown_api_route_is_json_404_instead_of_the_html_app_shell(self):
        handler = SimpleNamespace(path='/api/trades/not-a-route')
        with patch.object(dashboard, 'json_response') as respond:
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual(404, respond.call_args.kwargs['status'])
            self.assertIn('API endpoint not found', respond.call_args.args[1]['error'])


if __name__ == '__main__':
    unittest.main()
