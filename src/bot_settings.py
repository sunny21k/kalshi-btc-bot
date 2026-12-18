"""Per-bot dashboard preferences. Never starts or controls a process."""

import json
import hashlib
import os
import tempfile
from pathlib import Path

from entry_prices import serialize_entry_price_range
from entry_rules import BOT_IDS, LIVE_BOT_IDS, default_entry_rules, validate_entry_rules
from bot_parameters import ENTRY_CHECK_DEFAULTS, SCALP_DEFAULTS, validate_entry_checks, validate_scalp_settings, whole_number, scalp_preferences_from_runtime


def read_bot_settings(root):
    path = Path(root) / 'data' / 'bot_settings.json'
    try:
        settings = json.loads(path.read_text())
    except FileNotFoundError:
        return {}
    except (ValueError, UnicodeError) as exc:
        raise ValueError('Could not read data/bot_settings.json; fix the settings file before starting a bot') from exc
    if not isinstance(settings, dict):
        raise ValueError('data/bot_settings.json must contain per-bot settings')
    return settings


def saved_entry_price_range(root, bot_id):
    config = read_bot_settings(root).get(bot_id, {})
    if not isinstance(config, dict):
        raise ValueError(f'Invalid saved settings for {bot_id}')
    return serialize_entry_price_range(config.get('entryPriceRange'))


def save_entry_price_range(root, bot_id, value):
    save_bot_config(root, bot_id, {'entryPriceRange': serialize_entry_price_range(value)})


def save_bot_config(root, bot_id, updates):
    settings = read_bot_settings(root)
    config = settings.get(bot_id, {})
    if not isinstance(config, dict):
        raise ValueError(f'Invalid saved settings for {bot_id}')
    settings[bot_id] = {**config, **updates}
    path = Path(root) / 'data' / 'bot_settings.json'
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, prefix='.bot-settings-', delete=False) as file:
            temporary = file.name
            json.dump(settings, file, indent=2)
            file.write('\n')
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, path)
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)


def default_bot_preferences(bot_id):
    if bot_id not in BOT_IDS:
        raise ValueError('Unknown bot')
    result = {'entryRules': default_entry_rules(bot_id), 'entryPriceRange': None, 'pollSeconds': 1 if bot_id == 'scalp_paper' else 5}
    if bot_id == 'scalp_paper':
        result['scalpSettings'] = {**SCALP_DEFAULTS, 'allowedSides': list(SCALP_DEFAULTS['allowedSides'])}
    else:
        result['entryChecks'] = dict(ENTRY_CHECK_DEFAULTS)
    if bot_id == 'btc15_dual_paper':
        from paper_execution import DEFAULT_PAPER_STOP_LOSS_CENTS
        result['paperStopLossCents'] = f'{DEFAULT_PAPER_STOP_LOSS_CENTS:.2f}'
    if bot_id != 'scalp_paper':
        from paper_execution import PAPER_TRADE_BUDGET
        from live_execution import DEFAULT_LIVE_TRADE_BUDGET, MAX_LIVE_TRADES_PER_DAY
        live = bot_id in LIVE_BOT_IDS
        result['tradeBudget'] = f'{DEFAULT_LIVE_TRADE_BUDGET if live else PAPER_TRADE_BUDGET:.2f}'
        if live:
            result['dailyLiveOrderLimit'] = MAX_LIVE_TRADES_PER_DAY
    return result


def validate_bot_preferences(bot_id, value):
    from trade_sizing import parse_trade_budget
    from live_execution import parse_daily_live_trade_limit
    defaults = default_bot_preferences(bot_id)
    if not isinstance(value, dict) or set(value) != set(defaults):
        raise ValueError('Settings have missing or unsupported fields')
    rules = validate_entry_rules(value['entryRules'], bot_id)
    if rules is None:
        raise ValueError('Entry rules must be a list; use Restore defaults to reset them')
    result = {'entryRules': rules, 'entryPriceRange': serialize_entry_price_range(value['entryPriceRange'])}
    result['pollSeconds'] = whole_number(value['pollSeconds'], 'Poll interval', 1, 60)
    if 'entryChecks' in defaults:
        result['entryChecks'] = validate_entry_checks(value['entryChecks'])
    if 'scalpSettings' in defaults:
        result['scalpSettings'] = validate_scalp_settings(value['scalpSettings'])
    if 'tradeBudget' in defaults:
        result['tradeBudget'] = f"{parse_trade_budget(value['tradeBudget']):.2f}"
    if 'dailyLiveOrderLimit' in defaults:
        result['dailyLiveOrderLimit'] = parse_daily_live_trade_limit(value['dailyLiveOrderLimit'])
    if 'paperStopLossCents' in defaults:
        from paper_execution import parse_paper_stop_loss_cents
        result['paperStopLossCents'] = f"{parse_paper_stop_loss_cents(value['paperStopLossCents']):.2f}"
    return result


def configured_bot_preferences(root, bot_id):
    all_settings = read_bot_settings(root)
    if bot_id == 'btc15_no_live' and bot_id not in all_settings:
        return initial_no_live_preferences(root)
    config = all_settings.get(bot_id, {})
    if not isinstance(config, dict):
        raise ValueError(f'Invalid saved settings for {bot_id}')
    defaults = default_bot_preferences(bot_id)
    if bot_id == 'scalp_paper' and ('scalpSettings' not in config or 'pollSeconds' not in config):
        from bot_rules import scalp_settings
        existing = scalp_settings()
        if 'scalpSettings' not in config:
            defaults['scalpSettings'] = scalp_preferences_from_runtime(existing)
        if 'pollSeconds' not in config:
            defaults['pollSeconds'] = whole_number(existing['POLL_SECONDS'], 'Poll interval', 1, 60)
    values = {key: config.get(key, value) for key, value in defaults.items()}
    values['entryRules'] = validate_entry_rules(values['entryRules'], bot_id)
    if values['entryRules'] is None:
        raise ValueError('Saved entry rules must be a list')
    # Carry the earlier global price setting into the new per-rule editor.
    band = serialize_entry_price_range(values['entryPriceRange'])
    if band and bot_id != 'scalp_paper':
        values['entryRules'] = [{**rule, 'priceRange': band} for rule in values['entryRules']]
        values['entryPriceRange'] = None
    return validate_bot_preferences(bot_id, values)


def initial_no_live_preferences(root):
    """Copy the active paper snapshot, falling back to its saved configuration."""
    from bot_telemetry import read_snapshot, process_alive
    source = configured_bot_preferences(root, 'btc15_paper')
    directory = Path(root) / 'data' / 'bot_status'
    snapshot = read_snapshot('btc15_paper', status_dir=directory) or {}
    active = snapshot.get('settings', {}) if not snapshot.get('stoppedAt') and process_alive(snapshot.get('pid')) else {}
    for key in ('entryRules', 'entryPriceRange', 'pollSeconds', 'entryChecks', 'tradeBudget'):
        if key in active:
            source[key] = active[key]
    source_rules = validate_entry_rules(source['entryRules'], 'btc15_paper')
    if source_rules is None:
        source_rules = default_entry_rules('btc15_paper')
    band = serialize_entry_price_range(source.get('entryPriceRange'))
    rules = [{**rule, 'side': 'NO', **({'priceRange': band} if band else {})} for rule in source_rules]
    target = default_bot_preferences('btc15_no_live')
    target.update({key: source[key] for key in ('pollSeconds', 'entryChecks', 'tradeBudget')})
    target.update(entryRules=rules, entryPriceRange=None)
    # Keep the currently active shared live cap when introducing the new profile.
    for bot_id in LIVE_BOT_IDS:
        if bot_id == 'btc15_no_live':
            continue
        live = read_snapshot(bot_id, status_dir=directory) or {}
        if not live.get('stoppedAt') and process_alive(live.get('pid')):
            cap = (live.get('settings') or {}).get('dailyLimit')
            if cap is not None:
                target['dailyLiveOrderLimit'] = cap
                break
    return validate_bot_preferences('btc15_no_live', target)


def seed_no_live_settings(root):
    """Persist the first copy once; later paper edits never change live settings."""
    if 'btc15_no_live' not in read_bot_settings(root):
        from datetime import datetime, timezone
        from bot_telemetry import read_snapshot
        preferences = initial_no_live_preferences(root)
        snapshot = read_snapshot('btc15_paper', status_dir=Path(root) / 'data' / 'bot_status') or {}
        save_bot_config(root, 'btc15_no_live', {**preferences, 'copiedFrom': {
            'botId': 'btc15_paper', 'runStartedAt': snapshot.get('startedAt'),
            'copiedAt': datetime.now(timezone.utc).isoformat(),
        }})
    return configured_bot_preferences(root, 'btc15_no_live')


def saved_entry_rules(root, bot_id):
    config = read_bot_settings(root).get(bot_id, {})
    if not isinstance(config, dict):
        raise ValueError(f'Invalid saved settings for {bot_id}')
    return validate_entry_rules(config.get('entryRules'), bot_id)


def preferences_fingerprint(preferences):
    return hashlib.sha256(json.dumps(preferences, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
