import csv
import json
import mimetypes
import os
import signal
import sqlite3
import subprocess
import sys
import threading
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from trade_replay import ReplayService
from decision_history import DecisionService
from live_room import LiveRoomService
from day_trades import read_day_trades

from live_execution import (
    DUAL_LIVE_BOT_ID,
    NO_LIVE_BOT_ID,
    DEFAULT_LIVE_TRADE_BUDGET,
    LEGACY_LIVE_BOT_ID,
    MAX_LIVE_TRADES_PER_DAY,
    live_filled_count,
    live_fill_status,
    parse_daily_live_trade_limit,
    parse_timestamp,
    quarantined_non_order_fragment,
)
from bot_telemetry import runtime_status
from bot_rules import reported_rules
from paper_execution import (DIRECTION_TRADE_FILE, DUAL_TRADE_FILE, PAPER_TRADE_BUDGET,
    PAPER_STOP_LOSS_ENV, paper_trade_completed, paper_trade_closed, paper_trade_won)
from entry_context import attach_entry_directions
from trade_direction_audit import REPORT_FILE as DIRECTION_AUDIT_FILE
from prediction_tracker import refresh_results
from performance_analytics import build_performance
from trade_sizing import parse_trade_budget
from entry_prices import default_entry_price_bands, serialize_entry_price_range, MIN_ENV, MAX_ENV
from bot_settings import (saved_entry_price_range, save_entry_price_range, saved_entry_rules,
    configured_bot_preferences, default_bot_preferences, validate_bot_preferences, save_bot_config, preferences_fingerprint, read_bot_settings)
from entry_rules import RULES_ENV
from bot_parameters import bot_parameter_environment


ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DASHBOARD_DIST = ROOT / "dashboard" / "dist"
PAPER_FILE = DATA_DIR / "paper_trades.csv"
DUAL_PAPER_FILE = ROOT / DUAL_TRADE_FILE
DIRECTION_PAPER_FILE = ROOT / DIRECTION_TRADE_FILE
LIVE_FILE = DATA_DIR / "live_trades.csv"
SHADOW_FILE = DATA_DIR / "shadow_signals.csv"
SCALP_FILE = DATA_DIR / "scalp_paper_trades.csv"
LOG_DIR = DATA_DIR / "bot_logs"
BOT_PROCESSES = {}
BOT_TRADE_BUDGETS = {}
BOT_DAILY_LIVE_LIMITS = {}
BOT_ENTRY_PRICE_RANGES = {}
BOT_ENTRY_RULES = {}
UNSET_ENTRY_RANGE = object()
REPLAY_SERVICES = {}
DECISION_SERVICES = {}
LIVE_ROOM_SERVICES = {}
STARTUP_CHECK_SECONDS = 0.35
RESULT_SYNC_LOCK = threading.Lock()
RESULT_SYNC_CANCEL = threading.Event()
RESULT_SYNC = {
    "running": False,
    "stopping": False,
    "startedAt": None,
    "completedAt": None,
    "summary": None,
    "error": None,
}


BOTS = {
    "btc15_paper": {
        "name": "15m NO Only Paper",
        "script": "bot.py",
        "mode": "paper",
        "description": (
            "Paper tests NO trades only on 15-minute BTC Kalshi markets using "
            "the target-distance rules, momentum checks, and spread filter. "
            "Whole contracts, once per market."
        ),
        "env": {"KALSHI_LIVE_TRADING": "false"},
        "budgetEnv": "KALSHI_PAPER_TRADE_BUDGET",
        "defaultTradeBudget": PAPER_TRADE_BUDGET,
    },
    "btc15_dual_paper": {
        "name": "15m YES/NO Paper",
        "script": "dual_paper_bot.py",
        "mode": "paper",
        "description": (
            "Paper trades YES above the target or NO below it: $10 distance "
            "within 4 minutes, or $50 within 5 minutes. "
            "One entry per market, "
            "with price, momentum and spread checks, plus an adjustable paper stop loss."
        ),
        "env": {"KALSHI_LIVE_TRADING": "false"},
        "budgetEnv": "KALSHI_PAPER_TRADE_BUDGET",
        "defaultTradeBudget": PAPER_TRADE_BUDGET,
    },
    "btc15_direction_paper": {
        "name": "15m Direction Paper",
        "script": "direction_paper_bot.py",
        "mode": "paper",
        "description": (
            "YES/NO paper entries using 4m/$10 and 5m/$50 rules. "
            "The 5-minute rule needs 3 consecutive BTC moves in the buy direction: "
            "up for YES, down for NO. One entry per market."
        ),
        "env": {"KALSHI_LIVE_TRADING": "false"},
        "budgetEnv": "KALSHI_PAPER_TRADE_BUDGET",
        "defaultTradeBudget": PAPER_TRADE_BUDGET,
    },
    "btc15_live": {
        "name": "15m Early Live",
        "script": "bot.py",
        "mode": "live",
        "description": (
            "Live 15-minute entries with an early YES rule: 9m/$70, "
            "plus the 5m/$50 and 4m/$10 rules. One entry per market."
        ),
        "env": {"KALSHI_LIVE_TRADING": "true"},
        "budgetEnv": "KALSHI_LIVE_TRADE_BUDGET",
        "defaultTradeBudget": DEFAULT_LIVE_TRADE_BUDGET,
    },
    DUAL_LIVE_BOT_ID: {
        "name": "15m YES/NO Live",
        "script": "dual_live_bot.py",
        "mode": "live",
        "description": (
            "Live YES/NO entries using the 4m/$10 and 5m/$50 rules. "
            "One entry per market."
        ),
        "env": {"KALSHI_LIVE_TRADING": "true"},
        "budgetEnv": "KALSHI_LIVE_TRADE_BUDGET",
        "defaultTradeBudget": DEFAULT_LIVE_TRADE_BUDGET,
    },
    NO_LIVE_BOT_ID: {
        "name": "15m NO Only Live",
        "script": "no_live_bot.py",
        "mode": "live",
        "description": "NO-only live entries copied from the NO-only paper bot. One order attempt per market.",
        "env": {"KALSHI_LIVE_TRADING": "true"},
        "budgetEnv": "KALSHI_LIVE_TRADE_BUDGET",
        "defaultTradeBudget": DEFAULT_LIVE_TRADE_BUDGET,
    },
    "scalp_paper": {
        "name": "5s Scalp Paper",
        "script": "scalp_bot.py",
        "mode": "paper",
        "description": (
            "Fast paper-only bot using 5-second momentum with 15-second confirmation, "
            "trailing giveback exits, and a stop loss."
        ),
        "env": {},
    },
}


def decimal_or_zero(value):
    if value in (None, ""):
        return Decimal("0")
    return Decimal(str(value))


def read_csv(path):
    if not path.exists():
        return []
    with path.open("r", newline="") as file:
        return list(csv.DictReader(file))


def money(value):
    return f"{Decimal(value):.4f}"


def pct(part, total):
    if not total:
        return None
    return float(Decimal(part) / Decimal(total) * Decimal("100"))


def side_stats(rows):
    settled = [row for row in rows if paper_trade_completed(row)]
    wins = [
        row
        for row in settled
        if paper_trade_won(row)
    ]
    profit_loss = sum(decimal_or_zero(row.get("profit_loss")) for row in settled)
    return {
        "total": len(rows),
        "settled": len(settled),
        "winRate": pct(len(wins), len(settled)),
        "profitLoss": money(profit_loss),
    }


def bucket_stats(rows, field):
    buckets = defaultdict(list)
    for row in rows:
        buckets[row.get(field) or "unknown"].append(row)
    return {key: side_stats(value) for key, value in sorted(buckets.items())}


def trade_stats(rows, *, cost_field, performance_kind="paper"):
    valid_rows = [row for row in rows if not row.get("error")]
    settled = [row for row in valid_rows if paper_trade_completed(row)]
    wins = [
        row
        for row in settled
        if paper_trade_won(row)
    ]
    total_invested = sum(decimal_or_zero(row.get(cost_field)) for row in settled)
    total_traded = sum(decimal_or_zero(row.get(cost_field)) for row in valid_rows)
    total_profit_loss = sum(decimal_or_zero(row.get("profit_loss")) for row in settled)
    return {
        "total": len(valid_rows),
        "settled": len(settled),
        "unsettled": len(valid_rows) - len(settled),
        "earlyClosed": sum(paper_trade_closed(row) for row in valid_rows),
        "wins": len(wins),
        "losses": len(settled) - len(wins),
        "winRate": pct(len(wins), len(settled)),
        "totalInvested": money(total_invested),
        "totalTraded": money(total_traded),
        "profitLoss": money(total_profit_loss),
        "roi": (
            float(total_profit_loss / total_invested * Decimal("100"))
            if total_invested
            else None
        ),
        "yes": side_stats([row for row in valid_rows if row.get("side") == "YES"]),
        "no": side_stats([row for row in valid_rows if row.get("side") == "NO"]),
        "byStrategy": bucket_stats(valid_rows, "strategy_name"),
        "byTime": bucket_stats(valid_rows, "seconds_remaining"),
        "recent": valid_rows[-20:][::-1],
        "performance": build_performance(valid_rows, kind=performance_kind),
    }


def live_trade_stats(rows, *, bot_id=None):
    if bot_id is not None:
        rows = [row for row in rows if (row.get("bot_id") or LEGACY_LIVE_BOT_ID) == bot_id]
    trades = [
        row for row in rows
        if not row.get("error")
        and row.get("side") in ("YES", "NO")
        and (live_filled_count(row) or Decimal("0")) > 0
    ]
    stats = trade_stats(trades, cost_field="fill_cost", performance_kind="live")
    stats["recent"] = [
        {**row, "fill_status": live_fill_status(row)}
        for row in reversed(rows[-20:])
        if row.get("side") in ("YES", "NO")
    ]
    return stats


def shadow_stats(rows):
    reasons = Counter(row.get("reason") or "unknown" for row in rows)
    decisions = Counter(row.get("decision") or "unknown" for row in rows)
    return {
        "total": len(rows),
        "decisions": dict(decisions.most_common(12)),
        "blockedReasons": dict(reasons.most_common(12)),
        "recent": rows[-30:][::-1],
    }


def scalp_stats(rows):
    valid_rows = [
        row for row in rows
        if not row.get("error")
        and row.get("event") in ("OPEN", "CLOSE")
        and str(row.get("trade_id", "")).startswith("scalp-")
    ]
    opens = [row for row in valid_rows if row.get("event") == "OPEN"]
    closes = [row for row in valid_rows if row.get("event") == "CLOSE"]
    closed_ids = {row.get("trade_id") for row in closes}
    open_positions = [
        row for row in opens if row.get("trade_id") not in closed_ids
    ]
    wins = [row for row in closes if decimal_or_zero(row.get("profit_loss")) > 0]
    total_invested = sum(decimal_or_zero(row.get("cost")) for row in opens)
    total_profit_loss = sum(decimal_or_zero(row.get("profit_loss")) for row in closes)
    peak_profit = sum(decimal_or_zero(row.get("peak_profit")) for row in closes)
    reasons = Counter(row.get("reason") or "unknown" for row in valid_rows)

    return {
        "total": len(opens),
        "closed": len(closes),
        "open": len(open_positions),
        "wins": len(wins),
        "losses": len(closes) - len(wins),
        "winRate": pct(len(wins), len(closes)),
        "totalInvested": money(total_invested),
        "profitLoss": money(total_profit_loss),
        "peakProfit": money(peak_profit),
        "byReason": dict(reasons.most_common(12)),
        "recent": valid_rows[-30:][::-1],
        "performance": build_performance(valid_rows, kind="scalp"),
    }


def build_payload():
    audit_rows = read_csv(ROOT / DIRECTION_AUDIT_FILE)
    def entries(path):
        return attach_entry_directions(read_csv(path), path, audit_rows)
    live_rows = entries(LIVE_FILE)
    paper_rows = entries(PAPER_FILE)
    dual_paper_rows = entries(DUAL_PAPER_FILE)
    direction_paper_rows = entries(DIRECTION_PAPER_FILE)
    return {
        "paper": trade_stats(paper_rows, cost_field="cost"),
        "dualPaper": trade_stats(dual_paper_rows, cost_field="cost"),
        "directionPaper": trade_stats(direction_paper_rows, cost_field="cost"),
        "live": live_trade_stats(live_rows, bot_id=LEGACY_LIVE_BOT_ID),
        "dualLive": live_trade_stats(live_rows, bot_id=DUAL_LIVE_BOT_ID),
        "noLive": live_trade_stats(live_rows, bot_id=NO_LIVE_BOT_ID),
        "scalp": scalp_stats(read_csv(SCALP_FILE)),
        "shadow": shadow_stats(read_csv(SHADOW_FILE)),
        "bots": bot_statuses(ledger_rows={
            "btc15_paper": paper_rows, "btc15_dual_paper": dual_paper_rows,
            "btc15_direction_paper": direction_paper_rows,
            "btc15_live": live_rows, DUAL_LIVE_BOT_ID: live_rows, NO_LIVE_BOT_ID: live_rows,
        }),
        "resultSync": result_sync_status(),
    }


def result_sync_status():
    with RESULT_SYNC_LOCK:
        return dict(RESULT_SYNC)


def run_result_sync():
    summary = None
    error = None
    try:
        summary = refresh_results(
            should_stop=RESULT_SYNC_CANCEL.is_set,
            on_progress=publish_result_progress,
        )
    except Exception as exc:
        error = str(exc)[:1000]
    with RESULT_SYNC_LOCK:
        RESULT_SYNC.update(
            running=False,
            stopping=False,
            completedAt=datetime.now(timezone.utc).isoformat(),
            summary=summary,
            error=error,
        )
    outcome = 'failed: ' + error if error else 'stopped' if summary and summary.get("stopped") else 'completed'
    dashboard_event(f"RESULTS refresh {outcome}")


def publish_result_progress(summary):
    with RESULT_SYNC_LOCK:
        RESULT_SYNC["summary"] = summary


def stop_result_sync():
    with RESULT_SYNC_LOCK:
        if not RESULT_SYNC["running"]:
            return {"ok": True, "resultSync": dict(RESULT_SYNC)}, 200
        RESULT_SYNC_CANCEL.set()
        RESULT_SYNC["stopping"] = True
        return {"ok": True, "resultSync": dict(RESULT_SYNC)}, 202


def start_result_sync():
    with RESULT_SYNC_LOCK:
        if RESULT_SYNC["running"]:
            return {"ok": True, "resultSync": dict(RESULT_SYNC)}, 202
        RESULT_SYNC_CANCEL.clear()
        RESULT_SYNC.update(
            running=True,
            stopping=False,
            startedAt=datetime.now(timezone.utc).isoformat(),
            completedAt=None,
            summary=None,
            error=None,
        )
        try:
            threading.Thread(target=run_result_sync, name="result-sync", daemon=True).start()
        except Exception as exc:
            RESULT_SYNC.update(running=False, error=str(exc)[:1000])
            return {"ok": False, "error": RESULT_SYNC["error"]}, 500
        status = dict(RESULT_SYNC)
    dashboard_event("RESULTS refresh started")
    return {"ok": True, "resultSync": status}, 202


def process_running(process):
    return process is not None and process.poll() is None


def entry_diagnostics(runtime, rows, *, live=False, daily_limit=None, now=None):
    """Explain observed blockers without calling an exchange or changing a ledger."""
    now = now or datetime.now(timezone.utc)
    now = now.astimezone(timezone.utc)
    blockers = []
    runtime["dailyAttempts"] = None
    runtime["dailyLimit"] = daily_limit
    if live:
        runtime["dailyLimit"] = (runtime.get("settings") or {}).get("dailyLimit", daily_limit)
        if not isinstance(runtime["dailyLimit"], int) or isinstance(runtime["dailyLimit"], bool) or runtime["dailyLimit"] < 0:
            runtime["dailyLimit"] = daily_limit
        attempts = 0
        for row in rows:
            try:
                day = parse_timestamp(row.get("timestamp") or "").date()
            except (TypeError, ValueError, OverflowError):
                if quarantined_non_order_fragment(row):
                    continue
                blockers.append("Live ledger has an invalid timestamp; daily attempts cannot be verified")
                break
            attempts += day == now.date()
        else:
            runtime["dailyAttempts"] = attempts
            limit = runtime["dailyLimit"]
            if limit and attempts >= limit:
                blockers.append(f"Daily live cap reached: {attempts}/{limit} attempts (UTC)")
    ticker = (runtime.get("market") or {}).get("ticker")
    prior = next((row for row in reversed(rows) if row.get("ticker") == ticker), None) if ticker else None
    if prior:
        if live:
            status = prior.get("fill_status") or prior.get("status") or "unverified"
            blockers.append(f"Already attempted this market ({status}); no second live entry")
        else:
            blockers.append("Paper entry already recorded for this market; one entry per market")
    decision = runtime.get("decision") or {}
    if decision.get("action") in ("WAIT", "BLOCKED", "ERROR") and decision.get("reason"):
        blockers.append(decision["reason"])
    if runtime["state"] == "stopped":
        blockers = ["Bot is stopped. Start it to evaluate new entries."]
    elif runtime["state"] == "starting":
        blockers = ["Collecting the first BTC price and market update."] if runtime.get("heartbeatAgeSeconds") is not None else [
            "Waiting for a heartbeat. If this bot was already running before the update, restart it to enable diagnostics."
        ]
    elif runtime["state"] == "stale":
        blockers = ["Updates are stale; the last decision is no longer current."] + blockers
    runtime["blockers"] = list(dict.fromkeys(blockers))
    return runtime


def bot_statuses(*, ledger_rows=None):
    statuses = []

    for bot_id, config in BOTS.items():
        process = BOT_PROCESSES.get(bot_id)
        running = process_running(process)
        runtime = runtime_status(
            bot_id, running=running, pid=process.pid if process is not None else None,
            managed=process is not None,
        )
        active_settings = (runtime.get('settings') or {}) if runtime.get('processAlive') else {}
        range_error = None
        try:
            configured_range = saved_entry_price_range(ROOT, bot_id)
            configured_rules = saved_entry_rules(ROOT, bot_id)
            preferences = configured_bot_preferences(ROOT, bot_id)
            if bot_id == NO_LIVE_BOT_ID and configured_rules is None:
                configured_rules = preferences['entryRules']
        except (OSError, ValueError) as exc:
            configured_range, range_error = None, str(exc)
            configured_rules, preferences = None, default_bot_preferences(bot_id)
        entry_range = (
            active_settings.get('entryPriceRange', BOT_ENTRY_PRICE_RANGES.get(bot_id) if running else None)
            if runtime.get('processAlive') or running else configured_range
        )
        daily_limit = BOT_DAILY_LIVE_LIMITS.get(bot_id, preferences.get('dailyLiveOrderLimit', MAX_LIVE_TRADES_PER_DAY))
        rule_settings = {
            **{key: active_settings.get(key, preferences[key]) for key in ('pollSeconds', 'entryChecks', 'scalpSettings') if key in preferences},
            'tradeBudget': active_settings.get('tradeBudget', str(BOT_TRADE_BUDGETS.get(bot_id, preferences.get('tradeBudget', config.get('defaultTradeBudget', PAPER_TRADE_BUDGET))))),
            'dailyLimit': active_settings.get('dailyLimit', daily_limit),
            'entryPriceRange': entry_range,
            **({'paperStopLossCents': active_settings.get('paperStopLossCents', preferences['paperStopLossCents'])}
               if 'paperStopLossCents' in preferences else {}),
            'entryRules': (active_settings.get('entryRules', BOT_ENTRY_RULES.get(bot_id) if running else None)
                           if runtime.get('processAlive') or running else configured_rules),
        }
        if isinstance(active_settings.get('scalp'), dict):
            rule_settings['scalp'] = active_settings['scalp']
        statuses.append({
            "id": bot_id,
            "name": config["name"],
            "mode": config["mode"],
            "description": (f"15-minute BTC entries with {sum(rule['enabled'] for rule in rule_settings['entryRules'])} enabled rules. One entry per market."
                            if rule_settings['entryRules'] is not None and bot_id != 'scalp_paper' else config["description"]),
            "supportsSettings": True,
            "settings": preferences,
            "settingsFingerprint": preferences_fingerprint(preferences),
            "settingsDefaults": default_bot_preferences(bot_id),
            "settingsError": range_error,
            "rules": reported_rules(bot_id, runtime, settings=rule_settings),
            "running": running,
            "pid": process.pid if running else None,
            "returnCode": None if process is None or running else process.poll(),
            "runtime": entry_diagnostics(
                runtime, (ledger_rows or {}).get(bot_id, []),
                live=config["mode"] == "live", daily_limit=daily_limit if config["mode"] == "live" else None,
            ),
            "logFile": str(log_path(bot_id).relative_to(ROOT)),
            "supportsTradeBudget": "budgetEnv" in config,
            "supportsEntryPriceRange": True,
            "entryPriceRange": entry_range,
            "entryPriceDefaults": default_entry_price_bands(bot_id),
            "entryPriceError": range_error,
            "tradeBudget": (
                f"{Decimal(str(BOT_TRADE_BUDGETS.get(bot_id, preferences.get('tradeBudget', config['defaultTradeBudget'])))):.2f}"
                if "budgetEnv" in config else None
            ),
            **({
                "dailyLiveOrderLimit": daily_limit,
            } if config["mode"] == "live" else {}),
        })

    return statuses


def log_path(bot_id):
    return LOG_DIR / f"{bot_id}.log"


def dashboard_event(message):
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print(f"[{timestamp}] {message}", flush=True)


def update_bot_settings(bot_id, settings):
    if bot_id not in BOTS:
        return {"error": "unknown bot"}, 404
    try:
        preferences = validate_bot_preferences(bot_id, settings)
        save_bot_config(ROOT, bot_id, preferences)
    except ValueError as exc:
        return {"ok": False, "message": str(exc), "bot": bot_id}, 400
    except OSError as exc:
        return {"ok": False, "message": f"Could not save settings: {exc}", "bot": bot_id}, 500
    return {"ok": True, "message": "Settings saved. They apply the next time this bot starts.", "bot": bot_id, "settings": preferences}, 200


def start_bot(bot_id, *, trade_budget=None, daily_live_order_limit=None, entry_price_range=UNSET_ENTRY_RANGE, expected_settings_fingerprint=None):
    if bot_id not in BOTS:
        dashboard_event(f"START failed | unknown bot: {bot_id}")
        return {"error": "unknown bot"}, 404

    config = BOTS[bot_id]
    try:
        entry_range = saved_entry_price_range(ROOT, bot_id) if entry_price_range is UNSET_ENTRY_RANGE else serialize_entry_price_range(entry_price_range)
        entry_rules = saved_entry_rules(ROOT, bot_id)
        preferences = configured_bot_preferences(ROOT, bot_id)
        if bot_id == NO_LIVE_BOT_ID and entry_rules is None:
            entry_rules = preferences['entryRules']
    except (OSError, ValueError) as exc:
        return {"ok": False, "message": str(exc), "bot": bot_id}, 400
    if expected_settings_fingerprint is not None and expected_settings_fingerprint != preferences_fingerprint(preferences):
        return {"ok": False, "message": "Settings changed since this page loaded. Refresh the dashboard and review them before starting.", "bot": bot_id}, 409
    budget = None
    if "budgetEnv" in config:
        try:
            budget = parse_trade_budget(
                preferences.get('tradeBudget', config["defaultTradeBudget"]) if trade_budget is None else trade_budget
            )
        except ValueError as exc:
            return {"ok": False, "message": str(exc), "bot": bot_id}, 400
    elif trade_budget is not None:
        return {"ok": False, "message": "This bot does not use a dollar budget", "bot": bot_id}, 400

    daily_limit = None
    if config["mode"] == "live":
        try:
            daily_limit = parse_daily_live_trade_limit(
                preferences.get('dailyLiveOrderLimit', MAX_LIVE_TRADES_PER_DAY) if daily_live_order_limit is None else daily_live_order_limit
            )
        except ValueError as exc:
            return {"ok": False, "message": str(exc), "bot": bot_id}, 400
    elif daily_live_order_limit is not None:
        return {"ok": False, "message": "Daily live order limits apply only to live bots", "bot": bot_id}, 400

    process = BOT_PROCESSES.get(bot_id)
    if process_running(process):
        if entry_price_range is not UNSET_ENTRY_RANGE and entry_range != BOT_ENTRY_PRICE_RANGES.get(bot_id):
            return {"ok": False, "message": "Stop the bot before changing its entry price range", "bot": bot_id}, 409
        current_budget = BOT_TRADE_BUDGETS.get(bot_id, config.get("defaultTradeBudget"))
        if trade_budget is not None and budget != current_budget:
            return {"ok": False, "message": "Stop the bot before changing its budget", "bot": bot_id}, 409
        if daily_live_order_limit is not None and daily_limit != BOT_DAILY_LIVE_LIMITS.get(bot_id, MAX_LIVE_TRADES_PER_DAY):
            return {"ok": False, "message": "Stop the bot before changing its daily live order limit", "bot": bot_id}, 409
        dashboard_event(
            f"START skipped | {BOTS[bot_id]['name']} already running | pid={process.pid}"
        )
        return {"ok": True, "message": "already running", "bot": bot_id}, 200

    LOG_DIR.mkdir(parents=True, exist_ok=True)
    if config["mode"] == "live":
        for other_id, other_process in BOT_PROCESSES.items():
            if BOTS[other_id]["mode"] == "live" and process_running(other_process):
                message = f"Stop {BOTS[other_id]['name']} before starting another live bot."
                dashboard_event(f"START blocked | {message}")
                return {"ok": False, "message": message, "bot": bot_id}, 409
        for other_id, other_config in BOTS.items():
            if other_id == bot_id or other_config['mode'] != 'live':
                continue
            external = runtime_status(other_id, status_dir=ROOT / 'data' / 'bot_status')
            if external.get('processAlive') and external.get('heartbeatAgeSeconds') is not None and external['heartbeatAgeSeconds'] < 300:
                message = f"Stop {other_config['name']} before starting another live bot."
                return {'ok': False, 'message': message, 'bot': bot_id}, 409
    env = os.environ.copy()
    env["PYTHONPATH"] = str(ROOT / "src")
    env.update(config.get("env", {}))
    env.update(bot_parameter_environment(preferences))
    # Explicit empty values keep inherited environment/.env overrides out of
    # bots using their strategy defaults. Each child gets only its own range.
    env[MIN_ENV] = entry_range['min'] if entry_range else ''
    env[MAX_ENV] = entry_range['max'] if entry_range else ''
    env[RULES_ENV] = json.dumps(entry_rules) if entry_rules is not None else ''
    if 'paperStopLossCents' in preferences:
        env[PAPER_STOP_LOSS_ENV] = preferences['paperStopLossCents']
    if budget is not None:
        env[config["budgetEnv"]] = f"{budget:.2f}"
    if daily_limit is not None:
        env["KALSHI_MAX_LIVE_TRADES_PER_DAY"] = str(daily_limit)
    if bot_id == NO_LIVE_BOT_ID and bot_id not in read_bot_settings(ROOT):
        try:
            save_bot_config(ROOT, bot_id, preferences)
        except OSError as exc:
            return {'ok': False, 'message': f'Could not save copied NO-only settings: {exc}', 'bot': bot_id}, 500
    if entry_price_range is not UNSET_ENTRY_RANGE:
        try:
            save_entry_price_range(ROOT, bot_id, entry_range)
        except (OSError, ValueError) as exc:
            return {"ok": False, "message": f"Could not save entry prices: {exc}", "bot": bot_id}, 500
    with log_path(bot_id).open("a") as log_file:
        process = subprocess.Popen(
            [sys.executable, str(ROOT / "src" / config["script"])],
            cwd=ROOT,
            env=env,
            stdout=log_file,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
    time.sleep(STARTUP_CHECK_SECONDS)
    return_code = process.poll()
    if return_code is not None:
        dashboard_event(
            f"START failed | {config['name']} exited immediately | return_code={return_code}"
        )
        return {
            "ok": False,
            "message": "bot exited immediately; check log",
            "bot": bot_id,
            "returnCode": return_code,
            "logFile": str(log_path(bot_id).relative_to(ROOT)),
        }, 409

    BOT_PROCESSES[bot_id] = process
    BOT_ENTRY_PRICE_RANGES[bot_id] = entry_range
    BOT_ENTRY_RULES[bot_id] = entry_rules
    if budget is not None:
        BOT_TRADE_BUDGETS[bot_id] = budget
    if daily_limit is not None:
        BOT_DAILY_LIVE_LIMITS[bot_id] = daily_limit
    dashboard_event(
        f"STARTED | {config['name']} | pid={process.pid} | log={log_path(bot_id).relative_to(ROOT)}"
    )
    return {"ok": True, "message": "started", "bot": bot_id, "pid": process.pid}, 200


def stop_process(bot_id, process):
    if not process_running(process):
        return

    dashboard_event(f"STOPPING | {BOTS[bot_id]['name']} | pid={process.pid}")
    os.killpg(process.pid, signal.SIGINT)
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        dashboard_event(f"STOP escalation | {BOTS[bot_id]['name']} | sending SIGTERM")
        os.killpg(process.pid, signal.SIGTERM)
        process.wait(timeout=5)

    dashboard_event(
        f"STOPPED | {BOTS[bot_id]['name']} | return_code={process.returncode}"
    )


def stop_bot(bot_id):
    if bot_id not in BOTS:
        dashboard_event(f"STOP failed | unknown bot: {bot_id}")
        return {"error": "unknown bot"}, 404

    process = BOT_PROCESSES.get(bot_id)
    if not process_running(process):
        dashboard_event(f"STOP skipped | {BOTS[bot_id]['name']} is not running")
        return {"ok": True, "message": "not running", "bot": bot_id}, 200

    stop_process(bot_id, process)
    return {"ok": True, "message": "stopped", "bot": bot_id}, 200


def stop_all_bots():
    for bot_id, process in list(BOT_PROCESSES.items()):
        stop_process(bot_id, process)


def json_response(handler, payload, status=200):
    body = json.dumps(payload).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def replay_response(query):
    bot_id, trade_id = query.get('botId', [''])[0], query.get('tradeId', [''])[0]
    if bot_id not in BOTS or not isinstance(trade_id, str) or not 1 <= len(trade_id) <= 160:
        return {'message': 'Choose a valid bot and trade for replay'}, 400
    try:
        service = REPLAY_SERVICES.setdefault(str(ROOT), ReplayService(ROOT))
        return service.replay(bot_id, trade_id, refresh=query.get('refresh', ['0'])[0] == '1', window=query.get('window', ['entry'])[0])
    except LookupError as exc:
        return {'message': str(exc)}, 404
    except (ValueError, OSError) as exc:
        return {'message': str(exc)}, 400


class DashboardHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/stats":
            json_response(self, build_payload())
            return
        if path == '/api/live-room':
            service = LIVE_ROOM_SERVICES.setdefault(str(ROOT), LiveRoomService(ROOT))
            try:
                json_response(self, service.response())
            except (OSError, ValueError) as exc:
                json_response(self, {'error': f'Could not read live room data: {exc}'}, status=500)
            return
        if path == "/api/results/status":
            json_response(self, result_sync_status())
            return
        if path == '/api/trades/day':
            query = parse_qs(urlparse(self.path).query)
            try:
                payload = read_day_trades(ROOT, query.get('botId', [''])[0], query.get('date', [''])[0])
                json_response(self, payload)
            except ValueError as exc:
                json_response(self, {'error': str(exc)}, status=400)
            except (OSError, csv.Error) as exc:
                json_response(self, {'error': f'Could not read daily trades: {exc}'}, status=500)
            return
        if path == '/api/trades/replay':
            payload, status = replay_response(parse_qs(urlparse(self.path).query))
            json_response(self, payload, status=status)
            return
        if path == '/api/decisions':
            try:
                service = DECISION_SERVICES.setdefault(str(ROOT), DecisionService(ROOT))
                json_response(self, service.response(parse_qs(urlparse(self.path).query)))
            except ValueError as exc:
                json_response(self, {'error': str(exc)}, status=400)
            except LookupError as exc:
                json_response(self, {'error': str(exc)}, status=404)
            except (OSError, sqlite3.Error) as exc:
                json_response(self, {'error': f'Could not read the decision index: {exc}'}, status=500)
            return

        if path == '/api' or path.startswith('/api/'):
            json_response(self, {'error': 'API endpoint not found. Restart the dashboard server if you recently updated it.'}, status=404)
            return

        requested = "index.html" if path == "/" else path.lstrip("/")
        file_path = (DASHBOARD_DIST / requested).resolve()
        if not str(file_path).startswith(str(DASHBOARD_DIST.resolve())):
            self.send_error(403)
            return

        if not file_path.exists() and "." not in requested:
            file_path = DASHBOARD_DIST / "index.html"

        if not file_path.exists():
            json_response(
                self,
                {
                    "error": (
                        "Dashboard build not found. Run "
                        "`cd dashboard && npm install && npm run build`."
                    )
                },
                status=404,
            )
            return

        body = file_path.read_bytes()
        content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        path = urlparse(self.path).path
        content_length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(content_length) if content_length else b"{}"

        try:
            body = json.loads(raw_body.decode() or "{}")
        except json.JSONDecodeError:
            json_response(self, {"error": "invalid json"}, status=400)
            return

        bot_id = body.get("botId")
        if path == "/api/results/refresh":
            payload, status = start_result_sync()
            json_response(self, payload, status=status)
            return
        if path == '/api/decisions/settlement':
            try:
                service = DECISION_SERVICES.setdefault(str(ROOT), DecisionService(ROOT))
                result = service.check_settlement(body.get('botId'), body.get('ticker'))
                json_response(self, result, status=202 if result['running'] else 200)
            except ValueError as exc:
                json_response(self, {'error': str(exc)}, status=400)
            except LookupError as exc:
                json_response(self, {'error': str(exc)}, status=404)
            except (OSError, sqlite3.Error) as exc:
                json_response(self, {'error': f'Could not check this recorded market: {exc}'}, status=500)
            return
        if path == "/api/results/cancel":
            payload, status = stop_result_sync()
            json_response(self, payload, status=status)
            return
        if path == "/api/bots/start":
            payload, status = start_bot(
                bot_id,
                trade_budget=body.get("tradeBudget"),
                daily_live_order_limit=body.get("dailyLiveOrderLimit"),
                **({"entry_price_range": body['entryPriceRange']} if 'entryPriceRange' in body else {}),
                **({"expected_settings_fingerprint": body['expectedSettingsFingerprint']} if 'expectedSettingsFingerprint' in body else {}),
            )
            json_response(self, payload, status=status)
            return

        if path == '/api/bots/settings':
            payload, status = update_bot_settings(bot_id, body.get('settings'))
            json_response(self, payload, status=status)
            return

        if path == "/api/bots/stop":
            payload, status = stop_bot(bot_id)
            json_response(self, payload, status=status)
            return

        json_response(self, {"error": "unknown endpoint"}, status=404)


def main():
    host = os.getenv("DASHBOARD_HOST", "127.0.0.1")
    port = int(os.getenv("DASHBOARD_PORT", "8765"))

    server = None
    selected_port = port
    for candidate_port in range(port, port + 20):
        try:
            server = HTTPServer((host, candidate_port), DashboardHandler)
            selected_port = candidate_port
            break
        except OSError as exc:
            if exc.errno != 48:
                raise

    if server is None:
        raise RuntimeError(f"No free dashboard port found from {port} to {port + 19}")

    print(f"Dashboard running at http://{host}:{selected_port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nDashboard stopping...", flush=True)
        stop_all_bots()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
