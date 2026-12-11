import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CalendarCheck2,
  Check,
  ChevronRight,
  Clock,
  Download,
  Edit2,
  FileSpreadsheet,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { createDefaultProjectCategories } from '../data/seedData';
import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  Project,
  ProjectCategory,
  Task,
  WorkLog,
  WorkLogStatus,
} from '../types';
import {
  addDaysISO,
  calculateEndTimeHHMM,
  formatDuration,
  formatFullDate,
  formatShortDate,
  formatTimeRange,
  getCurrentTimeHHMM,
  getTodayISO,
  groupProjectsByCategory,
  sortMaintenanceProjects,
  trackLabel,
} from '../utils/format';
import {
  exportPeriodReportCSV,
  exportPeriodReportJSON,
  ReportTrackFilter,
} from '../utils/exportReports';
import {
  getPlannedActivitiesForDate,
  PlannedActivitySuggestion,
} from '../utils/plannedSuggestions';
import { DailyEntryModal } from './DailyEntryModal';
import { WorkLogChartModal } from './WorkLogChartModal';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';

const MAINTENANCE_OPTION_VALUE = '__maintenance__';

type ReportDatePreset =
  | 'today'
  | 'last_day'
  | 'this_week'
  | 'this_month'
  | 'last_week'
  | 'last_month';

function formatLocalDateISO(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface WorkLogReportsViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  maintenanceProjects: MaintenanceProject[];
  tasks: Task[];
  meetings: Meeting[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  isReadOnly?: boolean;
  onAddWorkLog: (entry: Omit<WorkLog, 'id' | 'createdAt'>) => void;
  onUpdateWorkLog: (logId: string, entry: Omit<WorkLog, 'id' | 'createdAt'>) => void;
  onToggleWorkLogStatus: (logId: string) => void;
  onDeleteWorkLog: (logId: string) => void;
  onOpenMaintenanceSettings?: () => void;
}

export const WorkLogReportsView: React.FC<WorkLogReportsViewProps> = ({
  projects,
  projectCategories,
  maintenanceProjects,
  tasks,
  meetings,
  visits,
  workLogs,
  isReadOnly = false,
  onAddWorkLog,
  onUpdateWorkLog,
  onToggleWorkLogStatus,
  onDeleteWorkLog,
  onOpenMaintenanceSettings,
}) => {
  const { notifyFilterChange, notifyInfo, notifySuccess, pulseProgress } =
    useNotifications();
  const today = getTodayISO();
  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  // Custom daily work log form state
  const [title, setTitle] = useState('');
  const [projectSelection, setProjectSelection] = useState('');
  const [maintenanceProjectId, setMaintenanceProjectId] = useState(
    () => maintenanceProjects[0]?.id ?? ''
  );
  const [status, setStatus] = useState<WorkLogStatus>('doing');
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState(() => getCurrentTimeHHMM());
  const [durationUnit, setDurationUnit] = useState<'hours' | 'minutes'>('hours');
  const [durationValue, setDurationValue] = useState('1');
  const [notes, setNotes] = useState('');
  const [taskSourceMode, setTaskSourceMode] = useState<'planned' | 'task_list'>('planned');
  const [selectedTaskKey, setSelectedTaskKey] = useState('');
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  // Report generator state
  const [reportStart, setReportStart] = useState(today);
  const [reportEnd, setReportEnd] = useState(today);
  const [reportTrackFilter, setReportTrackFilter] =
    useState<ReportTrackFilter>('fulltime_maintenance');
  const [reportProjectId, setReportProjectId] = useState('all');
  const [editingLog, setEditingLog] = useState<WorkLog | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const [mobileSelectedLogId, setMobileSelectedLogId] = useState<string | null>(null);
  const [chartModalOpen, setChartModalOpen] = useState(false);

  useBodyScrollLock(mobileFilterModalOpen);

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const maintenanceMap = useMemo(
    () => new Map(maintenanceProjects.map((m) => [m.id, m])),
    [maintenanceProjects]
  );

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedProjects = useMemo(
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
  );

  const resolvedMaintenanceId =
    maintenanceProjectId && maintenanceMap.has(maintenanceProjectId)
      ? maintenanceProjectId
      : sortedMaintenanceProjects[0]?.id ?? '';

  const isMaintenanceSelected = projectSelection === MAINTENANCE_OPTION_VALUE;
  const rawDurationNum = Number(durationValue.replace(',', '.'));
  const parsedDuration =
    Number.isFinite(rawDurationNum) && rawDurationNum > 0
      ? Math.max(
          5,
          Math.round(
            durationUnit === 'hours' ? rawDurationNum * 60 : rawDurationNum
          )
        )
      : 60;
  const { endTime: calculatedEndTime, nextDay } = calculateEndTimeHHMM(
    startTime,
    parsedDuration
  );

  const groupedReportRegularProjects = useMemo(() => {
    if (reportTrackFilter === 'maintenance') {
      return [];
    }
    if (reportTrackFilter === 'fulltime_maintenance') {
      return groupedProjects.filter((g) => g.categoryId === 'fulltime');
    }
    if (reportTrackFilter === 'all') {
      return groupedProjects;
    }
    return groupedProjects.filter((g) => g.categoryId === reportTrackFilter);
  }, [groupedProjects, reportTrackFilter]);

  const reportSelectableMaintenanceProjects = useMemo(() => {
    if (
      reportTrackFilter !== 'all' &&
      reportTrackFilter !== 'maintenance' &&
      reportTrackFilter !== 'fulltime_maintenance'
    ) {
      return [];
    }
    return sortedMaintenanceProjects;
  }, [sortedMaintenanceProjects, reportTrackFilter]);

  const allowedReportProjectIds = useMemo(() => {
    if (reportTrackFilter === 'maintenance') return new Set<string>();
    return new Set(
      projects
        .filter((p) => {
          if (reportTrackFilter === 'fulltime_maintenance') {
            if (p.track !== 'fulltime') return false;
          } else if (reportTrackFilter !== 'all' && p.track !== reportTrackFilter) {
            return false;
          }
          if (reportProjectId !== 'all' && p.id !== reportProjectId) return false;
          return true;
        })
        .map((p) => p.id)
    );
  }, [projects, reportTrackFilter, reportProjectId]);

  const allowedReportMaintenanceIds = useMemo(() => {
    if (
      reportTrackFilter !== 'all' &&
      reportTrackFilter !== 'maintenance' &&
      reportTrackFilter !== 'fulltime_maintenance'
    ) {
      return new Set<string>();
    }
    return new Set(
      maintenanceProjects
        .filter((m) => reportProjectId === 'all' || m.id === reportProjectId)
        .map((m) => m.id)
    );
  }, [maintenanceProjects, reportTrackFilter, reportProjectId]);

  const reportLogs = useMemo(() => {
    return workLogs
      .filter((l) => {
        if (l.projectId) {
          if (reportTrackFilter === 'maintenance' || !allowedReportProjectIds.has(l.projectId)) {
            return false;
          }
        } else if (l.maintenanceProjectId) {
          if (
            (reportTrackFilter !== 'all' &&
              reportTrackFilter !== 'maintenance' &&
              reportTrackFilter !== 'fulltime_maintenance') ||
            !allowedReportMaintenanceIds.has(l.maintenanceProjectId)
          ) {
            return false;
          }
        } else if (reportTrackFilter !== 'all' || reportProjectId !== 'all') {
          return false;
        }
        return l.date >= reportStart && l.date <= reportEnd;
      })
      .sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        return (b.startTime ?? '').localeCompare(a.startTime ?? '');
      });
  }, [
    workLogs,
    allowedReportProjectIds,
    allowedReportMaintenanceIds,
    reportTrackFilter,
    reportProjectId,
    reportStart,
    reportEnd,
  ]);

  const totalLoggedMinutes = reportLogs.reduce((sum, l) => sum + l.durationMinutes, 0);
  const completedLogsCount = reportLogs.filter((l) => l.status === 'done').length;
  const doingLogsCount = reportLogs.length - completedLogsCount;

  const plannedSuggestions = useMemo(
    () =>
      getPlannedActivitiesForDate({
        date,
        tasks,
        meetings,
        visits,
        projects,
        maintenanceProjects,
        workLogs,
      }),
    [date, tasks, meetings, visits, projects, maintenanceProjects, workLogs]
  );

  const handleChangeDurationUnit = (nextUnit: 'hours' | 'minutes') => {
    if (nextUnit === durationUnit) return;
    const currentNum = Number(durationValue.replace(',', '.'));
    if (nextUnit === 'hours') {
      const mins =
        Number.isFinite(currentNum) && currentNum > 0 ? currentNum : 60;
      setDurationValue(String(Number((mins / 60).toFixed(2))));
    } else {
      const hrs =
        Number.isFinite(currentNum) && currentNum > 0 ? currentNum : 1;
      setDurationValue(String(Math.max(5, Math.round(hrs * 60))));
    }
    setDurationUnit(nextUnit);
  };

  const activeProjectTasksForPicker = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks]
  );

  const completedProjectTasksForPicker = useMemo(
    () => tasks.filter((t) => t.status === 'done'),
    [tasks]
  );

  const handleSelectTaskFromList = (taskKey: string) => {
    setSelectedTaskKey(taskKey);
    setSelectedSuggestionId(null);
    if (!taskKey) return;

    const id = taskKey.startsWith('task:')
      ? taskKey.slice('task:'.length)
      : taskKey;
    const found = tasks.find((t) => t.id === id);
    if (!found) return;
    setTitle(found.title);
    if (found.maintenanceProjectId) {
      setProjectSelection(MAINTENANCE_OPTION_VALUE);
      setMaintenanceProjectId(found.maintenanceProjectId);
    } else if (found.projectId) {
      setProjectSelection(found.projectId);
    } else {
      setProjectSelection('');
    }
    if (found.notes) setNotes(found.notes);
    setFormError('');
    notifyInfo('Task selected', found.title, { dedupeKey: 'task-picker-fill' });
  };

  const handleApplySuggestion = (item: PlannedActivitySuggestion) => {
    setSelectedSuggestionId(item.id);
    setSelectedTaskKey('');
    setTitle(item.fillTitle);
    if (item.maintenanceProjectId) {
      setProjectSelection(MAINTENANCE_OPTION_VALUE);
      setMaintenanceProjectId(item.maintenanceProjectId);
    } else if (item.projectId) {
      setProjectSelection(item.projectId);
    } else {
      setProjectSelection('');
    }
    if (item.startTime) {
      setStartTime(item.startTime);
    }
    if (typeof item.durationMinutes === 'number' && item.durationMinutes > 0) {
      if (item.durationMinutes % 30 === 0) {
        setDurationUnit('hours');
        setDurationValue(String(Number((item.durationMinutes / 60).toFixed(2))));
      } else {
        setDurationUnit('minutes');
        setDurationValue(String(item.durationMinutes));
      }
    }
    if (item.notes) {
      setNotes(item.notes);
    }
    setFormError('');
    notifyInfo('Planned item filled', item.fillTitle, { dedupeKey: 'suggestion-fill' });
  };

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim()) {
      setFormError('Please enter what you are doing or have completed.');
      return;
    }
    if (isMaintenanceSelected && !resolvedMaintenanceId) {
      setFormError('Please select a maintenance project or configure one in Settings.');
      return;
    }
    if (!Number.isFinite(rawDurationNum) || rawDurationNum <= 0) {
      setFormError(
        durationUnit === 'hours'
          ? 'Please enter a valid duration in hours (minimum 0.5).'
          : 'Please enter a valid duration in minutes (minimum 5).'
      );
      return;
    }
    const mins = Math.min(
      1440,
      Math.max(
        5,
        Math.round(durationUnit === 'hours' ? rawDurationNum * 60 : rawDurationNum)
      )
    );
    const calculated = calculateEndTimeHHMM(startTime, mins);
    onAddWorkLog({
      title: title.trim(),
      projectId: !isMaintenanceSelected && projectSelection ? projectSelection : undefined,
      maintenanceProjectId: isMaintenanceSelected ? resolvedMaintenanceId : undefined,
      status,
      date,
      startTime: startTime || undefined,
      endTime: calculated.endTime || undefined,
      durationMinutes: mins,
      notes: notes.trim(),
    });
    // Reset all entry fields cleanly after successful save
    setDate(getTodayISO());
    setProjectSelection('');
    setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
    setSelectedTaskKey('');
    setSelectedSuggestionId(null);
    setTitle('');
    setStartTime(getCurrentTimeHHMM());
    setDurationUnit('hours');
    setDurationValue('1');
    setStatus('doing');
    setNotes('');
    setFormError('');
  };

  const datePresetRanges = useMemo(() => {
    const [ty, tm, td] = today.split('-').map(Number);
    const todayDate = new Date(ty, tm - 1, td);
    const daysSinceMonday = (todayDate.getDay() + 6) % 7;
    const thisMonday = addDaysISO(today, -daysSinceMonday);
    const thisFriday = addDaysISO(thisMonday, 4);
    const lastMonday = addDaysISO(thisMonday, -7);
    const lastFriday = addDaysISO(lastMonday, 4);
    const yesterday = addDaysISO(today, -1);

    const thisMonthStart = formatLocalDateISO(new Date(ty, tm - 2, 26));
    const thisMonthEnd = formatLocalDateISO(new Date(ty, tm - 1, 25));
    const lastMonthStart = formatLocalDateISO(new Date(ty, tm - 3, 26));
    const lastMonthEnd = formatLocalDateISO(new Date(ty, tm - 2, 25));

    return {
      today: {
        label: 'Today',
        title: 'Today',
        start: today,
        end: today,
      },
      last_day: {
        label: 'Last Day',
        title: 'Yesterday',
        start: yesterday,
        end: yesterday,
      },
      this_week: {
        label: 'This Week',
        title: 'Monday to Friday this week',
        start: thisMonday,
        end: thisFriday,
      },
      this_month: {
        label: 'This Month',
        title: '26th last month to 25th this month',
        start: thisMonthStart,
        end: thisMonthEnd,
      },
      last_week: {
        label: 'Last Week',
        title: 'Last Monday to last Friday',
        start: lastMonday,
        end: lastFriday,
      },
      last_month: {
        label: 'Last Month',
        title: '26th two months ago to 25th last month',
        start: lastMonthStart,
        end: lastMonthEnd,
      },
    } satisfies Record<
      ReportDatePreset,
      { label: string; title: string; start: string; end: string }
    >;
  }, [today]);

  const applyPreset = (preset: ReportDatePreset) => {
    const range = datePresetRanges[preset];
    setReportStart(range.start);
    setReportEnd(range.end);
    notifyFilterChange(
      `Filter: ${range.label}`,
      range.start === range.end
        ? formatShortDate(range.start)
        : `${formatShortDate(range.start)} – ${formatShortDate(range.end)}`
    );
  };

  const chartFilterLabel = useMemo(() => {
    const trackText =
      reportTrackFilter === 'all'
        ? 'All Categories'
        : reportTrackFilter === 'fulltime_maintenance'
          ? `${trackLabel('fulltime', categories)} & Maintenance`
          : reportTrackFilter === 'maintenance'
            ? 'Maintenance Only'
            : `${trackLabel(reportTrackFilter, categories)} Only`;
    if (reportProjectId === 'all') return trackText;
    const p = projectMap.get(reportProjectId);
    const m = maintenanceMap.get(reportProjectId);
    const projLabel = p
      ? `${p.code} · ${p.name}`
      : m
        ? `${m.code} · ${m.name}`
        : 'Selected Project';
    return `${trackText} · ${projLabel}`;
  }, [reportTrackFilter, reportProjectId, projectMap, maintenanceMap, categories]);

  const mobileSelectedLog = mobileSelectedLogId
    ? workLogs.find((l) => l.id === mobileSelectedLogId) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Mobile Work Log Detail Subpage */}
      {mobileSelectedLog && (() => {
        const proj = mobileSelectedLog.projectId
          ? projectMap.get(mobileSelectedLog.projectId)
          : undefined;
        const mnt = mobileSelectedLog.maintenanceProjectId
          ? maintenanceMap.get(mobileSelectedLog.maintenanceProjectId)
          : undefined;
        const timeRange = formatTimeRange(
          mobileSelectedLog.startTime,
          mobileSelectedLog.durationMinutes,
          mobileSelectedLog.endTime
        );
        return (
          <div className="md:hidden space-y-4">
            <button
              type="button"
              onClick={() => setMobileSelectedLogId(null)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Work Logs</span>
            </button>

            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {formatFullDate(mobileSelectedLog.date)}
                  {timeRange ? ` · ${timeRange}` : ''}
                </div>
                <h2 className="mt-1 font-display text-lg font-bold text-slate-900 break-words">
                  {mobileSelectedLog.title}
                </h2>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Duration</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatDuration(mobileSelectedLog.durationMinutes)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Project / Track</span>
                  <span className="font-medium text-slate-900 truncate">
                    {proj
                      ? `${proj.code} · ${proj.name}`
                      : mnt
                        ? `${mnt.code} · ${mnt.name} (Maintenance)`
                        : 'Standalone Custom Task'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Status</span>
                  <span className="font-semibold text-slate-900">
                    {mobileSelectedLog.status === 'done' ? 'Done' : 'Doing Now'}
                  </span>
                </div>
              </div>

              {mobileSelectedLog.notes && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {mobileSelectedLog.notes}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => onToggleWorkLogStatus(mobileSelectedLog.id)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border px-4 py-2 text-xs font-semibold disabled:opacity-50 ${
                    mobileSelectedLog.status === 'done'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-blue-200 bg-blue-50 text-blue-700'
                  }`}
                >
                  {mobileSelectedLog.status === 'done' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {mobileSelectedLog.status === 'done'
                      ? 'Marked Done (Tap to Reopen)'
                      : 'Mark as Done'}
                  </span>
                </button>

                {!isReadOnly && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingLog(mobileSelectedLog)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteWorkLog(mobileSelectedLog.id);
                        setMobileSelectedLogId(null);
                      }}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Main Page Content (hidden on < md when mobile detail subpage is open) */}
      <div className={mobileSelectedLog ? 'hidden md:block space-y-6' : 'space-y-6'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Daily Work Log & Report
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Record daily entry work logs and export filtered activity reports for any timeframe.
          </p>
        </div>

        <div className="md:hidden flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileFilterModalOpen(true)}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span>Filter & Export</span>
          </button>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>New Entry</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Daily Custom Task Logger (desktop/tablet only; mobile uses fullscreen modal) */}
        <div className="hidden md:block xl:col-span-4">
          <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 no-print">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Add Custom Task / Work Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Log daily output across projects, maintenance items, or standalone custom tasks.
            </p>

            <form onSubmit={handleLogSubmit} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Date
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSelectedSuggestionId(null);
                    }}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    required
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Project (Optional)
                  <select
                    value={projectSelection}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProjectSelection(val);
                      if (val === MAINTENANCE_OPTION_VALUE && !resolvedMaintenanceId) {
                        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                      }
                    }}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Standalone Custom Task</option>
                    <option value={MAINTENANCE_OPTION_VALUE}>Maintenance Project</option>
                    {groupedProjects.map((grp) => (
                      <optgroup key={grp.categoryId} label={`${grp.label} Projects`}>
                        {grp.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>

              {isMaintenanceSelected && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-amber-900">
                      Maintenance Project
                    </span>
                    {onOpenMaintenanceSettings && (
                      <button
                        type="button"
                        onClick={onOpenMaintenanceSettings}
                        className="text-[11px] font-medium text-blue-600 hover:text-blue-800"
                      >
                        Manage in Settings
                      </button>
                    )}
                  </div>
                  {sortedMaintenanceProjects.length === 0 ? (
                    <p className="text-xs text-amber-800">
                      No maintenance projects configured. Add one in Settings first.
                    </p>
                  ) : (
                    <select
                      value={resolvedMaintenanceId}
                      onChange={(e) => setMaintenanceProjectId(e.target.value)}
                      className="w-full min-h-[38px] sm:min-h-0 rounded-md border border-amber-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      required
                    >
                      {sortedMaintenanceProjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                          {m.clientOrSite ? ` (${m.clientOrSite})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Defined Task Selector (show only chosen mode: Planned on Date OR Task List) */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <CalendarCheck2 className="h-3.5 w-3.5 text-blue-600" />
                    <span>Defined Task (Optional)</span>
                  </span>
                  <div
                    className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px] font-medium"
                    role="group"
                    aria-label="Defined task source"
                  >
                    <button
                      type="button"
                      onClick={() => setTaskSourceMode('planned')}
                      className={`rounded px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                        taskSourceMode === 'planned'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Planned ({plannedSuggestions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskSourceMode('task_list')}
                      className={`rounded px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                        taskSourceMode === 'task_list'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Task List ({tasks.length})
                    </button>
                  </div>
                </div>

                {taskSourceMode === 'planned' ? (
                  plannedSuggestions.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No planned tasks, meetings, or visits on {formatShortDate(date)}.
                    </p>
                  ) : (
                    <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
                      {plannedSuggestions.map((item) => {
                        const isSelected = selectedSuggestionId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleApplySuggestion(item)}
                            className={`w-full px-2.5 py-2 text-left transition-colors ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">
                                {item.title}
                              </span>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  isSelected ? 'text-blue-700' : 'text-blue-600'
                                }`}
                              >
                                {isSelected ? 'Selected' : 'Use'}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                              <span
                                className={
                                  item.kind === 'meeting'
                                    ? 'font-medium text-indigo-700'
                                    : item.kind === 'visit'
                                      ? 'font-medium text-amber-700'
                                      : item.kind === 'task_due'
                                        ? 'font-medium text-red-700'
                                        : 'font-medium text-blue-700'
                                }
                              >
                                {item.kindLabel}
                              </span>
                              {item.timeRange && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-slate-700">
                                    {item.timeRange}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[150px]">{item.projectLabel}</span>
                              {item.alreadyLogged && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-emerald-700">Logged</span>
                                </>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <select
                    value={selectedTaskKey}
                    onChange={(e) => handleSelectTaskFromList(e.target.value)}
                    aria-label="Choose from Task List"
                    className="w-full min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">-- Select a Project Task --</option>
                    {activeProjectTasksForPicker.length > 0 && (
                      <optgroup label="Open Project Tasks">
                        {activeProjectTasksForPicker.map((t) => {
                          const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                          const mnt = t.maintenanceProjectId
                            ? maintenanceMap.get(t.maintenanceProjectId)
                            : undefined;
                          const prefix = proj ? `[${proj.code}] ` : mnt ? `[${mnt.code}] ` : '';
                          return (
                            <option key={`task:${t.id}`} value={`task:${t.id}`}>
                              {prefix}{t.title}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
                    {completedProjectTasksForPicker.length > 0 && (
                      <optgroup label="Completed Project Tasks">
                        {completedProjectTasksForPicker.map((t) => {
                          const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                          const mnt = t.maintenanceProjectId
                            ? maintenanceMap.get(t.maintenanceProjectId)
                            : undefined;
                          const prefix = proj ? `[${proj.code}] ` : mnt ? `[${mnt.code}] ` : '';
                          return (
                            <option key={`task:${t.id}`} value={`task:${t.id}`}>
                              {prefix}{t.title}
                            </option>
                          );
                        })}
                      </optgroup>
                    )}
                  </select>
                )}
              </div>

              <label className="block text-xs font-medium text-slate-700">
                What are you doing or have done?
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (selectedSuggestionId) setSelectedSuggestionId(null);
                    if (selectedTaskKey) setSelectedTaskKey('');
                  }}
                  placeholder="e.g. Sent weekly client progress update"
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
                <label className="col-span-1 sm:col-span-4 block text-xs font-medium text-slate-700">
                  Start Time
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1.5 w-full min-h-[38px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white px-2 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    required
                  />
                </label>

                <div className="col-span-1 sm:col-span-3 sm:order-3 block text-xs font-medium text-slate-700">
                  <span>End Time</span>
                  <div
                    className="mt-1.5 flex min-h-[38px] sm:min-h-[36px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-semibold text-slate-800 tabular-nums"
                    aria-label="Calculated end time"
                  >
                    <span>{calculatedEndTime || '—'}</span>
                    {nextDay && (
                      <span className="text-[10px] font-medium text-amber-700">+1d</span>
                    )}
                  </div>
                </div>

                <div className="col-span-2 sm:col-span-5 sm:order-2 block text-xs font-medium text-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="worklog-inline-duration">Duration</label>
                    <div
                      className="inline-flex rounded border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold"
                      role="group"
                      aria-label="Duration unit"
                    >
                      <button
                        type="button"
                        onClick={() => handleChangeDurationUnit('hours')}
                        className={`rounded px-1.5 py-0.5 transition-colors ${
                          durationUnit === 'hours'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Hours
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangeDurationUnit('minutes')}
                        className={`rounded px-1.5 py-0.5 transition-colors ${
                          durationUnit === 'minutes'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Min
                      </button>
                    </div>
                  </div>
                  <div className="relative mt-1.5 flex items-center">
                    <input
                      id="worklog-inline-duration"
                      type="number"
                      inputMode="decimal"
                      min={durationUnit === 'hours' ? 0.5 : 5}
                      max={durationUnit === 'hours' ? 24 : 1440}
                      step={durationUnit === 'hours' ? 0.5 : 5}
                      value={durationValue}
                      onChange={(e) => setDurationValue(e.target.value)}
                      className="w-full min-h-[38px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white px-2.5 pr-14 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-2.5 font-mono text-[11px] text-slate-400">
                      {durationUnit === 'hours'
                        ? `${parsedDuration}m`
                        : `${Number((parsedDuration / 60).toFixed(2))}h`}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700">Progress State</span>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setStatus('doing')}
                    className={`rounded py-2 sm:py-1.5 text-xs font-medium ${
                      status === 'doing'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Doing Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('done')}
                    className={`rounded py-2 sm:py-1.5 text-xs font-medium ${
                      status === 'done'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Done
                  </button>
                </div>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Notes
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Outcomes, blockers, or follow-ups..."
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="min-h-[44px] sm:min-h-0 w-full rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save Daily Entry
              </button>
            </form>
          </section>
        </div>

        {/* Right: Work Log Report Generator & Export */}
        <div className="xl:col-span-8">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 no-print">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Work Log Export & Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    {reportStart === reportEnd
                      ? formatFullDate(reportStart)
                      : `${formatFullDate(reportStart)} — ${formatFullDate(reportEnd)}`}{' '}
                    · {chartFilterLabel}
                  </p>
                </div>

                <div className="hidden md:flex flex-wrap items-center gap-1.5 text-xs">
                  {(
                    [
                      'today',
                      'last_day',
                      'this_week',
                      'this_month',
                      'last_week',
                      'last_month',
                    ] as const
                  ).map((presetKey) => {
                    const preset = datePresetRanges[presetKey];
                    const isActive =
                      reportStart === preset.start && reportEnd === preset.end;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => applyPreset(presetKey)}
                        title={preset.title}
                        className={`rounded border px-2.5 py-1 font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hidden md:grid grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  From Date
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReportStart(val);
                      if (val) {
                        notifyFilterChange(
                          'Start date updated',
                          `${formatShortDate(val)} – ${formatShortDate(reportEnd)}`
                        );
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  To Date
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReportEnd(val);
                      if (val) {
                        notifyFilterChange(
                          'End date updated',
                          `${formatShortDate(reportStart)} – ${formatShortDate(val)}`
                        );
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Project Category
                  <select
                    value={reportTrackFilter}
                    onChange={(e) => {
                      const nextTrack = e.target.value as ReportTrackFilter;
                      setReportTrackFilter(nextTrack);
                      if (nextTrack === 'maintenance') {
                        if (
                          reportProjectId !== 'all' &&
                          !maintenanceMap.has(reportProjectId)
                        ) {
                          setReportProjectId('all');
                        }
                      } else if (nextTrack === 'fulltime_maintenance') {
                        if (
                          reportProjectId !== 'all' &&
                          !maintenanceMap.has(reportProjectId) &&
                          projectMap.get(reportProjectId)?.track !== 'fulltime'
                        ) {
                          setReportProjectId('all');
                        }
                      } else if (
                        nextTrack !== 'all' &&
                        reportProjectId !== 'all' &&
                        projectMap.get(reportProjectId)?.track !== nextTrack
                      ) {
                        setReportProjectId('all');
                      }
                      const label =
                        nextTrack === 'all'
                          ? 'All Categories'
                          : nextTrack === 'fulltime_maintenance'
                            ? `${trackLabel('fulltime', categories)} & Maintenance`
                            : nextTrack === 'maintenance'
                              ? 'Maintenance Only'
                              : `${trackLabel(nextTrack, categories)} Only`;
                      notifyFilterChange('Category filter updated', label);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {categories.some((c) => c.id === 'fulltime') && (
                      <option value="fulltime_maintenance">
                        {trackLabel('fulltime', categories)} & Maintenance
                      </option>
                    )}
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} Only
                      </option>
                    ))}
                    <option value="maintenance">Maintenance Only</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-slate-700">
                  Specific Project
                  <select
                    value={reportProjectId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReportProjectId(val);
                      const proj = projectMap.get(val);
                      const mnt = maintenanceMap.get(val);
                      const projName =
                        val === 'all'
                          ? 'All matching projects'
                          : proj
                            ? `${proj.code} · ${proj.name}`
                            : mnt
                              ? `${mnt.code} · ${mnt.name}`
                              : 'Selected project';
                      notifyFilterChange('Project filter updated', projName);
                    }}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="all">
                      {reportTrackFilter === 'all'
                        ? 'All Projects & Custom'
                        : reportTrackFilter === 'fulltime_maintenance'
                          ? `All ${trackLabel('fulltime', categories)} & Maintenance`
                          : reportTrackFilter === 'maintenance'
                            ? 'All Maintenance Projects'
                            : `All ${trackLabel(reportTrackFilter, categories)} Projects`}
                    </option>
                    {reportSelectableMaintenanceProjects.length > 0 && (
                      <optgroup label="Maintenance Projects">
                        {reportSelectableMaintenanceProjects.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} · {m.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {groupedReportRegularProjects.map((grp) => (
                      <optgroup key={grp.categoryId} label={`${grp.label} Projects`}>
                        {grp.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>

              <div className="hidden md:flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    pulseProgress(280);
                    exportPeriodReportCSV(
                      projects,
                      workLogs,
                      {
                        startDate: reportStart,
                        endDate: reportEnd,
                        trackFilter: reportTrackFilter,
                        projectId: reportProjectId,
                      },
                      maintenanceProjects,
                      categories
                    );
                    notifySuccess(
                      'CSV report exported',
                      `${reportLogs.length} entries (${formatShortDate(reportStart)} – ${formatShortDate(reportEnd)})`
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pulseProgress(280);
                    exportPeriodReportJSON(
                      projects,
                      workLogs,
                      {
                        startDate: reportStart,
                        endDate: reportEnd,
                        trackFilter: reportTrackFilter,
                        projectId: reportProjectId,
                      },
                      maintenanceProjects,
                      categories
                    );
                    notifySuccess(
                      'JSON report exported',
                      `${reportLogs.length} entries (${formatShortDate(reportStart)} – ${formatShortDate(reportEnd)})`
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    notifyInfo('Print dialog opened');
                    window.print();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    pulseProgress(240);
                    setChartModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>View Chart</span>
                </button>
              </div>
            </div>

            {/* Printable Report Body */}
            <div className="p-4 sm:p-6 space-y-5">
              <div className="hidden sm:flex flex-col gap-1.5 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Daily Work Log Report
                  </h3>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {reportStart === reportEnd
                      ? formatFullDate(reportStart)
                      : `${formatFullDate(reportStart)} — ${formatFullDate(reportEnd)}`}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700">
                  <span>{reportLogs.length} entries</span>
                  <span>
                    {completedLogsCount} done · {doingLogsCount} doing
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatDuration(totalLoggedMinutes)} logged
                  </span>
                </div>
              </div>

              {/* Daily work logs table / mobile cards */}
              {reportLogs.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-slate-900">
                    No daily work log entries found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Record a daily entry using the form or widen the report date range and filters.
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile clickable listing cards */}
                  <div className="md:hidden space-y-3">
                    <div className="divide-y divide-slate-200 border-b border-slate-200">
                      {reportLogs.map((l) => {
                        const proj = l.projectId ? projectMap.get(l.projectId) : undefined;
                        const mnt = l.maintenanceProjectId
                          ? maintenanceMap.get(l.maintenanceProjectId)
                          : undefined;
                        const timeRange = formatTimeRange(
                          l.startTime,
                          l.durationMinutes,
                          l.endTime
                        );
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => setMobileSelectedLogId(l.id)}
                            className="w-full py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-sm font-medium text-slate-900 truncate">
                                {l.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                <span className="font-mono tabular-nums">
                                  {formatShortDate(l.date)}
                                </span>
                                {timeRange && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums text-slate-700">
                                      {timeRange}
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[160px]">
                                  {proj
                                    ? `${proj.code} · ${proj.name}`
                                    : mnt
                                      ? `${mnt.code} · ${mnt.name}`
                                      : 'Custom Task'}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {formatDuration(l.durationMinutes)}
                                </div>
                                <div
                                  className={`text-[10px] font-semibold ${
                                    l.status === 'done'
                                      ? 'text-emerald-700'
                                      : 'text-blue-600'
                                  }`}
                                >
                                  {l.status === 'done' ? 'Done' : 'Doing'}
                                </div>
                              </div>
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700">
                      <span>Total ({reportLogs.length} entries)</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDuration(totalLoggedMinutes)}
                      </span>
                    </div>
                  </div>

                  {/* Desktop table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2.5 pr-3 font-medium">Date & Time</th>
                          <th className="py-2.5 pr-3 font-medium">Daily Entry</th>
                          <th className="py-2.5 pr-3 font-medium">Project / Track</th>
                          <th className="py-2.5 pr-3 font-medium">Status</th>
                          <th className="py-2.5 pr-2 text-right font-medium">Duration</th>
                          <th className="py-2.5 w-16 text-right font-medium no-print">
                            <span className="sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportLogs.map((l) => {
                          const proj = l.projectId ? projectMap.get(l.projectId) : undefined;
                          const mnt = l.maintenanceProjectId
                            ? maintenanceMap.get(l.maintenanceProjectId)
                            : undefined;
                          const timeRange = formatTimeRange(
                            l.startTime,
                            l.durationMinutes,
                            l.endTime
                          );
                          return (
                            <tr key={l.id} className="hover:bg-slate-50/70">
                              <td className="py-3 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap align-top">
                                <div>{formatShortDate(l.date)}</div>
                                {timeRange && (
                                  <div className="mt-0.5 text-[11px] text-slate-600">
                                    {timeRange}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 pr-3 align-top">
                                <div className="font-medium text-slate-900">{l.title}</div>
                                {l.notes && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">{l.notes}</div>
                                )}
                              </td>
                              <td className="py-3 pr-3 text-slate-600 align-top">
                                {proj ? (
                                  <span>
                                    <span className="font-mono text-[11px] text-slate-500">
                                      {proj.code}
                                    </span>{' '}
                                    · {proj.name}
                                  </span>
                                ) : mnt ? (
                                  <span className="inline-flex flex-wrap items-center gap-1.5">
                                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                                      Maintenance
                                    </span>
                                    <span>
                                      <span className="font-mono text-[11px] text-slate-500">
                                        {mnt.code}
                                      </span>{' '}
                                      · {mnt.name}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-slate-500">Standalone Custom Task</span>
                                )}
                              </td>
                              <td className="py-3 pr-3 align-top whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => onToggleWorkLogStatus(l.id)}
                                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    l.status === 'done'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                      : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                                  }`}
                                  title="Toggle Doing / Done"
                                >
                                  {l.status === 'done' ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <Clock className="h-3 w-3" />
                                  )}
                                  <span>{l.status === 'done' ? 'Done' : 'Doing'}</span>
                                </button>
                              </td>
                              <td className="py-3 pr-2 text-right font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap align-top">
                                {formatDuration(l.durationMinutes)}
                              </td>
                              <td className="py-3 text-right align-top whitespace-nowrap no-print">
                                {!isReadOnly && (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setEditingLog(l)}
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                      aria-label={`Edit log ${l.title}`}
                                      title="Edit entry"
                                    >
                                      <Edit2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteWorkLog(l.id)}
                                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      aria-label={`Delete log ${l.title}`}
                                      title="Delete entry"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200 bg-slate-50/60 font-medium text-slate-900">
                          <td colSpan={4} className="py-2.5 px-2 text-xs text-slate-600">
                            Total ({reportLogs.length} daily work log entries)
                          </td>
                          <td className="py-2.5 pr-2 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatDuration(totalLoggedMinutes)}
                          </td>
                          <td className="no-print" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
      </div>

      {/* Fullscreen Mobile Report Filter & Export Modal */}
      {mobileFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/45 p-0 overflow-hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Work Log Filters & Export"
        >
          <div className="flex h-full w-full flex-col bg-white overflow-hidden">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Report Filters & Export
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-2">
                  Quick Range Presets
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  {(
                    [
                      'today',
                      'last_day',
                      'this_week',
                      'this_month',
                      'last_week',
                      'last_month',
                    ] as const
                  ).map((presetKey) => {
                    const preset = datePresetRanges[presetKey];
                    const isActive =
                      reportStart === preset.start && reportEnd === preset.end;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => applyPreset(presetKey)}
                        className={`rounded border px-2 py-2 font-medium text-center ${
                          isActive
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  From Date
                  <input
                    type="date"
                    value={reportStart}
                    onChange={(e) => setReportStart(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  To Date
                  <input
                    type="date"
                    value={reportEnd}
                    onChange={(e) => setReportEnd(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Project Category
                <select
                  value={reportTrackFilter}
                  onChange={(e) => {
                    const nextTrack = e.target.value as ReportTrackFilter;
                    setReportTrackFilter(nextTrack);
                    setReportProjectId('all');
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Categories</option>
                  {categories.some((c) => c.id === 'fulltime') && (
                    <option value="fulltime_maintenance">
                      {trackLabel('fulltime', categories)} & Maintenance
                    </option>
                  )}
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} Only
                    </option>
                  ))}
                  <option value="maintenance">Maintenance Only</option>
                </select>
              </label>

              <label className="block text-xs font-medium text-slate-700">
                Specific Project
                <select
                  value={reportProjectId}
                  onChange={(e) => setReportProjectId(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Matching Projects</option>
                  {reportSelectableMaintenanceProjects.length > 0 && (
                    <optgroup label="Maintenance Projects">
                      {reportSelectableMaintenanceProjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {groupedReportRegularProjects.map((grp) => (
                    <optgroup key={grp.categoryId} label={`${grp.label} Projects`}>
                      {grp.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              <div className="border-t border-slate-200 pt-4 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      exportPeriodReportCSV(
                        projects,
                        workLogs,
                        {
                          startDate: reportStart,
                          endDate: reportEnd,
                          trackFilter: reportTrackFilter,
                          projectId: reportProjectId,
                        },
                        maintenanceProjects,
                        categories
                      );
                      notifySuccess('CSV report exported');
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportPeriodReportJSON(
                        projects,
                        workLogs,
                        {
                          startDate: reportStart,
                          endDate: reportEnd,
                          trackFilter: reportTrackFilter,
                          projectId: reportProjectId,
                        },
                        maintenanceProjects,
                        categories
                      );
                      notifySuccess('JSON report exported');
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileFilterModalOpen(false);
                    setChartModalOpen(true);
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>View Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterModalOpen(false)}
                  className="min-h-[42px] w-full rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                >
                  Apply Filters ({reportLogs.length} entries)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <DailyEntryModal
        open={createModalOpen || Boolean(editingLog)}
        editingWorkLog={editingLog}
        projects={projects}
        projectCategories={categories}
        maintenanceProjects={maintenanceProjects}
        tasks={tasks}
        meetings={meetings}
        visits={visits}
        workLogs={workLogs}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingLog(null);
        }}
        onSave={(entry) => {
          if (isReadOnly) return;
          if (editingLog) {
            onUpdateWorkLog(editingLog.id, entry);
          } else {
            onAddWorkLog(entry);
          }
        }}
        onOpenMaintenanceSettings={onOpenMaintenanceSettings}
      />

      <WorkLogChartModal
        open={chartModalOpen}
        startDate={reportStart}
        endDate={reportEnd}
        filterLabel={chartFilterLabel}
        logs={reportLogs}
        projects={projects}
        maintenanceProjects={maintenanceProjects}
        onClose={() => setChartModalOpen(false)}
      />
    </div>
  );
};
