import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { MaintenanceProject, Project, WorkLog } from '../types';
import {
  addDaysISO,
  diffDaysFromToday,
  formatDuration,
  formatFullDate,
  formatShortDate,
  formatTimeRange,
  getTodayISO,
  isValidISODate,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';

interface WorkLogChartModalProps {
  open: boolean;
  startDate: string;
  endDate: string;
  filterLabel: string;
  logs: WorkLog[];
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  onClose: () => void;
}

interface DayChartPoint {
  iso: string;
  weekdayShort: string;
  dayNumber: string;
  monthDayShort: string;
  isWeekend: boolean;
  totalMinutes: number;
  hours: number;
  entries: WorkLog[];
}

function formatHourValue(hours: number): string {
  if (hours <= 0) return '0h';
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}h` : `${rounded.toFixed(1)}h`;
}

export const WorkLogChartModal: React.FC<WorkLogChartModalProps> = ({
  open,
  startDate,
  endDate,
  filterLabel,
  logs,
  projects,
  maintenanceProjects,
  onClose,
}) => {
  const { notifyFilterChange } = useNotifications();
  const [minLimitInput, setMinLimitInput] = useState('8');
  const [selectedDayISO, setSelectedDayISO] = useState<string>('');
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const parsedLimit = Number(minLimitInput);
  const minHoursLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(24, parsedLimit) : 8;

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );
  const maintenanceMap = useMemo(
    () => new Map(maintenanceProjects.map((m) => [m.id, m])),
    [maintenanceProjects]
  );

  const { dayPoints, rangeTruncated } = useMemo(() => {
    const fallback = getTodayISO();
    const validStart = isValidISODate(startDate) ? startDate : fallback;
    const validEnd = isValidISODate(endDate) ? endDate : validStart;
    const rangeStart = validStart <= validEnd ? validStart : validEnd;
    const rangeEnd = validStart <= validEnd ? validEnd : validStart;

    const byDate = new Map<string, WorkLog[]>();
    for (const log of logs) {
      const list = byDate.get(log.date);
      if (list) {
        list.push(log);
      } else {
        byDate.set(log.date, [log]);
      }
    }

    const totalSpanDays = Math.max(
      0,
      diffDaysFromToday(rangeEnd, rangeStart) || 0
    );
    const maxDays = 180;
    const clampedDays = Math.min(totalSpanDays, maxDays - 1);
    const truncated = totalSpanDays >= maxDays;

    const points: DayChartPoint[] = [];
    for (let i = 0; i <= clampedDays; i++) {
      const iso = addDaysISO(rangeStart, i);
      const [y, m, d] = iso.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const dayOfWeek = dt.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const weekdayShort = dt.toLocaleDateString('en-US', { weekday: 'short' });
      const entries = (byDate.get(iso) ?? []).slice().sort((a, b) =>
        (a.startTime ?? '').localeCompare(b.startTime ?? '')
      );
      const totalMinutes = entries.reduce((sum, l) => sum + l.durationMinutes, 0);
      points.push({
        iso,
        weekdayShort,
        dayNumber: String(d).padStart(2, '0'),
        monthDayShort: formatShortDate(iso),
        isWeekend,
        totalMinutes,
        hours: totalMinutes / 60,
        entries,
      });
    }

    return { dayPoints: points, rangeTruncated: truncated };
  }, [startDate, endDate, logs]);

  useEffect(() => {
    if (!open || dayPoints.length === 0) return;
    const today = getTodayISO();
    const todayMatch = dayPoints.find((d) => d.iso === today);
    const targetISO = todayMatch
      ? todayMatch.iso
      : ([...dayPoints].reverse().find((d) => d.totalMinutes > 0)?.iso ??
        dayPoints[0].iso);
    setSelectedDayISO(targetISO);

    window.requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const targetEl = container.querySelector<HTMLElement>(
        `[data-chart-day="${targetISO}"]`
      );
      if (targetEl) {
        const left =
          targetEl.offsetLeft - container.clientWidth / 2 + targetEl.offsetWidth / 2;
        container.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
      }
    });
  }, [open, dayPoints]);

  if (!open) return null;

  const maxLoggedHours = dayPoints.reduce((max, p) => Math.max(max, p.hours), 0);
  const rawCeiling = Math.max(minHoursLimit + 2, maxLoggedHours + 1, 10);
  const yAxisMax = Math.ceil(rawCeiling / 2) * 2;
  const yStep = yAxisMax <= 12 ? 2 : yAxisMax <= 20 ? 4 : 6;
  const yTicks: number[] = [];
  for (let h = 0; h <= yAxisMax; h += yStep) {
    yTicks.push(h);
  }
  if (yTicks[yTicks.length - 1] !== yAxisMax) {
    yTicks.push(yAxisMax);
  }

  const totalLoggedMinutes = dayPoints.reduce((sum, d) => sum + d.totalMinutes, 0);
  const requiredDays = dayPoints.filter((d) => !d.isWeekend);
  const metLimitCount = dayPoints.filter((d) => d.hours >= minHoursLimit).length;
  const belowLimitWeekdayCount = requiredDays.filter(
    (d) => d.hours < minHoursLimit
  ).length;
  const avgHours = dayPoints.length > 0 ? totalLoggedMinutes / 60 / dayPoints.length : 0;
  const limitPctFromBottom = Math.min(
    100,
    Math.max(0, (minHoursLimit / yAxisMax) * 100)
  );

  const activeDayIndex = Math.max(
    0,
    dayPoints.findIndex((d) => d.iso === selectedDayISO)
  );
  const activeDay = dayPoints[activeDayIndex] ?? dayPoints[0] ?? null;

  const selectDayAndScroll = (iso: string) => {
    setSelectedDayISO(iso);
    const point = dayPoints.find((d) => d.iso === iso);
    notifyFilterChange(
      `Chart date: ${formatShortDate(iso)}`,
      point
        ? `${point.entries.length} ${point.entries.length === 1 ? 'entry' : 'entries'} · ${formatDuration(point.totalMinutes)}`
        : undefined
    );
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetEl = container.querySelector<HTMLElement>(
      `[data-chart-day="${iso}"]`
    );
    if (targetEl) {
      const targetLeft = targetEl.offsetLeft;
      const targetRight = targetLeft + targetEl.offsetWidth;
      const viewLeft = container.scrollLeft;
      const viewRight = viewLeft + container.clientWidth;
      if (targetLeft < viewLeft || targetRight > viewRight) {
        const nextLeft =
          targetLeft - container.clientWidth / 2 + targetEl.offsetWidth / 2;
        container.scrollTo({ left: Math.max(0, nextLeft), behavior: 'smooth' });
      }
    }
  };

  const handleMinLimitChange = (raw: string) => {
    setMinLimitInput(raw);
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      notifyFilterChange(
        'Chart threshold updated',
        `Minimum daily limit set to ${formatHourValue(Math.min(24, num))}`
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="worklog-chart-modal-title"
    >
      {/* Top Bar */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-3.5 py-2.5 sm:px-6 sm:py-3.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="h-4 w-4 sm:h-5 sm:w-5 text-blue-600 shrink-0" />
            <h2
              id="worklog-chart-modal-title"
              className="font-display text-sm sm:text-lg font-bold text-slate-900 truncate"
            >
              Daily Logged Duration Chart
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="hidden sm:flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
              <span className="whitespace-nowrap">Min Limit (h)</span>
              <input
                type="number"
                min={0.5}
                max={24}
                step={0.5}
                value={minLimitInput}
                onChange={(e) => handleMinLimitChange(e.target.value)}
                className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                aria-label="Minimum logged hours limit"
              />
            </label>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close chart popup"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums truncate">
            {startDate === endDate
              ? formatFullDate(startDate)
              : `${formatFullDate(startDate)} — ${formatFullDate(endDate)}`}{' '}
            · {filterLabel} ({dayPoints.length}d)
          </p>

          <label className="flex sm:hidden items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 shrink-0">
            <span>Min (h)</span>
            <input
              type="number"
              min={0.5}
              max={24}
              step={0.5}
              value={minLimitInput}
              onChange={(e) => handleMinLimitChange(e.target.value)}
              className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              aria-label="Minimum logged hours limit"
            />
          </label>
        </div>
      </header>

      {/* Compact Summary & Legend Strip */}
      <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2 sm:px-6 space-y-1.5 md:space-y-0 md:flex md:flex-wrap md:items-center md:justify-between md:gap-3 text-[11px] sm:text-xs">
        <div className="flex items-center gap-x-3 sm:gap-x-5 overflow-x-auto whitespace-nowrap font-mono tabular-nums pb-0.5 md:pb-0">
          <span>
            <span className="text-slate-500 font-sans">Total </span>
            <strong className="text-slate-900">{formatDuration(totalLoggedMinutes)}</strong>
          </span>
          <span>
            <span className="text-slate-500 font-sans">Avg </span>
            <strong className="text-slate-900">{formatHourValue(avgHours)}</strong>
          </span>
          <span className="text-emerald-700">
            <strong>{metLimitCount}</strong>d ≥ {formatHourValue(minHoursLimit)}
          </span>
          <span className="text-red-600">
            <strong>{belowLimitWeekdayCount}</strong> wkdy &lt; {formatHourValue(minHoursLimit)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            <span>≥ {formatHourValue(minHoursLimit)}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-red-500" />
            <span>Weekday &lt; {formatHourValue(minHoursLimit)}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-slate-400" />
            <span>Weekend (Optional)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-4 border-t-2 border-dotted border-slate-800" />
            <span>Limit {formatHourValue(minHoursLimit)}</span>
          </span>
        </div>
      </div>

      {rangeTruncated && (
        <div className="shrink-0 border-b border-amber-200 bg-amber-50 px-3.5 py-1.5 sm:px-6 text-[11px] text-amber-800">
          Showing the first 180 days of the selected date range for optimal chart readability.
        </div>
      )}

      {/* Main Content: vertically scrollable on mobile, locked split-view on desktop */}
      <div className="flex-1 min-h-0 flex flex-col gap-3 p-3 sm:p-5 lg:p-6 overflow-y-auto md:overflow-hidden overscroll-contain pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {/* Vertical Bar Chart Card */}
        <div className="h-[290px] sm:h-[340px] md:h-auto md:flex-1 md:min-h-[260px] shrink-0 md:shrink flex rounded-lg border border-slate-200 bg-white p-2.5 sm:p-5 overflow-hidden">
          {/* Fixed Y-Axis */}
          <div className="w-9 sm:w-11 shrink-0 flex flex-col justify-between pb-14 pt-6 pr-1.5 sm:pr-2 text-right font-mono text-[10px] sm:text-[11px] text-slate-500 tabular-nums select-none relative">
            <div className="relative flex-1">
              {yTicks.map((tick) => {
                const bottomPct = (tick / yAxisMax) * 100;
                return (
                  <span
                    key={tick}
                    style={{ bottom: `${bottomPct}%` }}
                    className="absolute right-0 translate-y-1/2 leading-none"
                  >
                    {tick}h
                  </span>
                );
              })}
            </div>
          </div>

          {/* Scrollable Plot & X-Axis */}
          <div
            ref={scrollContainerRef}
            className="flex-1 min-w-0 overflow-x-auto overflow-y-hidden flex flex-col overscroll-x-contain"
          >
            <div
              className="flex-1 flex flex-col min-h-0"
              style={{
                minWidth: `${Math.max(dayPoints.length * 46, 260)}px`,
              }}
            >
              {/* Plot Area */}
              <div className="relative flex-1 min-h-0 pt-6">
                {/* Horizontal Y Grid Lines */}
                <div className="pointer-events-none absolute inset-x-0 top-6 bottom-0">
                  {yTicks.map((tick) => {
                    const bottomPct = (tick / yAxisMax) * 100;
                    return (
                      <div
                        key={tick}
                        style={{ bottom: `${bottomPct}%` }}
                        className={`absolute inset-x-0 border-t ${
                          tick === 0 ? 'border-slate-300' : 'border-slate-100'
                        }`}
                      />
                    );
                  })}

                  {/* Minimum Logged Duration Dotted Threshold Line */}
                  <div
                    style={{ bottom: `${limitPctFromBottom}%` }}
                    className="absolute inset-x-0 z-10 border-t-2 border-dotted border-slate-800"
                  >
                    <span className="sticky left-1 inline-block -translate-y-full -mt-0.5 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white shadow-xs">
                      Min {formatHourValue(minHoursLimit)}
                    </span>
                  </div>
                </div>

                {/* Vertical Bars */}
                <div className="relative z-10 flex h-full items-end gap-1 sm:gap-1.5 px-1">
                  {dayPoints.map((pt) => {
                    const meetsLimit = pt.hours >= minHoursLimit;
                    const barHeightPct =
                      pt.hours > 0
                        ? Math.min(100, Math.max(2, (pt.hours / yAxisMax) * 100))
                        : 0;
                    const isSelected = activeDay?.iso === pt.iso;
                    const showCompactLabels = dayPoints.length > 22;

                    const barColorClass = meetsLimit
                      ? isSelected
                        ? 'bg-emerald-600 ring-2 ring-emerald-300'
                        : 'bg-emerald-500 group-hover:bg-emerald-600'
                      : pt.isWeekend
                        ? isSelected
                          ? 'bg-slate-500 ring-2 ring-slate-300'
                          : 'bg-slate-400 group-hover:bg-slate-500'
                        : isSelected
                          ? 'bg-red-600 ring-2 ring-red-300'
                          : 'bg-red-500 group-hover:bg-red-600';

                    const zeroBarColorClass = pt.isWeekend
                      ? isSelected
                        ? 'bg-slate-500'
                        : 'bg-slate-300 group-hover:bg-slate-400'
                      : isSelected
                        ? 'bg-red-600'
                        : 'bg-red-400/80 group-hover:bg-red-500';

                    const labelColorClass = meetsLimit
                      ? 'text-emerald-700'
                      : pt.isWeekend
                        ? 'text-slate-500'
                        : 'text-red-600';

                    return (
                      <button
                        key={pt.iso}
                        data-chart-day={pt.iso}
                        type="button"
                        onClick={() => selectDayAndScroll(pt.iso)}
                        className={`group relative flex h-full flex-1 min-w-0 flex-col items-center justify-end rounded-t transition-colors focus:outline-none ${
                          isSelected
                            ? 'bg-blue-50/80 ring-1 ring-inset ring-blue-200'
                            : pt.isWeekend
                              ? 'bg-slate-50/80 hover:bg-slate-100/70'
                              : 'hover:bg-slate-50'
                        }`}
                        title={`Click to view logs for ${pt.monthDayShort} (${pt.weekdayShort}): ${formatDuration(
                          pt.totalMinutes
                        )} (${pt.entries.length} entries)`}
                        aria-label={`${pt.monthDayShort}, ${pt.weekdayShort}: ${formatHourValue(
                          pt.hours
                        )}`}
                      >
                        <div className="relative flex w-full flex-1 items-end justify-center px-0.5 sm:px-1">
                          {pt.hours > 0 ? (
                            <div
                              style={{ height: `${barHeightPct}%` }}
                              className={`relative w-full max-w-[38px] rounded-t transition-all ${barColorClass}`}
                            >
                              <span
                                className={`absolute left-1/2 -top-4 -translate-x-1/2 whitespace-nowrap font-mono tabular-nums font-semibold ${
                                  showCompactLabels ? 'text-[9px]' : 'text-[10px]'
                                } ${labelColorClass}`}
                              >
                                {formatHourValue(pt.hours)}
                              </span>
                            </div>
                          ) : (
                            <div
                              className={`relative h-[3px] w-full max-w-[38px] rounded-t ${zeroBarColorClass}`}
                            >
                              <span
                                className={`absolute left-1/2 -top-4 -translate-x-1/2 whitespace-nowrap font-mono tabular-nums ${
                                  showCompactLabels ? 'text-[9px]' : 'text-[10px]'
                                } ${pt.isWeekend ? 'text-slate-400' : 'text-red-500/80'}`}
                              >
                                0h
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* X-Axis Labels (Date + Weekday/Weekend) */}
              <div className="h-14 shrink-0 border-t border-slate-200 flex items-start gap-1 sm:gap-1.5 px-1 pt-1.5">
                {dayPoints.map((pt) => {
                  const isSelected = activeDay?.iso === pt.iso;
                  return (
                    <button
                      key={`x_${pt.iso}`}
                      type="button"
                      onClick={() => selectDayAndScroll(pt.iso)}
                      className={`flex-1 min-w-0 min-h-[40px] text-center rounded py-1 transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'hover:bg-slate-100'
                      }`}
                    >
                      <div
                        className={`font-mono text-[10px] leading-tight tabular-nums truncate ${
                          isSelected ? 'text-white' : 'text-slate-700'
                        }`}
                      >
                        {dayPoints.length <= 16 ? pt.monthDayShort : pt.dayNumber}
                      </div>
                      <div
                        className={`text-[9px] leading-tight truncate ${
                          isSelected
                            ? 'text-blue-100'
                            : pt.isWeekend
                              ? 'font-semibold text-slate-500'
                              : 'text-slate-400'
                        }`}
                      >
                        {pt.weekdayShort}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Selected Day Log List Panel */}
        {activeDay && (
          <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 sm:px-4 flex flex-col md:max-h-[230px]">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
              <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={activeDayIndex <= 0}
                    onClick={() => {
                      const prev = dayPoints[activeDayIndex - 1];
                      if (prev) selectDayAndScroll(prev.iso);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    aria-label="Previous day"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={activeDayIndex >= dayPoints.length - 1}
                    onClick={() => {
                      const next = dayPoints[activeDayIndex + 1];
                      if (next) selectDayAndScroll(next.iso);
                    }}
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                    aria-label="Next day"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="font-display font-semibold text-slate-900">
                  {formatFullDate(activeDay.iso)} ({activeDay.weekdayShort})
                </span>
                {activeDay.isWeekend && (
                  <span className="rounded border border-slate-300 bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                    Weekend · Optional
                  </span>
                )}
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    activeDay.hours >= minHoursLimit
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : activeDay.isWeekend
                        ? 'border-slate-300 bg-white text-slate-600'
                        : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {formatDuration(activeDay.totalMinutes)} (
                  {activeDay.hours >= minHoursLimit
                    ? `≥ ${formatHourValue(minHoursLimit)} OK`
                    : activeDay.isWeekend
                      ? 'Optional day'
                      : `< ${formatHourValue(minHoursLimit)} Short`}
                  )
                </span>
              </div>

              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                {activeDay.entries.length}{' '}
                {activeDay.entries.length === 1 ? 'log' : 'logs'}
              </span>
            </div>

            {activeDay.entries.length > 0 ? (
              <div className="mt-2 min-h-0 md:flex-1 md:overflow-y-auto divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                {activeDay.entries.map((entry) => {
                  const proj = entry.projectId ? projectMap.get(entry.projectId) : undefined;
                  const mnt = entry.maintenanceProjectId
                    ? maintenanceMap.get(entry.maintenanceProjectId)
                    : undefined;
                  const timeRange = formatTimeRange(
                    entry.startTime,
                    entry.durationMinutes,
                    entry.endTime
                  );
                  return (
                    <div
                      key={entry.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-900 break-words">
                            {entry.title}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              entry.status === 'done'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-blue-200 bg-blue-50 text-blue-700'
                            }`}
                          >
                            {entry.status === 'done' ? 'Done' : 'Doing'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          {proj ? (
                            <span>
                              <span className="font-mono font-medium text-slate-600">
                                {proj.code}
                              </span>{' '}
                              · {proj.name}
                            </span>
                          ) : mnt ? (
                            <span className="text-amber-800 font-medium">
                              {mnt.code} · {mnt.name} (Maintenance)
                            </span>
                          ) : (
                            <span>Standalone Custom Task</span>
                          )}
                          {entry.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-500 break-words sm:truncate sm:max-w-[320px]">
                                {entry.notes}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums text-slate-700">
                        {timeRange && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span>{timeRange}</span>
                          </span>
                        )}
                        <span className="font-semibold text-slate-900">
                          {formatDuration(entry.durationMinutes)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                No work log entries recorded on {formatFullDate(activeDay.iso)}.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
