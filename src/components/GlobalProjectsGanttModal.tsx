import React, { useEffect, useMemo, useState } from 'react';
import { ChartGantt, Lock, X } from 'lucide-react';
import { Project, ProjectCategory, Task, WorkTrack } from '../types';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  addDaysISO,
  compareOptionalDateAsc,
  diffDaysFromToday,
  formatShortDate,
  formatTaskPlanDates,
  getTaskPlanDates,
  getTodayISO,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import {
  formatDayTick,
  GANTT_ZOOM_CONFIG,
  GanttZoomLevel,
} from '../utils/ganttZoom';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { GanttZoomControls } from './GanttZoomControls';

interface GlobalProjectsGanttModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  projectCategories?: ProjectCategory[];
  tasks: Task[];
}

function isISODate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function getTaskScheduleDates(task: Task): string[] {
  const planDates = getTaskPlanDates(task);
  const all = isISODate(task.deadlineDate)
    ? [...planDates, task.deadlineDate]
    : [...planDates];
  return Array.from(new Set(all)).sort((a, b) => a.localeCompare(b));
}

export const GlobalProjectsGanttModal: React.FC<GlobalProjectsGanttModalProps> = ({
  isOpen,
  onClose,
  projects,
  projectCategories,
  tasks,
}) => {
  const [trackFilter, setTrackFilter] = useState<'all' | WorkTrack>('all');
  const [zoom, setZoom] = useState<GanttZoomLevel>('week');

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const todayISO = getTodayISO();

  const activeProjects = useMemo(() => {
    return projects
      .filter((p) => p.status === 'active')
      .filter((p) => trackFilter === 'all' || p.track === trackFilter)
      .sort((a, b) => {
        const byStart = a.startDate.localeCompare(b.startDate);
        if (byStart !== 0) return byStart;
        return a.code.localeCompare(b.code);
      });
  }, [projects, trackFilter]);

  const tasksByProject = useMemo(() => {
    const map = new Map<string, Task[]>();
    const activeIds = new Set(activeProjects.map((p) => p.id));

    for (const task of tasks) {
      if (!activeIds.has(task.projectId)) continue;
      const list = map.get(task.projectId);
      if (list) {
        list.push(task);
      } else {
        map.set(task.projectId, [task]);
      }
    }

    for (const [, list] of map) {
      list.sort((a, b) => {
        const aDates = getTaskScheduleDates(a);
        const bDates = getTaskScheduleDates(b);
        const byStart = compareOptionalDateAsc(aDates[0], bDates[0]);
        if (byStart !== 0) return byStart;
        const byDeadline = compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
        if (byDeadline !== 0) return byDeadline;
        return a.title.localeCompare(b.title);
      });
    }

    return map;
  }, [activeProjects, tasks]);

  const combinedTasks = useMemo(() => {
    const all: Task[] = [];
    for (const proj of activeProjects) {
      const list = tasksByProject.get(proj.id);
      if (list) all.push(...list);
    }
    return all;
  }, [activeProjects, tasksByProject]);

  const completedCount = useMemo(
    () => combinedTasks.filter((t) => t.status === 'done').length,
    [combinedTasks]
  );

  const timelineBounds = useMemo(() => {
    const candidates: string[] = [];
    for (const project of activeProjects) {
      if (isISODate(project.startDate)) candidates.push(project.startDate);
      if (isISODate(project.targetEndDate)) candidates.push(project.targetEndDate);
    }
    for (const task of combinedTasks) {
      candidates.push(...getTaskScheduleDates(task));
    }

    if (candidates.length === 0) {
      candidates.push(todayISO, addDaysISO(todayISO, 13));
    }

    candidates.sort();
    const rawMin = candidates[0];
    const rawMax = candidates[candidates.length - 1];

    const rangeStart = addDaysISO(rawMin, -2);
    let rangeEnd = addDaysISO(rawMax, 3);
    if (diffDaysFromToday(rangeEnd, rangeStart) + 1 < 14) {
      rangeEnd = addDaysISO(rangeStart, 13);
    }

    const totalDays = Math.max(14, diffDaysFromToday(rangeEnd, rangeStart) + 1);
    const step = GANTT_ZOOM_CONFIG[zoom].tickStep;

    const ticks: { offset: number; iso: string }[] = [];
    for (let i = 0; i < totalDays; i += step) {
      ticks.push({ offset: i, iso: addDaysISO(rangeStart, i) });
    }

    const todayOffset = diffDaysFromToday(todayISO, rangeStart);
    const hasToday = todayOffset >= 0 && todayOffset < totalDays;

    return {
      rangeStart,
      rangeEnd,
      totalDays,
      ticks,
      todayOffset,
      hasToday,
    };
  }, [activeProjects, combinedTasks, todayISO, zoom]);

  if (!isOpen) return null;

  const zoomConfig = GANTT_ZOOM_CONFIG[zoom];
  const isDayZoom = zoom === 'day';
  const trackMinWidth = Math.max(560, timelineBounds.totalDays * zoomConfig.dayWidth);

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-gantt-modal-title"
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-slate-50">
        {/* Top Title Bar */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-700">
              <ChartGantt className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="global-gantt-modal-title"
                  className="font-display text-base font-bold text-slate-900 truncate"
                >
                  Global Active Projects Gantt
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 shrink-0">
                  <Lock className="h-3 w-3" />
                  <span>Read-only</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate tabular-nums">
                {activeProjects.length} active {activeProjects.length === 1 ? 'project' : 'projects'} ·{' '}
                {combinedTasks.length} combined {combinedTasks.length === 1 ? 'task' : 'tasks'} ·{' '}
                {completedCount}/{combinedTasks.length} completed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Close global Gantt chart"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {/* Read-only Legend, Track Scope & Zoom Bar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6 text-[11px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setTrackFilter('all')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  trackFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setTrackFilter(cat.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    trackFilter === cat.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <GanttZoomControls zoom={zoom} onChange={setZoom} />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="font-mono text-slate-500 tabular-nums">
              {formatShortDate(timelineBounds.rangeStart)} – {formatShortDate(timelineBounds.rangeEnd)}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3 rounded-xs bg-slate-400/50 border border-slate-400" aria-hidden="true" />
              Project Window
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-slate-700" aria-hidden="true" />
              To Do
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-blue-600" aria-hidden="true" />
              In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-emerald-600" aria-hidden="true" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-red-600" aria-hidden="true" />
              Overdue
            </span>
          </div>
        </div>

        {/* Scrollable Global Unified Timeline Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-5">
          {activeProjects.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                No active projects to display
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Active projects and their scheduled tasks will appear here across a unified timeline.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
              <div style={{ minWidth: `${trackMinWidth + 260}px` }}>
                {/* Unified Global Date Header */}
                <div className="flex border-b border-slate-200 bg-slate-50">
                  <div className="w-60 sm:w-72 shrink-0 sticky left-0 z-20 bg-slate-50 border-r border-slate-200 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 flex items-center justify-between">
                    <span>Active Projects & Tasks</span>
                    <span className="font-mono tabular-nums">{combinedTasks.length}</span>
                  </div>

                  <div className={`relative flex-1 ${isDayZoom ? 'h-11' : 'h-10'}`}>
                    {timelineBounds.ticks.map((tick) => {
                      const leftPct = (tick.offset / timelineBounds.totalDays) * 100;
                      if (isDayZoom) {
                        const dayMeta = formatDayTick(tick.iso);
                        const isTodayCell = tick.iso === todayISO;
                        return (
                          <div
                            key={tick.iso}
                            className={`absolute top-0 bottom-0 border-l border-slate-200 px-1.5 py-1 flex flex-col justify-center overflow-hidden ${
                              isTodayCell
                                ? 'bg-blue-50/80 text-blue-700'
                                : dayMeta.isWeekend
                                  ? 'bg-slate-100/80 text-slate-500'
                                  : 'text-slate-600'
                            }`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${(1 / timelineBounds.totalDays) * 100}%`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9px] font-semibold uppercase tracking-wide leading-tight">
                                {dayMeta.weekday}
                              </span>
                              {isTodayCell && (
                                <span className="rounded-xs bg-blue-600 px-1 py-0.5 font-mono text-[8px] font-semibold uppercase leading-none text-white">
                                  Today
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[10px] font-medium tabular-nums whitespace-nowrap leading-tight">
                              {dayMeta.shortDate}
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={tick.iso}
                          className="absolute top-0 bottom-0 border-l border-slate-200 pl-1.5 pt-2.5 font-mono text-[10px] text-slate-500 tabular-nums whitespace-nowrap"
                          style={{ left: `${leftPct}%` }}
                        >
                          {formatShortDate(tick.iso)}
                        </div>
                      );
                    })}

                    {timelineBounds.hasToday && (
                      <div
                        className="absolute top-0 bottom-0 border-l-2 border-blue-600 z-10 pointer-events-none"
                        style={{
                          left: `${
                            isDayZoom
                              ? (timelineBounds.todayOffset / timelineBounds.totalDays) * 100
                              : ((timelineBounds.todayOffset + 0.5) / timelineBounds.totalDays) *
                                100
                          }%`,
                        }}
                      >
                        {!isDayZoom && (
                          <span className="ml-1 inline-block rounded-xs bg-blue-600 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase leading-none text-white">
                            Today
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Combined Project + Task Rows */}
                <div className="divide-y divide-slate-200">
                  {activeProjects.map((project) => {
                    const projectTasks = tasksByProject.get(project.id) ?? [];
                    const pDone = projectTasks.filter((t) => t.status === 'done').length;

                    const hasProjDates =
                      isISODate(project.startDate) && isISODate(project.targetEndDate);
                    const pStart =
                      hasProjDates && project.startDate <= project.targetEndDate
                        ? project.startDate
                        : project.targetEndDate;
                    const pEnd =
                      hasProjDates && project.targetEndDate >= project.startDate
                        ? project.targetEndDate
                        : project.startDate;
                    const pOffset = hasProjDates
                      ? Math.max(0, diffDaysFromToday(pStart, timelineBounds.rangeStart))
                      : 0;
                    const pDays = hasProjDates
                      ? Math.max(1, diffDaysFromToday(pEnd, pStart) + 1)
                      : 1;
                    const pLeftPct = (pOffset / timelineBounds.totalDays) * 100;
                    const pWidthPct = Math.max(
                      (pDays / timelineBounds.totalDays) * 100,
                      (1 / timelineBounds.totalDays) * 100
                    );

                    return (
                      <div key={project.id} className="divide-y divide-slate-100">
                        {/* Project Summary Row */}
                        <div className="flex bg-slate-50/70">
                          <div className="w-60 sm:w-72 shrink-0 sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-4 py-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: project.accentColor }}
                                  aria-hidden="true"
                                />
                                <span className="font-mono text-[11px] font-semibold text-slate-600 shrink-0">
                                  {project.code}
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate">
                                  {project.name}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                                {pDone}/{projectTasks.length}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {trackLabel(project.track, categories)} · {formatShortDate(project.startDate)} →{' '}
                              {formatShortDate(project.targetEndDate)}
                            </div>
                          </div>

                          <div className="relative flex-1 min-h-[46px] flex items-center">
                            {timelineBounds.ticks.map((tick) => {
                              const dayMeta = isDayZoom ? formatDayTick(tick.iso) : null;
                              return (
                                <div
                                  key={tick.iso}
                                  className={`absolute top-0 bottom-0 border-l border-slate-200/60 pointer-events-none ${
                                    dayMeta?.isWeekend ? 'bg-slate-100/50' : ''
                                  }`}
                                  style={{
                                    left: `${(tick.offset / timelineBounds.totalDays) * 100}%`,
                                    ...(isDayZoom
                                      ? { width: `${(1 / timelineBounds.totalDays) * 100}%` }
                                      : {}),
                                  }}
                                />
                              );
                            })}

                            {timelineBounds.hasToday && (
                              <div
                                className="absolute top-0 bottom-0 border-l-2 border-blue-600/50 pointer-events-none z-10"
                                style={{
                                  left: `${
                                    isDayZoom
                                      ? (timelineBounds.todayOffset / timelineBounds.totalDays) * 100
                                      : ((timelineBounds.todayOffset + 0.5) /
                                          timelineBounds.totalDays) *
                                        100
                                  }%`,
                                }}
                              />
                            )}

                            {hasProjDates && (
                              <div
                                className="absolute h-5 rounded border px-2 flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-900 overflow-hidden"
                                style={{
                                  left: `${pLeftPct}%`,
                                  width: `${pWidthPct}%`,
                                  backgroundColor: `${project.accentColor}22`,
                                  borderColor: `${project.accentColor}88`,
                                }}
                                title={`${project.name}: ${formatShortDate(pStart)} → ${formatShortDate(pEnd)} (${pDays}d)`}
                              >
                                <span className="truncate">{project.name}</span>
                                <span className="font-mono text-[10px] text-slate-700 tabular-nums shrink-0">
                                  {pDays}d
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Read-Only Task Rows */}
                        {projectTasks.length === 0 ? (
                          <div className="flex bg-white">
                            <div className="w-60 sm:w-72 shrink-0 sticky left-0 z-10 bg-white border-r border-slate-200 px-4 py-2.5 pl-7 text-[11px] text-slate-400">
                              No tasks scheduled
                            </div>
                            <div className="relative flex-1 min-h-[36px]" />
                          </div>
                        ) : (
                          projectTasks.map((task, idx) => {
                            const scheduleDates = getTaskScheduleDates(task);
                            const planDates = getTaskPlanDates(task);
                            const hasSchedule = scheduleDates.length > 0;
                            const normStart = hasSchedule ? scheduleDates[0] : '';
                            const normEnd = hasSchedule
                              ? scheduleDates[scheduleDates.length - 1]
                              : '';

                            const offsetDays = hasSchedule
                              ? Math.max(
                                  0,
                                  diffDaysFromToday(normStart, timelineBounds.rangeStart)
                                )
                              : 0;
                            const durationDays = hasSchedule
                              ? Math.max(1, diffDaysFromToday(normEnd, normStart) + 1)
                              : 0;
                            const leftPct = hasSchedule
                              ? (offsetDays / timelineBounds.totalDays) * 100
                              : 0;
                            const widthPct = hasSchedule
                              ? Math.max(
                                  (durationDays / timelineBounds.totalDays) * 100,
                                  (1 / timelineBounds.totalDays) * 100
                                )
                              : 0;

                            const isDone = task.status === 'done';
                            const isOverdue =
                              !isDone &&
                              isISODate(task.deadlineDate) &&
                              task.deadlineDate < todayISO;
                            const barTone = isDone
                              ? 'bg-emerald-600 text-white'
                              : isOverdue
                                ? 'bg-red-600 text-white'
                                : task.status === 'in_progress'
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-700 text-white';

                            const statusText = isOverdue
                              ? 'Overdue'
                              : taskStatusLabel(task.status);
                            const subtitleDates = hasSchedule
                              ? `${formatTaskPlanDates(planDates, 'No plan')} → ${
                                  isISODate(task.deadlineDate)
                                    ? formatShortDate(task.deadlineDate)
                                    : 'No deadline'
                                }`
                              : 'Unscheduled';

                            return (
                              <div key={task.id} className="flex bg-white">
                                <div className="w-60 sm:w-72 shrink-0 sticky left-0 z-10 bg-white border-r border-slate-200 px-4 py-2 pl-7 flex items-start gap-2">
                                  <span className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className={`text-xs font-medium truncate ${
                                        isDone ? 'text-slate-400 line-through' : 'text-slate-800'
                                      }`}
                                    >
                                      {task.title}
                                    </div>
                                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-500 tabular-nums truncate">
                                      <span>{subtitleDates}</span>
                                      <span aria-hidden="true">·</span>
                                      <span
                                        className={
                                          isOverdue
                                            ? 'text-red-600 font-semibold'
                                            : isDone
                                              ? 'text-emerald-700'
                                              : task.status === 'in_progress'
                                                ? 'text-blue-600'
                                                : ''
                                        }
                                      >
                                        {statusText}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="relative flex-1 min-h-[44px] flex items-center">
                                  {timelineBounds.ticks.map((tick) => {
                                    const dayMeta = isDayZoom ? formatDayTick(tick.iso) : null;
                                    const isTodayCell = isDayZoom && tick.iso === todayISO;
                                    return (
                                      <div
                                        key={tick.iso}
                                        className={`absolute top-0 bottom-0 border-l border-slate-100 pointer-events-none ${
                                          isTodayCell
                                            ? 'bg-blue-50/40'
                                            : dayMeta?.isWeekend
                                              ? 'bg-slate-50/80'
                                              : ''
                                        }`}
                                        style={{
                                          left: `${(tick.offset / timelineBounds.totalDays) * 100}%`,
                                          ...(isDayZoom
                                            ? { width: `${(1 / timelineBounds.totalDays) * 100}%` }
                                            : {}),
                                        }}
                                      />
                                    );
                                  })}

                                  {timelineBounds.hasToday && (
                                    <div
                                      className="absolute top-0 bottom-0 border-l-2 border-blue-600/45 pointer-events-none z-10"
                                      style={{
                                        left: `${
                                          isDayZoom
                                            ? (timelineBounds.todayOffset /
                                                timelineBounds.totalDays) *
                                              100
                                            : ((timelineBounds.todayOffset + 0.5) /
                                                timelineBounds.totalDays) *
                                              100
                                        }%`,
                                      }}
                                    />
                                  )}

                                  {hasSchedule ? (
                                    <div
                                      style={{
                                        left: `${leftPct}%`,
                                        width: `${widthPct}%`,
                                      }}
                                      title={`${project.code} · ${task.title} | Plan: ${
                                        planDates.length > 0
                                          ? planDates.map(formatShortDate).join(', ')
                                          : 'None'
                                      } | Deadline: ${
                                        isISODate(task.deadlineDate)
                                          ? formatShortDate(task.deadlineDate)
                                          : 'None'
                                      } (${durationDays}d) · ${statusText}`}
                                      className={`absolute z-10 h-5 rounded px-2 flex items-center justify-between gap-1 text-[10px] font-medium overflow-hidden select-none ${barTone}`}
                                    >
                                      <span className="truncate">{task.title}</span>
                                      <span className="font-mono text-[9px] opacity-90 tabular-nums shrink-0">
                                        {durationDays}d
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="relative z-10 ml-3 rounded border border-dashed border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-400">
                                      No schedule dates
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Footer Bar */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">
          <span className="hidden sm:inline text-xs text-slate-500">
            Read-only global view of active projects and combined task schedules.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
