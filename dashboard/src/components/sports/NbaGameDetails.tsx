import { NBA_METRICS } from '../../content/nbaDemo';
import { americanOdds, gameDate, gameScore, sportsbookClosingLines } from '../../lib/nbaGameDetails';
import { compareResearchLine, comparisonOutcome } from '../../lib/nbaResearch';
import type { NbaGame, NbaMetric, ResearchSide } from '../../types/sports';
import { NbaOpponent } from './NbaOpponent';

type Props = { game: NbaGame; name: string; metric: NbaMetric; line: number | null; side: ResearchSide; compact?: boolean };

export function NbaGameDetails({ game, name, metric, line, side, compact = false }: Props) {
  const stat = NBA_METRICS.find(item => item.id === metric)!;
  const result = compareResearchLine(game[metric], line);
  const score = gameScore(game);
  const quotes = sportsbookClosingLines(game, metric);
  return <article className={`nba-game-details nba-result-${result}${compact ? ' nba-game-details-compact' : ''}`} data-outcome={comparisonOutcome(game[metric], line, side)} aria-label={`${name} game details`}>
    <header><div><span>{game.dataSource === 'example' ? 'EXAMPLE GAME' : 'GAME DETAILS'}</span><h3>{name}</h3></div><time dateTime={game.playedOn ?? undefined}>{gameDate(game.playedOn)}</time></header>
    <div className="nba-game-matchup"><NbaOpponent game={game} fullName/><span>{game.location === 'home' ? 'Home' : 'Away'}</span></div>
    <div className="nba-game-facts">
      <div className="nba-game-prop"><span>{stat.label}</span><strong>{game[metric]} <small>{stat.short}</small></strong></div>
      <dl><div><dt>Minutes</dt><dd>{game.minutes}</dd></div><div><dt>Comparison</dt><dd>{line === null ? 'No line' : `${side === 'over' ? 'Over' : 'Under'} ${line}`}</dd></div></dl>
    </div>
    <p className="nba-game-score" data-result={score?.short}>{score ? <><strong>Team {score.label.toLowerCase()} by {score.margin}</strong><span>{score.score} · final</span></> : <span>Final score not recorded</span>}</p>
    {!compact && <dl className="nba-game-boxscore" aria-label="Player box score">{NBA_METRICS.map(item => <div key={item.id} data-active={metric === item.id}><dt>{item.short}</dt><dd>{game[item.id]}</dd></div>)}<div><dt>FGA</dt><dd>{game.fieldGoalAttempts ?? '—'}</dd></div></dl>}
    <section className="nba-game-closing" aria-label={`${stat.label} sportsbook closing lines`}>
      <h4>Sportsbook closing lines <span>{stat.short}</span></h4>
      {quotes.length ? <table><thead><tr><th>Book</th><th>Line</th><th>Over</th><th>Under</th></tr></thead><tbody>{quotes.map((quote, index) => <tr key={`${quote.book}-${index}`}><th>{quote.book}{quote.source === 'example' && <small>Example</small>}</th><td>{quote.line}</td><td>{americanOdds(quote.overOdds)}</td><td>{americanOdds(quote.underOdds)}</td></tr>)}</tbody></table> : <p>Not recorded for this game.</p>}
    </section>
  </article>;
}
