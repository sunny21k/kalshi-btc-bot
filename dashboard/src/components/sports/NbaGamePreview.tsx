import { NBA_METRICS } from '../../content/nbaDemo';
import { americanOdds, gameDate, gameScore, sportsbookClosingLines } from '../../lib/nbaGameDetails';
import { compareResearchLine, comparisonOutcome } from '../../lib/nbaResearch';
import type { NbaGame, NbaMetric, ResearchSide } from '../../types/sports';
import { NbaOpponent } from './NbaOpponent';

type Props = { game: NbaGame; name: string; metric: NbaMetric; line: number | null; side: ResearchSide };

export function NbaGamePreview({ game, name, metric, line, side }: Props) {
  const stat = NBA_METRICS.find(item => item.id === metric)!;
  const result = compareResearchLine(game[metric], line);
  const outcome = comparisonOutcome(game[metric], line, side);
  const score = gameScore(game);
  const quotes = sportsbookClosingLines(game, metric);
  const comparison = line === null ? 'No comparison' : result === 'push' ? 'On the line' : `${Math.abs(game[metric] - line)} ${result === 'above' ? 'above' : 'below'}`;
  return <article className={`nba-game-preview nba-result-${result}`} data-outcome={outcome} aria-label={`${name} game preview`}>
    <header><p className="nba-preview-player" title={name}>{name}</p><time dateTime={game.playedOn ?? undefined} title={gameDate(game.playedOn)}>{gameDate(game.playedOn, true)}</time></header>
    <div className="nba-preview-matchup"><NbaOpponent game={game}/><span>{game.location === 'home' ? 'Home' : 'Away'}</span></div>
    <div className="nba-preview-prop"><div><span>{stat.label}</span><strong>{game[metric]} <small>{stat.short}</small></strong></div><div className="nba-preview-comparison"><span>{line === null ? 'No line' : `${side === 'over' ? 'Over' : 'Under'} ${line}`}</span><strong>{comparison}</strong></div></div>
    <dl className="nba-preview-facts"><div><dt>Minutes</dt><dd>{game.minutes}</dd></div><div><dt>Team result</dt><dd data-result={score?.short}>{score ? `${score.short} by ${score.margin}` : '—'}</dd></div><div><dt>Final score</dt><dd>{score?.score ?? '—'}</dd></div></dl>
    <section className="nba-preview-closing" aria-label={`${stat.label} sportsbook closing lines`}><h4>Closing lines{!quotes.length && <span>Not recorded</span>}</h4>
      {quotes.length > 0 && <ul>{quotes.slice(0, 2).map((quote, index) => <li key={`${quote.book}-${index}`}><span>{quote.book}{quote.source === 'example' && <small> · example</small>}</span><strong>{quote.line}</strong><span>{side === 'over' ? 'O' : 'U'} {americanOdds(side === 'over' ? quote.overOdds : quote.underOdds)}</span></li>)}</ul>}
      {quotes.length > 2 && <p>+{quotes.length - 2} {quotes.length === 3 ? 'book' : 'books'} in game details</p>}
    </section>
    <footer><span>{game.dataSource === 'example' ? 'Example game' : 'Game preview'}</span><span>Click for details</span></footer>
  </article>;
}
