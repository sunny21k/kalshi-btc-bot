import csv
import io
import json
import sys
import tempfile
import unittest
from collections import Counter
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src'))

import backtest_late_entry as backtest
from entry_rules import default_entry_rules


def sample(index, price, *, seconds=230, ticker='TEST', target=1000, stamp=None):
    at = datetime(2026, 11, 1, 5, tzinfo=timezone.utc) + timedelta(seconds=index * 5 if stamp is None else stamp)
    return dict(stamp=at.timestamp(), timestamp=at.isoformat(), ticker=ticker,
                btc_price=Decimal(str(price)), target_price=Decimal(str(target)) if target is not None else None,
                seconds_remaining=Decimal(seconds), yes_ask=Decimal('.82' if price > 1000 else '.18'),
                no_ask=Decimal('.20' if price > 1000 else '.84'), spread=Decimal('.02'))


def config():
    rules = default_entry_rules(backtest.BOT_ID)
    for rule in rules:
        rule['requireDirection'] = True
        if rule['id'] == 'late_4m_10':
            rule['priceRange'] = {'min': '.78', 'max': '.90'}
    return {'entryRules': rules, 'entryPriceRange': None, 'tradeBudget': '100'}


class SavedRuleReplayTests(unittest.TestCase):
    def variants(self):
        return backtest.rule_variants(config(), 'late_4m_10')

    def test_late_only_replays_skipped_markets_and_can_buy_the_other_side_later(self):
        tape = [sample(index, value, seconds=310 - index * 5) for index, value in enumerate([940, 938, 936, 934, 932])]
        tape += [sample(index + 5, value, seconds=235 - index * 5) for index, value in enumerate([1060, 1062, 1064, 1066])]
        entries = backtest.replay_entries(tape, self.variants())
        self.assertEqual(2, len(entries))
        before, after = entries
        self.assertEqual(('current', 'NO', 'strong_5m_50'), (before['variant'], before['side'], before['rule_id']))
        self.assertEqual(('late_only', 'YES', 'late_4m_10'), (after['variant'], after['side'], after['rule_id']))
        self.assertLess(before['timestamp'], after['timestamp'])
        priced = backtest.price_entries(entries, {'TEST': 'YES'}, '100', tape[0]['stamp'])
        self.assertLess(Decimal(priced[0]['net_profit_loss']), 0)
        self.assertGreater(Decimal(priced[3]['net_profit_loss']), 0)

    def test_only_late_rule_enablement_changes_and_global_price_override_is_preserved(self):
        settings = config()
        settings['entryPriceRange'] = {'min': '.81', 'max': '.86'}
        original = json.dumps(settings, sort_keys=True)
        variants = backtest.rule_variants(settings, 'late_4m_10')
        self.assertEqual(original, json.dumps(settings, sort_keys=True))
        current, late = variants['current'], variants['late_only']
        self.assertFalse(late[0]['enabled'])
        self.assertEqual(current[1], late[1])
        self.assertEqual({'min': '0.8100', 'max': '0.8600'}, current[1]['priceRange'])
        with self.assertRaises(ValueError):
            backtest.rule_variants(settings, 'missing')

    def test_confirmation_uses_each_rules_distance_not_the_ten_dollar_counter(self):
        tape = [sample(index, value, seconds=290) for index, value in enumerate([990, 980, 940, 938, 936, 934])]
        entries = backtest.replay_entries(tape, self.variants())
        self.assertEqual(1, len(entries))
        self.assertEqual(tape[4]['timestamp'], entries[0]['timestamp'])

    def test_one_entry_per_market_and_repeated_rows_cannot_manufacture_confirmation(self):
        tape = [sample(index, value, stamp=stamp) for index, (stamp, value) in enumerate(
            [(0, 980), (.1, 979), (.2, 978), (5, 978), (10, 976), (15, 974), (20, 1060), (25, 1062), (30, 1064), (35, 1066)])]
        quality = Counter()
        entries = backtest.replay_entries(tape, self.variants(), quality=quality)
        self.assertEqual(2, len(entries))
        self.assertEqual(2, quality['subinterval_rows_skipped'])
        self.assertTrue(all(entry['side'] == 'NO' for entry in entries))
        self.assertTrue(all(entry['timestamp'] == tape[5]['timestamp'] for entry in entries))

    def test_gap_requires_new_prices_and_confirmations(self):
        tape = [sample(index, value, seconds=290, stamp=stamp) for index, (stamp, value) in enumerate(
            [(0, 940), (5, 938), (100, 936), (105, 934), (110, 932), (115, 930)])]
        quality = Counter()
        entries = backtest.replay_entries(tape, self.variants(), quality=quality)
        self.assertEqual(1, quality['gap_resets'])
        self.assertEqual(tape[-1]['timestamp'], entries[0]['timestamp'])
        self.assertEqual(['936', '934', '932', '930'], json.loads(entries[0]['recent_prices']))

    def test_missing_target_does_not_supply_confirmations_or_an_entry(self):
        tape = [sample(index, value, seconds=290, target=None if index == 2 else 1000)
                for index, value in enumerate([940, 938, 936, 934, 932])]
        self.assertEqual([], backtest.replay_entries(tape, self.variants()))

    def test_late_rule_keeps_direction_price_spread_and_time_checks(self):
        tape = [sample(index, value) for index, value in enumerate([980, 970, 974, 972])]
        self.assertEqual([], backtest.replay_entries(tape, self.variants()))
        good = [sample(index, value) for index, value in enumerate([980, 978, 976, 974])]
        for field, value in [('no_ask', Decimal('.91')), ('spread', Decimal('.04')), ('seconds_remaining', Decimal(30))]:
            self.assertEqual([], backtest.replay_entries([{**row, field: value} for row in good], self.variants()))

    def test_future_prices_and_settlement_do_not_choose_entries(self):
        tape = [sample(index, value) for index, value in enumerate([980, 978, 976, 974])]
        entries = backtest.replay_entries(tape, self.variants())
        self.assertEqual(entries, backtest.replay_entries(tape + [sample(4, 1200), sample(5, 1300)], self.variants()))
        won = backtest.price_entries(entries, {'TEST': 'NO'}, '100', tape[0]['stamp'])
        lost = backtest.price_entries(entries, {'TEST': 'YES'}, '100', tape[0]['stamp'])
        for left, right in zip(won, lost):
            for key in ('timestamp', 'side', 'quoted_ask', 'contracts', 'estimated_fee'):
                self.assertEqual(left[key], right[key])


class CostAndReportingTests(unittest.TestCase):
    def test_general_fee_and_slippage_resize_whole_contracts_within_budget(self):
        self.assertEqual(Decimal('.8925'), backtest.estimated_fee(Decimal('.85'), 100))
        self.assertEqual(Decimal('.9818'), backtest.estimated_fee(Decimal('.85'), 110))
        entries = backtest.replay_entries([sample(index, value) for index, value in enumerate([980, 978, 976, 974])],
                                          backtest.rule_variants(config(), 'late_4m_10'))
        rows = backtest.price_entries(entries, {'TEST': 'NO'}, '100', float('inf'))
        self.assertEqual([119, 117, 116], [row['contracts'] for row in rows[:3]])
        for row in rows:
            cost, fee = Decimal(row['entry_cost']), Decimal(row['estimated_fee'])
            self.assertLessEqual(cost, 100)
            self.assertEqual(Decimal(row['contracts']) - cost - fee, Decimal(row['net_profit_loss']))
        self.assertLess(Decimal(rows[2]['net_profit_loss']), Decimal(rows[0]['net_profit_loss']))

    def test_unknown_outcomes_stay_pending_and_split_is_chronological(self):
        tape = [sample(index, value) for index, value in enumerate([980, 978, 976, 974])]
        entries = backtest.replay_entries(tape, backtest.rule_variants(config(), 'late_4m_10'))
        rows = backtest.price_entries(entries, {}, '100', instant := tape[-1]['stamp'])
        self.assertTrue(all(row['period'] == 'later' and row['net_profit_loss'] == '' for row in rows))
        stats = backtest.compare(rows)['later']['late_only']['fees_only']
        self.assertEqual((1, 0, 1), (stats['entries'], stats['settled'], stats['pending']))
        self.assertIsNone(stats['win_rate_pct'])
        earlier = backtest.price_entries(entries, {'TEST': 'NO'}, '100', instant + 1)
        self.assertTrue(all(row['period'] == 'earlier' for row in earlier))

    def test_cli_uses_saved_rules_offline_and_preserves_source_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            data = root / 'data'
            data.mkdir()
            settings = data / 'bot_settings.json'
            settings.write_text(json.dumps({backtest.BOT_ID: config()}))
            def write(path, records):
                with path.open('w', newline='') as file:
                    writer = csv.DictWriter(file, fieldnames=list(records[0]))
                    writer.writeheader()
                    writer.writerows(records)
            tape = [sample(index, value) for index, value in enumerate([980, 978, 976, 974])]
            write(data / 'market_data.csv', [dict(timestamp=row['timestamp'], ticker=row['ticker'], btc_price=str(row['btc_price']),
                  seconds_remaining=str(row['seconds_remaining']), yes_bid='.16', yes_ask='.18', spread='.02') for row in tape])
            write(data / 'shadow_signals.csv', [dict(timestamp=(datetime.fromisoformat(row['timestamp']) - timedelta(milliseconds=1)).isoformat(),
                  ticker=row['ticker'], seconds_remaining=str(row['seconds_remaining']), price_difference=str(row['btc_price'] - 1000)) for row in tape])
            write(data / 'prediction_results.csv', [dict(ticker='TEST', actual_result='NO', profit_loss='999999')])
            originals = {path: path.read_bytes() for path in data.iterdir()}
            with patch.object(sys, 'argv', ['backtest', '--root', str(root)]), redirect_stdout(io.StringIO()), \
                    patch('requests.sessions.Session.request', side_effect=AssertionError('Offline test made a network request')):
                backtest.main()
            for path, content in originals.items():
                self.assertEqual(content, path.read_bytes())
            output = data / 'backtests' / 'late_only'
            report = json.loads((output / 'summary.json').read_text())
            self.assertFalse(any(source['source_changed_during_run'] for source in report['inputs']))
            self.assertEqual(1, report['comparison']['all']['late_only']['fees_only']['settled'])
            self.assertEqual({'min': '0.7800', 'max': '0.9000'}, report['variants']['current'][1]['priceRange'])
            with (output / 'trades.csv').open(newline='') as file:
                rows = list(csv.DictReader(file))
            self.assertEqual(6, len(rows))
            self.assertTrue((output / 'report.md').exists())


if __name__ == '__main__':
    unittest.main()
