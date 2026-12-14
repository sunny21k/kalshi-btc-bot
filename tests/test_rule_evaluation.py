import itertools
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src'))

from bot_telemetry import BotTelemetry
from entry_rules import default_entry_rules, evaluate_entry_rules


class RuleEvaluationTests(unittest.TestCase):
    def arguments(self, **updates):
        return {**dict(entry_rules=default_entry_rules('btc15_dual_live'), btc_price=940,
            target_price=1000, seconds_remaining=230, yes_ask='.18', no_ask='.84',
            spread='.02', recent_prices=[946, 944, 942, 940], confirmation_count=3), **updates}

    def evaluate(self, **updates):
        observation = {}
        result = evaluate_entry_rules(**self.arguments(**updates), rule_evaluation=observation)
        return result, observation

    def test_observation_never_changes_the_decision_or_returned_signal(self):
        for seconds, count, ask, spread in itertools.product((None, 30, 31, 240, 300, 301), (0, 3), (None, '.79', '.84', '.98'), (None, '.02', '.04')):
            args = self.arguments(seconds_remaining=seconds, confirmation_count=count, no_ask=ask, spread=spread)
            observation = {}
            with self.subTest(seconds=seconds, count=count, ask=ask, spread=spread):
                self.assertEqual(evaluate_entry_rules(**args), evaluate_entry_rules(**args, rule_evaluation=observation))
                self.assertNotIn('ruleEvaluation', evaluate_entry_rules(**args))

    def test_both_sides_report_exact_checks_used_by_the_selected_rule(self):
        for price, prices, side in ((940, [946, 944, 942, 940], 'NO'), (1060, [1054, 1056, 1058, 1060], 'YES')):
            result, observation = self.evaluate(btc_price=price, recent_prices=prices, yes_ask='.84')
            self.assertEqual(f'BUY {side}', result['decision'])
            self.assertEqual('strong_5m_50', observation['selectedRuleId'])
            selected = next(row for row in observation['rows'] if row['selected'])
            self.assertTrue(all(check['state'] in ('pass', 'skip') for check in selected['checks']))
            self.assertEqual('BUY ' + side, observation['decision'])

    def test_priority_does_not_make_lower_rules_look_like_trade_signals(self):
        rules = default_entry_rules('btc15_dual_live')
        rules[1]['priceRange'] = {'min': '.75', 'max': '.95'}
        result, observation = self.evaluate(entry_rules=rules, no_ask='.94')
        self.assertEqual('WAIT', result['decision'])
        selected, lower = observation['rows']
        self.assertTrue(selected['selected'])
        self.assertEqual('fail', next(check['state'] for check in selected['checks'] if check['key'] == 'price'))
        self.assertTrue(lower['matched'])
        self.assertFalse(lower['selected'])
        self.assertEqual({'time', 'side', 'distance'}, {check['key'] for check in lower['checks']})

    def test_unreached_checks_are_not_reported_as_passed(self):
        result, observation = self.evaluate(confirmation_count=2)
        self.assertEqual('WAIT', result['decision'])
        checks = observation['rows'][0]['checks']
        self.assertEqual('fail', checks[-1]['state'])
        self.assertEqual('confirmations', checks[-1]['key'])
        self.assertNotIn('price', {check['key'] for check in checks})
        _, observation = self.evaluate(target_price=None)
        self.assertEqual('fail', observation['checks'][-1]['state'])
        self.assertTrue(all(not row['checks'] for row in observation['rows']))

    def test_time_distance_direction_and_disabled_rules_remain_distinct(self):
        _, observation = self.evaluate(seconds_remaining=400)
        self.assertTrue(all(next(check['state'] for check in row['checks'] if check['key'] == 'time') == 'fail' for row in observation['rows']))
        rules = default_entry_rules('btc15_dual_live')
        rules[0]['enabled'] = False
        rules[1]['requireDirection'] = True
        result, observation = self.evaluate(entry_rules=rules, recent_prices=[946, 942, 944, 940])
        self.assertEqual('WAIT', result['decision'])
        self.assertEqual([], observation['rows'][0]['checks'])
        self.assertEqual('fail', next(check['state'] for check in observation['rows'][1]['checks'] if check['key'] == 'direction'))

    def test_absent_optional_spread_is_not_a_verified_pass(self):
        result, observation = self.evaluate(spread=None)
        self.assertEqual('BUY NO', result['decision'])
        self.assertEqual('unknown', next(check['state'] for check in observation['checks'] if check['key'] == 'spread'))

    def test_global_price_override_is_reported_as_the_effective_band(self):
        args = self.arguments(no_ask='.94', entry_price_range={'min': '.90', 'max': '.95'})
        observation = {}
        result = evaluate_entry_rules(**args, rule_evaluation=observation)
        self.assertEqual(evaluate_entry_rules(**args), result)
        self.assertEqual('BUY NO', result['decision'])
        self.assertTrue(all(rule['priceRange'] == {'min': '0.9000', 'max': '0.9500'} for rule in observation['rules']))

    def test_telemetry_preserves_sample_time_for_execution_updates_and_clears_on_market_change(self):
        with tempfile.TemporaryDirectory() as directory, patch('bot_telemetry.STATUS_DIR', Path(directory)):
            reporter = BotTelemetry('btc15_dual_live')
            reporter.market(ticker='T')
            result, observation = self.evaluate()
            reporter.decide(result['decision'], result['reason'], rule_evaluation=observation)
            first = dict(reporter.data['ruleEvaluation'])
            reporter.decide('SUBMITTED', 'Order recorded')
            self.assertEqual(first, reporter.data['ruleEvaluation'])
            self.assertEqual('T', first['ticker'])
            self.assertTrue(first['at'])
            reporter.market(ticker='NEXT')
            self.assertIsNone(reporter.data['ruleEvaluation'])


if __name__ == '__main__':
    unittest.main()
