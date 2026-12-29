import { compareResearchLine, comparisonOutcome, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import { LineScrubber } from '../ui/LineScrubber';
import type { NbaGame, NbaMetric, ResearchSide } from '../../types/sports';

type Props = {
  games: NbaGame[];
  metric: NbaMetric;
  line: number | null;
  variant?: 'compact' | 'workspace';
  selectedGame?: number;
  onSelectGame?: (game: number) => void;
  side?: ResearchSide;
  onLineChange?: (value: number) => void;
};

export function NbaStatChart({ games, metric, line, variant = 'compact', selectedGame, onSelectGame, side = 'over', onLineChange }: Props) {
  const expanded = variant === 'workspace';
  const width = expanded ? 830 : 570;
  const height = expanded ? 240 : 210;
  const baseline = height - (expanded ? 48 : 35);
  const chartHeight = baseline - 36;
  const maximum = Math.max(1, Math.ceil(Math.max(1, ...games.map(game => game[metric]), line ?? 0) * 1.18 / 4) * 4);
  const y = (value: number) => baseline - value / maximum * chartHeight;
  const step = (width - 70) / Math.max(1, games.length);
  const title = `Illustrative ${metric} game log${line === null ? '' : ` compared with a ${line} example line`}`;

  return (
    <svg className={`nba-stat-chart nba-stat-chart-${variant}`} viewBox={`0 0 ${width} ${height}`} data-side={side} role={onSelectGame ? 'group' : 'img'} aria-label={title}>
      {[0, 1, 2, 3, 4].map(i => (
        <g key={i}>
          <line x1="44" x2={width - 18} y1={y(maximum * i / 4)} y2={y(maximum * i / 4)} className="nba-grid"/>
          <text x="32" y={y(maximum * i / 4) + 4} textAnchor="end">{(maximum * i / 4).toFixed(0)}</text>
        </g>
      ))}
      {games.map((game, index) => {
        const result = compareResearchLine(game[metric], line);
        const outcome = comparisonOutcome(game[metric], line, side);
        const x = 45 + index * step;
        const label = `Game ${game.game}: ${game[metric]} ${metric}${line === null ? '' : ` · ${RESEARCH_RESULT_LABELS[result]} (${line})`}`;
        return (
          <g key={game.game} className={onSelectGame ? 'nba-game-bar' : undefined} role={onSelectGame ? 'button' : undefined} tabIndex={onSelectGame ? 0 : undefined} aria-label={onSelectGame ? label : undefined} aria-pressed={onSelectGame ? selectedGame === game.game : undefined} onClick={onSelectGame ? () => onSelectGame(game.game) : undefined} onKeyDown={onSelectGame ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectGame(game.game); } } : undefined}>
            <title>{label}</title>
            <rect x={x + step * .07} y={y(game[metric])} width={step * .86} height={Math.max(1, baseline - y(game[metric]))} rx="3" className={`nba-bar-${result}`} data-outcome={outcome}/>
            <text x={x + step * .50} y={y(game[metric]) - 9} textAnchor="middle" className={`nba-value-${result}`} data-outcome={outcome}>{game[metric]}</text>
            <text x={x + step * .50} y={baseline + 22} textAnchor="middle">G{game.game}</text>
            {expanded && <text x={x + step * .50} y={baseline + 40} textAnchor="middle" className="nba-chart-location">{game.location === 'home' ? 'HOME' : 'AWAY'}</text>}
          </g>
        );
      })}
      {line !== null && (
        <g className="nba-reference-line">
          <line x1="44" x2={width - 18} y1={y(line)} y2={y(line)} className="nba-line"/>
          <g>{onLineChange ? <foreignObject x="1" y={y(line) - 12} width="53" height="25" className="nba-line-handle"><LineScrubber value={line} label="Chart comparison line" compact onChange={onLineChange}/></foreignObject> : <><rect x="2" y={y(line) - 11} width="37" height="22" rx="3" className="nba-line-badge"/><text x="20.5" y={y(line) + 4} textAnchor="middle" className="nba-line-label">{line}</text></>}</g>
          <text x={width - 20} y="17" textAnchor="end" className="nba-line-label">EXAMPLE LINE {line}</text>
        </g>
      )}
      {!games.length && <text x={width / 2} y={height / 2} textAnchor="middle">No example games match these filters.</text>}
    </svg>
  );
}
