"""Live NO-only runner. Settings are copied and saved before a process starts."""

import json
import os
from pathlib import Path


def launch_environment(root, environment):
    from bot_parameters import bot_parameter_environment
    from entry_prices import serialize_entry_price_range, MIN_ENV, MAX_ENV
    from entry_rules import RULES_ENV, validate_entry_rules
    from trade_sizing import parse_trade_budget
    env = dict(environment)
    if not env.get(RULES_ENV, '').strip():
        path = Path(root) / 'data' / 'bot_settings.json'
        settings = json.loads(path.read_text()).get('btc15_no_live') if path.exists() else None
        if not isinstance(settings, dict):
            raise ValueError('Save the 15m NO Only live settings in the dashboard before running this file')
        env.update(bot_parameter_environment(settings))
        env[RULES_ENV] = json.dumps(settings['entryRules'])
        env['KALSHI_LIVE_TRADE_BUDGET'] = str(parse_trade_budget(settings['tradeBudget']))
        cap = str(settings['dailyLiveOrderLimit'])
        if not cap.isascii() or not cap.isdecimal():
            raise ValueError('Daily order limit must be a non-negative whole number')
        env['KALSHI_MAX_LIVE_TRADES_PER_DAY'] = cap
        band = serialize_entry_price_range(settings.get('entryPriceRange'))
        env[MIN_ENV], env[MAX_ENV] = (band['min'], band['max']) if band else ('', '')
    validate_entry_rules(json.loads(env[RULES_ENV]), 'btc15_no_live')
    return env


def main():
    from dotenv import load_dotenv
    load_dotenv()
    if os.getenv('KALSHI_LIVE_TRADING', '').lower() != 'true':
        raise SystemExit('Live trading disabled. Set KALSHI_LIVE_TRADING=true to enable it.')
    try:
        # Load the profile before importing modules that capture process settings.
        os.environ.update(launch_environment(Path(__file__).resolve().parents[1], os.environ))
        from bot import main as run_bot
        from live_execution import NO_LIVE_BOT_ID
        from run_lock import RunLock
        with RunLock('btc15_live_bot'):
            run_bot(live_enabled=True, live_bot_id=NO_LIVE_BOT_ID, live_sides=('NO',),
                    enable_early_up=False, bot_name='BTC 15M NO ONLY LIVE BOT')
    except (RuntimeError, ValueError, OSError) as exc:
        raise SystemExit(f'NO-only live bot could not start: {exc}') from exc


if __name__ == '__main__':
    main()
