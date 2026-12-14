import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src'))
from decision_history import DecisionIndex, DecisionService
from entry_context import make_entry_context, append_entry_context, attach_entry_directions
import bot_telemetry
import dashboard


class DecisionHistoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.index = DecisionIndex(self.root)

    def record(self, *, bot='btc15_dual_paper', ticker='TEST', reason='spread wider than 3 cents', decision='WAIT', **extra):
        path = self.root / 'data' / 'replay' / bot / '2026-12-13.jsonl'
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('a') as file:
            file.write(json.dumps(dict(timestamp='2026-12-13T20:00:00+00:00', bot_id=bot, ticker=ticker,
                decision=decision, reason=reason, **extra)) + '\n')
        return path

    def csv(self, name, rows):
        path = self.root / 'data' / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('w', newline='') as file:
            writer = csv.DictWriter(file, fieldnames=list(dict.fromkeys(key for row in rows for key in row)))
            writer.writeheader()
            writer.writerows(rows)
        return path

    def test_groups_repeated_observations_and_incremental_updates_are_idempotent(self):
        self.record()
        path = self.record()
        original = path.read_bytes()
        self.index.update()
        self.index.update()
        result = self.index.markets()
        self.assertEqual(1, result['total'])
        self.assertEqual(2, result['rows'][0]['observationCount'])
        self.assertEqual(original, path.read_bytes())
        self.record()
        self.index.update()
        self.assertEqual(3, self.index.markets()['rows'][0]['observationCount'])

    def test_partial_appends_are_not_read_until_complete_and_replacement_resets_counts(self):
        path = self.record()
        with path.open('ab') as file:
            file.write(b'{"timestamp":"2026-12-13T20:01:00Z","bot_id":"btc15_dual_paper","ticker":"NEXT","decision":"WAIT","reason":"cooldown"}')
        self.index.update()
        self.assertEqual(1, self.index.markets()['total'])
        with path.open('a') as file:
            file.write('\n')
        self.index.update()
        self.assertEqual(2, self.index.markets()['total'])
        path.write_text('')
        self.record(ticker='REPLACED')
        self.index.update()
        self.assertEqual(['REPLACED'], [row['ticker'] for row in self.index.markets()['rows']])

    def test_a_later_actual_entry_is_not_counted_as_a_skipped_market(self):
        self.record()
        self.record(decision='BUY NO', reason='Strong rule passed', side='NO')
        self.csv('dual_paper_trades.csv', [dict(timestamp='2026-12-13T20:00:02Z', trade_id='paper-one', ticker='TEST', side='NO', actual_result='NO')])
        self.index.update()
        self.assertEqual(0, self.index.markets()['total'])
        row = self.index.markets(status='traded')['rows'][0]
        self.assertEqual('Strong rule passed', row['sample']['reason'])
        self.assertEqual('NO', row['result'])
        self.assertEqual(1, row['tradeCount'])

    def test_a_signal_without_a_ledger_cannot_claim_a_trade_or_a_skipped_entry(self):
        self.record(decision='BUY YES', reason='rule passed', side='YES')
        self.index.update()
        self.assertEqual('signal', self.index.markets(status='')['rows'][0]['state'])
        self.assertEqual(0, self.index.markets()['total'])

    def test_live_rejection_no_fill_and_unknown_remain_distinct(self):
        self.csv('live_trades.csv', [
            dict(timestamp='2026-12-13T20:00:00Z', trade_id='live-a', ticker='A', bot_id='btc15_dual_live', side='NO', filled_count='0', submitted_count='10', error='', status='canceled'),
            dict(timestamp='2026-12-13T20:00:00Z', trade_id='live-b', ticker='B', bot_id='btc15_dual_live', side='NO', filled_count='', submitted_count='10', error='insufficient_balance', status='REJECTED'),
            dict(timestamp='2026-12-13T20:00:00Z', trade_id='live-c', ticker='C', bot_id='btc15_dual_live', side='YES', filled_count='', submitted_count='10', error='timeout', status='SUBMISSION_UNKNOWN'),
            dict(timestamp='2026-12-13T20:00:00Z', trade_id='live-d', ticker='D', bot_id='btc15_dual_live', side='YES', filled_count='3', submitted_count='10', error='', status='canceled'),
        ])
        self.index.update()
        rows = {row['ticker']: row for row in self.index.markets(status='')['rows']}
        self.assertEqual({'A': 'unfilled', 'B': 'rejected', 'C': 'unknown', 'D': 'traded'}, {ticker: row['state'] for ticker, row in rows.items()})
        self.assertEqual('REJECTED', rows['B']['order']['fill_status'])
        self.assertEqual('PARTIAL', rows['D']['order']['fill_status'])
        self.assertEqual('UNKNOWN', self.index.detail('btc15_dual_live', 'C')['trades'][0]['fill_status'])

    def test_legacy_data_keeps_unknown_bot_attribution_and_unknown_side(self):
        self.csv('shadow_signals.csv', [dict(timestamp='2026-12-13T20:00:00Z', ticker='TEST', live_enabled='False', decision='WAIT', reason='No rule matches', side='')])
        self.record(bot='btc15_paper', ticker='OTHER')
        self.index.update()
        row = self.index.markets(bot_id='legacy_paper')['rows'][0]
        self.assertEqual('legacy', row['source'])
        self.assertEqual('', row['sample']['side'])
        self.assertEqual(0, self.index.markets(bot_id='btc15_dual_paper')['total'])

    def test_outcomes_use_recorded_results_and_conflicts_are_not_guessed(self):
        self.record()
        self.record(ticker='MISSING')
        self.csv('prediction_results.csv', [dict(ticker='TEST', actual_result='YES'), dict(ticker='TEST', actual_result='NO')])
        self.index.update()
        rows = {row['ticker']: row for row in self.index.markets()['rows']}
        self.assertEqual('CONFLICT', rows['TEST']['result'])
        self.assertEqual('', rows['MISSING']['result'])
        self.assertEqual(0, self.index.markets(outcome='YES')['total'])

    def test_search_matches_all_blockers_not_only_the_latest_reason(self):
        self.record(reason='spread wider than 3 cents')
        self.record(reason='momentum did not confirm', timestamp_override='ignored')
        self.index.update()
        self.assertEqual(1, self.index.markets(search='spread')['total'])
        self.assertEqual(2, len(self.index.detail('btc15_dual_paper', 'TEST')['groups']))

    def test_filters_and_pagination_do_not_change_totals(self):
        for index in range(30):
            self.record(ticker=f'TEST-{index}')
        self.index.update()
        page = self.index.markets(offset=25)
        self.assertEqual(30, page['total'])
        self.assertEqual(5, len(page['rows']))
        service = DecisionService(self.root)
        with patch.object(service, 'refresh') as refresh:
            for query in ({'botId': ['../bad']}, {'status': ['bad']}, {'outcome': ['UP']}, {'offset': ['-1']}):
                with self.assertRaises(ValueError): service.response(query)
            refresh.assert_not_called()

    def test_entry_evidence_is_saved_beside_the_ledger_and_reaches_trade_details(self):
        path = self.csv('dual_paper_trades.csv', [dict(timestamp='2026-12-13T20:00:00Z', trade_id='paper-one', ticker='TEST', side='NO')])
        row = dict(timestamp='2026-12-13T20:00:00Z', trade_id='paper-one', ticker='TEST', side='NO')
        context = make_entry_context([104, 103, 102, 101], side='NO', bot_id='btc15_dual_paper', observed_at=row['timestamp'],
            reason='Strong rule passed', rule_evaluation={'reason': 'Strong rule passed', 'checks': []}, market_context={'secondsRemaining': 240})
        append_entry_context(path, row, context)
        attached = attach_entry_directions([row], path)[0]
        self.assertEqual('Strong rule passed', attached['entry_reason'])
        self.assertEqual(240, json.loads(attached['entry_market_context'])['secondsRemaining'])
        self.index.update()
        self.assertEqual('Strong rule passed', self.index.detail('btc15_dual_paper', 'TEST')['trades'][0]['entry_reason'])

    def test_new_replay_records_include_side_and_actual_rule_comparisons(self):
        with patch.object(bot_telemetry, 'STATUS_DIR', self.root / 'status'), patch.object(bot_telemetry, 'REPLAY_DIR', self.root / 'replay'):
            telemetry = bot_telemetry.BotTelemetry('btc15_dual_paper')
            telemetry.price('82000')
            telemetry.market(ticker='TEST', secondsRemaining=240)
            telemetry.decide('WAIT', 'price outside band', side='NO', rule_evaluation={'reason': 'price outside band', 'rows': [], 'checks': []})
            telemetry.replay()
            row = json.loads(next((self.root / 'replay').glob('*/*.jsonl')).read_text())
            self.assertEqual(2, row['schemaVersion'])
            self.assertEqual('NO', row['side'])
            self.assertEqual('price outside band', row['rule_evaluation']['reason'])

    def test_checking_one_recorded_market_caches_only_its_final_result(self):
        ticker = 'KXBTC15M-TEST'
        source = self.record(ticker=ticker)
        original = source.read_bytes()
        service = DecisionService(self.root)
        service.index.update()
        with patch('decision_history.threading.Thread') as worker:
            self.assertTrue(service.check_settlement('btc15_dual_paper', ticker)['running'])
            self.assertTrue(service.check_settlement('btc15_dual_paper', ticker)['running'])
            self.assertEqual(1, worker.call_count)
        service._settlement(ticker, lambda requested: 'NO' if requested == ticker else None)
        self.assertEqual('NO', service.index.detail('btc15_dual_paper', ticker)['result'])
        service.index.update()
        self.assertEqual('NO', service.index.detail('btc15_dual_paper', ticker)['result'])
        self.assertEqual(original, source.read_bytes())
        with self.assertRaises(LookupError): service.check_settlement('btc15_dual_paper', 'KXBTC15M-UNOBSERVED')

    def test_a_pending_result_is_not_a_loss_and_conflicting_results_are_flagged(self):
        ticker = 'KXBTC15M-TEST'
        self.record(ticker=ticker)
        service = DecisionService(self.root)
        service.index.update()
        service.settlement_checks[ticker] = dict(running=True)
        service._settlement(ticker, lambda requested: None)
        self.assertEqual('', service.index.detail('btc15_dual_paper', ticker)['result'])
        self.csv('prediction_results.csv', [dict(ticker=ticker, actual_result='YES')])
        service._settlement(ticker, lambda requested: 'NO')
        self.assertEqual('CONFLICT', service.index.detail('btc15_dual_paper', ticker)['result'])

    def test_explorer_get_endpoint_only_reads_and_validates_filters(self):
        self.record()
        service = DecisionService(self.root)
        service.index.update(); service.ready = True
        handler = SimpleNamespace(path='/api/decisions?botId=btc15_dual_paper&status=skipped')
        with patch.object(dashboard, 'ROOT', self.root), patch.object(dashboard, 'DECISION_SERVICES', {str(self.root): service}), patch.object(service, 'refresh'), patch.object(dashboard, 'json_response') as response, patch.object(dashboard, 'start_bot') as start, patch.object(dashboard, 'refresh_results') as refresh:
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual(1, response.call_args.args[1]['total'])
            handler.path = '/api/decisions?botId=unknown'
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual(400, response.call_args.kwargs['status'])
            start.assert_not_called(); refresh.assert_not_called()

    def test_error_decisions_do_not_turn_stale_prices_into_new_replay_candles(self):
        with patch.object(bot_telemetry, 'STATUS_DIR', self.root / 'status'), patch.object(bot_telemetry, 'REPLAY_DIR', self.root / 'replay'):
            telemetry = bot_telemetry.BotTelemetry('btc15_dual_paper')
            telemetry.price('82000')
            telemetry.market(ticker='TEST', secondsRemaining=240, yesAsk='.8')
            telemetry.failure(TimeoutError('feed timeout'), source='BTC feed', api=True)
            row = json.loads(next((self.root / 'replay').glob('*/*.jsonl')).read_text())
            self.assertEqual('ERROR', row['decision'])
            self.assertEqual('feed timeout', row['reason'])
            self.assertIsNone(row['btc_price'])
            self.assertIsNone(row['yes_ask'])
            self.assertEqual('82000', telemetry.data['price']['value'])


if __name__ == '__main__':
    unittest.main()
