import React from 'react';
import type { PerformanceData } from '../../types/performance';
import { ChartSkeleton } from '../loading/Skeleton';

const PerformancePanel = React.lazy(() => import('./PerformancePanel').then((module) => ({ default: module.PerformancePanel })));

export function BotPerformance({ data }: { data?: PerformanceData }) {
  return (
    <React.Suspense fallback={<ChartSkeleton />}>
      <PerformancePanel data={data} />
    </React.Suspense>
  );
}
