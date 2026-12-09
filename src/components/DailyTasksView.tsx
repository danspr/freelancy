import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarMinus2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Search,
} from 'lucide-react';
import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  MeetingStatus,
  PriorityLevel,
  Project,
  Task,
  TaskStatus,
  VisitStatus,
  WorkLog,
} from '../types';
import {
  addDaysISO,
  formatFullDate,
  formatShortDate,
  formatTimeRange,
  getTaskPlanDates,
  getTodayISO,
  priorityLabel,
  taskStatusLabel,
} from '../utils/format';
import { DailyEntryDraft } from './DailyEntryModal';
import { useNotifications } from '../utils/notifications';

interface DailyTasksViewProps {
  tasks: Task[];
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  meetings: Meeting[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  isReadOnly?: boolean;
  onQuickUpdateTask: (
    task: Task,
    updates: Partial<Pick<Task, 'status' | 'priority' | 'planDate' | 'planDates' | 'deadlineDate'>>,
    toastOptions?: { title?: string; detail?: string }
  ) => void;
  onUpdateVisitStatus: (visit: CustomerVisit, nextStatus: VisitStatus) => void;
  onUpdateMeetingStatus: (meeting: Meeting, nextStatus: MeetingStatus) => void;
  onLogActivity: (draft: DailyEntryDraft) => void;
}

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

type ActivityTypeFilter = 'all' | 'tasks' | 'meetings' | 'visits';
type StatusFilter = 'all' | 'open' | 'done';

type DailyActivityRow =
  | {
      kind: 'task';
      id: string;
      sortKey: string;
      isDone: boolean;
      task: Task;
      isPlanned: boolean;
      isDeadline: boolean;
      projectLabel: string;
      alreadyLogged: boolean;
    }
  | {
      kind: 'meeting';
      id: string;
      sortKey: string;
      isDone: boolean;
      meeting: Meeting;
      projectLabel: string;
      timeRange: string;
      alreadyLogged: boolean;
    }
  | {
      kind: 'visit';
      id: string;
      sortKey: string;
      isDone: boolean;
      visit: CustomerVisit;
      projectLabel: string;
      alreadyLogged: boolean;
    };

export const DailyTasksView: React.FC<DailyTasksViewProps> = ({
  tasks,
  projects,
  maintenanceProjects,
  meetings,
  visits,
  workLogs,
  isReadOnly = false,
  onQuickUpdateTask,
  onUpdateVisitStatus,
  onUpdateMeetingStatus,
  onLogActivity,
}) => {
  const { notifyFilterChange } = useNotifications();
  const today = getTodayISO();

  const [selectedDate, setSelectedDate] = useState(today);
  const [typeFilter, setTypeFilter] = useState<ActivityTypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );
  const maintenanceMap = useMemo(
    () => new Map(maintenanceProjects.map((m) => [m.id, m])),
    [maintenanceProjects]
  );

  const loggedTitlesForDate = useMemo(() => {
    const set = new Set<string>();
    for (const log of workLogs) {
      if (log.date === selectedDate) {
        set.add(log.title.trim().toLowerCase());
      }
    }
    return set;
  }, [workLogs, selectedDate]);

  const resolveProjectLabel = (projectId?: string, maintenanceProjectId?: string) => {
    if (maintenanceProjectId) {
      const mnt = maintenanceMap.get(maintenanceProjectId);
      if (mnt) return `${mnt.code} · ${mnt.name} (Maintenance)`;
    }
    if (projectId) {
      const proj = projectMap.get(projectId);
      if (proj) return `${proj.code} · ${proj.name}`;
    }
    return 'General Task';
  };

  // All scheduled activities on selectedDate derived from Tasks, Deadlines, Meetings, and Visits
  const dailyRows = useMemo<DailyActivityRow[]>(() => {
    const rows: DailyActivityRow[] = [];

    for (const task of tasks) {
      const planDates = getTaskPlanDates(task);
      const isPlanned = planDates.includes(selectedDate);
      const isDeadline = task.deadlineDate === selectedDate;
      if (!isPlanned && !isDeadline) continue;

      const isDone = task.status === 'done';
      const alreadyLogged = loggedTitlesForDate.has(task.title.trim().toLowerCase());
      rows.push({
        kind: 'task',
        id: `task:${task.id}`,
        sortKey: `1_${PRIORITY_RANK[task.priority]}_${task.title.toLowerCase()}`,
        isDone,
        task,
        isPlanned,
        isDeadline,
        projectLabel: resolveProjectLabel(task.projectId, task.maintenanceProjectId),
        alreadyLogged,
      });
    }

    for (const meeting of meetings) {
      if (meeting.meetingDate !== selectedDate) continue;
      const isDone = meeting.status === 'completed' || meeting.status === 'cancelled';
      const timeRange = formatTimeRange(
        meeting.startTime,
        meeting.durationMinutes,
        meeting.endTime
      );
      const alreadyLogged = loggedTitlesForDate.has(meeting.title.trim().toLowerCase());
      rows.push({
        kind: 'meeting',
        id: `meeting:${meeting.id}`,
        sortKey: `0_${meeting.startTime || '99:99'}_${meeting.title.toLowerCase()}`,
        isDone,
        meeting,
        projectLabel: resolveProjectLabel(meeting.projectId, meeting.maintenanceProjectId),
        timeRange,
        alreadyLogged,
      });
    }

    for (const visit of visits) {
      if (visit.visitDate !== selectedDate) continue;
      const isDone = visit.status === 'completed' || visit.status === 'cancelled';
      const fillTitle = `Visit: ${visit.customerName}`;
      const alreadyLogged =
        loggedTitlesForDate.has(fillTitle.toLowerCase()) ||
        loggedTitlesForDate.has(visit.customerName.trim().toLowerCase());
      rows.push({
        kind: 'visit',
        id: `visit:${visit.id}`,
        sortKey: `0_${visit.visitTime || '99:99'}_${visit.customerName.toLowerCase()}`,
        isDone,
        visit,
        projectLabel: resolveProjectLabel(visit.projectId),
        alreadyLogged,
      });
    }

    return rows.sort((a, b) => {
      if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
      return a.sortKey.localeCompare(b.sortKey);
    });
  }, [tasks, meetings, visits, selectedDate, loggedTitlesForDate, projectMap, maintenanceMap]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dailyRows.filter((row) => {
      if (typeFilter === 'tasks' && row.kind !== 'task') return false;
      if (typeFilter === 'meetings' && row.kind !== 'meeting') return false;
      if (typeFilter === 'visits' && row.kind !== 'visit') return false;
      if (statusFilter === 'open' && row.isDone) return false;
      if (statusFilter === 'done' && !row.isDone) return false;
      if (!q) return true;

      if (row.kind === 'task') {
        return (
          row.task.title.toLowerCase().includes(q) ||
          row.task.notes.toLowerCase().includes(q) ||
          row.projectLabel.toLowerCase().includes(q)
        );
      }
      if (row.kind === 'meeting') {
        return (
          row.meeting.title.toLowerCase().includes(q) ||
          row.meeting.location.toLowerCase().includes(q) ||
          row.meeting.attendees.toLowerCase().includes(q) ||
          row.projectLabel.toLowerCase().includes(q)
        );
      }
      return (
        row.visit.customerName.toLowerCase().includes(q) ||
        row.visit.location.toLowerCase().includes(q) ||
        row.visit.purpose.toLowerCase().includes(q) ||
        row.projectLabel.toLowerCase().includes(q)
      );
    });
  }, [dailyRows, typeFilter, statusFilter, search]);

  const totalCount = dailyRows.length;
  const doneCount = dailyRows.filter((r) => r.isDone).length;
  const remainingCount = totalCount - doneCount;
  const completionPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const taskRowsCount = dailyRows.filter((r) => r.kind === 'task').length;
  const taskDoneCount = dailyRows.filter((r) => r.kind === 'task' && r.isDone).length;
  const meetingAndVisitCount = dailyRows.filter(
    (r) => r.kind === 'meeting' || r.kind === 'visit'
  ).length;

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setSelectedDate(nextDate);
    notifyFilterChange(
      nextDate === today ? 'Showing Today' : `Daily Task · ${formatShortDate(nextDate)}`,
      formatFullDate(nextDate)
    );
  };

  const handleRemoveTaskFromDaily = (task: Task) => {
    if (isReadOnly) return;
    const nextPlanDates = getTaskPlanDates(task).filter(
      (d) => d !== selectedDate
    );
    onQuickUpdateTask(
      task,
      {
        planDates: nextPlanDates,
        planDate: nextPlanDates[0] ?? '',
      },
      {
        title: 'Removed from Daily Task',
        detail: `${task.title} · Unplanned from ${formatShortDate(selectedDate)}`,
      }
    );
  };

  const handleChangeTaskStatus = (task: Task, nextStatus: TaskStatus) => {
    if (isReadOnly || task.status === nextStatus) return;
    onQuickUpdateTask(
      task,
      { status: nextStatus },
      {
        title: 'Task status updated',
        detail: `${task.title} · ${taskStatusLabel(nextStatus)}`,
      }
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Date Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Daily Task
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            Today&apos;s scheduled activities from Tasks, Deadlines, Meetings, and Customer Visits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="flex flex-1 sm:flex-initial items-center rounded-md border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => handleDateChange(addDaysISO(selectedDate, -1))}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center border-r border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Previous day"
              title="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="h-10 sm:h-9 flex-1 sm:flex-initial bg-transparent px-2.5 text-center sm:text-left font-mono text-xs text-slate-900 focus:outline-none"
              aria-label="Daily task date"
            />
            <button
              type="button"
              onClick={() => handleDateChange(addDaysISO(selectedDate, 1))}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center border-l border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Next day"
              title="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => handleDateChange(today)}
              className="inline-flex min-h-[40px] sm:min-h-[36px] items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Today</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI strip (desktop/tablet) */}
      <div className="hidden sm:grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            {selectedDate === today ? "Today's Activities" : formatShortDate(selectedDate)}
          </div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900">
            {totalCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Tasks & Deadlines
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900">
              {taskRowsCount}
            </span>
            <span className="font-mono text-[11px] sm:text-xs tabular-nums text-emerald-700">
              {taskDoneCount} done
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Meetings & Visits
          </div>
          <div className="mt-1 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900">
            {meetingAndVisitCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
          <div className="text-[11px] sm:text-xs font-medium text-slate-500">
            Remaining Open
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900">
              {remainingCount}
            </span>
            <span className="font-mono text-[11px] sm:text-xs tabular-nums text-slate-500">
              {completionPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Today's Planned Schedule */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-3.5 py-3.5 sm:px-6 sm:py-4 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {selectedDate === today
                  ? "Today's Planned Schedule"
                  : `Planned Schedule · ${formatFullDate(selectedDate)}`}
              </h2>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {doneCount} of {totalCount} completed ({completionPct}%)
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter today's activities..."
                className="w-full min-h-[40px] sm:min-h-[34px] rounded-md border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-4 sm:inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'tasks', label: 'Tasks' },
                  { id: 'meetings', label: 'Meetings' },
                  { id: 'visits', label: 'Visits' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.id);
                    notifyFilterChange(`Daily view: ${tab.label}`);
                  }}
                  className={`rounded px-2 py-2 sm:px-2.5 sm:py-1 text-center text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'done', label: 'Done' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    notifyFilterChange(`Status filter: ${tab.label}`);
                  }}
                  className={`rounded px-2.5 py-2 sm:py-1 text-center text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {totalCount > 0 && (
          <div className="h-1 w-full bg-slate-100">
            <div
              className="h-full bg-emerald-600 transition-all duration-200"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        )}

        {filteredRows.length === 0 ? (
          <div className="px-4 py-12 sm:px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              {totalCount === 0
                ? `No activities scheduled for ${formatShortDate(selectedDate)}`
                : 'No activities match the current filter'}
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              {totalCount === 0
                ? 'Tasks with a plan date or deadline on this day, plus scheduled meetings and customer visits, appear here automatically.'
                : 'Try switching back to All or clearing your search.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredRows.map((row) => {
              if (row.kind === 'task') {
                const { task, isPlanned, isDeadline, projectLabel, alreadyLogged } = row;
                const scheduleKindText =
                  isPlanned && isDeadline
                    ? 'Planned · Deadline'
                    : isDeadline
                      ? 'Deadline'
                      : 'Planned Task';
                return (
                  <div
                    key={row.id}
                    className="px-3.5 py-3.5 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          handleChangeTaskStatus(
                            task,
                            task.status === 'done' ? 'todo' : 'done'
                          )
                        }
                        aria-label={
                          task.status === 'done'
                            ? `Reopen "${task.title}"`
                            : `Mark "${task.title}" completed`
                        }
                        className={`mt-0.5 flex h-7 w-7 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded border transition-colors disabled:opacity-50 ${
                          task.status === 'done'
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : task.status === 'in_progress'
                              ? 'border-blue-600 bg-blue-50 text-blue-600'
                              : 'border-slate-300 bg-white text-transparent hover:border-blue-600'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium break-words ${
                            task.status === 'done'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900'
                          }`}
                        >
                          {task.title}
                        </div>
                        {task.notes && (
                          <p className="mt-0.5 text-xs text-slate-500 break-words">
                            {task.notes}
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span
                            className={
                              isDeadline
                                ? 'font-medium text-red-700'
                                : 'font-medium text-blue-700'
                            }
                          >
                            {scheduleKindText}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'urgent'
                                ? 'font-medium text-red-700'
                                : task.priority === 'high'
                                  ? 'font-medium text-amber-700'
                                  : 'text-slate-600'
                            }
                          >
                            {priorityLabel(task.priority)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[240px]">
                            {projectLabel}
                          </span>
                          {alreadyLogged && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-700">
                                Logged
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-10 sm:pl-0">
                      <select
                        value={task.status}
                        disabled={isReadOnly}
                        onChange={(e) =>
                          handleChangeTaskStatus(task, e.target.value as TaskStatus)
                        }
                        aria-label={`Status for ${task.title}`}
                        className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-[32px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Completed</option>
                      </select>

                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            onLogActivity({
                              title: task.title,
                              projectId: task.projectId || undefined,
                              maintenanceProjectId:
                                task.maintenanceProjectId || undefined,
                              date: selectedDate,
                              notes: task.notes,
                            })
                          }
                          className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          aria-label={`Log work for ${task.title}`}
                          title="Log Work"
                        >
                          <Clock className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      )}

                      {!isReadOnly && isPlanned && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTaskFromDaily(task)}
                          className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                          aria-label={`Remove ${task.title} from Daily`}
                          title={`Remove from Daily (${formatShortDate(selectedDate)})`}
                        >
                          <CalendarMinus2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              if (row.kind === 'meeting') {
                const { meeting, projectLabel, timeRange, alreadyLogged } = row;
                return (
                  <div
                    key={row.id}
                    className="px-3.5 py-3.5 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium break-words ${
                          meeting.status === 'completed' || meeting.status === 'cancelled'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {meeting.title}
                      </div>
                      {(meeting.location || meeting.attendees) && (
                        <p className="mt-0.5 text-xs text-slate-500 break-words">
                          {[meeting.location, meeting.attendees]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-medium text-indigo-700">Meeting</span>
                        {timeRange && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-slate-700">
                              {timeRange}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[240px]">
                          {projectLabel}
                        </span>
                        {alreadyLogged && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-emerald-700">
                              Logged
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={meeting.status}
                        disabled={isReadOnly}
                        onChange={(e) =>
                          onUpdateMeetingStatus(
                            meeting,
                            e.target.value as MeetingStatus
                          )
                        }
                        aria-label={`Status for meeting ${meeting.title}`}
                        className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-[32px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() =>
                            onLogActivity({
                              title: meeting.title,
                              projectId: meeting.projectId || undefined,
                              maintenanceProjectId:
                                meeting.maintenanceProjectId || undefined,
                              date: selectedDate,
                              notes: meeting.notes || meeting.location,
                            })
                          }
                          className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          aria-label={`Log work for meeting ${meeting.title}`}
                          title="Log Work"
                        >
                          <Clock className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const { visit, projectLabel, alreadyLogged } = row;
              return (
                <div
                  key={row.id}
                  className="px-3.5 py-3.5 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium break-words ${
                        visit.status === 'completed' || visit.status === 'cancelled'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900'
                      }`}
                    >
                      Visit: {visit.customerName}
                    </div>
                    {(visit.location || visit.purpose) && (
                      <p className="mt-0.5 text-xs text-slate-500 break-words">
                        {[visit.location, visit.purpose].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="font-medium text-amber-700">
                        Customer Visit
                      </span>
                      {visit.visitTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {visit.visitTime}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[240px]">{projectLabel}</span>
                      {alreadyLogged && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-emerald-700">
                            Logged
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={visit.status}
                      disabled={isReadOnly}
                      onChange={(e) =>
                        onUpdateVisitStatus(visit, e.target.value as VisitStatus)
                      }
                      aria-label={`Status for visit to ${visit.customerName}`}
                      className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-[32px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          onLogActivity({
                            title: `Visit: ${visit.customerName}`,
                            projectId: visit.projectId || undefined,
                            date: selectedDate,
                            notes: [visit.location, visit.purpose]
                              .filter(Boolean)
                              .join(' — '),
                          })
                        }
                        className="inline-flex h-10 w-10 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        aria-label={`Log work for visit to ${visit.customerName}`}
                        title="Log Work"
                      >
                        <Clock className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
