import csv
import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from decimal import Decimal
from pathlib import Path
from unittest.mock import DEFAULT, Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'src'))

import bot
import bot_rules
import dashboard
import paper_execution as execution
import performance
from bot_settings import configured_bot_preferences, default_bot_preferences, validate_bot_preferences
from performance_analytics import build_performance


def book(side='NO', bid='.72'):
    return {'orderbook_fp': {f'{side.lower()}_dollars': [[bid, '1000']]}}


class PaperStopTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.path = Path(self.directory.name) / 'dual.csv'

    def record(self, ticker='TEST', side='NO', stop='13', contracts=100):
        return execution.record_paper_trade(ticker, side, 'UP' if side == 'YES' else 'DOWN', '.85', '.85', '0',
            contracts=contracts, trade_file=self.path, stop_loss_cents=stop)

    def stop(self, orderbook=None, *, cents='13', ticker='TEST'):
        return execution.check_paper_stop_losses(ticker, book() if orderbook is None else orderbook,
            stop_loss_cents=cents, trade_file=self.path)

    def rows(self):
        return execution.read_trade_rows(self.path)

    def test_both_sides_exit_at_exact_thirteen_cent_bid_drop(self):
        for side in ('YES', 'NO'):
            with self.subTest(side=side):
                ticker = 'TEST-' + side
                self.record(ticker, side)
                self.assertEqual([], self.stop(book(side, '.7201'), ticker=ticker))
                closed = self.stop(book(side, '.72'), ticker=ticker)
                self.assertEqual(1, len(closed))
                self.assertEqual('-13.0000', closed[0]['profit_loss'])
                self.assertEqual('0.7200', closed[0]['exit_price'])
                self.assertEqual('CLOSED', closed[0]['status'])
                self.assertTrue(closed[0]['closed_at'].endswith('+00:00'))
                self.assertEqual('', closed[0]['actual_result'])

    def test_gap_uses_actual_observed_bid_and_full_contract_quantity(self):
        self.record(contracts=117)
        closed = self.stop(book(bid='.60'))[0]
        self.assertEqual('-29.2500', closed['profit_loss'])
        self.assertEqual('0.6000', closed['exit_price'])
        self.assertEqual([], self.stop(book(bid='.50')))
        self.assertEqual('-29.2500', self.rows()[0]['profit_loss'])

    def test_missing_invalid_or_empty_bid_does_not_fabricate_a_sale(self):
        self.record()
        for orderbook in ({}, book('YES', '.1'), book(bid='NaN'), book(bid='1.1'),
                          {'orderbook_fp': {'no_dollars': [['.1', 0]]}},
                          {'no_bid_dollars': '.1', 'no_ask_dollars': '.2'}):
            with self.subTest(orderbook=orderbook):
                self.assertEqual([], self.stop(orderbook))
        self.assertEqual('OPEN', self.rows()[0]['status'])

    def test_legacy_cent_quotes_use_the_bought_side_and_highest_positive_bid(self):
        self.record()
        orderbook = {'orderbook': {'no': [[70, 2], [72, 20], [90, 0]], 'yes': [[95, 100]]}}
        closed = self.stop(orderbook)
        self.assertEqual('0.7200', closed[0]['exit_price'])

    def test_saved_amount_can_change_on_restart_and_zero_disables(self):
        self.record()
        self.assertEqual([], self.stop(book(bid='.75')))
        self.assertEqual([], self.stop(book(bid='.10'), cents='0'))
        self.assertEqual('10.00', self.stop(book(bid='.75'), cents='10')[0]['stop_loss_cents'])
        self.assertFalse(self.record(side='YES'))
        self.assertTrue(self.record(ticker='NEXT'))

    def test_other_tickers_and_settled_rows_are_not_closed(self):
        self.record()
        self.assertEqual([], self.stop(ticker='OTHER'))
        execution.update_paper_trade_results(lambda _: 'NO', trade_file=self.path)
        self.assertEqual([], self.stop(book(bid='.01')))
        self.assertEqual('SETTLED', self.rows()[0]['status'])
        self.assertEqual('15.0000', self.rows()[0]['profit_loss'])

    def test_settlement_cannot_overwrite_early_sale_even_if_lookup_started_first(self):
        self.record()
        def result(_):
            self.stop()
            return 'NO'
        self.assertEqual(1, execution.update_paper_trade_results(result, trade_file=self.path))
        row = self.rows()[0]
        self.assertEqual('NO', row['actual_result'])
        self.assertEqual('False', row['correct'])
        self.assertEqual('CLOSED', row['status'])
        self.assertEqual('-13.0000', row['profit_loss'])
        before = self.path.read_bytes()
        self.assertEqual(0, execution.update_paper_trade_results(lambda _: 'NO', trade_file=self.path))
        self.assertEqual(before, self.path.read_bytes())

    def test_legacy_migration_preserves_trade_values_and_other_ledgers_keep_their_schema(self):
        execution.record_paper_trade('TEST', 'NO', 'DOWN', '.85', '.85', '0', trade_file=self.path)
        original = self.rows()[0]
        execution.initialize_trade_file(self.path, with_exits=True)
        migrated = self.rows()[0]
        for field in execution.FIELDNAMES:
            self.assertEqual(original[field], migrated[field])
        self.assertEqual('OPEN', migrated['status'])
        self.stop()
        execution.write_trade_rows(self.rows(), self.path)
        self.assertEqual('CLOSED', self.rows()[0]['status'])
        other = self.path.with_name('other.csv')
        execution.initialize_trade_file(other)
        with other.open(newline='') as file:
            self.assertEqual(execution.FIELDNAMES, next(csv.reader(file)))

    def test_dashboard_calendar_and_cli_include_sale_before_market_settlement(self):
        self.record()
        self.stop()
        stats = dashboard.trade_stats(self.rows(), cost_field='cost')
        self.assertEqual((1, 0, 0, 1), (stats['settled'], stats['unsettled'], stats['wins'], stats['earlyClosed']))
        self.assertEqual('-13.0000', stats['profitLoss'])
        self.assertEqual(0, stats['no']['winRate'])
        calendar = build_performance(self.rows())
        self.assertEqual(0, calendar['pending'])
        self.assertEqual('-13.0000', calendar['days'][0]['profitLoss'])
        with patch.object(performance, 'DUAL_TRADE_FILE', self.path), redirect_stdout(output := io.StringIO()):
            performance.print_dual_paper_trade_performance()
        self.assertIn('Total Profit/Loss: $-13.0000', output.getvalue())

    def test_runner_manages_stop_before_btc_fetch_and_never_calls_live_execution(self):
        self.record()
        with patch.multiple(bot, BotTelemetry=DEFAULT, get_current_market=DEFAULT, get_orderbook=DEFAULT,
                get_seconds_remaining=DEFAULT, get_btc_price=DEFAULT, place_live_trade=DEFAULT) as mocks, redirect_stdout(io.StringIO()):
            mocks['get_current_market'].return_value = {'ticker': 'TEST'}
            mocks['get_orderbook'].return_value = book()
            mocks['get_seconds_remaining'].return_value = 10
            mocks['get_btc_price'].side_effect = KeyboardInterrupt
            bot.main(live_enabled=False, paper_trade_file=self.path, paper_sides=('YES', 'NO'), paper_stop_loss_cents='13')
            mocks['place_live_trade'].assert_not_called()
        self.assertEqual('CLOSED', self.rows()[0]['status'])

    def test_runner_blocks_same_market_after_stop_and_enters_next_market(self):
        self.record()
        signal = dict(decision='BUY NO', side='NO', prediction='DOWN', entry_price=Decimal('.85'),
                      price_difference=Decimal('-50'), strategy_name='test', reason='passed')
        with patch.multiple(bot, BotTelemetry=DEFAULT, get_current_market=DEFAULT, get_orderbook=DEFAULT,
                get_seconds_remaining=DEFAULT, get_btc_price=DEFAULT, place_live_trade=DEFAULT,
                log_market_data=DEFAULT, log_shadow_signal=DEFAULT) as mocks, \
                patch('bot.time.sleep', side_effect=[None, KeyboardInterrupt]), redirect_stdout(io.StringIO()):
            mocks['get_current_market'].side_effect = [{'ticker': 'TEST', 'floor_strike': 1000}, {'ticker': 'NEXT', 'floor_strike': 1000}]
            mocks['get_orderbook'].return_value = {'orderbook_fp': {'yes_dollars': [['.26', 1000]], 'no_dollars': [['.72', 1000]]}}
            mocks['get_seconds_remaining'].return_value = 200
            mocks['get_btc_price'].return_value = 950
            bot.main(live_enabled=False, paper_trade_file=self.path, paper_sides=('YES', 'NO'),
                     paper_stop_loss_cents='13', decision_fn=Mock(return_value=signal))
            mocks['place_live_trade'].assert_not_called()
        rows = self.rows()
        self.assertEqual(['TEST', 'NEXT'], [row['ticker'] for row in rows])
        self.assertEqual(['CLOSED', 'OPEN'], [row['status'] for row in rows])
        self.assertEqual('13.00', rows[1]['stop_loss_cents'])


class PaperStopSettingsTests(unittest.TestCase):
    def test_only_yes_no_paper_has_stop_setting_and_invalid_values_are_rejected(self):
        preferences = default_bot_preferences('btc15_dual_paper')
        self.assertEqual('13.00', preferences['paperStopLossCents'])
        for value in ('0', '10', '12.25', '100'):
            validated = validate_bot_preferences('btc15_dual_paper', {**preferences, 'paperStopLossCents': value})
            self.assertEqual(f'{Decimal(value):.2f}', validated['paperStopLossCents'])
        for value in ('-1', '100.01', 'NaN', 'Infinity', '1.001', '', None, True):
            with self.subTest(value=value), self.assertRaises(ValueError):
                validate_bot_preferences('btc15_dual_paper', {**preferences, 'paperStopLossCents': value})
        self.assertNotIn('paperStopLossCents', default_bot_preferences('btc15_dual_live'))
        with self.assertRaises(ValueError):
            bot.main(live_enabled=True, paper_stop_loss_cents='13')

    def test_settings_persist_and_reach_child_environment_without_real_launch(self):
        with tempfile.TemporaryDirectory() as directory, patch.multiple(dashboard,
                ROOT=Path(directory), LOG_DIR=Path(directory) / 'logs', BOT_PROCESSES={}, BOT_TRADE_BUDGETS={},
                BOT_DAILY_LIVE_LIMITS={}, BOT_ENTRY_PRICE_RANGES={}, BOT_ENTRY_RULES={}):
            preferences = {**default_bot_preferences('btc15_dual_paper'), 'paperStopLossCents': '9.50'}
            with patch('dashboard.subprocess.Popen') as launch:
                self.assertEqual(200, dashboard.update_bot_settings('btc15_dual_paper', preferences)[1])
                launch.assert_not_called()
                self.assertEqual(preferences, configured_bot_preferences(Path(directory), 'btc15_dual_paper'))
                launch.return_value = Mock(pid=123, poll=Mock(return_value=None))
                with patch('dashboard.time.sleep'), redirect_stdout(io.StringIO()):
                    self.assertEqual(200, dashboard.start_bot('btc15_dual_paper')[1])
                self.assertEqual('9.50', launch.call_args.kwargs['env'][execution.PAPER_STOP_LOSS_ENV])
            profile = bot_rules.build_bot_rules('btc15_dual_paper', settings=preferences)
            details = ' '.join(item['detail'] for section in profile['sections'] for item in section['items'])
            self.assertIn('9.5¢', details)
            self.assertIn('after a restart', details)


if __name__ == '__main__':
    unittest.main()
