import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Calendar,
  Car,
  Check,
  Edit2,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CustomerVisit,
  Project,
  ProjectCategory,
  VehicleType,
  VisitStatus,
} from '../types';
import {
  addDaysISO,
  diffDaysFromToday,
  formatCurrency,
  formatFullDate,
  formatShortDate,
  getTodayISO,
  groupProjectsByCategory,
  trackLabel,
} from '../utils/format';
import { createDefaultProjectCategories } from '../data/seedData';
import { useNotifications } from '../utils/notifications';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface VisitsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  visits: CustomerVisit[];
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  outlookConnected: boolean;
  onOpenNewVisit: () => void;
  onEditVisit: (visit: CustomerVisit) => void;
  onDeleteVisit: (visit: CustomerVisit) => void;
  onUpdateVisitStatus: (visit: CustomerVisit, nextStatus: VisitStatus) => void;
  onSyncVisitCalendar: (visit: CustomerVisit) => void;
  onSyncVisitOutlook: (visit: CustomerVisit) => void;
}

type PeriodPreset =
  | 'last_week'
  | 'this_week'
  | 'next_week'
  | 'last_month'
  | 'this_month'
  | 'next_month'
  | 'custom';

function getWeekBounds(baseISO: string, weekOffset: number): { start: string; end: string } {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay(); // 0=Sun
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const startOfThisWeek = addDaysISO(baseISO, mondayOffset + weekOffset * 7);
  return {
    start: startOfThisWeek,
    end: addDaysISO(startOfThisWeek, 6),
  };
}

function getMonthBounds(baseISO: string, monthOffset: number): { start: string; end: string } {
  const [y, m] = baseISO.split('-').map(Number);
  const first = new Date(y, m - 1 + monthOffset, 1);
  const last = new Date(y, m + monthOffset, 0);
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  return { start: fmt(first), end: fmt(last) };
}

export const VisitsView: React.FC<VisitsViewProps> = ({
  projects,
  projectCategories,
  visits,
  externalCalendarSyncEnabled,
  googleConnected,
  outlookConnected,
  onOpenNewVisit,
  onEditVisit,
  onDeleteVisit,
  onUpdateVisitStatus,
  onSyncVisitCalendar,
  onSyncVisitOutlook,
}) => {
  const today = getTodayISO();
  const initialWeek = getWeekBounds(today, 0);

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('this_week');
  const [rangeStart, setRangeStart] = useState(initialWeek.start);
  const [rangeEnd, setRangeEnd] = useState(initialWeek.end);

  const { notifyFilterChange, pulseProgress } = useNotifications();
  const [statusFilter, setStatusFilter] = useState<'all' | VisitStatus>('all');
  const [vehicleFilter, setVehicleFilter] = useState<'all' | VehicleType>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const [mobileSelectedVisitId, setMobileSelectedVisitId] = useState<string | null>(null);
  const searchMountedRef = useRef(false);

  useBodyScrollLock(mobileFilterModalOpen);

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    pulseProgress(180);
    const trimmed = search.trim();
    const timer = window.setTimeout(() => {
      notifyFilterChange(
        trimmed ? 'Visit search applied' : 'Visit search cleared',
        trimmed ? `Matching "${trimmed}"` : 'Showing all visits in current filters'
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [search, notifyFilterChange, pulseProgress]);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const groupedProjectGroups = useMemo(
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
  );

  const applyPreset = (preset: PeriodPreset) => {
    setPeriodPreset(preset);
    let nextBounds: { start: string; end: string } | null = null;
    if (preset === 'last_week') {
      nextBounds = getWeekBounds(today, -1);
    } else if (preset === 'this_week') {
      nextBounds = getWeekBounds(today, 0);
    } else if (preset === 'next_week') {
      nextBounds = getWeekBounds(today, 1);
    } else if (preset === 'last_month') {
      nextBounds = getMonthBounds(today, -1);
    } else if (preset === 'this_month') {
      nextBounds = getMonthBounds(today, 0);
    } else if (preset === 'next_month') {
      nextBounds = getMonthBounds(today, 1);
    }
    if (nextBounds) {
      setRangeStart(nextBounds.start);
      setRangeEnd(nextBounds.end);
      const presetLabels: Record<Exclude<PeriodPreset, 'custom'>, string> = {
        last_week: 'Last Week',
        this_week: 'This Week',
        next_week: 'Next Week',
        last_month: 'Last Month',
        this_month: 'This Month',
        next_month: 'Next Month',
      };
      notifyFilterChange(
        `Period: ${presetLabels[preset as Exclude<PeriodPreset, 'custom'>]}`,
        `${formatShortDate(nextBounds.start)} — ${formatShortDate(nextBounds.end)}`
      );
    }
  };

  // Travel cost calculations for selected week/month/range (excluding cancelled)
  const periodVisits = useMemo(() => {
    return visits.filter(
      (v) =>
        v.status !== 'cancelled' &&
        v.visitDate >= rangeStart &&
        v.visitDate <= rangeEnd
    );
  }, [visits, rangeStart, rangeEnd]);

  const costSummary = useMemo(() => {
    let totalCost = 0;
    let totalGas = 0;
    let totalToll = 0;
    let carCost = 0;
    let carCount = 0;
    let motoCost = 0;
    let motoCount = 0;
    let completedSpent = 0;
    let scheduledProjected = 0;

    for (const v of periodVisits) {
      const tripTotal = v.gasCost + v.tollCost;
      totalCost += tripTotal;
      totalGas += v.gasCost;
      totalToll += v.tollCost;
      if (v.vehicleType === 'car') {
        carCost += tripTotal;
        carCount += 1;
      } else {
        motoCost += tripTotal;
        motoCount += 1;
      }
      if (v.status === 'completed') {
        completedSpent += tripTotal;
      } else {
        scheduledProjected += tripTotal;
      }
    }

    return {
      totalCost,
      totalGas,
      totalToll,
      carCost,
      carCount,
      motoCost,
      motoCount,
      completedSpent,
      scheduledProjected,
    };
  }, [periodVisits]);

  // Filtered table/list of all visits
  const filteredVisits = useMemo(() => {
    return visits
      .filter((v) => {
        if (statusFilter !== 'all' && v.status !== statusFilter) return false;
        if (vehicleFilter !== 'all' && v.vehicleType !== vehicleFilter) return false;
        if (projectFilter !== 'all' && v.projectId !== projectFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          const proj = projectMap.get(v.projectId);
          return (
            v.customerName.toLowerCase().includes(q) ||
            v.location.toLowerCase().includes(q) ||
            v.purpose.toLowerCase().includes(q) ||
            (proj && `${proj.code} ${proj.name}`.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => a.visitDate.localeCompare(b.visitDate));
  }, [visits, statusFilter, vehicleFilter, projectFilter, search, projectMap]);

  const mobileSelectedVisit = mobileSelectedVisitId
    ? visits.find((v) => v.id === mobileSelectedVisitId) ?? null
    : null;

  const activeMobileFiltersCount = [
    statusFilter !== 'all',
    vehicleFilter !== 'all',
    projectFilter !== 'all',
    search.trim() !== '',
    periodPreset !== 'this_week',
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {/* Mobile Visit Detail Subpage */}
      {mobileSelectedVisit && (() => {
        const proj = projectMap.get(mobileSelectedVisit.projectId);
        const total = mobileSelectedVisit.gasCost + mobileSelectedVisit.tollCost;
        const daysDiff = diffDaysFromToday(mobileSelectedVisit.visitDate, today);
        const timingHint =
          mobileSelectedVisit.status === 'scheduled'
            ? daysDiff === 0
              ? 'Today'
              : daysDiff === 1
                ? 'Tomorrow'
                : daysDiff < 0
                  ? `${Math.abs(daysDiff)}d ago`
                  : `In ${daysDiff}d`
            : null;
        return (
          <div className="md:hidden space-y-4">
            <button
              type="button"
              onClick={() => setMobileSelectedVisitId(null)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Visits</span>
            </button>

            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-slate-500">
                    {formatFullDate(mobileSelectedVisit.visitDate)} · {mobileSelectedVisit.visitTime}
                  </span>
                  {timingHint && (
                    <span
                      className={`font-semibold ${
                        daysDiff <= 1 ? 'text-amber-700' : 'text-blue-700'
                      }`}
                    >
                      · {timingHint}
                    </span>
                  )}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 break-words">
                  {mobileSelectedVisit.customerName}
                </h2>
                <div className="mt-1 text-xs font-medium capitalize text-slate-600">
                  Status: {mobileSelectedVisit.status}
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Project</span>
                  <span className="font-medium text-slate-900 text-right truncate">
                    {proj
                      ? `${proj.code} · ${proj.name} (${trackLabel(proj.track, categories)})`
                      : 'Project'}
                  </span>
                </div>
                {mobileSelectedVisit.location && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Location</span>
                    <span className="font-medium text-slate-900 text-right">
                      {mobileSelectedVisit.location}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Vehicle</span>
                  <span className="font-medium text-slate-900">
                    {mobileSelectedVisit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Gas / Fuel</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(mobileSelectedVisit.gasCost)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Toll / Parking</span>
                  <span className="font-mono text-slate-900">
                    {formatCurrency(mobileSelectedVisit.tollCost)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <span className="font-semibold text-slate-700">Total Trip Cost</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>

              {mobileSelectedVisit.purpose && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {mobileSelectedVisit.purpose}
                </div>
              )}

              {externalCalendarSyncEnabled && mobileSelectedVisit.status !== 'cancelled' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onSyncVisitCalendar(mobileSelectedVisit)}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold ${
                      mobileSelectedVisit.googleEventId
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{mobileSelectedVisit.googleEventId ? 'GCal Synced' : 'Sync Google'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSyncVisitOutlook(mobileSelectedVisit)}
                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold ${
                      mobileSelectedVisit.outlookEventId
                        ? 'border-sky-200 bg-sky-50 text-sky-700'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{mobileSelectedVisit.outlookEventId ? 'Outlook Synced' : 'Sync Outlook'}</span>
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateVisitStatus(
                      mobileSelectedVisit,
                      mobileSelectedVisit.status === 'completed' ? 'scheduled' : 'completed'
                    )
                  }
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border px-4 py-2 text-xs font-semibold ${
                    mobileSelectedVisit.status === 'completed'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-blue-200 bg-blue-50 text-blue-700'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {mobileSelectedVisit.status === 'completed'
                      ? 'Completed (Tap to Reopen)'
                      : 'Mark Visit Completed'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onEditVisit(mobileSelectedVisit)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    <span>Edit Visit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteVisit(mobileSelectedVisit);
                      setMobileSelectedVisitId(null);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Page Content (hidden on < md when mobile detail subpage is open) */}
      <div className={mobileSelectedVisit ? 'hidden md:block space-y-6' : 'space-y-6'}>
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Customer Visits & Travel Costs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Schedule customer visits, auto-sync car or motorcycle trip expenses to project budgets, and forecast weekly/monthly travel spend.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setMobileFilterModalOpen(true)}
            className={`md:hidden inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold ${
              activeMobileFiltersCount > 0
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter &amp; Forecast</span>
            {activeMobileFiltersCount > 0 && (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white">
                {activeMobileFiltersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenNewVisit}
            className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Schedule Visit</span>
          </button>
        </div>
      </div>

      {/* Weekly / Monthly Travel Cost Planner & Summary (desktop/tablet) */}
      <section className="hidden md:block rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Weekly & Monthly Travel Cost Forecast
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Period: {formatFullDate(rangeStart)} — {formatFullDate(rangeEnd)} ({periodVisits.length}{' '}
              {periodVisits.length === 1 ? 'visit' : 'visits'})
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-1.5">
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
              {(
                [
                  ['last_week', 'Last Week'],
                  ['this_week', 'This Week'],
                  ['next_week', 'Next Week'],
                  ['last_month', 'Last Month'],
                  ['this_month', 'This Month'],
                  ['next_month', 'Next Month'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`min-h-[36px] sm:min-h-0 rounded-md border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap text-center ${
                    periodPreset === key
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex w-full sm:w-auto items-center gap-1.5 sm:pl-1">
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => {
                  const val = e.target.value;
                  setPeriodPreset('custom');
                  setRangeStart(val);
                  if (val) {
                    notifyFilterChange(
                      'Start date updated',
                      `${formatShortDate(val)} — ${formatShortDate(rangeEnd)}`
                    );
                  }
                }}
                className="flex-1 min-w-0 min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="Travel period start date"
              />
              <span className="text-xs text-slate-400 shrink-0">–</span>
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => {
                  const val = e.target.value;
                  setPeriodPreset('custom');
                  setRangeEnd(val);
                  if (val) {
                    notifyFilterChange(
                      'End date updated',
                      `${formatShortDate(rangeStart)} — ${formatShortDate(val)}`
                    );
                  }
                }}
                className="flex-1 min-w-0 min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                aria-label="Travel period end date"
              />
            </div>
          </div>
        </div>

        {/* 4-column travel cost metrics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-1">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Total Trip Cost</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(costSummary.totalCost)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
              Gas {formatCurrency(costSummary.totalGas)} · Toll{' '}
              {formatCurrency(costSummary.totalToll)}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-medium text-slate-500">Spent vs. Projected</div>
            <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(costSummary.scheduledProjected)}
              <span className="text-xs font-normal text-slate-500"> upcoming</span>
            </div>
            <div className="mt-1 text-[11px] text-emerald-700 font-mono tabular-nums">
              {formatCurrency(costSummary.completedSpent)} already completed
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Car Trips</span>
              <Car className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(costSummary.carCost)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {costSummary.carCount} {costSummary.carCount === 1 ? 'trip' : 'trips'} in window
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Motorcycle Trips</span>
              <Bike className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatCurrency(costSummary.motoCost)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {costSummary.motoCount} {costSummary.motoCount === 1 ? 'trip' : 'trips'} in window
            </div>
          </div>
        </div>
      </section>

      {/* Visit Schedule Table & Filters */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Visit Schedule ({filteredVisits.length})
          </h2>

          <div className="hidden md:flex flex-wrap items-center gap-2.5">
            <select
              value={statusFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | VisitStatus;
                setStatusFilter(val);
                notifyFilterChange(
                  'Visit status filter updated',
                  val === 'all' ? 'All statuses' : val.charAt(0).toUpperCase() + val.slice(1)
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter visits by status"
            >
              <option value="all">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={vehicleFilter}
              onChange={(e) => {
                const val = e.target.value as 'all' | VehicleType;
                setVehicleFilter(val);
                notifyFilterChange(
                  'Vehicle filter updated',
                  val === 'all' ? 'All vehicles' : val === 'car' ? 'Car' : 'Motorcycle'
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter visits by vehicle"
            >
              <option value="all">All Vehicles</option>
              <option value="car">Car</option>
              <option value="motorcycle">Motorcycle</option>
            </select>

            <select
              value={projectFilter}
              onChange={(e) => {
                const val = e.target.value;
                setProjectFilter(val);
                const proj = projectMap.get(val);
                notifyFilterChange(
                  'Visit project filter updated',
                  val === 'all'
                    ? 'All projects'
                    : proj
                      ? `${proj.code} · ${proj.name}`
                      : undefined
                );
              }}
              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              aria-label="Filter visits by project"
            >
              <option value="all">All Projects</option>
              {groupedProjectGroups.map((group) => (
                <optgroup key={group.categoryId} label={`${group.label} Projects`}>
                  {group.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <div className="relative w-44">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer..."
                className="w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredVisits.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No customer visits found</p>
            <p className="mt-1 text-xs text-slate-500">
              Schedule a customer visit to track your route date, vehicle type, and travel expenses.
            </p>
            <button
              type="button"
              onClick={onOpenNewVisit}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Schedule Visit</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredVisits.map((visit) => {
              const proj = projectMap.get(visit.projectId);
              const total = visit.gasCost + visit.tollCost;
              const daysDiff = diffDaysFromToday(visit.visitDate, today);
              const timingHint =
                visit.status === 'scheduled'
                  ? daysDiff === 0
                    ? 'Today'
                    : daysDiff === 1
                      ? 'Tomorrow'
                      : daysDiff < 0
                        ? `${Math.abs(daysDiff)}d ago`
                        : `In ${daysDiff}d`
                  : null;

              return (
                <div
                  key={visit.id}
                  className="px-4 py-4 sm:px-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-start gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateVisitStatus(
                          visit,
                          visit.status === 'completed' ? 'scheduled' : 'completed'
                        )
                      }
                      className="flex h-10 w-10 -ml-2 -mt-2 sm:m-0 sm:mt-0.5 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-md sm:rounded transition-colors"
                      title={
                        visit.status === 'completed'
                          ? 'Mark scheduled'
                          : 'Mark visit completed'
                      }
                      aria-label={`Toggle visit status for ${visit.customerName}`}
                    >
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                          visit.status === 'completed'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMobileSelectedVisitId(visit.id)}
                      className="min-w-0 flex-1 text-left md:cursor-default md:pointer-events-none"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-display text-sm font-semibold text-slate-900 break-words">
                          {visit.customerName}
                        </span>
                        {timingHint && (
                          <span
                            className={`text-xs font-semibold ${
                              daysDiff <= 1 ? 'text-amber-700' : 'text-blue-700'
                            }`}
                          >
                            · {timingHint}
                          </span>
                        )}
                        {visit.status === 'cancelled' && (
                          <span className="text-xs font-medium text-slate-400">
                            · Cancelled
                          </span>
                        )}
                        {visit.status === 'completed' && (
                          <span className="text-xs font-medium text-emerald-700">
                            · Completed
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-slate-700">
                          {formatShortDate(visit.visitDate)} {visit.visitTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {proj ? `${proj.code} · ${proj.name}` : 'Project'}
                        </span>
                        {visit.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                              {visit.location}
                            </span>
                          </>
                        )}
                      </div>

                      {visit.purpose && (
                        <div className="mt-1 text-xs text-slate-600 line-clamp-2 md:line-clamp-none">
                          {visit.purpose}
                        </div>
                      )}
                    </button>
                  </div>

                  <div className="hidden md:flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:justify-end sm:gap-4 pl-8 lg:pl-0 shrink-0">
                    <div className="text-left lg:text-right">
                      <div className="flex items-center lg:justify-end gap-1.5 text-xs font-medium text-slate-700">
                        {visit.vehicleType === 'car' ? (
                          <Car className="h-3.5 w-3.5 text-slate-500" />
                        ) : (
                          <Bike className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        <span>
                          {visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(total)}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        Gas {formatCurrency(visit.gasCost)} + Toll{' '}
                        {formatCurrency(visit.tollCost)}
                        {visit.status !== 'cancelled' && ' · Budget synced'}
                        {externalCalendarSyncEnabled && visit.googleEventId && ' · Google'}
                        {externalCalendarSyncEnabled && visit.outlookEventId && ' · Outlook'}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-1">
                      {externalCalendarSyncEnabled && visit.status !== 'cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSyncVisitCalendar(visit)}
                            className={`inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded px-2.5 sm:px-2 py-1 text-[11px] font-medium transition-colors ${
                              visit.googleEventId
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title={
                              googleConnected
                                ? visit.googleEventId
                                  ? 'Update Google Calendar visit event'
                                  : 'Sync visit to Google Calendar'
                                : 'Connect Google Calendar to sync this visit'
                            }
                          >
                            <Calendar className="h-3 w-3" />
                            <span>{visit.googleEventId ? 'GCal ✓' : 'Google'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSyncVisitOutlook(visit)}
                            className={`inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded px-2.5 sm:px-2 py-1 text-[11px] font-medium transition-colors ${
                              visit.outlookEventId
                                ? 'bg-sky-50 text-sky-700 hover:bg-sky-100'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title={
                              outlookConnected
                                ? visit.outlookEventId
                                  ? 'Update Outlook Calendar visit event'
                                  : 'Sync visit to Outlook Calendar'
                                : 'Connect Outlook Email to sync this visit'
                            }
                          >
                            <Calendar className="h-3 w-3" />
                            <span>{visit.outlookEventId ? 'Outlook ✓' : 'Outlook'}</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditVisit(visit)}
                        className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Edit visit to ${visit.customerName}`}
                      >
                        <Edit2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVisit(visit)}
                        className="inline-flex h-9 w-9 sm:h-auto sm:w-auto items-center justify-center rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label={`Delete visit to ${visit.customerName}`}
                      >
                        <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mobile compact trip total summary row */}
                  <div className="md:hidden pl-8 flex items-center justify-between text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      {visit.vehicleType === 'car' ? (
                        <Car className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <Bike className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span>{visit.vehicleType === 'car' ? 'Car' : 'Motorcycle'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileSelectedVisitId(visit.id)}
                      className="font-mono font-semibold text-slate-900 tabular-nums"
                    >
                      {formatCurrency(total)} · Details →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

      {/* Mobile Fullscreen Filter & Forecast Modal */}
      {mobileFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden md:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="visits-filter-modal-title"
        >
          <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2
                id="visits-filter-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Filter Visits &amp; Travel Forecast
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                aria-label="Close filter modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Mobile Forecast Summary */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Forecast Total ({periodVisits.length}{' '}
                    {periodVisits.length === 1 ? 'visit' : 'visits'})
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {formatCurrency(costSummary.totalCost)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                  <span>Gas {formatCurrency(costSummary.totalGas)}</span>
                  <span>Toll {formatCurrency(costSummary.totalToll)}</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 font-mono">
                  <span>Upcoming {formatCurrency(costSummary.scheduledProjected)}</span>
                  <span className="text-emerald-700">
                    Done {formatCurrency(costSummary.completedSpent)}
                  </span>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Forecast Period Preset
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['last_week', 'Last Week'],
                      ['this_week', 'This Week'],
                      ['next_week', 'Next Week'],
                      ['last_month', 'Last Month'],
                      ['this_month', 'This Month'],
                      ['next_month', 'Next Month'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyPreset(key)}
                      className={`min-h-[38px] rounded-md border px-2 py-1.5 text-xs font-medium ${
                        periodPreset === key
                          ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Start Date
                  <input
                    type="date"
                    value={rangeStart}
                    onChange={(e) => {
                      setPeriodPreset('custom');
                      setRangeStart(e.target.value);
                    }}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  End Date
                  <input
                    type="date"
                    value={rangeEnd}
                    onChange={(e) => {
                      setPeriodPreset('custom');
                      setRangeEnd(e.target.value);
                    }}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Search Customer / Location
                <div className="relative mt-1.5">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Customer, location, purpose..."
                    className="w-full min-h-[42px] rounded-md border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Status
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | VisitStatus)}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="all">All Statuses</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Vehicle
                  <select
                    value={vehicleFilter}
                    onChange={(e) => setVehicleFilter(e.target.value as 'all' | VehicleType)}
                    className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    <option value="all">All Vehicles</option>
                    <option value="car">Car</option>
                    <option value="motorcycle">Motorcycle</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Project
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                >
                  <option value="all">All Projects</option>
                  {groupedProjectGroups.map((group) => (
                    <optgroup key={group.categoryId} label={`${group.label} Projects`}>
                      {group.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex shrink-0 items-center gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setVehicleFilter('all');
                  setProjectFilter('all');
                  setSearch('');
                  applyPreset('this_week');
                  setMobileFilterModalOpen(false);
                }}
                className="flex-1 min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
              >
                Reset All
              </button>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
