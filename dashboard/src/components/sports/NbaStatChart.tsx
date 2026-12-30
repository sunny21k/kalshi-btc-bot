import { compareResearchLine, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import type { NbaGame, NbaMetric } from '../../types/sports';

export function NbaStatChart({ games, metric, line }: { games: NbaGame[]; metric: NbaMetric; line: number | null }) {
  const maximum = Math.max(1, ...games.map(game => game[metric]), line ?? 0) * 1.2;
  const y = (value: number) => 175 - value / maximum * 143;
  const step = 500 / Math.max(1, games.length);
  return <svg className="nba-stat-chart" viewBox="0 0 570 210" role="img" aria-label={`Illustrative ${metric} game log${line === null ? '' : ` compared with a ${line} example line`}`}>
    {[0, 1, 2, 3].map(i => <g key={i}><line x1="40" x2="550" y1={y(maximum * i / 3)} y2={y(maximum * i / 3)} className="nba-grid"/><text x="31" y={y(maximum * i / 3) + 3} textAnchor="end">{(maximum * i / 3).toFixed(0)}</text></g>)}
    {games.map((game, i) => {
      const result = compareResearchLine(game[metric], line);
      const x = 45 + i * step;
      return (
        <g key={game.game}>
          <title>{`Game ${game.game}: ${game[metric]} ${metric}${line === null ? '' : ` · ${RESEARCH_RESULT_LABELS[result]} (${line})`}`}</title>
          <rect x={x + step * .18} y={y(game[metric])} width={step * .55} height={Math.max(1, 175 - y(game[metric]))} rx="2" className={`nba-bar-${result}`}/>
          <text x={x + step * .45} y={y(game[metric]) - 7} textAnchor="middle" className={`nba-value-${result}`}>{game[metric]}</text>
          <text x={x + step * .45} y="199" textAnchor="middle">G{game.game}</text>
        </g>
      );
    })}
    {line !== null && <g><line x1="40" x2="550" y1={y(line)} y2={y(line)} className="nba-line"/><text x="548" y="15" textAnchor="end" className="nba-line-label">EXAMPLE LINE {line}</text></g>}
    {!games.length && <text x="290" y="105" textAnchor="middle">No example games match these filters.</text>}
  </svg>;
}
