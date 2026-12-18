import copy
import csv
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src'))

import bot
import dashboard
import live_execution
import no_live_bot
from bot_settings import default_bot_preferences, configured_bot_preferences, seed_no_live_settings, save_bot_config, preferences_fingerprint
from bot_parameters import CHECKS_ENV, POLL_ENV
from entry_context import attach_entry_directions
from entry_rules import RULES_ENV, validate_entry_rules
from market_quotes import decision_order_context
from trade_replay import locate_trade


class NoOnlyLiveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = default_bot_preferences('btc15_paper')
        self.source.update(tradeBudget='100.00', pollSeconds=2)
        self.source['entryRules'][0]['priceRange'] = {'min': '0.8000', 'max': '0.9200'}
        self.source['entryRules'][1]['priceRange'] = {'min': '0.7700', 'max': '0.9000'}
        self.source['entryChecks']['confirmationPolls'] = 4
        self.snapshot = dict(botId='btc15_paper', pid=42, startedAt='2026-12-17T01:14:00Z', stoppedAt=None, settings=copy.deepcopy(self.source))
        self.directory = self.root / 'data' / 'bot_status'
        self.directory.mkdir(parents=True)
        (self.directory / 'btc15_paper.json').write_text(json.dumps(self.snapshot))
        (self.directory / 'btc15_dual_live.json').write_text(json.dumps(dict(botId='btc15_dual_live', pid=43, stoppedAt=None, settings={'dailyLimit': 0})))
        future = copy.deepcopy(self.source)
        future['tradeBudget'] = '200.00'
        save_bot_config(self.root, 'btc15_paper', future)
        patcher = patch('bot_telemetry.process_alive', side_effect=lambda pid: pid in (42, 43))
        patcher.start(); self.addCleanup(patcher.stop)

    def test_clone_uses_active_paper_rules_checks_poll_budget_and_existing_live_cap(self):
        with patch.object(dashboard, 'start_bot') as start, patch.object(live_execution, 'place_live_trade') as place:
            copied = seed_no_live_settings(self.root)
        for key in ('entryRules', 'entryChecks', 'pollSeconds', 'tradeBudget'):
            self.assertEqual(self.source[key], copied[key])
        self.assertEqual(0, copied['dailyLiveOrderLimit'])
        start.assert_not_called(); place.assert_not_called()
        self.assertEqual(self.snapshot, json.loads((self.directory / 'btc15_paper.json').read_text()))
        self.assertEqual('200.00', configured_bot_preferences(self.root, 'btc15_paper')['tradeBudget'])

    def test_copy_is_frozen_and_does_not_follow_future_paper_edits(self):
        initial = seed_no_live_settings(self.root)
        self.snapshot['settings']['tradeBudget'] = '500.00'
        (self.directory / 'btc15_paper.json').write_text(json.dumps(self.snapshot))
        self.assertEqual(initial, seed_no_live_settings(self.root))
        self.assertEqual('100.00', configured_bot_preferences(self.root, 'btc15_no_live')['tradeBudget'])

    def test_stopped_source_uses_saved_preferences_and_global_price_override_is_copied_effectively(self):
        self.snapshot['stoppedAt'] = '2026-12-18T12:00:00Z'
        (self.directory / 'btc15_paper.json').write_text(json.dumps(self.snapshot))
        save_bot_config(self.root, 'btc15_paper', {'entryPriceRange': {'min': '.81', 'max': '.9'}})
        copied = seed_no_live_settings(self.root)
        self.assertEqual('200.00', copied['tradeBudget'])
        self.assertIsNone(copied['entryPriceRange'])
        self.assertTrue(all(rule['priceRange'] == {'min': '0.8100', 'max': '0.9000'} for rule in copied['entryRules']))

    def test_no_only_rule_validation_rejects_yes_and_both_even_when_disabled(self):
        rule = self.source['entryRules'][0]
        for side in ('YES', 'BOTH'):
            with self.subTest(side=side), self.assertRaises(ValueError):
                validate_entry_rules([{**rule, 'side': side, 'enabled': False}], 'btc15_no_live')

    def test_cli_bootstrap_loads_copied_configuration_before_import_time_settings(self):
        copied = seed_no_live_settings(self.root)
        env = no_live_bot.launch_environment(self.root, {'KALSHI_LIVE_TRADING': 'true'})
        self.assertEqual(copied['entryRules'], json.loads(env[RULES_ENV]))
        self.assertEqual(copied['entryChecks'], json.loads(env[CHECKS_ENV]))
        self.assertEqual('2', env[POLL_ENV])
        self.assertEqual('100.00', env['KALSHI_LIVE_TRADE_BUDGET'])
        self.assertEqual('0', env['KALSHI_MAX_LIVE_TRADES_PER_DAY'])
        with self.assertRaises(ValueError):
            no_live_bot.launch_environment(self.root, {RULES_ENV: json.dumps([{**self.source['entryRules'][0], 'side': 'YES'}])})

    def test_runner_uses_shared_live_lock_and_no_only_mode_without_sending_orders(self):
        seed_no_live_settings(self.root)
        env = no_live_bot.launch_environment(self.root, {'KALSHI_LIVE_TRADING': 'true'})
        with patch.dict(os.environ, env, clear=True), patch('bot.main') as run, patch('run_lock.RunLock') as lock:
            no_live_bot.main()
            lock.assert_called_once_with('btc15_live_bot')
            self.assertEqual(('NO',), run.call_args.kwargs['live_sides'])
            self.assertEqual('btc15_no_live', run.call_args.kwargs['live_bot_id'])
            self.assertFalse(run.call_args.kwargs['enable_early_up'])
        with patch.dict(os.environ, {'KALSHI_LIVE_TRADING': 'false'}), patch('bot.main') as run:
            with self.assertRaises(SystemExit): no_live_bot.main()
            run.assert_not_called()

    def test_execution_guard_blocks_yes_before_any_ledger_or_exchange_action(self):
        submit = Mock()
        with patch.object(live_execution, 'LIVE_TRADE_FILE', str(self.root / 'live.csv')):
            with self.assertRaisesRegex(ValueError, 'only purchase NO'):
                live_execution.place_live_trade('TEST', 'YES', 'UP', '.85', bot_id='btc15_no_live', create_order_fn=submit)
        submit.assert_not_called()
        self.assertFalse((self.root / 'live.csv').exists())

    def test_dashboard_launch_passes_the_frozen_profile_and_zero_cap_without_real_processes(self):
        copied = seed_no_live_settings(self.root)
        process = Mock(pid=10001)
        process.poll.return_value = None
        with patch.multiple(dashboard, ROOT=self.root, LOG_DIR=self.root / 'logs', BOT_PROCESSES={},
                BOT_TRADE_BUDGETS={}, BOT_DAILY_LIVE_LIMITS={}, BOT_ENTRY_PRICE_RANGES={}, BOT_ENTRY_RULES={}), \
                patch.object(dashboard, 'runtime_status', return_value={'processAlive': False}), \
                patch('dashboard.subprocess.Popen', return_value=process) as launch, \
                patch('dashboard.time.sleep'), redirect_stdout(io.StringIO()):
            response, status = dashboard.start_bot('btc15_no_live', expected_settings_fingerprint=preferences_fingerprint(copied))
            self.assertEqual(200, status, response)
            args = launch.call_args
            self.assertEqual(str(self.root / 'src/no_live_bot.py'), args.args[0][-1])
            env = args.kwargs['env']
            self.assertEqual(copied['entryRules'], json.loads(env[RULES_ENV]))
            self.assertEqual(copied['entryChecks'], json.loads(env[CHECKS_ENV]))
            self.assertEqual('100.00', env['KALSHI_LIVE_TRADE_BUDGET'])
            self.assertEqual('0', env['KALSHI_MAX_LIVE_TRADES_PER_DAY'])

    def test_dashboard_explains_when_an_external_live_bot_prevents_the_new_one_starting(self):
        seed_no_live_settings(self.root)
        with patch.multiple(dashboard, ROOT=self.root, LOG_DIR=self.root / 'logs', BOT_PROCESSES={}), \
                patch.object(dashboard, 'runtime_status', side_effect=lambda bot_id, **kwargs: {
                    'processAlive': bot_id == 'btc15_dual_live', 'heartbeatAgeSeconds': 1}), \
                patch('dashboard.subprocess.Popen') as launch:
            response, status = dashboard.start_bot('btc15_no_live')
        self.assertEqual(409, status)
        self.assertIn('Stop 15m YES/NO Live', response['message'])
        launch.assert_not_called()

    def test_no_order_logs_its_evidence_and_does_not_retry_a_market(self):
        path = self.root / 'live.csv'
        submit = Mock(return_value={'order': {'order_id': 'test-order', 'status': 'canceled', 'fill_count': 0, 'remaining_count': 11}})
        book = {'orderbook_fp': {'yes_dollars': [['.14', 3], ['.13', 4]], 'no_dollars': [['.84', 20]]}}
        evidence = decision_order_context(book, 'NO', '.87', '2026-12-18T20:00:00Z')
        self.assertEqual(7, evidence['visibleContractsAtLimit'])
        context = {'entry_order_context': json.dumps(evidence)}
        with patch.object(live_execution, 'LIVE_TRADE_FILE', str(path)), redirect_stdout(io.StringIO()):
            self.assertTrue(live_execution.place_live_trade('TEST', 'NO', 'DOWN', '.87', contracts=11, trade_budget='10', bot_id='btc15_no_live', entry_context=context, create_order_fn=submit))
            self.assertFalse(live_execution.place_live_trade('TEST', 'NO', 'DOWN', '.87', contracts=11, trade_budget='10', bot_id='btc15_dual_live', create_order_fn=submit))
        submit.assert_called_once()
        self.assertEqual('immediate_or_cancel', submit.call_args.kwargs['time_in_force'])
        with path.open() as file:
            reader = csv.DictReader(file); rows = list(reader)
            self.assertEqual(live_execution.FIELDNAMES, reader.fieldnames)
        row = attach_entry_directions(rows, path)[0]
        saved = json.loads(row['entry_order_context'])
        self.assertEqual(7, saved['visibleContractsAtLimit'])
        self.assertEqual('immediate_or_cancel', saved['timeInForce'])
        self.assertEqual('btc15_no_live', row['bot_id'])
        self.assertEqual('UNFILLED', row['fill_status'])

    def test_no_live_results_are_separate_from_existing_live_and_paper_history(self):
        rows = [dict(bot_id='btc15_dual_live', side='NO', ticker='OTHER', filled_count='1', actual_result='NO', profit_loss='682.11', fill_cost='.85')]
        self.assertEqual(0, dashboard.live_trade_stats(rows, bot_id='btc15_no_live')['total'])
        self.assertEqual('0.0000', dashboard.live_trade_stats(rows, bot_id='btc15_no_live')['profitLoss'])
        rows.append(dict(bot_id='btc15_no_live', side='NO', ticker='TEST', filled_count='1', actual_result='NO', profit_loss='.15', fill_cost='.85'))
        stats = dashboard.live_trade_stats(rows, bot_id='btc15_no_live')
        self.assertEqual(1, stats['total'])
        self.assertEqual('0.1500', stats['profitLoss'])

    def test_replay_finds_new_bot_orders_without_mixing_other_live_bots(self):
        directory = self.root / 'data'
        path = directory / 'live_trades.csv'
        rows = [dict(trade_id='new', bot_id='btc15_no_live', ticker='TEST', side='NO', timestamp='2026-12-18T20:00:00Z', filled_count='1'),
                dict(trade_id='other', bot_id='btc15_dual_live', ticker='TEST', side='NO', timestamp='2026-12-18T20:00:00Z', filled_count='1')]
        with path.open('w', newline='') as file:
            writer = csv.DictWriter(file, fieldnames=list(rows[0])); writer.writeheader(); writer.writerows(rows)
        result = locate_trade(self.root, 'btc15_no_live', 'new')
        self.assertTrue(result['filled'])
        self.assertEqual('Order attempt', result['anchorLabel'])
        with self.assertRaises(LookupError): locate_trade(self.root, 'btc15_no_live', 'other')


if __name__ == '__main__':
    unittest.main()
