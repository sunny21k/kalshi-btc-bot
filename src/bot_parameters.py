"""Validated per-process settings shared by the dashboard and bot runners."""

import json
import os
from contextlib import contextmanager
from decimal import Decimal, InvalidOperation

from entry_rules import numeric


CHECKS_ENV = 'KALSHI_ENTRY_CHECKS'
POLL_ENV = 'KALSHI_BOT_POLL_SECONDS'
ENTRY_CHECK_DEFAULTS = dict(maxSpreadCents='3.00', minSecondsRemaining='30.00', confirmationPolls=3,
                          maxAskChaseCents='5.00', maxReversalDollars='10.00', requireMomentum=True)
SCALP_DEFAULTS = dict(contracts=1, allowedSides=['YES', 'NO'], cooldownSeconds='30.00',
                      minSecondsRemaining='90.00', stopLossDollars='0.03',
                      trailingActivationDollars='0.03', trailingGivebackDollars='0.01')


def whole_number(value, label, minimum, maximum):
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError):
        number = Decimal('NaN')
    if isinstance(value, bool) or not number.is_finite() or number != number.to_integral_value() or not minimum <= number <= maximum:
        raise ValueError(f'{label} must be a whole number from {minimum} to {maximum}')
    return int(number)


def decimal_setting(value, label, minimum, maximum):
    return f'{Decimal(numeric(value, label, minimum=Decimal(str(minimum)), maximum=Decimal(str(maximum)))):.2f}'


def validate_entry_checks(value):
    if not isinstance(value, dict) or set(value) != set(ENTRY_CHECK_DEFAULTS):
        raise ValueError('Entry checks have missing or unsupported fields')
    if type(value['requireMomentum']) is not bool:
        raise ValueError('Momentum switch must be true or false')
    return dict(maxSpreadCents=decimal_setting(value['maxSpreadCents'], 'Maximum spread', 0, 100),
        minSecondsRemaining=decimal_setting(value['minSecondsRemaining'], 'Entry cutoff', 0, 899),
        confirmationPolls=whole_number(value['confirmationPolls'], 'Confirmation polls', 1, 100),
        maxAskChaseCents=decimal_setting(value['maxAskChaseCents'], 'Maximum ask increase', 0, 100),
        maxReversalDollars=decimal_setting(value['maxReversalDollars'], 'Maximum BTC reversal', '.01', 1000000),
        requireMomentum=value['requireMomentum'])


def entry_checks_from_env():
    raw = os.getenv(CHECKS_ENV, '').strip()
    try:
        return validate_entry_checks(json.loads(raw) if raw else ENTRY_CHECK_DEFAULTS)
    except (ValueError, TypeError) as exc:
        raise ValueError(f'Invalid entry check settings: {exc}') from exc


def validate_scalp_settings(value):
    if not isinstance(value, dict) or set(value) != set(SCALP_DEFAULTS):
        raise ValueError('Scalp settings have missing or unsupported fields')
    sides = value['allowedSides']
    if not isinstance(sides, list) or not sides or any(side not in ('YES', 'NO') for side in sides) or len(set(sides)) != len(sides):
        raise ValueError('Choose at least one scalp side: YES or NO')
    return dict(contracts=whole_number(value['contracts'], 'Scalp contracts', 1, 100000),
        allowedSides=[side for side in ('YES', 'NO') if side in sides],
        cooldownSeconds=decimal_setting(value['cooldownSeconds'], 'Scalp cooldown', 0, 3600),
        minSecondsRemaining=decimal_setting(value['minSecondsRemaining'], 'Scalp entry cutoff', 0, 900),
        stopLossDollars=decimal_setting(value['stopLossDollars'], 'Scalp stop loss', '.01', 1000000),
        trailingActivationDollars=decimal_setting(value['trailingActivationDollars'], 'Trailing activation', '.01', 1000000),
        trailingGivebackDollars=decimal_setting(value['trailingGivebackDollars'], 'Trailing giveback', '.01', 1000000))


def scalp_runtime_settings(settings, poll_seconds):
    values = validate_scalp_settings(settings)
    return dict(POLL_SECONDS=poll_seconds, CONTRACTS=values['contracts'], ALLOWED_SIDES=values['allowedSides'],
        COOLDOWN_SECONDS=values['cooldownSeconds'], MIN_SECONDS_REMAINING=values['minSecondsRemaining'],
        STOP_LOSS=values['stopLossDollars'], TRAILING_ACTIVATION=values['trailingActivationDollars'],
        TRAILING_GIVEBACK=values['trailingGivebackDollars'])


def scalp_preferences_from_runtime(config):
    return validate_scalp_settings(dict(contracts=config['CONTRACTS'], allowedSides=list(config['ALLOWED_SIDES']),
        cooldownSeconds=str(config['COOLDOWN_SECONDS']), minSecondsRemaining=str(config['MIN_SECONDS_REMAINING']),
        stopLossDollars=str(config['STOP_LOSS']), trailingActivationDollars=str(config['TRAILING_ACTIVATION']),
        trailingGivebackDollars=str(config['TRAILING_GIVEBACK'])))


@contextmanager
def entry_check_scope(settings):
    """Apply a frozen configuration during an offline replay, then restore it."""
    import strategy
    checks = validate_entry_checks(settings)
    changes = dict(MIN_SECONDS_TO_CLOSE=Decimal(checks['minSecondsRemaining']),
        MAX_ENTRY_SPREAD=Decimal(checks['maxSpreadCents']) / 100, MIN_CONFIRMATION_POLLS=checks['confirmationPolls'],
        MAX_ASK_CHASE_MOVE=Decimal(checks['maxAskChaseCents']) / 100,
        MAX_REVERSAL_DOLLARS=Decimal(checks['maxReversalDollars']), REQUIRE_MOMENTUM=checks['requireMomentum'])
    previous = {key: getattr(strategy, key) for key in changes}
    try:
        for key, value in changes.items(): setattr(strategy, key, value)
        yield
    finally:
        for key, value in previous.items(): setattr(strategy, key, value)


def bot_parameter_environment(preferences):
    poll = str(whole_number(preferences['pollSeconds'], 'Poll interval', 1, 60))
    if 'scalpSettings' not in preferences:
        return {POLL_ENV: poll, CHECKS_ENV: json.dumps(validate_entry_checks(preferences['entryChecks']))}
    config = scalp_runtime_settings(preferences['scalpSettings'], poll)
    names = dict(POLL_SECONDS='SCALP_POLL_SECONDS', CONTRACTS='SCALP_CONTRACTS',
        COOLDOWN_SECONDS='SCALP_COOLDOWN_SECONDS', MIN_SECONDS_REMAINING='SCALP_MIN_SECONDS_REMAINING',
        STOP_LOSS='SCALP_STOP_LOSS_DOLLARS', TRAILING_ACTIVATION='SCALP_TRAILING_ACTIVATION_DOLLARS',
        TRAILING_GIVEBACK='SCALP_TRAILING_GIVEBACK_DOLLARS')
    return {**{env: str(config[key]) for key, env in names.items()}, 'SCALP_ALLOWED_SIDES': ','.join(config['ALLOWED_SIDES']),
            CHECKS_ENV: json.dumps(ENTRY_CHECK_DEFAULTS), POLL_ENV: '5'}
