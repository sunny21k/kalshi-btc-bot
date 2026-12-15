import React from 'react';
import { chartPoints, daysInRange, rangeBounds, shiftMonth, summarizeDays } from '../../lib/performance';
import type { PerformanceData, PerformanceRange } from '../../types/performance';
import { PerformanceCalendar } from './PerformanceCalendar';
import { PerformanceChart } from './PerformanceChart';
import { PerformanceStats } from './PerformanceStats';
import { DayTradesPanel } from './DayTradesPanel';

const ranges: Array<{ value: PerformanceRange; label: string }> = [
  { value: 'month', label: 'Month' }, { value: '7d', label: '7D' },
  { value: '30d', label: '30D' }, { value: 'all', label: 'All' },
];

function PerformanceContent({ data, botId }: { data: PerformanceData; botId?: string }) {
  const lastDay = data.days[data.days.length - 1];
  const [range, setRange] = React.useState<PerformanceRange>('month');
  const [mode, setMode] = React.useState<'daily' | 'cumulative'>('daily');
  const [month, setMonth] = React.useState(lastDay?.date.slice(0, 7) ?? data.today.slice(0, 7));
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);
  const [view, setView] = React.useState<'overview' | 'day'>('overview');
  const dayTab = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => { if (view === 'day') dayTab.current?.focus({ preventScroll: true }); }, [view]);
  const days = daysInRange(data, range, month);
  const stats = summarizeDays(days);
  const points = chartPoints(data, range, month);
  const bounds = rangeBounds(data, range, month);
  const changeRange = (value: PerformanceRange) => {
    setRange(value);
    setSelectedDate(null);
    if (value !== 'month') {
      setMonth(value === 'all' ? lastDay?.date.slice(0, 7) ?? data.today.slice(0, 7) : data.today.slice(0, 7));
    }
  };
  const changeMonth = (offset: number) => {
    setMonth(shiftMonth(month, offset));
    setRange('month');
    setSelectedDate(null);
  };
  return (
    <section className="performance-section" aria-label="Bot profit and loss">
      <header className="performance-toolbar">
        <div>
          <h2 className="section-title text-sm font-semibold">Performance</h2>
          <div className="muted-text mt-0.5 text-[11px]">{data.kind === 'live' ? 'Verified net P/L' : 'Paper P/L'} | {data.dateBasis === 'close' ? 'Close date' : 'Entry date'} | New York</div>
        </div>
        {view === 'overview' && <div className="performance-ranges" role="group" aria-label="Performance date range">
          {ranges.map((item) => (
            <button key={item.value} aria-pressed={range === item.value} onClick={() => changeRange(item.value)}>{item.label}</button>
          ))}
        </div>}
      </header>
      {botId && <div className="performance-view-tabs" role="tablist" aria-label="Performance views" onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
        if (tabs.length < 2) return;
        event.preventDefault();
        const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
        tabs[next].click(); tabs[next].focus();
      }}><button type="button" role="tab" id="performance-overview-tab" aria-controls="performance-overview-panel" aria-selected={view === 'overview'} tabIndex={view === 'overview' ? 0 : -1} onClick={() => setView('overview')}>Overview</button><button ref={dayTab} type="button" role="tab" id="performance-day-tab" aria-controls="performance-day-panel" aria-selected={view === 'day'} tabIndex={view === 'day' ? 0 : -1} disabled={!selectedDate} onClick={() => setView('day')}>Day trades{selectedDate ? ` · ${selectedDate.slice(5).replace('-', '/')}` : ''}</button></div>}
      {view === 'overview' ? <div role={botId ? 'tabpanel' : undefined} id="performance-overview-panel" aria-labelledby={botId ? 'performance-overview-tab' : undefined}>
      <div className="performance-grid">
        <PerformanceChart
          points={points} mode={mode} onModeChange={setMode} bounds={bounds} stats={stats}
          selectedDate={selectedDate} pending={data.pending} excluded={data.excluded}
        />
        <PerformanceCalendar
          data={data} month={month} selectedDate={selectedDate} onMonthChange={changeMonth}
          onSelectDate={(value) => { setSelectedDate(botId ? value : selectedDate === value ? null : value); setRange('month'); if (botId) setView('day'); }}
          onClearDate={() => setSelectedDate(null)}
          allowEmptyDays={!!botId}
        />
      </div>
      <PerformanceStats stats={stats} kind={data.kind} />
      </div> : botId && selectedDate && <DayTradesPanel botId={botId} date={selectedDate} today={data.today} onDateChange={value => { setSelectedDate(value); setMonth(value.slice(0, 7)); }} />}
    </section>
  );
}

export function PerformancePanel({ data, botId }: { data?: PerformanceData; botId?: string }) {
  if (!data) return <section className="performance-section"><h2 className="text-sm font-semibold">Performance</h2><p className="muted-text py-5 text-sm">Performance data unavailable.</p></section>;
  return <PerformanceContent data={data} botId={botId} />;
}
