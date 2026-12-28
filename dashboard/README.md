# Dashboard frontend

React, TypeScript, Tailwind, and Vite. The Python dashboard server serves the
production build and `/api` endpoints.

```text
src/
  main.tsx                 React entry point and stylesheet import
  App.tsx                  Shared home / Sports / Trading routes and selected bot
  api/                     Typed HTTP requests
  hooks/                   Data polling, bot actions, navigation, theme
  content/help.ts          Getting started, bot guide, FAQ
  components/
    bots/                  Workspace, controls, health, risk notes
    home/                  Shared research hub, area selector, demo graphics
    sports/                Baseline NBA desk, player browser, filters, chart, game log
    ui/                    Custom select menus, draggable lines, contextual images
    trading/               Marketdesk landing and existing trading entry points
    info/                  Product guide, searchable FAQ, releases
    layout/                Page links, header, bot sidebar, footer
    performance/           Lazy-loaded chart, calendar, daily trade tab, statistics
    results/               Result-refresh progress and errors
    stats/                 Summary panels and reusable metrics
    trades/                Trade tables, entry movement, accessible detail dialog
  types/                   Bot, trade, dashboard, and performance contracts
  lib/                     Data normalization, performance, navigation, releases
  utils/                   Shared formatting helpers
  styles/index.css         Shared palette, layout, and component styles
tests/                     Offline frontend regression tests
scripts/                   Build and release version management
release.json               Current version, source fingerprint, release history
```

`App` connects the hooks to presentation components. Components own local UI
state such as the selected chart range or an editable budget. HTTP calls live
in `api/dashboard.ts`; importing or rendering components does not start a bot.
The bot-actions hook retains input validation and the live-money confirmation.
The chart library stays behind the `BotPerformance` lazy-loading boundary.

`RuleMonitor` renders the 15-minute evaluator's reported conditions without
recomputing trading signals in the browser. `lib/ruleEvaluation.ts` matches
the entire ordered rule configuration before showing observations on an edit
draft. Missing checks remain unknown; old samples and pending saved settings
are distinct from live observations. `EntryRuleEditor` keeps numeric editing,
priority controls, and the existing save endpoint in a condition-row layout.

For an isolated visual fixture, run the Vite development server and open
`/tests/visual/rule-builder.html`. Its save request is intercepted in that
page and updates only its local sample state; it never calls the bot server.

`components/bots/BotDetails.tsx` renders the server-provided rule profile in a
floating popup opened from each bot's control panel. Rule text comes
from `src/bot_rules.py` in the repository root, using strategy constants and
runtime settings. Running rule snapshots and current-code fallbacks are
labeled separately; the frontend does not maintain another copy of thresholds.

Click a trade row or its ID button to open its floating detail card. Escape,
the close button, or a click outside dismisses it. Background scrolling stays
available for both cards. `lib/entryMovement.ts` derives
the displayed BTC movement details from saved observations; historical
reconstructions stay labeled as inferred. Currency presentation uses two
decimals while numeric source data stays unchanged.

`components/trades/TradeReplay.tsx` loads a read-only replay only when its tab
is opened. The full market option spans the actual 15-minute period; the close-up
option shows two minutes on each side of entry. `ReplayChart.tsx` draws sampled BTC candles and contract
quotes; `lib/tradeReplay.ts` aggregates only observations revealed by the playback
cursor. The API prepares a local incremental observation index in the background.
Missing samples remain gaps, and legacy shared logs stay labeled reconstructed.
Timeline bounds, candle widths, seeking, and market clock ticks follow the
selected period; playback is not fixed to a four-minute span.

The Activity sidebar opens `components/trades/DecisionExplorer.tsx`. Its
`/api/decisions` GET requests query the background incremental index implemented
in `src/decision_history.py`. Repeated observations are grouped by bot, market,
action, side, strategy, and reason. Filters and pagination operate on market
records rather than individual polling rows. Shared legacy logs remain a separate
unknown-bot source. The optional `/api/decisions/settlement` action checks only
one recorded market’s final result and does not reconcile or submit orders.

`lib/decisionReasons.ts` formats recorded rule comparisons and distinguishes
entry signals from actual execution. `DecisionReason.tsx` renders those facts
in trade and market detail cards. New entry sidecars preserve their exact
evaluation; missing historical checks stay unavailable. Use the isolated
`/tests/visual/decision-explorer.html` preview to check light/dark styling and
filters with mocked requests, without reaching the bot server.

`components/bots/BotSettings.tsx` edits saved preferences in a separate popup.
Its Trading, Entry rules, and Entry checks/Exits tabs keep their drafts when
switching sections. Settings and Bot Details are labeled actions beside Start/Stop.
`EntryRuleEditor.tsx` and `lib/botSettings.ts` manage rule forms and validation.
`BotParameterFields.tsx` provides polling, entry checks, and scalp sizing/exit
controls. The backend validates these in `src/bot_parameters.py` and passes
them to the selected child process. Scalp exit values use whole-position dollars.
Saving posts to `/api/bots/settings` and does not start or stop a bot. The Python
runner receives its saved configuration on its next launch. Start requests include
the reviewed settings fingerprint so a stale page cannot launch changed rules.

To change a table, edit `components/trades/`. To change a bot's control panel,
edit `components/bots/BotControl.tsx`. Financial calculations belong in
`lib/performance.ts`, and shared API shapes belong in `types/`. Python trading
and execution logic remains in the repository's root `src/` directory.

The `/live` route lazy-loads `components/live/LiveRoom.tsx`. It uses a separate
`useLiveRoom` poll rather than the full performance-statistics payload. The
room is split into `MarketChart`, `MarketDepth`, `RoomBotActivity`, and
`RoomTrades`; calculations and marker timestamps live in `lib/liveRoom.ts`.
`src/live_room.py` supplies market data through a demand-driven read-only
worker. BTC and book receipts have separate timestamps, and missing/stale data
never creates a fresh price observation. Open ledger positions and quoted P/L
are separate from verified account holdings and realized P/L.

`lib/orderExecution.ts` separates recorded exchange cancellation reasons from
decision-book observations. Unfilled details compare the requested quantity,
displayed size, and price headroom, and show the quote/order/exchange timestamps
when available. A thin snapshot does not prove why zero contracts filled; an
adequate snapshot does not guarantee a later match. Timestamp intervals are
not labeled as measured network latency. The UI makes no extra exchange calls.

For a safe visual preview, open `/tests/visual/live-room.html` through Vite.
It renders labeled sample data, supports theme/chart/mode controls, and cannot
send market or order requests.

From this directory:

```sh
npm test
npm run build
```

For frontend development, `npm run dev` proxies `/api` requests to the existing
Python dashboard at `http://127.0.0.1:8765`. Rebuild after frontend changes when
using the Python server's production dashboard, then refresh the browser.

## Pages and help content

The root **Crossline** page (`/`) combines Sports research and Trading. Each
area has its own name, native vector logo, context navigation, title, and favicon:

| Area | Route | Purpose |
| --- | --- | --- |
| Crossline | `/` | Shared home and area selection |
| Baseline | `/sports` | Sports research desk, starting with NBA betting |
| NBA research | `/sports/nba` | Daily matchups, team rosters, season/H2H filters, manual comparison lines |
| Marketdesk | `/trading` | Trading research and bot landing |
| Bots | `/trading/bots` | Existing paper and live bot workspace |
| Live market | `/trading/live` | Existing BTC monitor |
| Trading help | `/trading/info` | Bot guide, FAQ, and release history |

Names and area URLs live in `src/content/brands.ts`; SVG marks live in
`BrandMark.tsx` and `public/brands/`. `usePageIdentity` updates the browser title,
description, and favicon. `/bots`, `/live`, and `/info/*` remain valid aliases
for existing bookmarks; new links use the `/trading` paths. Unknown sports or
trading routes show a not-found page and never load bot data.

The sports area reads public ESPN JSON feeds for NBA schedules, team rosters,
and player game logs. `api/nba.ts` handles public, credential-free requests,
10-second timeouts, a bounded five-minute cache, and explicit refreshes.
`lib/nbaFeed.ts` normalizes provider data into the shared sports types.
The date defaults to New York today, with previous/next-day navigation.
Each matchup expands into both team rosters; search checks player and team
names. All supplied players are shown, including reported injury statuses.
Roster rows and the selected-player header use the headshot URLs supplied by
ESPN. Only HTTPS ESPN NBA headshots are accepted; absent or failed photos show
a silhouette. Rows load photos lazily and reserve their dimensions while loading.
Rosters are not confirmed lineups or a list of players with sportsbook props.
The first game opens by default; other matchups stay available below it.

Roster loading is limited to four simultaneous requests, with per-team errors
and retry controls. Selecting a player fetches their season game log. Dates,
scores, minutes, points, rebounds, assists, and made threes come from the feed;
DNP rows are excluded. Competitive logs include regular-season, play-in, and
playoff rows supplied by the provider; preseason rows are used only for a
selected preseason matchup. Only games before the selected matchup's tipoff
are used. A missing history remains empty with an explanation.
The default window is Last 20. Presets, custom counts, and Max apply to the
selected season scope; every sample, including Max, is capped at the most recent
200 observations. Full source histories remain available for H2H, rest context,
and slider bounds. Year-only season buttons display actual NBA year pairs relative to the
selected matchup; All loads the available career. Season requests use distinct cache keys;
responses reporting another season are rejected. Season changes cancel stale
requests and clear the selected game details. Charts keep every bar within the available panel width, including Max.
The SVG uses the measured container width; increasing the game count narrows
the bars rather than expanding the plot. Team/date labels are sampled according
to the measured frame width with at least 54px between labeled bar centers;
there is no game-count cutoff. Value labels also depend on available slot width.
Full details remain available through hover, keyboard
focus, the selected-game view, and the game log.

H2H resolves the opponent from the selected player's team and matchup, then
matches game logs by provider team ID. It filters opponent history before
applying Last 5/10/20; minutes and location still apply afterward. H2H is
unavailable without a valid scheduled opponent. `lib/nbaFilters.ts` owns season
labels and opponent resolution. `lib/nbaChartLayout.ts` owns fitted chart
slots and density-aware axis labels.

The Minutes tile shows its active range. Clicking it opens the two-ended
half-minute slider; closed tile controls are hidden and cannot receive focus.
Reduced motion disables reveal animations.
Minute ranges are remembered separately for each player and season. Reset
restores Last 20, the current season, all opponents, and full minute bounds.

The left rail retains its original taller list: up to 70dvh, capped at
760px on desktop, and 390px on small screens. Its keyboard-focusable game
list scrolls independently, with normal document scrolling and scroll chaining
remaining available. There is no dynamically shortened outer-panel height or
reserved scrollbar gutter. No global wheel handlers intercept navigation.

Manual comparison lines start blank; sportsbook odds and closing lines are
not connected or inferred. Provider data is never replaced by demo stats.
`content/nbaDemo.ts` remains an explicit fixture for component tests.
Sports requests never call account, order, or trading endpoints.
Data sources: [ESPN NBA schedule](https://www.espn.com/nba/schedule) and
[public roster JSON](https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/2/roster).
No API keys are needed for this prototype. A paid-provider adapter belongs in
the backend so future BALLDONTLIE or odds API keys stay out of client bundles.

`/sports` opens the research desk directly; `/sports/nba` opens the same NBA
workspace with its own page title. `NbaResearchPage` owns the selected profile,
stat, comparison line, filters, and selected game. `NbaPlayerBrowser`,
`NbaPlayerSummary`, `NbaFilters`, `NbaStatChart`, and `NbaGameLog` render the
individual sections. Chart bars and game-log buttons select the same game;
bars support Enter and Space. Over/under percentages describe the filtered
recorded games, including on-line results in the displayed sample count.
Hovering or focusing a bar opens `NbaGameTooltip` with the selected statistic,
game date, opponent, minutes, final score, and winning/losing margin from the
player's team perspective. The preview stays inside the viewport, supports
Escape, and remains visible when the pointer moves onto it. Click, Enter, or
Space selects the game and opens the same details below the chart; the game
log selects the same view. Previewing does not change the selected game.
Opponent logos, home/away matchup labels, and calendar dates sit below each
bar. `NbaGamePreview` keeps the hover card compact; `NbaGameDetails` renders the
full selected record below the chart. The 252px preview follows the cursor over
a bar, with at most one position update per animation frame and edge-aware
placement. Leaving the bar freezes its position so the card can be hovered.
Keyboard and touch previews stay anchored to the bar. Escape and outside clicks
dismiss previews; page scrolling dismisses cursor previews. The body portal
uses the same neutral sports palette. `styles/sports-preview.css` owns the
compact card styles. Its fade respects reduced motion; cursor tracking stays
immediate.

`NbaGame` accepts optional date, opponent, score, and metric-specific sportsbook
closing quotes. Missing fields say they were not recorded. Closing quotes keep
their book name, line, Over/Under odds, and recorded/example source; the editable
comparison line never substitutes for a sportsbook closing line. Test fixtures
retain explicitly synthetic dates and scores. Real player records have no sportsbook quotes until an odds source is connected.
`lib/nbaGameDetails.ts` owns date, score, quote, and preview placement helpers.
Example fixtures use NBA logos cached under `public/teams/nba/`. Recorded
games and schedule cards use validated ESPN CDN logo URLs returned by the
provider. Player photos use `NbaPlayerAvatar`; sports utility icons and missing
player photos use `SubjectSilhouette`, with filled monochrome SVG shapes that
follow the current theme. No headshot API key or additional subscription is used.

Desktop uses a 256px player browser (240px on smaller desktops), a central
chart, and a filter drawer. The browser uses larger player names, 36px photos,
game headers, and search/date controls, with its independent list scrolling retained.
The compact drawer uses inline labels, 26px segmented controls, year-only
season buttons plus All, 5/10/20/Max presets, and a +/- custom game count (1–200).
Max and held button changes obey the same 200-game limit. Filter tiles fit three
per row; their controls still expand across the full drawer width.
Holding either count button makes an immediate single step, pauses for 420ms,
then accelerates with a capped rate (at most four games per 140ms repeat).
Release, cancellation, blur, hiding the page, boundaries, and unmount stop repeat
work. Keyboard activation uses the same hold behavior without duplicate clicks.
All seasons discovers the player's available NBA seasons from the provider and
loads them with at most three parallel requests, progress updates, cancellation,
and an explicit warning if any season fails. Histories keep pre-tipoff bounds,
deduplicate event IDs, and reindex selection IDs after chronological merging.
Over/Under
shares a row with the half-step comparison line; Location uses All/Home/Away
segments. The amber line field accepts a typed value; pressing + on an empty
field starts a manual 0.5 line and reveals the chart's drag handle. Player hit
counts use a compact matched / total format, and roster rows have subtle dividers.
The matching-game summary stays anchored at the bottom.
The drawer stretches to the chart's height when shown beside it; its controls
scroll internally if needed. Stacked layouts keep their natural height.
Home/away splits and the game log sit below the chart.
`content/nbaTeamColors.ts` holds configurable display colors for all 30 teams
and common ESPN abbreviation aliases. Roster headings, selected player rows,
photo borders, and opponent labels share these accents. The selected player's
56px photo anchors the header; a smaller team logo sits with the team name below
the player's name, with a team-code fallback if missing. The hit-rate block uses
a prominent percentage and readable matched / total figures, switching to a
full-width strip when the chart is narrow.
Prop outcomes retain
their Over/Under colors.
Below Location, a thin divider introduces a searchable filter browser. Larger
All filters / Matchups / Workload / Shots tabs group clickable Minutes, Player
B2B, Head to head, FGA, and Defense / position tiles. Each available tile opens
its controls without changing its value. Active values stay marked on tiles,
including when switching categories or collapsing the drawer. Player B2B filters
consecutive calendar-date appearances using the complete unfiltered player log,
not the team's schedule. FGA uses two independent range handles in whole attempts,
remembered per player/season, with both bounds inclusive. Its maximum comes from
the complete selected history. It applies alongside Minutes/Location after the
selected lookback. Missing FGA is excluded only when a range restriction is active;
unavailable controls are disabled. Defense-versus-position ranks are explicitly
unavailable until an opponent defensive-data source is connected.
Applied filter tags above the chart show the selected season, sample, location,
H2H, minutes, B2B, and FGA restrictions. Comparison lines stay in the Line control
and chart rather than becoming Applied tags. Each X removes only its
filter: season expands to All, game count to Max, ranges to their full extent,
and optional restrictions to off. Clearing the season preserves active minutes
and both FGA bounds while switching the data scope. Reset restores the defaults.
Chart changes preserve stable event identities: added bars grow in, removed
bars fade/shrink out, and remaining bars move into their new positions. Motion
uses a short bounded Web Animations transition; large logs crossfade as a group
to limit animation work. Removed snapshots are decorative and cannot intercept
input or receive focus. Resizing only updates layout, and reduced-motion users
receive immediate chart updates.
Filters remain mounted while
closing, with width, opacity, and slide transitions. Closed controls are inert
and hidden from assistive technology. Reduced-motion preferences disable the
transitions. At narrower widths, filters move above the chart. The game list keeps its
own compact scroll area.
The Position filter has been removed. Location segments preserve the existing
all/home/away filter values. Other custom menus support arrows,
Home/End, type-ahead, Enter, Escape, and
outside-click dismissal. `SelectMenu` and its shared styling live in `ui/` and
`styles/ui.css`.

Minutes uses two draggable endpoints instead of a minimum-only cutoff. Its
scale runs from 0 to the selected player's highest minutes in the complete
available season log. Lookback, H2H,
location, and selected minutes do not change the scale maximum. Both endpoints
are inclusive; handles cannot cross or leave the player's range. Keyboard
controls work through the two labeled range inputs. Ranges are remembered per
player and season while the desk is open; Reset restores the full range.
`lib/minutesRange.ts` owns limit and clamping logic, and `MinutesRangeSlider`
owns the two-handle control.
Controls use half-minute steps. A fractional recorded maximum rounds up to the next half-minute for the
slider limit so the default range still includes that game. Recorded minutes
and statistical averages retain their original precision.

After entering a manual line, drag the chart's amber line label vertically to
change that comparison line. Each 8 pixels changes it by 0.5, within 0–200.
Arrow keys adjust by 0.5; Page Up/Down adjusts by 5. Pointer capture preserves
the drag outside the box, and a cancelled gesture restores its starting value.
Edits are remembered per profile/stat while the desk is open. Reset restores
a blank comparison line and the filters for real roster players. `LineScrubber` uses the shared bounds and
drag/keyboard calculations in `lib/lineDrag.ts`.
Research line inputs, defaults, and drag values use 0.5 increments. All drag
controls use the hand pointer cursor. The middle panel has an inline averages
row and a compact filter drawer with grouped, expandable controls.
Help also works while the bot API is unavailable. Link directly to questions
with `/trading/info/faq` or release history with `/trading/info/updates`. The quiet version link
in the footer opens that history. Internal links use browser history without
reloading the app; Back/Forward and opening links in new tabs still work. Both
Vite and the Python server serve the app for direct page requests and refreshes.

Edit `src/content/help.ts` for guide text and questions. This release still
uses your local bot server; public accounts and shared hosting are not included.

## Versions and release notes

The starting release is **v1.0.0**. `npm run build` records a fingerprint of
frontend source, public assets, and page/build configuration. Changed content
advances the patch version (for example, v1.0.0 → v1.0.1). Rebuilding the same
content keeps the version. Live data refreshes and the development server do
not advance it.

Add a meaningful release note with a build:

```sh
npm run build -- --note="Added trade search"
```

Use minor releases for larger features and major releases for breaking changes:

```sh
npm run release:minor -- --note="Added the strategy workspace"
npm run release:major -- --note="Introduced new account settings"
```

Repeat `--note` to add multiple release notes. Builds on the same New York
calendar date update one release entry, combining distinct notes and retaining
the latest version number. A later date creates another entry. Without notes,
changed builds get a generic dashboard-update note. Explicit minor/major releases advance
the version even if the source fingerprint is unchanged.

`release.json`, `package.json`, and `package-lock.json` stay synchronized. If
compilation fails, the build restores their previous contents. Commit these
files with the source changes and rebuilt `dist/` assets.

For intermediate UI checks without recording a release:

```sh
npm run build -- --no-version
```

## Appearance and loading

`src/styles/theme.css` defines the light and dark palette. Performance charts
use `charts.css`; live candles and replay use `market-charts.css`. Shared
loading, dialogs, motion, and workspace styles each have their own stylesheet,
imported by `main.tsx`. Keep the import order when changing the palette.
`readability.css` follows the workspace styles to enlarge labels and separate
table columns in both themes. `terminal.css` applies monospace numeric styling
and compact, flat surfaces. `home.css` owns the responsive editorial landing
page and its sample rule table. System font stacks avoid external font requests.

Shared shape tokens in `theme.css` use 12px panels, 7px controls, 10px menus,
and 14px dialogs, with smaller inset and chart details. Tables keep their
compact spacing; underline tabs stay square. Shared motion durations are
130–240ms. Hover colors, menus, page changes, and dialogs ease into place;
numbers and drag positions update immediately. Reduced-motion preferences
disable these transitions.

The shared home uses blue accents, Sports uses copper, and Trading uses teal.
Both themes keep neutral surfaces and visible semantic colors. NBA results
matching the selected Over or Under are green; misses are red. Selecting Under
flips the chart, labels, legend, and game-log colors together. Trading uses
green for profit and red for loss. Exact-line results use amber. A blank line
leaves the chart neutral instead of marking games as unders. Brand accent,
tint, and foreground tokens live alongside the shared palette in `theme.css`.
Split headings inherit their parent text color in both themes. The NBA desk
uses neutral charcoal/white surfaces; brand accents stay on navigation and
controls, with green/red reserved for result comparisons.
Small basketball, Bitcoin, player, and ledger illustrations are local SVG
assets under `public/illustrations/`, rendered through `SubjectImage` with
fixed dimensions and decorative alt text beside descriptive labels.

The Marketdesk landing uses a native trading-interface hero, the trading brand
mark, and three local interactive examples in
`components/home/`: market playback, entry-price checks, and a dated ledger.
Examples are labeled, use no real account data, and make no API requests.
Playback starts only after a click; decorative motion honors reduced-motion
preferences. The earlier photograph is archived outside the public directory;
see [artwork notes](artwork.md). The hero's filled/unfilled scenarios are explicit
simulations and do not request account data.

Selecting a calendar day opens `DayTradesPanel`. Its abortable
`GET /api/trades/day?botId=...&date=YYYY-MM-DD` reads the complete local ledger
for that bot in New York time, including pending/unfilled/rejected attempts.
The endpoint uses the same verified-result calculations as the overview.
Scalp events use their individual event dates, with realized P/L from closes.
Loading, retry, empty days, and rapid date changes do not show a previous day's
rows. Trading settings and ledgers stay untouched.

Unknown `/api` paths return JSON 404 responses instead of the HTML app shell.
The client also identifies an HTML response from a dashboard process running
older code and explains that the Python server needs to restart. Rebuilding
the frontend alone cannot update Python routes. A dashboard restart currently
stops the bots that process manages; coordinate the restart when bots are active.

Initial dashboard, live room, performance bundle, replay, and decision-history
loads show skeletons. Background refreshes keep the existing data visible.
Replay uses a dedicated two-chart skeleton with playback controls, a timeline,
and six facts. Live room loading uses the same quote strip and responsive
chart/depth/bot activity/order grid as the loaded view. Neither loader shows a
performance calendar or placeholder prices.
Connection errors remain visible and pause the skeleton shimmer. Motion is
subtle and respects the system's reduced-motion preference. Chart animations
do not interpolate additional observations or hide data gaps.

Live starts open `StartBotDialog`, a native modal dialog styled to match the
dashboard. It traps focus, supports Escape, and focuses Cancel initially.
Reviewing or canceling sends no command. Confirmation submits a frozen copy
of the displayed budget, cap, price range, and settings fingerprint. A changed
fingerprint requires a new review. Commands are never automatically retried;
pending controls prevent duplicate clicks and show actual request progress.

With `npm run dev`, isolated previews are available at:

- `/tests/visual/dashboard.html` for dashboard, help, and live-start review.
- `/tests/visual/dashboard.html?mobile=1` for a 390px viewport.
- `/tests/visual/dashboard.html?loading=1` for the initial skeleton.
- `/tests/visual/live-room.html` for market candles and order-book depth.

These pages use labeled sample data and block bot commands. They are separate
from the production build. Run `npm test` to check cancellation, reviewed
settings, stale fingerprints, double clicks, and command failures.
