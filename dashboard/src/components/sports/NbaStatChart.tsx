import React from 'react';
import { gameDate, gameOpponent, type TooltipPoint } from '../../lib/nbaGameDetails';
import { compareResearchLine, comparisonOutcome, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import { nbaChartLayout } from '../../lib/nbaChartLayout';
import { LineScrubber } from '../ui/LineScrubber';
import { NbaGamePreview } from './NbaGamePreview';
import { NbaGameTooltip } from './NbaGameTooltip';
import { useNbaChartMotion } from '../../hooks/useNbaChartMotion';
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
  name?: string;
};

type PlotProps = Props & {
  plotWidth?: number;
  inspectedGame?: number;
  tooltipId?: string;
  onInspectGame?: (game: number, anchor: SVGGraphicsElement, pointer?: TooltipPoint | null) => void;
  onLeaveGame?: () => void;
  onDismiss?: () => void;
};

export function NbaChartPlot({ games, metric, line, variant = 'compact', selectedGame, onSelectGame, side = 'over', onLineChange, inspectedGame, tooltipId, onInspectGame, onLeaveGame, onDismiss, plotWidth }: PlotProps) {
  const expanded = variant === 'workspace';
  const { width, height, baseline, step, dense, labels, showValues, logoSize } = nbaChartLayout(games.length, plotWidth ?? (expanded ? 830 : 570), expanded);
  const chartHeight = baseline - 36;
  const largest = Math.max(0, ...games.map(game => game[metric]));
  const valuesFit = showValues && step >= String(largest).length * 9 + 6;
  const maximum = Math.max(1, Math.ceil(Math.max(1, largest, line ?? 0) * 1.18 / 4) * 4);
  const y = (value: number) => baseline - value / maximum * chartHeight;
  const title = `${games.some(game => game.dataSource === 'recorded') ? 'Recorded' : 'Illustrative'} ${metric} game log${line === null ? '' : ` compared with a ${line} comparison line`}`;

  return (
    <svg className={`nba-stat-chart nba-stat-chart-${variant}`} viewBox={`0 0 ${width} ${height}`} data-side={side} data-density={dense ? 'dense' : 'standard'} role={onSelectGame || onInspectGame ? 'group' : 'img'} aria-label={title}>
      {[0, 1, 2, 3, 4].map(i => (
        <g key={i}>
          <line x1="44" x2={width - 18} y1={y(maximum * i / 4)} y2={y(maximum * i / 4)} className="nba-grid"/>
          <text x="32" y={y(maximum * i / 4) + 4} textAnchor="end">{(maximum * i / 4).toFixed(0)}</text>
        </g>
      ))}
      <g className="nba-chart-bars">{games.map((game, index) => {
        const result = compareResearchLine(game[metric], line);
        const outcome = comparisonOutcome(game[metric], line, side);
        const x = 45 + index * step;
        const team = gameOpponent(game);
        const interactive = !!(onSelectGame || onInspectGame);
        const label = `Game ${game.game}: ${gameDate(game.playedOn)}${team ? ` ${game.location === 'away' ? 'at' : 'vs'} ${team.name}` : ''} · ${game[metric]} ${metric}${line === null ? '' : ` · ${RESEARCH_RESULT_LABELS[result]} (${line})`}`;
        return (
          <g key={game.eventId ?? game.game} data-chart-key={game.eventId ?? game.game} data-nba-game={game.game} data-inspected={inspectedGame === game.game} className={interactive ? 'nba-game-bar' : undefined} role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined} aria-label={interactive ? label : undefined} aria-describedby={inspectedGame === game.game ? tooltipId : undefined} aria-pressed={onSelectGame ? selectedGame === game.game : undefined}
            onPointerEnter={onInspectGame ? event => { if (event.pointerType !== 'touch') onInspectGame(game.game, event.currentTarget, { x: event.clientX, y: event.clientY }); } : undefined} onPointerLeave={onLeaveGame}
            onFocus={onInspectGame ? event => onInspectGame(game.game, event.currentTarget, event.currentTarget.matches?.(':focus-visible') ? null : undefined) : undefined} onBlur={onLeaveGame}
            onClick={interactive ? event => { onSelectGame?.(game.game); onInspectGame?.(game.game, event.currentTarget); } : undefined}
            onKeyDown={interactive ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectGame?.(game.game); onInspectGame?.(game.game, event.currentTarget, null); } else if (event.key === 'Escape') onDismiss?.(); } : undefined}>
            {!onInspectGame && <title>{label}</title>}
            {interactive && <rect className="nba-bar-hitarea" x={x} y="22" width={step} height={height - 24}/>}
            <rect data-bar-body="true" x={x + step * .07} y={y(game[metric])} width={step * .86} height={Math.max(1, baseline - y(game[metric]))} rx="5" className={`nba-bar-${result}`} data-outcome={outcome}/>
            {(valuesFit || (inspectedGame !== undefined ? inspectedGame === game.game : selectedGame === game.game)) && <text x={x + step * .50} y={y(game[metric]) - 9} textAnchor="middle" className={`nba-value-${result}`} data-outcome={outcome}>{game[metric]}</text>}
            {expanded && labels.has(index) ? <>
              {team?.logo && <image href={team.logo} x={x + step * .50 - logoSize / 2} y={baseline + 6} width={logoSize} height={logoSize} aria-hidden="true"/>}
              <text x={x + step * .50} y={baseline + 42} textAnchor="middle" className="nba-chart-opponent">{team ? `${game.location === 'away' ? '@' : 'vs'} ${team.code}` : '—'}</text>
              <text x={x + step * .50} y={baseline + 56} textAnchor="middle" className="nba-chart-date">{game.playedOn ? gameDate(game.playedOn, true) : '—'}</text>
            </> : !expanded && labels.has(index) ? <text x={x + step * .50} y={baseline + 22} textAnchor="middle">G{game.game}</text> : null}
          </g>
        );
      })}</g>
      {line !== null && (
        <g className="nba-reference-line">
          <line x1="44" x2={width - 18} y1={y(line)} y2={y(line)} className="nba-line"/>
          <g>{onLineChange ? <foreignObject x="1" y={y(line) - 12} width="53" height="25" className="nba-line-handle"><LineScrubber value={line} label="Chart comparison line" compact onChange={onLineChange}/></foreignObject> : <><rect x="2" y={y(line) - 11} width="37" height="22" rx="5" className="nba-line-badge"/><text x="20.5" y={y(line) + 4} textAnchor="middle" className="nba-line-label">{line}</text></>}</g>
          <text x={width - 20} y="17" textAnchor="end" className="nba-line-label">COMPARISON LINE {line}</text>
        </g>
      )}
      {!games.length && <text x={width / 2} y={height / 2} textAnchor="middle">No games match these filters.</text>}
    </svg>
  );
}

export function NbaStatChart(props: Props) {
  const [inspection, setInspection] = React.useState<{ game: number; anchor: SVGGraphicsElement; pointer: TooltipPoint | null } | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = React.useState<number>();
  const motionKey = `${props.metric}:${props.line}:${props.side}:${props.games.map(game => `${game.eventId ?? game.game}:${game[props.metric]}`).join(',')}`;
  useNbaChartMotion(root, motionKey, props.name ?? '', plotWidth);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = React.useId();
  React.useEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => { const width = node.getBoundingClientRect().width; if (width > 0) setPlotWidth(Math.max(160, Math.round(width))); };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    window.addEventListener('resize', measure);
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const cancelDismiss = React.useCallback(() => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null; }, []);
  const dismiss = React.useCallback(() => { cancelDismiss(); setInspection(null); }, [cancelDismiss]);
  const leave = React.useCallback(() => { cancelDismiss(); timer.current = setTimeout(() => { timer.current = null; setInspection(previous => previous && document.activeElement === previous.anchor ? previous : null); }, 120); }, [cancelDismiss]);
  const inspect = React.useCallback((game: number, anchor: SVGGraphicsElement, pointer?: TooltipPoint | null) => {
    cancelDismiss();
    setInspection(previous => {
      if (previous?.game === game && previous.anchor === anchor) return pointer === undefined ? previous : { ...previous, pointer };
      return { game, anchor, pointer: pointer ?? null };
    });
  }, [cancelDismiss]);
  const gameKey = props.games.map(game => game.game).join(',');
  React.useEffect(() => { dismiss(); }, [props.name, props.metric, gameKey, dismiss]);
  React.useEffect(() => () => cancelDismiss(), [cancelDismiss]);
  React.useEffect(() => {
    if (!inspection) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss(); };
    const onOutside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target) && !document.getElementById(tooltipId)?.contains(event.target)) dismiss(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onOutside); };
  }, [inspection, tooltipId, dismiss]);
  const game = props.games.find(item => item.game === inspection?.game);
  return <div ref={root} className={`nba-chart-frame nba-chart-frame-${props.variant ?? 'compact'}`} data-inspecting={!!inspection} onPointerDown={event => { if (event.target instanceof Element && root.current?.contains(event.target) && !event.target.closest('[data-nba-game]')) dismiss(); }}>
    <NbaChartPlot {...props} plotWidth={plotWidth} inspectedGame={inspection?.game} tooltipId={tooltipId} onInspectGame={inspect} onLeaveGame={leave} onDismiss={dismiss}/>
    {inspection && game && <NbaGameTooltip id={tooltipId} anchor={inspection.anchor} pointer={inspection.pointer} onEnter={cancelDismiss} onLeave={leave} onDismiss={dismiss}><NbaGamePreview game={game} name={props.name ?? 'Player'} metric={props.metric} line={props.line} side={props.side ?? 'over'}/></NbaGameTooltip>}
  </div>;
}
