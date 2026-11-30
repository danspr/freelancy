import { formatShortDate } from './format';

export type GanttZoomLevel = 'month' | 'week' | '3days' | 'day';

export const GANTT_ZOOM_ORDER: GanttZoomLevel[] = [
  'month',
  'week',
  '3days',
  'day',
];

export const GANTT_ZOOM_CONFIG: Record<
  GanttZoomLevel,
  {
    label: string;
    dayWidth: number;
    tickStep: number;
  }
> = {
  month: {
    label: '2 Weeks',
    dayWidth: 14,
    tickStep: 14,
  },
  week: {
    label: 'Week',
    dayWidth: 26,
    tickStep: 7,
  },
  '3days': {
    label: '3 Days',
    dayWidth: 48,
    tickStep: 3,
  },
  day: {
    label: 'Day',
    dayWidth: 78,
    tickStep: 1,
  },
};

export function formatDayTick(iso: string): {
  weekday: string;
  shortDate: string;
  isWeekend: boolean;
} {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) {
    return { weekday: '', shortDate: iso, isWeekend: false };
  }
  const dt = new Date(y, m - 1, d);
  const dayIdx = dt.getDay();
  return {
    weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    shortDate: formatShortDate(iso),
    isWeekend: dayIdx === 0 || dayIdx === 6,
  };
}
