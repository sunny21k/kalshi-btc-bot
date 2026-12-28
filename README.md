# kalshi-btc-bot

## Live trading room

Open **Live** beside **Bots** in the top navigation, or go directly to `/live`.
The room watches the current BTC 15-minute market independently of the bots:
Coinbase BTC-USD, the market target and countdown, YES/NO bid/ask prices,
order-book depth, bot decisions, current-market orders, and ledger positions.
Opening the page does not start bots, submit orders, or reconcile trades.

The BTC chart offers sampled 5-second, 15-second, and 1-minute candles.
Switch to YES or NO to see contract quotes. Click a trade marker or row for
its existing details and replay. Earlier BTC samples can come from one labeled
bot recording; live quote history begins with the room monitor. Missing
observations stay empty. Live markers use order-attempt time because exact
exchange fill times were not recorded. Paper stop markers show entry and sale
at their separate timestamps.

Market data updates about every two seconds plus feed latency. Stale prices
retain their receipt times and are labeled delayed; they do not become new
candles. Open positions come from bot ledgers, rather than an account-wide
portfolio query. Quoted P/L uses the current sell bid, actual live fill cost,
filled quantity, and recorded fees. Missing live fill costs/fees, stale bids,
and expired markets leave quoted P/L unavailable. Exit fees and available fill
size are not modeled in that quote.

The demand-driven monitor pauses after roughly 25 seconds without a visible
Live page requesting data. It never changes bot lifecycles. Restart the
dashboard server once after updating to expose `/api/live-room`.

## Dashboard bot settings and details

**Settings** and **Bot Details** sit beside each bot's Start/Stop control.
Settings has three tabs: **Trading**, **Entry rules**, and **Entry checks**
(**Exits** for scalp). Trading includes the poll interval, entry budget, and
live daily cap where applicable. Entry checks let 15-minute bots configure
spread, confirmation polls, close cutoff, ask chase, BTC reversal, and matching
momentum. Scalp settings include contract quantity, allowed sides, cooldown,
entry cutoff, stop loss, and trailing activation/giveback. Scalp exit amounts
are dollars for the whole position, not cents per contract.

Open **Entry rules** to add, remove, reorder, enable, or edit
rules. Each rule has a name, maximum minutes remaining, minimum BTC
distance from target, buy side, minimum/maximum entry percentage, and an
optional three-move direction check. For example, change a rule to **3 minutes**,
**$25** distance, and a **75–90%** price band.

**Save settings** writes the selected bot's configuration to
`data/bot_settings.json` without launching a process. Each bot saves independently.
Stop and start a running bot to apply saved changes. **Restore defaults** loads
the original configuration into the editor; press Save settings to keep it.
The 15-minute bots select the first enabled rule matching time, distance, and
side, then require its price, direction, and existing strategy checks to pass.
Removing or disabling every rule stops new 15-minute entries. Scalp rules are
extra filters after its candle signal; an empty filter list preserves candle entries.

Settings are validated before saving and before launch. A start from a stale
dashboard configuration is rejected so the settings can be reviewed again.

The rule editor groups conditions as **WHEN**, **AND**, **BUY**, and **AT**
rows. The 15-minute bot workspace also shows each rule's last reported checks,
including observed values, blockers, lower-priority matches, and disabled rules.
Expand execution or market checks for confirmation, momentum, spread, and other
checks that the evaluator actually reached. Later checks stay unevaluated when
an earlier condition blocks the decision.

These observations are emitted by the saved-rule evaluator after the bot is
restarted with saved entry rules. Older or default-only processes may have no
rule observations. Stopped, stale, or errored processes show a previous sample.
Editing, adding, removing, or reordering conditions clears the draft's pass/fail
markers until an observation with that same configuration is available.
This reporting does not change strategy decisions or launch a bot.

Terminal launches can set `KALSHI_MIN_ENTRY_PRICE=0.75` and
`KALSHI_MAX_ENTRY_PRICE=0.90` together. These environment values use dollars
per contract, while the dashboard inputs use percentages. Dashboard launches
use the selected bot's saved preferences rather than inherited price overrides.

**Bot Details** and trade rows open floating detail cards. Scroll over the
page outside a card to scroll the background, or over the card to scroll its
contents. Close with Escape, the close button, or a click outside the card.

## Skipped trades and entry explanations

Open **Activity → Skipped Trades** to browse recorded decisions grouped by bot
and market. Filter by bot, entry status, settlement result, or search the ticker
and recorded blocker messages. Click a row for the reasons encountered, their
observation counts and time ranges, and the latest saved comparisons for each
reason. A market that later traded is separate from markets with no entry recorded.
Live rejections, zero fills, partial fills, and unverified submissions stay distinct.

Trade details now separate **why the bot requested an entry** from **order
execution**. New 15-minute entries save their decision reason, evaluated rule
checks, and market context beside the ledger. Restart updated bots to capture
this extra evidence. Older entries without it remain labeled unavailable;
current settings are not substituted for historical settings.

The explorer prepares an incremental index under `data/decision_explorer/` in
the background. It reads the per-bot replay logs, older shared shadow log, and
current ledgers without changing them. Shared logs retain unknown bot attribution.
“No entry recorded” describes the available observations, not proof of complete
market coverage. An entry signal without a corresponding current ledger is
labeled separately, including after historical resets. Settlement comes from
recorded local results; **Check market result** retrieves one missing final
result from Kalshi in the background and caches it locally. Missing or conflicting
results stay unknown. No hypothetical profit is added to trading performance.

## Trade replay

Click a trade row and choose **Replay**. The default **Full 15-minute market**
view spans the actual period's start through its close, with the entry marker
at its real time. Choose **±2 minutes around entry** for the closer view.
Play, pause, or scrub using 5-second, 15-second, or 1-minute sampled BTC candles.
The replay also shows the purchased contract's
bid/ask quotes, countdown, BTC distance from target, and matching decisions.

Historical shared logs cannot identify the exact bot and are labeled
**reconstructed**. Target prices and complementary quotes are inferred where
possible. Missing data stays missing. Sampled candle highs/lows do not include
price moves that happened between observations. Live markers use the logged
order-attempt time; exact exchange fill timestamps were not recorded.
Full-period boundaries use recorded close metadata, the market ticker in New
York time, or a recorded countdown. An unavailable boundary is reported rather
than replaced with a guessed period; the entry-centered view remains available.

Restart the updated dashboard to load replay. Restart a bot to begin its own
daily observation logs in `data/replay/<bot_id>/<UTC-date>.jsonl`. Existing bots
continue running their loaded code until restarted. Replay prepares an
incremental local cache in `data/replay_index.sqlite3`; initial preparation runs
in the background and leaves source logs and trade CSVs intact. Replay does not
submit orders or reconcile exchange results.

## YES/NO Paper Bot

Run from the project root with the virtual environment active:

```sh
PYTHONPATH=src python src/dual_paper_bot.py
```

This separate paper-only bot buys YES above the BTC target or NO below it:

- Within 4 minutes of close, at least $10 from the target.
- Within 5 minutes of close, at least $50 from the target.

It keeps the existing confirmation, momentum, spread, and entry-price checks,
skips the final 30 seconds, and makes at most one trade per market. Both
15-minute paper bots default to a $100 budget per trade, rounded down to whole
contracts: at $0.80, that buys 125 contracts for $100; at $0.83, it buys 120
contracts for $99.60. Live and scalp sizing are unchanged. Existing trades
keep their original quantities and P/L. Restart the paper bots to use the
new sizing. The
5-minute/$50 rule takes priority when both rules match. The 9-minute rule is
disabled. It cannot submit live orders, even with live trading enabled in the
environment.

Trades are stored in `data/dual_paper_trades.csv`. The original NO-only paper
bot and scalp bot can run alongside it with their own trade histories.

The YES/NO paper bot now defaults to a **13¢ stop loss per contract** from
entry to the purchased side's order-book bid. For example, an 85¢ purchase
triggers a simulated sale at 72¢ or lower. Change **Stop loss (¢ per contract)**
in that bot's Settings; 0 disables it. Save, then stop and start the bot to
apply the setting. Terminal launches use `KALSHI_PAPER_STOP_LOSS_CENTS`
(default 13). This applies only to the YES/NO paper bot.

The sale uses the observed bid and full logged quantity. Checks run before
the BTC feed request and continue in the final 30 seconds, while new entries
still obey their cutoff. Missing bid levels do not create a fictitious sale.
Polling delays, API errors or price gaps can make the loss larger than the
chosen threshold. Paper fills do not verify depth or include exchange fees.

After a sale, the ledger prevents re-entry in that market even after a
restart. The next market can trade normally. Sale price, time, reason and
realized P/L appear immediately in the table, trade popup and performance
totals. Later settlement records the actual market result without replacing
the sale's P/L. Existing historical P/L is preserved; only this ledger gains
the additional exit columns when the updated bot starts. Stop-loss monitoring
ends when the bot is stopped, and open positions are recovered on restart.

Restart `src/dashboard.py` and choose **15m YES / NO** to start or stop it and
see its independent stats. To settle completed trades and print performance:

```sh
PYTHONPATH=src python src/prediction_tracker.py
PYTHONPATH=src python src/performance.py
```

## Direction Paper Bot

`src/direction_paper_bot.py` is a separate paper experiment. It keeps the
4-minute/$10 rule. Its 5-minute/$50 rule additionally requires **three
consecutive BTC moves in the bought side's direction**: all rising for YES,
all falling for NO. Flat moves, a reversal inside that four-price window, or
insufficient observations block the strong rule. These are BTC price polls,
normally five seconds apart, rather than exchange contract prices or candles.
The existing price bands, spread filter, confirmations, final-30-second cutoff,
and one-entry-per-market rule still apply. The strong rule takes priority even
inside four minutes; it cannot bypass the direction check via the late rule.

```sh
PYTHONPATH=src python src/direction_paper_bot.py
```

It is forced to paper mode even if live trading is enabled in the environment.
The default budget is $100 before fees, with the usual editable paper budget.
Trades go to `data/direction_paper_trades.csv`, observations to
`data/direction_market_data.csv`, and dashboard output to
`data/bot_logs/btc15_direction_paper.log`. It has its own process lock and can
run alongside the other bots. Restart the dashboard to register it, then
choose **15m Direction**. The existing result-refresh button and performance
CLI include this bot's settlements and independent statistics.

### Inspect entry directions

New entries made by the updated runner save the BTC observations used at the
paper-entry or live-order decision in `<trade ledger>.entries.jsonl`, keyed by
trade ID. The main trade CSV schema and old rows stay intact. Click a trade
row or its ID to open details, including the BTC price, previous price, dollar
and percentage movement, source confidence, and saved price window when
available. Rising/falling refers to the BTC price movement; the purchased
YES/NO contract and final outcome are shown separately. Historical inferred
previous prices are reconstructed from the recorded BTC price and percent
change and are labeled as estimates. Live snapshots describe the decision,
not the exact exchange fill time. Existing bot processes must restart to
load observation recording.

Dashboard dollar amounts display two decimal places. Internal calculations,
CSV records, and execution prices retain their precision. Tiny nonzero chart
values can be marked below one cent rather than being presented as zero.

To inspect historical paper trades and filled live orders:

```sh
PYTHONPATH=src python src/trade_direction_audit.py
```

This writes `data/trade_direction_audit.csv` and does not edit input ledgers
or submit orders. It streams the market logs once and matches the ticker,
entry quote, and countdown where recorded. Only observations at most two
seconds **before** the entry are eligible. It uses `btc_change`, not the
strategy prediction, to infer movement. Interleaved logs lack a bot ID, so
historical directions are labeled **Inferred**. Conflicting matches are
**Uncertain**; absent evidence remains **Unknown**. Old logs cannot prove the
entire three-move window or reconstruct whether the new strategy would trade.
Saved entry observations take precedence and are labeled **Recorded**.

The dashboard reads this small report on its normal refresh instead of
scanning the full market log each time. Rerun the audit to include later old
entries. Use `--trades path/to/trades.csv`, repeatable `--market-data`, or
`--output` to choose other inputs and a report location. Unfilled or rejected
live attempts are excluded from purchases.

### Backtest the direction bot offline

Replay the recorded observations using a $100 entry budget:

```sh
PYTHONPATH=src python src/backtest_direction.py
```

Outputs are separate from all trading ledgers:

- `data/backtests/direction/report.md`: original versus direction-filtered rules,
  with counts, P/L, ROI, and breakdowns by rule and side.
- `data/backtests/direction/trades.csv`: every simulated entry and its price window.
- `data/backtests/direction/summary.json`: full results, source metadata, and exclusions.

This command is entirely offline and cannot place orders. It runs the current
YES/NO strategy and the new direction variant on the same reconstructed
5-second observation stream. It freezes input copies before replay, so running
bots may continue writing their logs. Snapshot sizes and hashes are recorded
with the results. It reads historical outcomes only for settlement,
sizes each entry from its recorded ask, and allows one entry per market per
variant. A missing outcome stays pending rather than becoming a win or loss.

Historical logs combine multiple bots and omit per-bot IDs, so this is an
**approximate replay**, not an exact reconstruction of the original processes.
Targets are recovered from earlier matching shadow observations and carried
forward only after becoming known. The backtest never fills in an earlier
target from a later observation. Conflicting target markets are excluded;
gaps over 30 seconds reset history and confirmation counters. Rows before
target observations became available cannot produce entries.

Gross P/L excludes fees and assumes the entire order fills at the quoted ask;
historical depth and actual slippage are unavailable. The report also shows
a hypothetical one-cent cost per contract, which is not an exchange fee quote.
Previously observed data is not an independent forward test.

Options include `--budget`, `--sample-seconds`, `--max-gap-seconds`, and an
explicit assumed total `--cost-per-contract`. Use `--output-dir` for separate
experiments, repeat `--market-data` and `--results` for custom inputs, or choose
the shadow file with `--shadow-data`. For example:

```sh
PYTHONPATH=src python src/backtest_direction.py --budget 100 --cost-per-contract 0.01 --output-dir data/backtests/direction_cost_test
```

### Compare saved live rules with late entry only

```sh
PYTHONPATH=src python src/backtest_late_entry.py
```

This offline comparison reads the saved YES/NO live settings and tests the
same rules with only `late_4m_10` enabled. It preserves the late rule's saved
price band and direction requirement, and replays new entry decisions rather
than filtering the existing trade ledger. Each variant can enter once per
market, using the saved entry budget and whole contracts.

The report includes estimated general taker fees, one- and two-cent adverse
fill scenarios, and results before and after November 1 in New York. The
chronological split is descriptive; these dates have already been observed
during strategy development. Historical depth and missed fills are unavailable,
so the simulation assumes full fills and cannot establish live profitability.

Results are saved in `data/backtests/late_only/report.md`, `trades.csv`, and
`summary.json`, including the exact rules and input snapshot hashes. The CSV
contains three execution scenarios for each simulated entry. Running bots,
settings and source ledgers stay untouched. Options include `--budget`,
`--split-date`, `--late-rule-id`, and `--output-dir`.

## NO-only Live Bot

Choose **Live bots → 15m NO Only** after restarting the dashboard. Its saved
configuration copies the running NO-only paper bot's rules, entry budget,
poll interval, and entry checks. Later edits are independent; paper history
and results are preserved. The new live profile starts with separate results
and remains stopped until you press Start and confirm the live settings.

The initial configuration copied on December 18 uses a **$100 entry budget
before fees**, with these NO-only rules in priority order:

- Within **5 minutes**, BTC at least **$50 below target**, NO ask **80–92¢**.
- Within **4 minutes**, BTC at least **$10 below target**, NO ask **77–90¢**.

It also copies the active spread, confirmation, momentum, reversal, and chase
checks. It permits one attempt per market across all live bots, uses immediate-
or-cancel orders, and holds actual fills to settlement. It does not add a
stop-loss exit. Review Settings before starting; a copied paper budget becomes
a real entry budget. Paper and live fills can differ.

The runner is `src/no_live_bot.py`. It reads its own saved dashboard profile
before loading strategy modules, and rejects any rule that permits YES buys.
With API credentials configured, it can also be started manually:

```sh
KALSHI_LIVE_TRADING=true PYTHONPATH=src python src/no_live_bot.py
```

All live bots share a process lock. Stop the existing live bot before starting
this one; paper bots can stay running. Orders use `bot_id=btc15_no_live` in
`data/live_trades.csv`, with independent dashboard stats and replay history.
Dashboard-started output goes to `data/bot_logs/btc15_no_live.log`.

## YES/NO Live Bot

`src/dual_live_bot.py` uses `late_4m_10` at **75–85¢** and `strong_5m_50` at
**80–92¢**, retaining the existing momentum, confirmation, spread, and chase
checks. The strong rule takes priority when both rules match, so a 75–79¢
strong-rule entry cannot fall back to the late rule. The 9-minute rule stays
disabled. Paper bots and the original live bot retain their own entry bands.
It is real trading. Its default entry budget is **$1 per trade**, separate from
the $100 paper default. Both budgets can be changed before starting a bot.
It holds filled contracts to settlement; there is no scalp exit or stop-loss order.

Compare the old 75¢ strong-rule minimum with the 80¢ minimum offline:

```sh
PYTHONPATH=src python src/backtest_direction.py --compare strong-min-80
```

The default $100-budget comparison is saved separately in
`data/backtests/live_80c/`. It uses the same approximate observation replay
and cost limitations described above. This comparison changes only the
strong-rule minimum, without adding the direction-paper bot's three-move filter.

Restart the dashboard, choose **YES / NO Live**, and use **Start** to enable it.
The dashboard asks for confirmation before starting real-money trading. To
start it from the terminal instead, with your Kalshi API credentials configured:

```sh
KALSHI_LIVE_TRADING=true PYTHONPATH=src python src/dual_live_bot.py
```

Without `KALSHI_LIVE_TRADING=true`, this entry point refuses to start. The
live bots share a process lock, so only one can run at
a time. Paper bots can continue running alongside a live bot.

All live orders remain in `data/live_trades.csv`; `bot_id=btc15_dual_live`
identifies this bot. Older rows belong to `btc15_live`. The dashboard and
`src/performance.py` report them separately. Live schema upgrades keep a backup
of the original CSV. Runtime output is in `data/bot_logs/btc15_dual_live.log`
when started from the dashboard.

The shared limits are the chosen entry budget per order excluding fees and
a configurable live order attempt cap per UTC day (default 30). There is no
daily loss stop; `KALSHI_MAX_DAILY_LIVE_LOSS` is no longer read and existing
values have no effect. Failed attempts count toward the daily
cap too. Logging happens before submission; uncertain submissions are not
automatically retried. Check the exchange using the logged `client_order_id`
if an order remains unverified without an `order_id`.

Run `src/prediction_tracker.py` or `src/live_execution.py` to reconcile actual
fills, fees, and settled P/L for all live bots. Recorded losses are retained
for reporting but do not block later orders. Invalid ledger timestamps or P/L
still require reconciliation before trading. Order
transport follows the [Kalshi V2 order API](https://docs.kalshi.com/api-reference/orders/create-order-v2).

Click any live trade for a prominent execution panel showing filled versus
requested contracts, the exact limit, recorded time-in-force, and any supplied
exchange reason. Rejections expand their saved error. Unverified submissions
stay unknown until reconciliation. New orders record the visible quantity at
the limit or better in the decision-time book, along with its timestamp; this
does not prove availability when the exchange received the order. Historical
responses without a reason cannot establish price movement versus insufficient
liquidity. Evidence is stored in `data/live_trades.csv.entries.jsonl`, keeping
the shared CSV schema compatible with already-running bots.

## Performance Charts And Calendar

Each bot has a **Bot Details** button beside its controls. Open it
to see its entry bands, BTC distance and timing rules, rule priority, momentum
checks, sizing, order behavior, and exits. Scalp details include configured
side restrictions, candle checks, cooldown, and total-position exit thresholds.
Descriptions are built from Python strategy constants and selected settings.

Newly started bots include a rule snapshot in their health data. While that
process is running, the dashboard shows its saved snapshot, including when
current launch settings differ. Older processes without a snapshot are
explicitly labeled as showing current-code rules. Restart the dashboard once
to expose rule details through its API; a bot captures a snapshot at its next
start. Viewing details performs no exchange requests or bot commands.

Each paper, live, and scalp bot has its own performance section above trade
history. Switch between daily bars and a cumulative P/L curve, and choose
Month, 7D, 30D, or All. Cumulative P/L is calculated within the selected
range. The monthly calendar highlights profit and loss days. Select a date
to open **Day trades** with every recorded entry or order attempt for that bot
on that New York date, including pending, rejected, and unfilled orders.
The day summary counts only completed paper results or verified actual live
P/L and fees. Scalp lists both OPEN and CLOSE events by event date; its summary
counts closes only. Click a row for details/replay, use the day arrows, or return
to **Overview** to select another date. Day history reads the full CSV, beyond
the recent-trades limit, and includes saved entry evidence and historical
inference labels. It performs no exchange requests or ledger writes.
Month arrows change both the calendar and the chart range.

Additional range statistics include average P/L per trade, profit factor,
best/worst day, and settled fees or paper ROI.
Fees are already included in live net P/L and are not subtracted twice.

All dates use `America/New_York`, including daylight-saving transitions.
The 15-minute ledgers are grouped by entry date because settlement timestamps
are not recorded. Scalp results use close date. Live charts include only
positive filled quantities with verified actual P/L and fees; pending,
rejected, and unfilled orders are not plotted as profits. Paper charts use
settled results. Invalid dates/P&L and duplicate records are excluded and
reported. Pending counts refer to the bot's full history. Charts read all
eligible history, not just the recent-trades table, without modifying any CSV.

The layout uses a full-width analytics section, stacks chart/calendar on
narrow screens, and keeps trade tables horizontally scrollable. The chart
bundle is lazy-loaded separately from the bot controls.

Run analytics tests with `python -m unittest discover -s tests` and, from
`dashboard`, `npm test`. Rebuild the frontend with `npm run build` after changes.
See [the frontend guide](dashboard/README.md) for the component structure and
where to make dashboard changes.

The root page (`/`) is **Crossline**, a shared home for Sports research and
Trading. **Baseline** at `/sports` opens a research desk with a player browser,
central game chart, filters, and game log, starting with NBA betting research.
The `/sports/nba` workspace loads daily NBA matchups, both team rosters, and
selected-player game logs from public ESPN feeds. Player photos use the headshot
URLs returned by the roster feed, with silhouettes for missing or failed images.
Utility icons use monochrome silhouettes. Sportsbook odds are not connected; comparison lines
are entered manually. Filters include preset/custom game counts capped at 200,
Max with the same limit, year-only
season choices plus All available seasons, and H2H against the upcoming opponent.
Searchable group tabs organize expandable filter tiles; applied tags above the
chart each have an X to remove their restriction. The game rail and page scroll
independently. Hover or focus a chart bar for
game dates, opponents, minutes, prop results, scores, and margins; click it to
keep the details below the chart. Opponent logos and dates fit the chart's
available width and remain in the game log. Missing sportsbook closing lines are labeled rather
than inferred from the editable comparison line. **Marketdesk** at `/trading`
contains the existing trading landing, `/trading/bots`, `/trading/live`, and
`/trading/info`. Each area has a distinct logo and name. Old `/bots`, `/live`,
and `/info/*` links still work. The shared and sports pages do not load bot
statistics or send commands. Both themes use stronger text
contrast, larger labels, and clearer table spacing. The landing page pairs a
system serif with compact workspace tables. The workspace uses matte charcoal
and crisp white surfaces, with blue, copper, and teal area accents and monospace
prices and P/L. Moderately rounded panels and controls share one shape scale
across the home pages, Sports, and Trading. Short transitions respect reduced
motion and keep live numbers and drag positions immediate.
In sports, green marks results matching the selected Over or
Under and red marks misses. Chart line labels support vertical
dragging in 0.5 steps, with keyboard controls and custom filter menus.
Minutes has a two-handle range from 0 to the player's maximum in the available
season log. The wider filter panel matches the chart height and animates when
opened or closed.

The header includes an **Info & FAQ** page with a bot guide, searchable
questions, and release history. A subtle footer link shows the version.
Changed frontend builds advance the patch version automatically; rebuilding
unchanged source keeps the same version. Same-day changes share one entry in
What's New with the latest version number. See the frontend guide for release
notes and larger version bumps.

## Entry Reasons And Bot Health

Each bot's control panel includes **Why no trade?** and **Bot health**. Entry
reasons come from the bot's actual latest strategy evaluation. The dashboard
also checks the local ledger for an existing entry in that market and the
shared live attempt cap (including rejected and unfilled attempts, by UTC day).
Scalp observations show candle-history waits, cooldowns, and open-position exits.
The context row shows time left, BTC distance from target, asks, and spread.

Health shows the process, heartbeat, last received BTC price and its age, current
activity, and the latest API error. Recovered errors remain available to inspect.
A running process with an old heartbeat or price is marked stale, and old
decisions are labelled as historical. Diagnostics are local atomic snapshots in
`data/bot_status/`; they do not change strategy rules, make exchange requests,
or modify trade ledgers. A failed snapshot write does not stop trading.
Bots started in a terminal report health too; stop those in their own terminal.

After installing this feature, **restart the dashboard and each bot once** to
load the new code. Refreshing the browser alone cannot enable bot telemetry.

## Refresh Results

Click **Update results** in the dashboard header to check actual live fills,
exchange fees, net P/L, both 15-minute paper ledgers, and completed predictions.
This runs the same refresh pipeline as `PYTHONPATH=src python src/prediction_tracker.py`,
in the background without stopping or restarting any bots. It never submits,
retries, or cancels orders. Each completed check is saved immediately, so the
dashboard's normal polling can display new fees and P/L during the scan.

The button shows **Updating...** and a running check count while active.
Use **Stop refresh** to stop only this dashboard refresh after the current
check finishes and saves. Already saved updates are kept; unchecked trades are
unchanged. The dashboard reloads stats after stopping or completing the job.
A completion message reports
new settlements; **Refresh errors** lists failed checks. Missing fees or
unfinalized markets keep net P/L pending rather than estimating it. A failed
check does not prevent other trades from updating. Repeated clicks reuse the
active job, and the CLI and dashboard share a tracker lock.

For terminal refreshes, Ctrl+C also keeps results saved so far and releases the
tracker lock. Stopping early does not mean all trades have been refreshed.

Paper and live settlement writes merge into their latest ledgers under file
locks, preserving entries appended during exchange lookups. After installing
this update, restart the dashboard and any older bot processes once to load
the new code. Subsequent results refreshes do not require a bot restart.
Normal five-second dashboard polling only reads local stats; it does not
start exchange reconciliation on its own.

## Trade Budgets

Each 15-minute bot has an **Entry budget ($, before fees)** input above Start.
Enter the maximum entry cost for each trade, then start the bot. Live starts
require confirmation of that amount. Stop a running bot before changing its
budget; editing settings never resizes an existing position or changes old CSV
rows. The scalp bot's sizing is unchanged.

Sizing rounds down to whole contracts: $1 at $0.80 buys 1 contract for $0.80;
$100 at $0.80 buys 125 for $100; $100 at $0.83 buys 120 for $99.60. Exchange fees
are additional. Immediate-or-cancel live orders can fill fewer contracts or none.
The daily order cap does not increase when you increase the budget. Without a
daily loss stop, losses across multiple entries are not limited by a daily P/L threshold.

For terminal starts, set `KALSHI_LIVE_TRADE_BUDGET` (default `1.00`) or
`KALSHI_PAPER_TRADE_BUDGET` (default `100.00`). For example:

```sh
KALSHI_LIVE_TRADING=true KALSHI_LIVE_TRADE_BUDGET=100 PYTHONPATH=src python src/dual_live_bot.py
```

## Daily Live Order Limit

Stop the live bot, change **Daily order limit (UTC)** in its dashboard controls,
then start it again. Select **No daily cap** to disable only the attempt cap.
The live-start confirmation displays the selected limit, including when disabled.
The default is 30; invalid, negative, or fractional limits are rejected.

For terminal starts or a dashboard default, set `KALSHI_MAX_LIVE_TRADES_PER_DAY`
in `.env` or the process environment: a positive whole number sets the cap,
and `0` disables it. Restart the dashboard and bots after changing `.env`.
For example, this changes the cap to 60 for this terminal launch:

```sh
KALSHI_LIVE_TRADING=true KALSHI_MAX_LIVE_TRADES_PER_DAY=60 PYTHONPATH=src python src/dual_live_bot.py
```

Attempts already logged today still count across live bots; restarting or
switching bots does not reset the count. Failed and unfilled orders count too.
The counter resets at midnight UTC, not local midnight. Changing or disabling
the cap does not change the entry budget, one attempt per market, price checks,
or uncertain-submission protection. Disabling the cap allows more total
spending, with no daily trade-count or daily P/L limit.

## Live Entry Troubleshooting

Paper entries are simulated; a live signal is not proof of a filled order.
The live log now reports `LIVE ORDER FILLED`, `PARTIAL`, `UNFILLED`, or `UNKNOWN`.
`LIVE ENTRY SKIPPED` identifies an earlier attempt and its bot/outcome; it does
not automatically retry rejected, unfilled, or uncertain submissions.

Kalshi HTTP errors include the exchange's validation message when available.
Already-quarantined non-order fragments remain in the CSV but do not break date
checks. A real order with an invalid date or P/L still blocks trading until it
is reconciled. Dated malformed rows still count toward the daily attempt cap.

Stop and restart a bot after code updates to load the new code. Old orphaned
processes started before process locking was added may still run outside the
dashboard controls; stop those separately before starting the current live bot.
