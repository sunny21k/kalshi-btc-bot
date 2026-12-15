import React from 'react';
import type { PerformanceData } from '../../types/performance';
import { ChartSkeleton } from '../loading/Skeleton';

const PerformancePanel = React.lazy(() => import('./PerformancePanel').then((module) => ({ default: module.PerformancePanel })));

export function BotPerformance({ data, botId }: { data?: PerformanceData; botId?: string }) {
  return (
    <React.Suspense fallback={<ChartSkeleton />}>
      <PerformancePanel data={data} botId={botId} />
    </React.Suspense>
  );
}
