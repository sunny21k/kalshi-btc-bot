import csv
import json
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src'))
import dashboard
import live_room
from live_room import LiveRoomService, orderbook_depth, recent_recording, room_trades

NOW = datetime(2026, 12, 13, 20, 52, tzinfo=timezone.utc).timestamp()
TICKER = 'KXBTC15M-26DEC131600-00'
BOOK = {'orderbook_fp': {'yes_dollars': [['.82', '10'], ['.83', '5']], 'no_dollars': [['.15', '20'], ['.16', '6']]}}


class LiveRoomTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.now = NOW
        self.market = dict(ticker=TICKER, floor_strike='82000', close_time='2026-12-13T21:00:00Z', open_time='2026-12-13T20:45:00Z')
        self.btc, self.market_fn, self.book = Mock(return_value=82060), Mock(side_effect=lambda: self.market), Mock(return_value=BOOK)
        self.service = LiveRoomService(self.root, btc_fn=self.btc, market_fn=self.market_fn, book_fn=self.book, clock=lambda: self.now)

    def csv(self, name, rows):
        path = self.root / 'data' / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('w', newline='') as file:
            fields = list(dict.fromkeys(key for row in rows for key in row))
            writer = csv.DictWriter(file, fieldnames=fields)
            writer.writeheader(); writer.writerows(rows)
        return path

    def record(self, bot, rows):
        path = self.root / 'data' / 'replay' / bot / '2026-12-13.jsonl'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(''.join(json.dumps(dict(bot_id=bot, ticker=TICKER, timestamp='2026-12-13T20:51:00Z', **row)) + '\n' for row in rows))
        return path

    def test_fixed_point_book_preserves_dollar_units_and_derives_opposing_asks(self):
        depth = orderbook_depth(BOOK)
        self.assertEqual((.83, .84, .16, .17, .01), tuple(depth[key] for key in ('yesBid', 'yesAsk', 'noBid', 'noAsk', 'spread')))
        self.assertEqual([{'price': .84, 'quantity': 6}, {'price': .85, 'quantity': 20}], depth['yesAsks'])

    def test_legacy_one_cent_is_not_misread_as_one_dollar(self):
        depth = orderbook_depth({'orderbook': {'yes': [[1, 10]], 'no': [[97, 20]]}})
        self.assertEqual(.01, depth['yesBid'])
        self.assertEqual(.03, depth['yesAsk'])
        self.assertEqual(.99, depth['noAsk'])

    def test_invalid_sizes_prices_and_crossed_books_are_not_tradeable_quotes(self):
        depth = orderbook_depth({'orderbook_fp': {'yes_dollars': [['NaN', 2], ['.5', 0], ['.55', 1], ['.55', 2], ['2', 10]], 'no_dollars': []}})
        self.assertEqual([{'price': .55, 'quantity': 3}], depth['yesBids'])
        self.assertIsNone(depth['yesAsk'])
        crossed = orderbook_depth({'orderbook_fp': {'yes_dollars': [['.8', 1]], 'no_dollars': [['.4', 1]]}})
        self.assertTrue(crossed['crossed'])
        self.assertIsNone(crossed['yesBid'])
        self.assertEqual([], crossed['noAsks'])

    def test_room_reads_market_data_with_all_bots_stopped_and_cannot_place_orders(self):
        with patch('live_execution.place_live_trade') as orders, patch.object(dashboard, 'start_bot') as start:
            self.service.poll_once()
            result = self.service.response(start=False)
            self.assertEqual('live', result['state'])
            self.assertEqual(82060, result['btc']['price'])
            self.assertEqual(TICKER, result['market']['ticker'])
            self.assertEqual(1, len(result['points']))
            self.assertEqual(7, len(result['bots']))
            self.assertTrue(all(not bot['runtime']['processAlive'] for bot in result['bots']))
            orders.assert_not_called(); start.assert_not_called()
        self.book.assert_called_once_with(TICKER)

    def test_feed_failure_keeps_original_receipt_time_and_does_not_make_a_new_btc_candle(self):
        self.service.poll_once()
        received = self.service.response(start=False)['btc']['at']
        self.now += 20
        self.btc.side_effect = TimeoutError('BTC timeout')
        self.service.poll_once()
        result = self.service.response(start=False)
        self.assertEqual(received, result['btc']['at'])
        self.assertEqual('stale', result['state'])
        self.assertIsNone(result['points'][-1]['btcPrice'])
        self.assertEqual(1, sum(point['btcPrice'] is not None for point in result['points']))
        self.assertIn('BTC timeout', result['errors']['btc'])

    def test_book_failure_keeps_old_book_labeled_and_does_not_copy_old_quotes(self):
        self.service.poll_once()
        received = self.service.response(start=False)['book']['at']
        self.now += 20
        self.book.side_effect = TimeoutError('book timeout')
        self.service.poll_once()
        result = self.service.response(start=False)
        self.assertEqual(received, result['book']['at'])
        self.assertIsNone(result['points'][-1]['yesAsk'])
        self.assertEqual('stale', result['state'])

    def test_market_rollover_excludes_prior_points_and_trades(self):
        self.service.poll_once()
        self.now += 600
        self.market = dict(ticker='NEXT', floor_strike='82100', close_time='2026-12-13T21:15:00Z')
        self.service.poll_once()
        result = self.service.response(start=False)
        self.assertEqual('NEXT', result['market']['ticker'])
        self.assertEqual(82100, result['market']['targetPrice'])
        self.assertTrue(all(point['ticker'] == 'NEXT' for point in result['points']))
        self.assertEqual(2, self.market_fn.call_count)

    def test_no_open_market_is_a_waiting_state_and_missing_target_is_not_invented(self):
        self.market = None
        self.service.poll_once()
        result = self.service.response(start=False)
        self.assertEqual('waiting', result['state'])
        self.assertIsNone(result['market'])
        self.assertEqual([], result['points'])
        self.book.assert_not_called()

    def test_recording_seed_uses_one_labeled_source_and_excludes_future_error_and_other_market_data(self):
        self.record('btc15_paper', [{'btc_price': 81990}])
        self.record('btc15_dual_paper', [{'btc_price': 82010, 'btc_observed_at': '2026-12-13T20:50:00Z'},
            {'btc_price': 82020, 'btc_observed_at': '2026-12-13T20:51:00Z'}, {'btc_price': 90000, 'btc_observed_at': '2026-12-13T20:59:00Z'},
            {'btc_price': 1, 'decision': 'ERROR'}])
        market = live_room.market_info(self.market)
        points, source = recent_recording(self.root, market, self.now)
        self.assertEqual('btc15_dual_paper', source)
        self.assertEqual([82010, 82020], [point['btcPrice'] for point in points])
        self.assertTrue(all(point['yesAsk'] is None for point in points))

    def test_current_trade_ledger_filters_bot_market_and_fill_status_without_changing_source(self):
        common = dict(timestamp='2026-12-13T20:51:00Z', ticker=TICKER, side='NO', submitted_count='10', error='')
        path = self.csv('live_trades.csv', [{**common, 'trade_id': 'live-partial', 'bot_id': 'btc15_dual_live', 'filled_count': '3'},
            {**common, 'trade_id': 'live-none', 'bot_id': 'btc15_live', 'filled_count': '0'},
            {**common, 'trade_id': 'live-other', 'bot_id': 'btc15_dual_live', 'filled_count': '10', 'ticker': 'OTHER'}])
        original = path.read_bytes()
        rows = room_trades(self.root, TICKER)
        self.assertEqual({'live-partial': 'PARTIAL', 'live-none': 'UNFILLED'}, {item['row']['trade_id']: item['row']['fill_status'] for item in rows})
        self.assertEqual(original, path.read_bytes())
        self.assertEqual('btc15_dual_live', next(item for item in rows if item['row']['trade_id'] == 'live-partial')['botId'])

    def test_monitor_stops_after_lease_expires_without_stopping_bots(self):
        self.service.last_seen = self.now
        with patch.object(self.service, 'poll_once') as poll, patch('live_room.time.sleep', side_effect=lambda delay: setattr(self, 'now', self.now + 30)), patch.object(dashboard, 'stop_bot') as stop:
            self.service._run()
            poll.assert_called_once()
            stop.assert_not_called()
            self.assertIsNone(self.service.worker)

    def test_get_endpoint_only_opens_the_market_monitor(self):
        handler = SimpleNamespace(path='/api/live-room')
        service = SimpleNamespace(response=Mock(return_value={'state': 'connecting'}))
        with patch.object(dashboard, 'ROOT', self.root), patch.object(dashboard, 'LIVE_ROOM_SERVICES', {str(self.root): service}), patch.object(dashboard, 'json_response') as response, patch.object(dashboard, 'start_bot') as start, patch.object(dashboard, 'refresh_results') as refresh:
            dashboard.DashboardHandler.do_GET(handler)
            self.assertEqual({'state': 'connecting'}, response.call_args.args[1])
            start.assert_not_called(); refresh.assert_not_called()


if __name__ == '__main__':
    unittest.main()
