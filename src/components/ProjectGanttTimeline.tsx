import React, { useMemo } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { Project, ProjectCategory, Task } from '../types';
import {
  addDaysISO,
  compareOptionalDateAsc,
  diffDaysFromToday,
  formatShortDate,
  formatTaskPlanDates,
  getTaskPlanDates,
  getTodayISO,
  projectStatusLabel,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import {
  formatDayTick,
  GANTT_ZOOM_CONFIG,
  GanttZoomLevel,
} from '../utils/ganttZoom';

interface ProjectGanttTimelineProps {
  project: Project;
  projectCategories?: ProjectCategory[];
  tasks: Task[];
  onEditTask: (task: Task) => void;
  onOpenNewTask?: (projectId: string) => void;
  showProjectHeader?: boolean;
  isFiltered?: boolean;
  zoom?: GanttZoomLevel;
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

export const ProjectGanttTimeline: React.FC<ProjectGanttTimelineProps> = ({
  project,
  projectCategories,
  tasks,
  onEditTask,
  onOpenNewTask,
  showProjectHeader = false,
  isFiltered = false,
  zoom = 'week',
}) => {
  const todayISO = getTodayISO();

  const sequencedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const aDates = getTaskScheduleDates(a);
      const bDates = getTaskScheduleDates(b);
      const byStart = compareOptionalDateAsc(aDates[0], bDates[0]);
      if (byStart !== 0) return byStart;
      const byDeadline = compareOptionalDateAsc(a.deadlineDate, b.deadlineDate);
      if (byDeadline !== 0) return byDeadline;
      return a.title.localeCompare(b.title);
    });
  }, [tasks]);

  const timelineData = useMemo(() => {
    const candidates: string[] = [];
    if (isISODate(project.startDate)) candidates.push(project.startDate);
    if (isISODate(project.targetEndDate)) candidates.push(project.targetEndDate);

    for (const t of sequencedTasks) {
      candidates.push(...getTaskScheduleDates(t));
    }

    if (candidates.length === 0) {
      candidates.push(todayISO, addDaysISO(todayISO, 13));
    }

    candidates.sort();
    const rawMin = candidates[0];
    const rawMax = candidates[candidates.length - 1];

    const rangeStart = addDaysISO(rawMin, -2);
    let rangeEnd = addDaysISO(rawMax, 3);
    const spanDays = diffDaysFromToday(rangeEnd, rangeStart) + 1;
    if (spanDays < 14) {
      rangeEnd = addDaysISO(rangeStart, 13);
    }

    const totalDays = Math.max(14, diffDaysFromToday(rangeEnd, rangeStart) + 1);
    const zoomConfig = GANTT_ZOOM_CONFIG[zoom];
    const step = zoomConfig.tickStep;

    const ticks: { offset: number; iso: string }[] = [];
    for (let i = 0; i < totalDays; i += step) {
      ticks.push({ offset: i, iso: addDaysISO(rangeStart, i) });
    }

    const todayOffset = diffDaysFromToday(todayISO, rangeStart);
    const hasToday = todayOffset >= 0 && todayOffset < totalDays;

    let projectWindowLeftPct: number | null = null;
    let projectWindowWidthPct: number | null = null;
    if (isISODate(project.startDate) && isISODate(project.targetEndDate)) {
      const pStart = project.startDate <= project.targetEndDate ? project.startDate : project.targetEndDate;
      const pEnd = project.targetEndDate >= project.startDate ? project.targetEndDate : project.startDate;
      const pOffset = diffDaysFromToday(pStart, rangeStart);
      const pDays = Math.max(1, diffDaysFromToday(pEnd, pStart) + 1);
      projectWindowLeftPct = (pOffset / totalDays) * 100;
      projectWindowWidthPct = (pDays / totalDays) * 100;
    }

    return {
      rangeStart,
      rangeEnd,
      totalDays,
      ticks,
      todayOffset,
      hasToday,
      projectWindowLeftPct,
      projectWindowWidthPct,
    };
  }, [project.startDate, project.targetEndDate, sequencedTasks, todayISO, zoom]);

  const doneCount = sequencedTasks.filter((t) => t.status === 'done').length;
  const zoomConfig = GANTT_ZOOM_CONFIG[zoom];
  const isDayZoom = zoom === 'day';
  const trackMinWidth = Math.max(560, timelineData.totalDays * zoomConfig.dayWidth);

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {showProjectHeader && (
        <div className="border-b border-slate-200 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: project.accentColor }}
                aria-hidden="true"
              />
              <span className="font-mono font-semibold text-slate-700">{project.code}</span>
              <span aria-hidden="true">·</span>
              <span>{trackLabel(project.track, projectCategories)}</span>
              <span aria-hidden="true">·</span>
              <span>{projectStatusLabel(project.status)}</span>
              <span aria-hidden="true">·</span>
              <span>{project.clientOrDept}</span>
            </div>
            <h3 className="mt-1 font-display text-base font-bold text-slate-900 truncate">
              {project.name}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-slate-700 font-medium">
                {formatShortDate(project.startDate)} → {formatShortDate(project.targetEndDate)}
              </div>
              <div className="text-[11px] text-slate-500">
                {doneCount}/{sequencedTasks.length} tasks done
              </div>
            </div>
            {onOpenNewTask && (
              <button
                type="button"
                onClick={() => onOpenNewTask(project.id)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Task</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Timeline Legend & Bounds Bar */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-2 text-slate-700 font-medium">
          <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
          <span>Task Sequence Gantt</span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span className="font-mono text-slate-500 tabular-nums">
            {formatShortDate(timelineData.rangeStart)} – {formatShortDate(timelineData.rangeEnd)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-slate-600">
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

      {sequencedTasks.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-xs font-medium text-slate-700">
            {isFiltered
              ? `No matching tasks for ${project.name}`
              : `No tasks scheduled for ${project.name}`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {isFiltered
              ? 'Adjust or reset your task status and priority filters to view timeline items.'
              : 'Add tasks with planned start dates and deadlines to render the sequence timeline.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div style={{ minWidth: `${trackMinWidth + 240}px` }}>
            {/* Date Header Axis */}
            <div className="flex border-b border-slate-200 bg-slate-50/40">
              <div className="w-60 sm:w-64 shrink-0 sticky left-0 z-10 bg-slate-50 border-r border-slate-200 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                <span>Task Sequence</span>
                <span className="font-mono tabular-nums">{sequencedTasks.length}</span>
              </div>

              <div className={`relative flex-1 ${isDayZoom ? 'h-11' : 'h-9'}`}>
                {/* Project start->target window indicator */}
                {timelineData.projectWindowLeftPct !== null &&
                  timelineData.projectWindowWidthPct !== null && (
                    <div
                      className="absolute top-0 h-1 opacity-75 z-20"
                      style={{
                        left: `${timelineData.projectWindowLeftPct}%`,
                        width: `${timelineData.projectWindowWidthPct}%`,
                        backgroundColor: project.accentColor,
                      }}
                      title={`Project schedule: ${formatShortDate(project.startDate)} → ${formatShortDate(project.targetEndDate)}`}
                    />
                  )}

                {/* Date ticks */}
                {timelineData.ticks.map((tick) => {
                  const leftPct = (tick.offset / timelineData.totalDays) * 100;
                  if (isDayZoom) {
                    const dayMeta = formatDayTick(tick.iso);
                    const isTodayCell = tick.iso === todayISO;
                    return (
                      <div
                        key={tick.iso}
                        className={`absolute top-0 bottom-0 border-l border-slate-200/80 px-1.5 py-1 flex flex-col justify-center overflow-hidden ${
                          isTodayCell
                            ? 'bg-blue-50/80 text-blue-700'
                            : dayMeta.isWeekend
                              ? 'bg-slate-100/80 text-slate-500'
                              : 'text-slate-600'
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${(1 / timelineData.totalDays) * 100}%`,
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
                      className="absolute top-0 bottom-0 border-l border-slate-200/80 pl-1.5 pt-2 font-mono text-[10px] text-slate-500 tabular-nums whitespace-nowrap"
                      style={{ left: `${leftPct}%` }}
                    >
                      {formatShortDate(tick.iso)}
                    </div>
                  );
                })}

                {/* Today marker label */}
                {timelineData.hasToday && (
                  <div
                    className="absolute top-0 bottom-0 border-l-2 border-blue-600 z-10 pointer-events-none"
                    style={{
                      left: `${
                        isDayZoom
                          ? (timelineData.todayOffset / timelineData.totalDays) * 100
                          : ((timelineData.todayOffset + 0.5) / timelineData.totalDays) * 100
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

            {/* Task Sequence Rows */}
            <div className="divide-y divide-slate-100">
              {sequencedTasks.map((task, idx) => {
                const scheduleDates = getTaskScheduleDates(task);
                const planDates = getTaskPlanDates(task);
                const hasSchedule = scheduleDates.length > 0;
                const normStart = hasSchedule ? scheduleDates[0] : '';
                const normEnd = hasSchedule ? scheduleDates[scheduleDates.length - 1] : '';

                const offsetDays = hasSchedule
                  ? diffDaysFromToday(normStart, timelineData.rangeStart)
                  : 0;
                const durationDays = hasSchedule
                  ? Math.max(1, diffDaysFromToday(normEnd, normStart) + 1)
                  : 0;
                const leftPct = hasSchedule
                  ? Math.max(0, (offsetDays / timelineData.totalDays) * 100)
                  : 0;
                const widthPct = hasSchedule
                  ? Math.max(
                      (durationDays / timelineData.totalDays) * 100,
                      (1 / timelineData.totalDays) * 100
                    )
                  : 0;

                const isDone = task.status === 'done';
                const isOverdue =
                  !isDone && isISODate(task.deadlineDate) && task.deadlineDate < todayISO;
                const barTone = isDone
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : isOverdue
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : task.status === 'in_progress'
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-slate-700 hover:bg-slate-800 text-white';

                const statusText = isOverdue ? 'Overdue' : taskStatusLabel(task.status);
                const subtitleDates = hasSchedule
                  ? `${formatTaskPlanDates(planDates, 'No plan')} → ${
                      isISODate(task.deadlineDate)
                        ? formatShortDate(task.deadlineDate)
                        : 'No deadline'
                    }`
                  : 'Unscheduled';

                return (
                  <div key={task.id} className="flex hover:bg-slate-50/70 transition-colors">
                    {/* Sticky Task Label Column */}
                    <button
                      type="button"
                      onClick={() => onEditTask(task)}
                      className="w-60 sm:w-64 shrink-0 sticky left-0 z-10 bg-white border-r border-slate-200 px-4 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5"
                    >
                      <span className="mt-0.5 font-mono text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium truncate ${
                            isDone ? 'text-slate-400 line-through' : 'text-slate-900'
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
                    </button>

                    {/* Timeline Bar Track */}
                    <div className="relative flex-1 min-h-[48px] flex items-center">
                      {/* Vertical tick grid lines */}
                      {timelineData.ticks.map((tick) => {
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
                              left: `${(tick.offset / timelineData.totalDays) * 100}%`,
                              ...(isDayZoom
                                ? { width: `${(1 / timelineData.totalDays) * 100}%` }
                                : {}),
                            }}
                          />
                        );
                      })}

                      {/* Today vertical line */}
                      {timelineData.hasToday && (
                        <div
                          className="absolute top-0 bottom-0 border-l-2 border-blue-600/60 pointer-events-none z-10"
                          style={{
                            left: `${
                              isDayZoom
                                ? (timelineData.todayOffset / timelineData.totalDays) * 100
                                : ((timelineData.todayOffset + 0.5) / timelineData.totalDays) *
                                  100
                            }%`,
                          }}
                        />
                      )}

                      {/* Task Bar */}
                      {hasSchedule ? (
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                          }}
                          title={`${task.title} | Plan: ${
                            planDates.length > 0 ? planDates.map(formatShortDate).join(', ') : 'None'
                          } | Deadline: ${
                            isISODate(task.deadlineDate)
                              ? formatShortDate(task.deadlineDate)
                              : 'None'
                          } (${durationDays}d) · ${statusText}`}
                          className={`absolute z-20 h-6 rounded px-2 flex items-center justify-between gap-1.5 text-[11px] font-medium transition-colors shadow-2xs overflow-hidden ${barTone}`}
                        >
                          <span className="truncate">{task.title}</span>
                          <span className="font-mono text-[10px] opacity-90 tabular-nums shrink-0">
                            {durationDays}d
                          </span>
                        </button>
                      ) : (
                        <span className="relative z-20 ml-3 rounded border border-dashed border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] text-slate-400">
                          No schedule dates
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
