"""Offline comparison of saved live entry rules against the late rule alone."""

import argparse
import csv
import hashlib
import json
import math
import tempfile
from collections import Counter, deque
from datetime import datetime
from decimal import Decimal, ROUND_CEILING
from pathlib import Path
from zoneinfo import ZoneInfo

from backtest_direction import (
    DEFAULT_MARKETS, DEFAULT_RESULTS, freeze_input, instant, money,
    observations, recorded_outcomes,
)
from entry_prices import serialize_entry_price_range
from entry_rules import default_entry_rules, evaluate_entry_rules, matching_entry_rule, validate_entry_rules
from trade_sizing import contracts_for_budget, parse_trade_budget
from bot_parameters import ENTRY_CHECK_DEFAULTS, validate_entry_checks, entry_check_scope


BOT_ID = 'btc15_dual_live'
FEE_SOURCE = 'https://kalshi.com/docs/kalshi-fee-schedule.pdf'
SCENARIOS = {'fees_only': Decimal('0'), 'fees_plus_1c': Decimal('.01'), 'fees_plus_2c': Decimal('.02')}
TRADE_FIELDS = (
    'variant', 'scenario', 'period', 'timestamp', 'ticker', 'side', 'rule_id', 'strategy_name',
    'quoted_ask', 'assumed_fill_price', 'contracts', 'entry_cost', 'estimated_fee',
    'btc_price', 'target_price', 'price_difference', 'seconds_remaining', 'recent_prices',
    'actual_result', 'gross_profit_loss', 'net_profit_loss',
)


def rule_variants(config, late_rule_id):
    rules = validate_entry_rules(config.get('entryRules', default_entry_rules(BOT_ID)), BOT_ID)
    if rules is None:
        raise ValueError('Saved entry rules must be a list')
    band = serialize_entry_price_range(config.get('entryPriceRange'))
    if band:
        rules = [{**rule, 'priceRange': band} for rule in rules]
    if not any(rule['id'] == late_rule_id and rule['enabled'] for rule in rules):
        raise ValueError(f'An enabled late rule with ID {late_rule_id!r} is required')
    return {'current': rules, 'late_only': [{**rule, 'enabled': rule['enabled'] and rule['id'] == late_rule_id} for rule in rules]}


def estimated_fee(price, contracts):
    """General taker schedule, multiplier 1, rounded up to $0.0001."""
    return (Decimal('.07') * contracts * price * (1 - price)).quantize(Decimal('.0001'), rounding=ROUND_CEILING)


def replay_entries(tape, variants, *, sample_seconds=5, max_gap_seconds=30, quality=None):
    """Choose entries without access to outcomes or later prices."""
    from strategy import MIN_SECONDS_TO_CLOSE, MAX_ENTRY_SPREAD
    if not all(math.isfinite(value) for value in (sample_seconds, max_gap_seconds)) or not 0 < sample_seconds <= max_gap_seconds:
        raise ValueError('Sampling must be positive, finite and no longer than the maximum gap')
    variants = {name: validate_entry_rules(rules, BOT_ID) for name, rules in variants.items()}
    quality = quality if quality is not None else Counter()
    recent, counts = deque(maxlen=4), {}
    previous = {name: {} for name in variants}
    entered = {name: set() for name in variants}
    entries, last_sample = [], None
    rules_by_id = {rule['id']: rule for rules in variants.values() for rule in rules}
    for sample in tape:
        stamp = sample['stamp']
        if last_sample is not None and stamp < last_sample + sample_seconds:
            quality['subinterval_rows_skipped'] += 1
            continue
        if last_sample is not None and stamp - last_sample > max_gap_seconds:
            recent.clear()
            counts.clear()
            for values in previous.values():
                values.clear()
            quality['gap_resets'] += 1
        last_sample = stamp
        quality['sampled_observations'] += 1
        recent.append(sample['btc_price'])
        ticker, target = sample['ticker'], sample['target_price']
        difference = sample['btc_price'] - target if target is not None else None
        for rule in rules_by_id.values():
            for side in ('YES', 'NO'):
                key = (ticker, rule['id'], side)
                matches = (difference is not None and (difference > 0 if side == 'YES' else difference < 0)
                           and rule['side'] in ('BOTH', side) and abs(difference) >= Decimal(rule['minBtcDistance']))
                counts[key] = counts.get(key, 0) + 1 if matches else 0
        if target is None:
            quality['sampled_without_target'] += 1
            continue
        quality['sampled_with_target'] += 1
        side = 'YES' if difference > 0 else 'NO' if difference < 0 else ''
        for variant, rules in variants.items():
            if ticker in entered[variant]:
                continue
            # These early exits do not return a side or change the chase check in the runner.
            if (sample['seconds_remaining'] <= MIN_SECONDS_TO_CLOSE or sample['spread'] > MAX_ENTRY_SPREAD
                    or not matching_entry_rule(rules, price_difference=difference, seconds_remaining=sample['seconds_remaining'], side=side)):
                continue
            signal = evaluate_entry_rules(
                entry_rules=rules, btc_price=sample['btc_price'], target_price=target,
                seconds_remaining=sample['seconds_remaining'], yes_ask=sample['yes_ask'],
                no_ask=sample['no_ask'], spread=sample['spread'], recent_prices=recent,
                previous_entry_price=previous[variant].get((ticker, side)),
                rule_confirmation_counts={(rule['id'], value): counts.get((ticker, rule['id'], value), 0)
                                          for rule in rules for value in ('YES', 'NO')},
            )
            if signal.get('side'):
                previous[variant][(ticker, signal['side'])] = signal.get('entry_price')
            if not signal['decision'].startswith('BUY '):
                continue
            entered[variant].add(ticker)
            entries.append(dict(
                variant=variant, timestamp=sample['timestamp'], ticker=ticker, side=signal['side'],
                rule_id=signal['entry_rule']['id'], strategy_name=signal['strategy_name'],
                quoted_ask=str(signal['entry_price']), btc_price=str(sample['btc_price']),
                target_price=str(target), price_difference=str(difference),
                seconds_remaining=str(sample['seconds_remaining']), recent_prices=json.dumps([str(value) for value in recent]),
            ))
    return entries


def price_entries(entries, outcomes, budget, split_at):
    budget = parse_trade_budget(budget)
    trades = []
    for entry in entries:
        for scenario, slippage in SCENARIOS.items():
            price = min(Decimal(1), Decimal(entry['quoted_ask']) + slippage)
            contracts = contracts_for_budget(price, budget)
            cost = price * contracts
            fee = estimated_fee(price, contracts)
            result = outcomes.get(entry['ticker'], '')
            gross = (Decimal(contracts) if entry['side'] == result else Decimal(0)) - cost if result in ('YES', 'NO') else None
            trades.append({**entry, 'scenario': scenario,
                'period': 'earlier' if instant(entry['timestamp']) < split_at else 'later',
                'assumed_fill_price': str(price), 'contracts': contracts, 'entry_cost': money(cost),
                'estimated_fee': money(fee), 'actual_result': result,
                'gross_profit_loss': money(gross) if gross is not None else '',
                'net_profit_loss': money(gross - fee) if gross is not None else '',
            })
    return trades


def summarize(trades):
    settled = [row for row in trades if row['actual_result'] in ('YES', 'NO')]
    total = lambda field: sum((Decimal(row[field]) for row in settled), Decimal(0))
    net, cost, fee = total('net_profit_loss'), total('entry_cost'), total('estimated_fee')
    wins = sum(row['side'] == row['actual_result'] for row in settled)
    return dict(entries=len(trades), settled=len(settled), pending=len(trades) - len(settled), wins=wins,
                win_rate_pct=round(wins / len(settled) * 100, 2) if settled else None,
                gross_profit_loss=money(total('gross_profit_loss')), estimated_fees=money(fee),
                net_profit_loss=money(net), settled_entry_cost=money(cost),
                net_roi_pct=round(float(net / cost * 100), 2) if cost else None)


def compare(trades):
    output = {}
    for period in ('all', 'earlier', 'later'):
        selected = [row for row in trades if period == 'all' or row['period'] == period]
        output[period] = {}
        for variant in ('current', 'late_only'):
            output[period][variant] = {}
            for scenario in SCENARIOS:
                subset = [row for row in selected if row['variant'] == variant and row['scenario'] == scenario]
                output[period][variant][scenario] = {
                    **summarize(subset),
                    'by_side': {side: summarize([row for row in subset if row['side'] == side]) for side in ('YES', 'NO')},
                    'by_rule': {rule: summarize([row for row in subset if row['rule_id'] == rule]) for rule in sorted({row['rule_id'] for row in subset})},
                }
    return output


def write_reports(output, trades, summary):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with (output / 'trades.csv').open('w', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=TRADE_FIELDS)
        writer.writeheader()
        writer.writerows(trades)
    (output / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
    dollars = lambda value: f"{'-' if Decimal(value) < 0 else '+' if Decimal(value) > 0 else ''}${abs(Decimal(value)):,.2f}"
    lines = [
        '# Late-entry-only comparison', '',
        'Approximate historical simulation from frozen local observations. These are not real fills or an independent forward test.', '',
        f"Entry budget: ${Decimal(summary['budget']):,.2f} per market before estimated fees. One entry per market per variant.",
        f"Recorded observations: {summary['observation_start']} through {summary['observation_end']}.",
        f"Simulated entries: {summary['trade_start']} through {summary['trade_end']}.",
        f"Chronological split: {summary['split_date']} at midnight in New York. Earlier and later periods are reported without fitting or selecting parameters.", '',
        '## Rules tested', '',
        'Current uses the saved YES/NO live settings. Late only disables every rule except the selected late rule; it preserves its timing, distance, sides, direction requirement and price band. It replays the tape from scratch, so it can enter markets previously taken by the strong rule.', '',
        '| Rule | Enabled in current | Minutes left ≤ | BTC distance ≥ | Side | Ask band | Matching direction |',
        '| --- | --- | ---: | ---: | --- | --- | --- |',
    ]
    for rule in summary['variants']['current']:
        lines.append(f"| {rule['name']} ({rule['id']}) | {rule['enabled']} | {rule['maxMinutesLeft']} | ${rule['minBtcDistance']} | {rule['side']} | {Decimal(rule['priceRange']['min'])*100:g}–{Decimal(rule['priceRange']['max'])*100:g}¢ | {rule['requireDirection']} |")
    lines.extend(['', 'Both variants use the same saved confirmation, momentum, reversal, spread, ask-chase and entry-cutoff settings. Exact values are recorded in summary.json.', ''])
    for period in ('all', 'earlier', 'later'):
        lines.extend([f'## {period.title()} dates', '',
            '| Variant | Settled | Pending | Win rate | Gross P/L | Estimated fees | Net P/L | Net ROI | Net +1¢ adverse fill | Net +2¢ adverse fill |',
            '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'])
        for variant, scenarios in summary['comparison'][period].items():
            base = scenarios['fees_only']
            win = f"{base['win_rate_pct']:.2f}%" if base['win_rate_pct'] is not None else 'N/A'
            roi = f"{base['net_roi_pct']:.2f}%" if base['net_roi_pct'] is not None else 'N/A'
            lines.append(f"| {variant} | {base['settled']} | {base['pending']} | {win} | {dollars(base['gross_profit_loss'])} | {dollars(base['estimated_fees'])} | {dollars(base['net_profit_loss'])} | {roi} | {dollars(scenarios['fees_plus_1c']['net_profit_loss'])} | {dollars(scenarios['fees_plus_2c']['net_profit_loss'])} |")
        lines.append('')
    lines.extend(['## By side, all dates (fees only)', '', '| Variant | Side | Settled | Win rate | Net P/L |', '| --- | --- | ---: | ---: | ---: |'])
    for variant, scenarios in summary['comparison']['all'].items():
        for side, stats in scenarios['fees_only']['by_side'].items():
            win = f"{stats['win_rate_pct']:.2f}%" if stats['win_rate_pct'] is not None else 'N/A'
            lines.append(f"| {variant} | {side} | {stats['settled']} | {win} | {dollars(stats['net_profit_loss'])} |")
    lines.extend(['', '## Execution assumptions and limitations', '', *['- ' + note for note in summary['limitations']], '',
        f"Fee reference: [Kalshi fee schedule]({FEE_SOURCE}), checked 2026-11-06. Estimates use the general taker multiplier of 1 and $0.0001 rounding; account, historical or market-specific fees can differ.", '',
        '## Data quality', '', '```json', json.dumps(summary['quality'], indent=2), '```', '',
        'Full rule snapshots, source hashes and aggregates are in summary.json. The trade CSV contains one row per variant, market and execution scenario; do not count its three scenarios as separate entries.', ''])
    (output / 'report.md').write_text('\n'.join(lines))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--output-dir', type=Path, default=Path('data/backtests/late_only'))
    parser.add_argument('--late-rule-id', default='late_4m_10')
    parser.add_argument('--split-date', default='2026-11-01')
    parser.add_argument('--budget', default=None)
    parser.add_argument('--sample-seconds', type=float, default=5)
    parser.add_argument('--max-gap-seconds', type=float, default=30)
    args = parser.parse_args()
    split_at = datetime.strptime(args.split_date, '%Y-%m-%d').replace(tzinfo=ZoneInfo('America/New_York')).timestamp()
    root = args.root.resolve()
    output = args.output_dir if args.output_dir.is_absolute() else root / args.output_dir
    sources = [*DEFAULT_MARKETS, 'data/shadow_signals.csv', *DEFAULT_RESULTS, 'data/bot_settings.json']
    if any((output / name).resolve() == (root / source).resolve() for name in ('trades.csv', 'summary.json', 'report.md') for source in sources):
        parser.error('Reports cannot overwrite source data')
    quality, snapshots, input_stats = Counter(), {}, {}
    with tempfile.TemporaryDirectory(prefix='kalshi-late-backtest-') as temporary:
        frozen = {}
        for index, source in enumerate(dict.fromkeys(sources)):
            path, snapshot = root / source, Path(temporary) / str(index)
            frozen[source] = snapshot
            if path.exists():
                stats, metadata = freeze_input(path, snapshot, trim_incomplete_line=source.endswith('.csv'))
                snapshots[source], input_stats[source] = metadata, stats
        if not frozen['data/shadow_signals.csv'].exists() or not any(frozen[name].exists() for name in DEFAULT_MARKETS):
            parser.error('Recorded market and shadow observations are required')
        settings = json.loads(frozen['data/bot_settings.json'].read_text()) if frozen['data/bot_settings.json'].exists() else {}
        config = settings.get(BOT_ID, {})
        variants = rule_variants(config, args.late_rule_id)
        checks = validate_entry_checks(config.get('entryChecks', ENTRY_CHECK_DEFAULTS))
        budget = parse_trade_budget(args.budget or config.get('tradeBudget', '100'))
        outcomes, conflicts = recorded_outcomes([frozen[name] for name in DEFAULT_RESULTS])
        quality['conflicting_outcome_markets'] = len(conflicts)
        tape = observations([frozen[name] for name in DEFAULT_MARKETS], frozen['data/shadow_signals.csv'], quality)
        target_conflicts, first, last = set(), None, None
        def tracked():
            nonlocal first, last, target_conflicts
            while True:
                try:
                    sample = next(tape)
                except StopIteration as done:
                    target_conflicts = done.value or set()
                    return
                first, last = first or sample['timestamp'], sample['timestamp']
                if quality['rows_read'] % 100000 == 0:
                    print(f"Checked {quality['rows_read']:,} recorded observations…", flush=True)
                yield sample
        with entry_check_scope(checks):
            entries = replay_entries(tracked(), variants, sample_seconds=args.sample_seconds, max_gap_seconds=args.max_gap_seconds, quality=quality)
        quality['entries_excluded_for_target_conflicts'] = sum(entry['ticker'] in target_conflicts for entry in entries)
        entries = [entry for entry in entries if entry['ticker'] not in target_conflicts]
        trades = price_entries(entries, outcomes, budget, split_at)
    summary = dict(
        approximation=True, frozen_inputs=True, budget=str(budget), split_date=args.split_date,
        observation_start=first, observation_end=last, variants=variants,
        entry_checks=checks,
        trade_start=min((entry['timestamp'] for entry in entries), default=None),
        trade_end=max((entry['timestamp'] for entry in entries), default=None),
        sample_seconds=args.sample_seconds, max_gap_seconds=args.max_gap_seconds,
        fee_model={'rate': '.07', 'multiplier': '1', 'rounding': '.0001', 'source': FEE_SOURCE},
        slippage_scenarios={key: str(value) for key, value in SCENARIOS.items()},
        comparison=compare(trades), quality=dict(quality),
        inputs=[{'path': source, **metadata,
                 'source_changed_during_run': (root / source).stat().st_size != input_stats[source].st_size or (root / source).stat().st_mtime_ns != input_stats[source].st_mtime_ns}
                for source, metadata in snapshots.items()],
        code_hash=hashlib.sha256(b''.join((Path(__file__).parent / name).read_bytes() for name in ('strategy.py', 'entry_rules.py', 'direction_strategy.py', 'trade_sizing.py', 'bot_parameters.py', 'backtest_direction.py', 'backtest_late_entry.py'))).hexdigest(),
        limitations=[
            'Inputs are frozen before simulation; raw logs, settings, trade ledgers and running bots are not modified. Settings are today’s saved rules, not a reconstruction of each historical bot version.',
            'Historical shared logs cannot identify the original bot. Samples are spaced at least five seconds apart by default; gaps over 30 seconds reset momentum, confirmations and chase checks.',
            'Targets use only matching shadow records available at the observation time and previously known targets. Conflicting targets are excluded from both variants. Outcomes are accessed only after entries are fixed; unknown or conflicting results remain pending.',
            'All entries assume a complete fill at the quoted ask. Historical depth, latency and missed fills were not recorded, so actual fill availability and selection effects cannot be tested.',
            'Adverse-fill scenarios use the same entry times and sides with prices one or two cents higher (capped at $1), recalculating whole-contract quantities to stay within the entry budget. They are execution-cost stress tests, not the behavior of an unchanged limit order; they do not re-evaluate price bands or subsequent entries.',
            'Estimated taker fees assume one complete fill per order, the general multiplier of 1 and $0.0001 rounding. Actual historical fees or rounding across multiple fills may differ. Settlement fees are assumed zero.',
            'The chronological split is descriptive. Both periods have already been observed during strategy development, so neither is a genuinely untouched holdout. No parameters are tuned or selected by this script.',
            'There is no compounding, bankroll constraint, daily cap, loss stop or early exit in this comparison; simulated contracts are held to settlement. Historical results do not establish future profitability.',
        ],
    )
    write_reports(output, trades, summary)
    for period, variants_summary in summary['comparison'].items():
        for variant, cases in variants_summary.items():
            print(period, variant, json.dumps({scenario: {key: stats[key] for key in ('settled', 'pending', 'win_rate_pct', 'net_profit_loss', 'net_roi_pct')} for scenario, stats in cases.items()}))
    print(f'Reports: {output}')


if __name__ == '__main__':
    main()
