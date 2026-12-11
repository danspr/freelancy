import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  Rss,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  CustomerVisit,
  GoogleCalendarEvent,
  MaintenanceProject,
  Meeting,
  OutlookCalendarEvent,
  OutlookUser,
  Project,
  ProjectCategory,
  Task,
} from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatDuration,
  formatFullDate,
  formatShortDate,
  formatTaskPlanDates,
  formatTimeRange,
  getTaskPlanDates,
  getTodayISO,
  groupProjectsByCategory,
  isValidISODate,
  priorityLabel,
  sortMaintenanceProjects,
  taskStatusLabel,
  trackLabel,
} from '../utils/format';
import { createDefaultProjectCategories } from '../data/seedData';
import { exportDeadlinesICS } from '../utils/exportReports';
import { CalendarPublishModal } from './CalendarPublishModal';
import { useNotifications } from '../utils/notifications';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface CalendarViewProps {
  projects: Project[];
  projectCategories?: ProjectCategory[];
  maintenanceProjects?: MaintenanceProject[];
  tasks: Task[];
  visits: CustomerVisit[];
  meetings: Meeting[];
  isReadOnly?: boolean;
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  googleEvents: GoogleCalendarEvent[];
  outlookConnected: boolean;
  outlookUser: OutlookUser | null;
  outlookEvents: OutlookCalendarEvent[];
  outlookConfigured: boolean;
  outlookRedirectUri: string;
  isSyncingCalendar: boolean;
  calendarStatusMessage: string | null;
  canOpenSettings: boolean;
  onOpenSettings: () => void;
  onRefreshGoogleEvents: (startISO: string, endISO: string) => void;
  onRefreshOutlookEvents: (startISO: string, endISO: string) => void;
  onSyncAllDeadlines: () => void;
  onSyncSingleTask: (task: Task) => void;
  onSyncSingleTaskOutlook: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onCreateTaskOnDate: (dateISO: string) => void;
  onEditVisit: (visit: CustomerVisit) => void;
  onCreateVisitOnDate: (dateISO: string) => void;
  onSyncSingleVisit: (visit: CustomerVisit) => void;
  onSyncSingleVisitOutlook: (visit: CustomerVisit) => void;
  onCreateMeetingOnDate: (dateISO: string) => void;
  onEditMeeting: (meeting: Meeting) => void;
  onDeleteMeeting: (meeting: Meeting) => void;
  onSyncSingleMeeting: (meeting: Meeting) => void;
  onSyncSingleMeetingOutlook: (meeting: Meeting) => void;
  onSessionExpired: () => void;
}

function toISODate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  projects,
  projectCategories,
  maintenanceProjects = [],
  tasks,
  visits,
  meetings,
  isReadOnly = false,
  externalCalendarSyncEnabled,
  googleConnected,
  googleEvents,
  outlookConnected,
  outlookUser,
  outlookEvents,
  outlookConfigured,
  outlookRedirectUri,
  isSyncingCalendar,
  calendarStatusMessage,
  canOpenSettings,
  onOpenSettings,
  onRefreshGoogleEvents,
  onRefreshOutlookEvents,
  onSyncAllDeadlines,
  onSyncSingleTask,
  onSyncSingleTaskOutlook,
  onEditTask,
  onCreateTaskOnDate,
  onEditVisit,
  onCreateVisitOnDate,
  onSyncSingleVisit,
  onSyncSingleVisitOutlook,
  onCreateMeetingOnDate,
  onEditMeeting,
  onDeleteMeeting,
  onSyncSingleMeeting,
  onSyncSingleMeetingOutlook,
  onSessionExpired,
}) => {
  const { notifyFilterChange, notifySuccess, pulseProgress } = useNotifications();
  const today = getTodayISO();
  const [todayYear, todayMonth] = today.split('-').map(Number);

  const categories = useMemo(
    () =>
      projectCategories && projectCategories.length > 0
        ? projectCategories
        : createDefaultProjectCategories(),
    [projectCategories]
  );

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth - 1); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(today);
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [showPlanned, setShowPlanned] = useState(true);
  const [showDeadlines, setShowDeadlines] = useState(true);
  const [showVisits, setShowVisits] = useState(true);
  const [showMeetings, setShowMeetings] = useState(true);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [mobileFilterModalOpen, setMobileFilterModalOpen] = useState(false);
  const [mobileShowingDayDetail, setMobileShowingDayDetail] = useState(false);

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
  const groupedProjectGroups = useMemo(
    () => groupProjectsByCategory(projects, categories),
    [projects, categories]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) =>
      projectFilter === 'all'
        ? true
        : t.projectId === projectFilter || t.maintenanceProjectId === projectFilter
    );
  }, [tasks, projectFilter]);

  const filteredVisits = useMemo(() => {
    return visits.filter(
      (v) =>
        v.status !== 'cancelled' &&
        (projectFilter === 'all' ? true : v.projectId === projectFilter)
    );
  }, [visits, projectFilter]);

  const filteredMeetings = useMemo(() => {
    return meetings
      .filter((m) =>
        projectFilter === 'all'
          ? true
          : m.projectId === projectFilter || m.maintenanceProjectId === projectFilter
      )
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [meetings, projectFilter]);

  const unsyncedCount = useMemo(() => {
    const activeTasks = tasks.filter(
      (t) => t.status !== 'done' && isValidISODate(t.deadlineDate)
    );
    const activeVisits = visits.filter((v) => v.status !== 'cancelled');
    const activeMeetings = meetings.filter((m) => m.status !== 'cancelled');
    if (googleConnected && outlookConnected) {
      return (
        activeTasks.filter((t) => !t.googleEventId || !t.outlookEventId).length +
        activeVisits.filter((v) => !v.googleEventId || !v.outlookEventId).length +
        activeMeetings.filter((m) => !m.googleEventId || !m.outlookEventId).length
      );
    }
    if (outlookConnected && !googleConnected) {
      return (
        activeTasks.filter((t) => !t.outlookEventId).length +
        activeVisits.filter((v) => !v.outlookEventId).length +
        activeMeetings.filter((m) => !m.outlookEventId).length
      );
    }
    return (
      activeTasks.filter((t) => !t.googleEventId).length +
      activeVisits.filter((v) => !v.googleEventId).length +
      activeMeetings.filter((m) => !m.googleEventId).length
    );
  }, [tasks, visits, meetings, googleConnected, outlookConnected]);

  // Build 42-day grid for the visible month
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstOfMonth.getDay(); // 0 = Sun
    const firstVisible = addDaysISO(toISODate(viewYear, viewMonth, 1), -startWeekday);
    const days: Array<{ iso: string; dayNum: number; inMonth: boolean }> = [];

    for (let i = 0; i < 42; i++) {
      const iso = addDaysISO(firstVisible, i);
      const [y, m, d] = iso.split('-').map(Number);
      days.push({
        iso,
        dayNum: d,
        inMonth: y === viewYear && m - 1 === viewMonth,
      });
    }
    return days;
  }, [viewYear, viewMonth]);

  const monthStartISO = calendarDays[0].iso;
  const monthEndISO = calendarDays[calendarDays.length - 1].iso;

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handlePrevMonth = () => {
    const nextYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const nextMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    const nextLabel = new Date(nextYear, nextMonth, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    notifyFilterChange('Calendar month updated', nextLabel);
  };

  const handleNextMonth = () => {
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    setViewYear(nextYear);
    setViewMonth(nextMonth);
    const nextLabel = new Date(nextYear, nextMonth, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    notifyFilterChange('Calendar month updated', nextLabel);
  };

  const handleToday = () => {
    const todayISO = getTodayISO();
    const [y, m] = todayISO.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedDate(todayISO);
    notifyFilterChange('Jumped to Today', formatFullDate(todayISO));
  };

  // Group tasks, visits, meetings, Google events, and Outlook events by ISO date
  const dayDataMap = useMemo(() => {
    const map = new Map<
      string,
      {
        planned: Task[];
        deadlines: Task[];
        visits: CustomerVisit[];
        meetings: Meeting[];
        google: GoogleCalendarEvent[];
        outlook: OutlookCalendarEvent[];
      }
    >();

    const ensure = (iso: string) => {
      let item = map.get(iso);
      if (!item) {
        item = {
          planned: [],
          deadlines: [],
          visits: [],
          meetings: [],
          google: [],
          outlook: [],
        };
        map.set(iso, item);
      }
      return item;
    };

    for (const t of filteredTasks) {
      if (showPlanned) {
        for (const planISO of getTaskPlanDates(t)) {
          ensure(planISO).planned.push(t);
        }
      }
      if (showDeadlines && isValidISODate(t.deadlineDate)) {
        ensure(t.deadlineDate).deadlines.push(t);
      }
    }

    if (showVisits) {
      for (const v of filteredVisits) {
        if (v.visitDate) {
          ensure(v.visitDate).visits.push(v);
        }
      }
    }

    if (showMeetings) {
      for (const m of filteredMeetings) {
        if (m.meetingDate) {
          ensure(m.meetingDate).meetings.push(m);
        }
      }
    }

    if (externalCalendarSyncEnabled) {
      for (const ev of googleEvents) {
        const rawDate = ev.start.date || ev.start.dateTime?.slice(0, 10);
        if (rawDate) {
          ensure(rawDate).google.push(ev);
        }
      }

      for (const ev of outlookEvents) {
        const rawDate = ev.start.dateTime?.slice(0, 10);
        if (rawDate) {
          ensure(rawDate).outlook.push(ev);
        }
      }
    }

    return map;
  }, [
    externalCalendarSyncEnabled,
    filteredTasks,
    filteredVisits,
    filteredMeetings,
    googleEvents,
    outlookEvents,
    showPlanned,
    showDeadlines,
    showVisits,
    showMeetings,
  ]);

  const selectedDayData = dayDataMap.get(selectedDate) ?? {
    planned: [],
    deadlines: [],
    visits: [],
    meetings: [],
    google: [],
    outlook: [],
  };

  const activeMobileFilterCount = [
    projectFilter !== 'all',
    !showPlanned,
    !showDeadlines,
    !showVisits,
    !showMeetings,
  ].filter(Boolean).length;

  return (
    <div className="space-y-6">
      {mobileShowingDayDetail && (
        <div className="md:hidden">
          <button
            type="button"
            onClick={() => setMobileShowingDayDetail(false)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Calendar</span>
          </button>
        </div>
      )}

      {/* Header + Google & Outlook Calendar integration toolbar */}
      <div
        className={`${
          mobileShowingDayDetail ? 'hidden md:flex' : 'flex'
        } flex-col gap-4 lg:flex-row lg:items-center lg:justify-between`}
      >
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Calendar & Deadline Timeline
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {externalCalendarSyncEnabled
              ? 'Track planned work dates, task deadlines, meetings, customer visits, and live Google or Outlook Calendar events.'
              : 'Track planned work dates, task deadlines, meetings, and scheduled customer visits.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {externalCalendarSyncEnabled && googleConnected && (
            <button
              type="button"
              onClick={() => onRefreshGoogleEvents(monthStartISO, monthEndISO)}
              disabled={isSyncingCalendar}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
              />
              <span>Refresh Google</span>
            </button>
          )}

          {externalCalendarSyncEnabled && outlookConnected && (
            <button
              type="button"
              onClick={() => onRefreshOutlookEvents(monthStartISO, monthEndISO)}
              disabled={isSyncingCalendar}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              title={outlookUser?.email ? `Connected as ${outlookUser.email}` : 'Refresh Outlook Calendar'}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
              />
              <span>Refresh Outlook</span>
            </button>
          )}

          {externalCalendarSyncEnabled &&
            (!googleConnected || !outlookConnected) &&
            canOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  {!googleConnected && !outlookConnected
                    ? 'Connect Calendar in Settings'
                    : 'Calendar Settings'}
                </span>
              </button>
            )}

          {externalCalendarSyncEnabled && (googleConnected || outlookConnected) && (
            <button
              type="button"
              onClick={onSyncAllDeadlines}
              disabled={isSyncingCalendar || unsyncedCount === 0}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>
                {unsyncedCount > 0
                  ? `Sync ${unsyncedCount} Pending Events`
                  : 'All Deadlines & Visits Synced'}
              </span>
            </button>
          )}

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => onCreateMeetingOnDate(selectedDate)}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Meeting</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              pulseProgress(260);
              exportDeadlinesICS(
                projects,
                tasks,
                visits,
                maintenanceProjects,
                meetings
              );
              notifySuccess('Calendar exported (.ics)', 'Downloaded iCalendar schedule file');
            }}
            className="hidden sm:inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            title="Download .ics calendar file with deadlines, meetings, and customer visits"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export .ICS</span>
          </button>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              className="inline-flex min-h-[40px] sm:min-h-0 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 whitespace-nowrap"
              title="Publish a live .ics subscription URL for Google Calendar, Apple Calendar, or Outlook"
            >
              <Rss className="h-3.5 w-3.5" />
              <span>Publish Calendar</span>
            </button>
          )}
        </div>
      </div>

      {externalCalendarSyncEnabled && calendarStatusMessage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900">
          <div>{calendarStatusMessage}</div>
          {!outlookConfigured &&
            calendarStatusMessage.toLowerCase().includes('outlook') && (
              <div className="mt-1.5 font-mono text-[11px] text-blue-800 break-all">
                Callback URL: {outlookRedirectUri}
              </div>
            )}
        </div>
      )}

      {/* Calendar Controls Bar */}
      <div
        className={`${
          mobileShowingDayDetail ? 'hidden md:flex' : 'flex'
        } flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-3 sm:px-4`}
      >
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="min-h-[38px] sm:min-h-0 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="inline-flex min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 truncate">
            {monthLabel}
          </h2>
          <button
            type="button"
            onClick={() => setMobileFilterModalOpen(true)}
            className={`md:hidden inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold ${
              activeMobileFilterCount > 0
                ? 'border-blue-200 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
            {activeMobileFilterCount > 0 && (
              <span className="rounded-full bg-blue-600 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white">
                {activeMobileFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="hidden md:flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showPlanned}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowPlanned(checked);
                notifyFilterChange(
                  'Calendar filter updated',
                  `${checked ? 'Showing' : 'Hid'} planned dates`
                );
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Plan dates</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showDeadlines}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowDeadlines(checked);
                notifyFilterChange(
                  'Calendar filter updated',
                  `${checked ? 'Showing' : 'Hid'} task deadlines`
                );
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-red-600 focus:ring-red-600"
            />
            <span>Deadlines</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showVisits}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowVisits(checked);
                notifyFilterChange(
                  'Calendar filter updated',
                  `${checked ? 'Showing' : 'Hid'} customer visits`
                );
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-600"
            />
            <span>Visits</span>
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showMeetings}
              onChange={(e) => {
                const checked = e.target.checked;
                setShowMeetings(checked);
                notifyFilterChange(
                  'Calendar filter updated',
                  `${checked ? 'Showing' : 'Hid'} meetings`
                );
              }}
              className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
            />
            <span>Meetings</span>
          </label>
          <select
            value={projectFilter}
            onChange={(e) => {
              const val = e.target.value;
              setProjectFilter(val);
              const proj = projectMap.get(val);
              const mnt = maintenanceMap.get(val);
              notifyFilterChange(
                'Calendar project filter',
                val === 'all'
                  ? 'All Projects'
                  : proj
                    ? `${proj.code} · ${proj.name}`
                    : mnt
                      ? `${mnt.code} · ${mnt.name}`
                      : 'Selected Project'
              );
            }}
            className="w-auto rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            aria-label="Filter calendar by project"
          >
            <option value="all">All Projects</option>
            {sortedMaintenanceProjects.length > 0 && (
              <optgroup label="Maintenance Projects">
                {sortedMaintenanceProjects.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} · {m.name}
                  </option>
                ))}
              </optgroup>
            )}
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
        </div>
      </div>

      {/* Month Grid + Selected Day Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div
          className={`${
            mobileShowingDayDetail ? 'hidden md:block' : 'block'
          } xl:col-span-8 rounded-lg border border-slate-200 bg-white overflow-hidden`}
        >
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {calendarDays.map((cell) => {
              const data = dayDataMap.get(cell.iso);
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === today;
              const plannedList = data?.planned ?? [];
              const deadlineList = data?.deadlines ?? [];
              const visitList = data?.visits ?? [];
              const meetingList = (data?.meetings ?? []).filter(
                (m) => m.status !== 'cancelled'
              );
              const gList = data?.google ?? [];
              const oList = data?.outlook ?? [];

              const combinedCount =
                plannedList.length +
                deadlineList.length +
                visitList.length +
                meetingList.length +
                gList.length +
                oList.length;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.iso);
                    setMobileShowingDayDetail(true);
                    notifyFilterChange(
                      'Selected calendar date',
                      `${formatFullDate(cell.iso)} (${combinedCount} ${combinedCount === 1 ? 'item' : 'items'})`
                    );
                  }}
                  className={`min-h-[58px] sm:min-h-[104px] p-1 sm:p-2 text-left align-top flex flex-col transition-colors ${
                    !cell.inMonth ? 'bg-slate-50/70 text-slate-400' : 'bg-white text-slate-900'
                  } ${isSelected ? 'ring-2 ring-inset ring-blue-600 bg-blue-50/20' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday
                          ? 'font-bold text-blue-600 underline underline-offset-4'
                          : 'font-medium'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {combinedCount > 0 && (
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {combinedCount}
                      </span>
                    )}
                  </div>

                  {/* Mobile compact color dots (prevents cramped overlapping text inside 7-col phone grid) */}
                  {combinedCount > 0 && (
                    <div
                      className="sm:hidden mt-1.5 flex flex-wrap items-center gap-1"
                      aria-hidden="true"
                    >
                      {meetingList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                      )}
                      {visitList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      )}
                      {deadlineList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                      )}
                      {plannedList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
                      )}
                      {gList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      )}
                      {oList.length > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                      )}
                    </div>
                  )}

                  <div className="hidden sm:block mt-1.5 space-y-1 w-full overflow-hidden">
                    {meetingList.slice(0, 2).map((meeting) => (
                      <div
                        key={`mtg_${meeting.id}`}
                        className={`truncate rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-800 ${
                          meeting.status === 'completed' ? 'opacity-75' : ''
                        }`}
                      >
                        {meeting.startTime} · {meeting.title}
                      </div>
                    ))}
                    {visitList.slice(0, 2).map((visit) => (
                      <div
                        key={`visit_${visit.id}`}
                        className="truncate rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                      >
                        Visit: {visit.customerName}
                      </div>
                    ))}
                    {deadlineList.slice(0, 2).map((task) => (
                      <div
                        key={`due_${task.id}`}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          task.status === 'done'
                            ? 'bg-slate-100 text-slate-500 line-through'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        Due: {task.title}
                      </div>
                    ))}
                    {plannedList.slice(0, 2).map((task) => (
                      <div
                        key={`plan_${task.id}`}
                        className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          task.status === 'done'
                            ? 'bg-slate-100 text-slate-500 line-through'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        Plan: {task.title}
                      </div>
                    ))}
                    {gList.slice(0, 1).map((ev) => (
                      <div
                        key={`g_${ev.id}`}
                        className="truncate rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800"
                      >
                        GCal: {ev.summary}
                      </div>
                    ))}
                    {oList.slice(0, 1).map((ev) => (
                      <div
                        key={`o_${ev.id}`}
                        className="truncate rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800"
                      >
                        Outlook: {ev.subject}
                      </div>
                    ))}
                    {combinedCount > 4 && (
                      <div className="text-[10px] font-medium text-slate-500 pl-1">
                        +{combinedCount - 4} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Details */}
        <aside
          className={`${
            mobileShowingDayDetail ? 'flex' : 'hidden md:flex'
          } xl:col-span-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5 flex-col`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-200 pb-4">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500">Selected Date</div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {formatFullDate(selectedDate)}
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {!isReadOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => onCreateMeetingOnDate(selectedDate)}
                    className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Meeting</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateVisitOnDate(selectedDate)}
                    className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Visit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateTaskOnDate(selectedDate)}
                    className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Task</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-5 flex-1 overflow-y-auto">
            {selectedDayData.meetings.length === 0 &&
              selectedDayData.visits.length === 0 &&
              selectedDayData.deadlines.length === 0 &&
              selectedDayData.planned.length === 0 &&
              (!externalCalendarSyncEnabled ||
                (selectedDayData.google.length === 0 &&
                  selectedDayData.outlook.length === 0)) && (
                <p className="sm:hidden text-xs text-slate-500">
                  No scheduled activities on this date. Use the buttons above to add one.
                </p>
              )}
            {/* Meetings on selected day */}
            <div className={selectedDayData.meetings.length === 0 ? 'hidden sm:block' : ''}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
                Meetings ({selectedDayData.meetings.length})
              </h4>
              {selectedDayData.meetings.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-500">No meetings scheduled on this date.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedDayData.meetings.map((m) => {
                    const proj = m.projectId ? projectMap.get(m.projectId) : undefined;
                    const mnt = m.maintenanceProjectId
                      ? maintenanceMap.get(m.maintenanceProjectId)
                      : undefined;
                    const scopeLabel = proj
                      ? `${proj.code} · ${proj.name}`
                      : mnt
                        ? `${mnt.code} · ${mnt.name} (Maintenance)`
                        : 'Standalone Meeting';
                    const timeRange = formatTimeRange(
                      m.startTime,
                      m.durationMinutes,
                      m.endTime
                    );
                    const statusText =
                      m.status === 'completed'
                        ? 'Completed'
                        : m.status === 'cancelled'
                          ? 'Cancelled'
                          : 'Scheduled';
                    return (
                      <div
                        key={m.id}
                        className={`rounded-md border p-3 space-y-1.5 ${
                          m.status === 'cancelled'
                            ? 'border-slate-200 bg-slate-50 opacity-75'
                            : 'border-indigo-200 bg-indigo-50/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEditMeeting(m)}
                            className={`text-left text-xs font-semibold text-slate-900 hover:text-indigo-700 ${
                              m.status === 'cancelled' ? 'line-through text-slate-500' : ''
                            }`}
                          >
                            {m.title}
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                              {timeRange}
                            </span>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => onDeleteMeeting(m)}
                                className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                aria-label={`Delete meeting ${m.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {scopeLabel} · {formatDuration(m.durationMinutes)} · {statusText}
                          {m.location ? ` · ${m.location}` : ''}
                        </div>
                        {m.attendees && (
                          <div className="text-[11px] text-slate-500">
                            Attendees: {m.attendees}
                          </div>
                        )}
                        {m.notes && (
                          <div className="text-[11px] text-slate-500 line-clamp-2">
                            {m.notes}
                          </div>
                        )}
                        {externalCalendarSyncEnabled && m.status !== 'cancelled' && (
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              {m.googleEventId || m.outlookEventId
                                ? [
                                    m.googleEventId ? 'Google' : null,
                                    m.outlookEventId ? 'Outlook' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') + ' synced'
                                : 'Not synced'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSyncSingleMeeting(m)}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                              >
                                {m.googleEventId ? 'Update Google' : 'Sync Google'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSyncSingleMeetingOutlook(m)}
                                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900"
                              >
                                {m.outlookEventId ? 'Update Outlook' : 'Sync Outlook'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Customer visits on selected day */}
            <div className={selectedDayData.visits.length === 0 ? 'hidden sm:block' : ''}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                Customer Visits ({selectedDayData.visits.length})
              </h4>
              {selectedDayData.visits.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-500">No customer visits on this date.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedDayData.visits.map((v) => {
                    const proj = projectMap.get(v.projectId);
                    return (
                      <div
                        key={v.id}
                        className="rounded-md border border-amber-200 bg-amber-50/50 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEditVisit(v)}
                            className="text-left text-xs font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {v.customerName}
                          </button>
                          <span className="font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                            {v.visitTime} · {formatCurrency(v.gasCost + v.tollCost)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {proj ? `${proj.code} · ${proj.name}` : 'Project'} ·{' '}
                          {v.vehicleType === 'car' ? 'Car' : 'Motorcycle'}
                          {v.location ? ` · ${v.location}` : ''}
                        </div>
                        {externalCalendarSyncEnabled && (
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              {v.googleEventId || v.outlookEventId
                                ? [
                                    v.googleEventId ? 'Google' : null,
                                    v.outlookEventId ? 'Outlook' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') + ' synced'
                                : 'Not synced'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSyncSingleVisit(v)}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                              >
                                {v.googleEventId ? 'Update Google' : 'Sync Google'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSyncSingleVisitOutlook(v)}
                                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900"
                              >
                                {v.outlookEventId ? 'Update Outlook' : 'Sync Outlook'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {/* Deadlines on selected day */}
            <div className={selectedDayData.deadlines.length === 0 ? 'hidden sm:block' : ''}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-red-700">
                Deadlines Due ({selectedDayData.deadlines.length})
              </h4>
              {selectedDayData.deadlines.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-500">No task deadlines on this date.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedDayData.deadlines.map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    const mnt = t.maintenanceProjectId
                      ? maintenanceMap.get(t.maintenanceProjectId)
                      : undefined;
                    const label = proj
                      ? proj.name
                      : mnt
                        ? `${mnt.code} · ${mnt.name} (Maintenance)`
                        : 'Project';
                    return (
                      <div
                        key={t.id}
                        className={`rounded-md border border-slate-200 p-3 space-y-1.5 ${
                          t.status === 'done' ? 'bg-slate-50/70' : 'bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onEditTask(t)}
                            className={`text-left text-xs font-semibold hover:text-blue-600 ${
                              t.status === 'done'
                                ? 'text-slate-500 line-through'
                                : 'text-slate-900'
                            }`}
                          >
                            {t.title}
                          </button>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              t.status === 'done'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : t.status === 'in_progress'
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {taskStatusLabel(t.status)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {label} · {priorityLabel(t.priority)} · Planned{' '}
                          {formatTaskPlanDates(getTaskPlanDates(t), 'Unset')}
                        </div>
                        {externalCalendarSyncEnabled && (
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              {t.googleEventId || t.outlookEventId
                                ? [
                                    t.googleEventId ? 'Google' : null,
                                    t.outlookEventId ? 'Outlook' : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') + ' synced'
                                : 'Not synced'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSyncSingleTask(t)}
                                className="text-[11px] font-semibold text-blue-600 hover:text-blue-800"
                              >
                                {t.googleEventId ? 'Update Google' : 'Sync Google'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onSyncSingleTaskOutlook(t)}
                                className="text-[11px] font-semibold text-sky-700 hover:text-sky-900"
                              >
                                {t.outlookEventId ? 'Update Outlook' : 'Sync Outlook'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Planned tasks on selected day */}
            <div className={selectedDayData.planned.length === 0 ? 'hidden sm:block' : ''}>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                Planned To Do ({selectedDayData.planned.length})
              </h4>
              {selectedDayData.planned.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-500">No tasks planned to start on this date.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {selectedDayData.planned.map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    const mnt = t.maintenanceProjectId
                      ? maintenanceMap.get(t.maintenanceProjectId)
                      : undefined;
                    const label = proj
                      ? proj.name
                      : mnt
                        ? `${mnt.code} · ${mnt.name} (Maintenance)`
                        : 'Project';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onEditTask(t)}
                        className={`w-full rounded-md border border-slate-200 p-3 text-left transition-colors ${
                          t.status === 'done'
                            ? 'bg-slate-50/70 hover:bg-slate-100/70'
                            : 'bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs font-semibold ${
                              t.status === 'done'
                                ? 'text-slate-500 line-through'
                                : 'text-slate-900'
                            }`}
                          >
                            {t.title}
                          </span>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                              t.status === 'done'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : t.status === 'in_progress'
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {taskStatusLabel(t.status)}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500">
                          {label} · {priorityLabel(t.priority)} ·{' '}
                          {isValidISODate(t.deadlineDate)
                            ? `Deadline ${formatShortDate(t.deadlineDate)}`
                            : 'No deadline'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {externalCalendarSyncEnabled && (
              <>
                {/* Google Calendar events */}
                <div className={selectedDayData.google.length === 0 ? 'hidden sm:block' : ''}>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                    Google Calendar Events ({selectedDayData.google.length})
                  </h4>
                  {!googleConnected ? (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Connect Google Calendar in Settings to view your live Google events.
                    </p>
                  ) : selectedDayData.google.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">No Google Calendar events on this date.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {selectedDayData.google.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-md border border-emerald-200 bg-emerald-50/50 p-3 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {ev.summary || '(Untitled event)'}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                              {ev.start.date
                                ? 'All day'
                                : ev.start.dateTime
                                  ? new Date(ev.start.dateTime).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : ''}
                            </div>
                          </div>
                          {ev.htmlLink && (
                            <a
                              href={ev.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-emerald-700 hover:text-emerald-900 shrink-0"
                              title="Open in Google Calendar"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Outlook Calendar events */}
                <div className={selectedDayData.outlook.length === 0 ? 'hidden sm:block' : ''}>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                    Outlook Calendar Events ({selectedDayData.outlook.length})
                  </h4>
                  {!outlookConnected ? (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Sign in with Outlook in Settings to view your live Outlook Calendar events.
                    </p>
                  ) : selectedDayData.outlook.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">No Outlook Calendar events on this date.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {selectedDayData.outlook.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-md border border-sky-200 bg-sky-50/50 p-3 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {ev.subject || '(Untitled event)'}
                            </div>
                            <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                              {ev.isAllDay
                                ? 'All day'
                                : ev.start.dateTime
                                  ? new Date(
                                      ev.start.dateTime.endsWith('Z')
                                        ? ev.start.dateTime
                                        : `${ev.start.dateTime}Z`
                                    ).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : ''}
                            </div>
                          </div>
                          {ev.webLink && (
                            <a
                              href={ev.webLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-700 hover:text-sky-900 shrink-0"
                              title="Open in Outlook Calendar"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Fullscreen Calendar Filters Modal */}
      {mobileFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden md:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-filter-modal-title"
        >
          <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2
                id="calendar-filter-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Calendar Filters
              </h2>
              <button
                type="button"
                onClick={() => setMobileFilterModalOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
                aria-label="Close calendar filters"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-4">
              <div>
                <span className="block text-xs font-medium text-slate-700 mb-2">
                  Visible Calendar Layers
                </span>
                <div className="space-y-2">
                  {[
                    {
                      label: 'Plan dates',
                      checked: showPlanned,
                      onChange: (checked: boolean) => setShowPlanned(checked),
                    },
                    {
                      label: 'Task deadlines',
                      checked: showDeadlines,
                      onChange: (checked: boolean) => setShowDeadlines(checked),
                    },
                    {
                      label: 'Customer visits',
                      checked: showVisits,
                      onChange: (checked: boolean) => setShowVisits(checked),
                    },
                    {
                      label: 'Meetings',
                      checked: showMeetings,
                      onChange: (checked: boolean) => setShowMeetings(checked),
                    },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="flex min-h-[42px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
                    >
                      <span>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.onChange(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <label className="block text-xs font-medium text-slate-700">
                Filter by Project
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="all">All Projects</option>
                  {sortedMaintenanceProjects.length > 0 && (
                    <optgroup label="Maintenance Projects">
                      {sortedMaintenanceProjects.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.code} · {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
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
                  setProjectFilter('all');
                  setShowPlanned(true);
                  setShowDeadlines(true);
                  setShowVisits(true);
                  setShowMeetings(true);
                  notifyFilterChange('Calendar filters reset', 'Showing all layers & projects');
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

      <CalendarPublishModal
        isOpen={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        projects={projects}
        projectCategories={categories}
        maintenanceProjects={maintenanceProjects}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
};
