import { NBA_METRICS } from '../../content/nbaDemo';
import { compareResearchLine, comparisonOutcome, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import { SubjectSilhouette } from '../ui/SubjectSilhouette';
import { gameDate, gameScore, sportsbookClosingLines } from '../../lib/nbaGameDetails';
import { NbaOpponent } from './NbaOpponent';
import type { NbaGame, NbaMetric, ResearchSide } from '../../types/sports';

type Props = { name: string; games: NbaGame[]; metric: NbaMetric; line: number | null; selectedGame: NbaGame | null; onSelectGame: (game: number) => void; side?: ResearchSide };

export function NbaGameLog({ name, games, metric, line, selectedGame, onSelectGame, side = 'over' }: Props) {
  const example = games.some(game => game.dataSource === 'example');
  return (
    <section className="nba-log nba-desk-panel">
      <header className="nba-panel-heading"><h2><SubjectSilhouette subject="ledger" size={16}/>{example ? 'Example game log' : 'Game log'}</h2><small>{games.length} games · newest first</small></header>
      <div className="nba-log-scroll" role="region" aria-label={example ? 'Example game statistics' : 'Player game statistics'} tabIndex={0}>
        <table>
          <caption className="sr-only">{name} game log</caption>
          <thead><tr><th>Game</th><th>Date</th><th>Opponent</th><th>Team result</th><th>MIN</th>{NBA_METRICS.map(item => <th key={item.id} className={metric === item.id ? 'nba-current-stat' : ''}>{item.short}</th>)}<th>Closing line</th><th>Compared with line</th></tr></thead>
          <tbody>
            {games.slice().reverse().map(game => {
              const result = compareResearchLine(game[metric], line);
              const score = gameScore(game);
              const quotes = sportsbookClosingLines(game, metric);
              return (
                <tr key={game.game} className={`nba-result-${result}`} data-selected={selectedGame?.game === game.game} data-outcome={comparisonOutcome(game[metric], line, side)}>
                  <th><button type="button" aria-pressed={selectedGame?.game === game.game} onClick={() => onSelectGame(game.game)}>Game {game.game}</button></th>
                  <td><time dateTime={game.playedOn ?? undefined}>{gameDate(game.playedOn, true)}</time></td><td><NbaOpponent game={game}/></td><td className="nba-log-score" data-result={score?.short}>{score ? <><span>{score.short} by {score.margin}</span><small>{score.score}</small></> : 'Not recorded'}</td><td>{game.minutes}</td>
                  {NBA_METRICS.map(item => <td key={item.id} className={metric === item.id ? 'nba-current-stat' : ''}>{game[item.id]}</td>)}
                  <td>{quotes.length ? quotes.map(quote => `${quote.book}: ${quote.line}${quote.source === 'example' ? ' (example)' : ''}`).join(' · ') : 'Not recorded'}</td>
                  <td className="nba-line-result"><span className="nba-result-label">{RESEARCH_RESULT_LABELS[result]}</span></td>
                </tr>
              );
            })}
            {!games.length && <tr><td colSpan={11}>No recorded games match. Try changing the minutes or location filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
