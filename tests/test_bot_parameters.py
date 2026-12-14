import copy
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from decimal import Decimal
from pathlib import Path
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src'))

import dashboard
import strategy
from bot_parameters import (
    CHECKS_ENV, POLL_ENV, ENTRY_CHECK_DEFAULTS, bot_parameter_environment,
    entry_check_scope, validate_entry_checks, validate_scalp_settings,
)
from bot_rules import build_bot_rules
from bot_settings import configured_bot_preferences, default_bot_preferences, validate_bot_preferences


class ParameterValidationTests(unittest.TestCase):
    def test_defaults_match_existing_entry_checks_and_scalp_settings(self):
        for bot_id in dashboard.BOTS:
            values = default_bot_preferences(bot_id)
            self.assertEqual(values, validate_bot_preferences(bot_id, values))
            self.assertEqual(1 if bot_id == 'scalp_paper' else 5, values['pollSeconds'])
        self.assertEqual(ENTRY_CHECK_DEFAULTS, strategy.active_entry_checks())
        self.assertEqual('0.03', default_bot_preferences('scalp_paper')['scalpSettings']['stopLossDollars'])

    def test_invalid_parameter_values_are_rejected_without_silent_clamping(self):
        for key, value in [('maxSpreadCents', '-.01'), ('maxSpreadCents', '100.01'), ('maxSpreadCents', 'NaN'),
                           ('minSecondsRemaining', '900'), ('confirmationPolls', 0), ('confirmationPolls', 1.5),
                           ('confirmationPolls', True), ('maxAskChaseCents', '1.001'), ('maxReversalDollars', '0'), ('requireMomentum', 'false')]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate_entry_checks({**ENTRY_CHECK_DEFAULTS, key: value})
        for value in (0, 61, True, 'Infinity', '1.5'):
            with self.subTest(poll=value), self.assertRaises(ValueError):
                validate_bot_preferences('btc15_dual_live', {**default_bot_preferences('btc15_dual_live'), 'pollSeconds': value})
        config = default_bot_preferences('scalp_paper')['scalpSettings']
        for key, value in [('contracts', 0), ('contracts', 1.5), ('allowedSides', []), ('allowedSides', ['YES', 'YES']),
                           ('allowedSides', ['UP']), ('stopLossDollars', 0), ('trailingGivebackDollars', '-1'), ('cooldownSeconds', 3601)]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate_scalp_settings({**config, key: value})

    def test_legacy_scalp_environment_is_preserved_until_the_user_saves_controls(self):
        with tempfile.TemporaryDirectory() as directory, patch.multiple('scalp_bot', POLL_SECONDS=Decimal('2.00'),
                CONTRACTS=7, ALLOWED_SIDES=('NO',), COOLDOWN_SECONDS=Decimal('12.5')):
            loaded = configured_bot_preferences(Path(directory), 'scalp_paper')
        self.assertEqual(2, loaded['pollSeconds'])
        self.assertEqual(7, loaded['scalpSettings']['contracts'])
        self.assertEqual(['NO'], loaded['scalpSettings']['allowedSides'])
        self.assertEqual('12.50', loaded['scalpSettings']['cooldownSeconds'])

    def test_offline_scope_applies_saved_checks_and_restores_them_even_on_error(self):
        original = strategy.active_entry_checks()
        with self.assertRaisesRegex(RuntimeError, 'test complete'):
            with entry_check_scope({**original, 'confirmationPolls': 8, 'requireMomentum': False}):
                self.assertEqual(8, strategy.MIN_CONFIRMATION_POLLS)
                self.assertTrue(strategy.momentum_confirms('DOWN', [1, 2, 3, 4]))
                raise RuntimeError('test complete')
        self.assertEqual(original, strategy.active_entry_checks())


class ParameterRunnerTests(unittest.TestCase):
    def child(self, env, code):
        result = subprocess.run([sys.executable, '-c', code], cwd=ROOT, capture_output=True, text=True,
            env={**os.environ, 'PYTHONPATH': str(ROOT / 'src'), **env}, timeout=15)
        self.assertEqual(0, result.returncode, result.stderr)
        return json.loads(result.stdout)

    def test_changed_checks_reach_real_evaluator_in_an_isolated_process(self):
        code = """
import json, os
import strategy
args = dict(btc_price=940, target_price=1000, seconds_remaining=230, yes_ask='.18', no_ask='.84',
    spread='.02', confirmation_count=3, recent_prices=[946,944,942,940], enable_early_up=False)
args.update(json.loads(os.environ['TEST_ARGUMENTS']))
print(json.dumps({'signal': strategy.make_dual_live_decision(**args), 'checks': strategy.active_entry_checks()}, default=str))
"""
        cases = [({'maxSpreadCents': '1.00'}, {}, 'WAIT'),
                 ({'minSecondsRemaining': '250.00'}, {}, 'WAIT'),
                 ({'confirmationPolls': 5}, {}, 'WAIT'),
                 ({'maxAskChaseCents': '2.00'}, {'previous_entry_price': '.80'}, 'WAIT'),
                 ({'maxReversalDollars': '1.00'}, {'recent_prices': [946, 939, 944, 940]}, 'WAIT'),
                 ({'requireMomentum': False}, {'recent_prices': [934, 936, 938, 940]}, 'BUY NO')]
        for updates, arguments, expected in cases:
            checks = validate_entry_checks({**ENTRY_CHECK_DEFAULTS, **updates})
            with self.subTest(updates=updates):
                result = self.child({CHECKS_ENV: json.dumps(checks), 'TEST_ARGUMENTS': json.dumps(arguments)}, code)
                self.assertEqual(expected, result['signal']['decision'])
                self.assertEqual(checks, result['checks'])

    def test_configured_and_legacy_rule_paths_use_the_same_shared_checks(self):
        checks = {**ENTRY_CHECK_DEFAULTS, 'maxSpreadCents': '1.00'}
        result = self.child({CHECKS_ENV: json.dumps(checks)}, """
import json
from entry_rules import default_entry_rules
from strategy import make_dual_live_decision
args=dict(btc_price=940,target_price=1000,seconds_remaining=230,yes_ask='.18',no_ask='.84',spread='.02',confirmation_count=3,recent_prices=[946,944,942,940])
print(json.dumps([make_dual_live_decision(**args)['reason'],make_dual_live_decision(**args,entry_rules=default_entry_rules('btc15_dual_live'))['reason']]))
""")
        self.assertEqual(['spread wider than 1 cents'] * 2, result)

    def test_scalp_saved_controls_reach_existing_runner_constants(self):
        settings = default_bot_preferences('scalp_paper')
        settings['pollSeconds'] = 2
        settings['scalpSettings'].update(contracts=7, allowedSides=['NO'], cooldownSeconds='12.50',
            minSecondsRemaining='60.00', stopLossDollars='0.20', trailingActivationDollars='0.15', trailingGivebackDollars='0.05')
        result = self.child(bot_parameter_environment(settings), """
import json
import scalp_bot as bot
print(json.dumps({key: str(getattr(bot,key)) for key in ('POLL_SECONDS','CONTRACTS','COOLDOWN_SECONDS','MIN_SECONDS_REMAINING','STOP_LOSS','TRAILING_ACTIVATION','TRAILING_GIVEBACK')} | {'ALLOWED_SIDES': list(bot.ALLOWED_SIDES)}))
""")
        self.assertEqual('2', result['POLL_SECONDS'])
        self.assertEqual('7', result['CONTRACTS'])
        self.assertEqual(['NO'], result['ALLOWED_SIDES'])
        self.assertEqual('0.20', result['STOP_LOSS'])
        self.assertEqual('0.15', result['TRAILING_ACTIVATION'])
        self.assertEqual('0.05', result['TRAILING_GIVEBACK'])

    def test_poll_interval_reaches_the_fifteen_minute_runner(self):
        settings = default_bot_preferences('btc15_dual_live')
        settings['pollSeconds'] = 9
        result = self.child(bot_parameter_environment(settings), 'import bot, json; print(json.dumps(bot.POLL_SECONDS))')
        self.assertEqual(9, result)

    def test_details_follow_saved_check_limits_and_polling(self):
        settings = default_bot_preferences('btc15_dual_live')
        settings['pollSeconds'] = 9
        settings['entryChecks'].update(maxSpreadCents='1.25', confirmationPolls=4, minSecondsRemaining='45.00', requireMomentum=False)
        profile = build_bot_rules('btc15_dual_live', settings=settings)
        detail = {item['label']: item['detail'] for section in profile['sections'] for item in section['items']}
        self.assertIn('1.25¢', detail['Spread'])
        self.assertIn('4 consecutive polls', detail['Threshold confirmations'])
        self.assertIn('45 seconds', detail['Close cutoff'])
        self.assertIn('Disabled', detail['BTC momentum'])
        self.assertIn('9 seconds', detail['Poll interval'])

    def test_saves_are_isolated_and_launch_receives_only_selected_parameters(self):
        with tempfile.TemporaryDirectory() as directory, patch.multiple(dashboard, ROOT=Path(directory),
                LOG_DIR=Path(directory) / 'logs', BOT_PROCESSES={}, BOT_TRADE_BUDGETS={}, BOT_DAILY_LIVE_LIMITS={},
                BOT_ENTRY_PRICE_RANGES={}, BOT_ENTRY_RULES={}):
            settings = default_bot_preferences('btc15_dual_paper')
            settings['entryChecks']['confirmationPolls'] = 7
            settings['pollSeconds'] = 8
            original = copy.deepcopy(settings)
            with patch('dashboard.subprocess.Popen') as launch:
                self.assertEqual(200, dashboard.update_bot_settings('btc15_dual_paper', settings)[1])
                launch.assert_not_called()
                self.assertEqual(original, configured_bot_preferences(Path(directory), 'btc15_dual_paper'))
                self.assertEqual(3, configured_bot_preferences(Path(directory), 'btc15_dual_live')['entryChecks']['confirmationPolls'])
                launch.return_value = Mock(pid=123, poll=Mock(return_value=None))
                with patch('dashboard.time.sleep'), redirect_stdout(io.StringIO()):
                    self.assertEqual(200, dashboard.start_bot('btc15_dual_paper')[1])
                env = launch.call_args.kwargs['env']
                self.assertEqual('8', env[POLL_ENV])
                self.assertEqual(7, json.loads(env[CHECKS_ENV])['confirmationPolls'])


if __name__ == '__main__':
    unittest.main()
