import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, X } from 'lucide-react';
import {
  CustomerVisit,
  MaintenanceProject,
  Meeting,
  Project,
  Task,
  WorkLog,
  WorkLogStatus,
} from '../types';
import {
  calculateEndTimeHHMM,
  formatShortDate,
  getCurrentTimeHHMM,
  getTodayISO,
  sortMaintenanceProjects,
  splitAndSortProjects,
} from '../utils/format';
import {
  getPlannedActivitiesForDate,
  PlannedActivitySuggestion,
} from '../utils/plannedSuggestions';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const MAINTENANCE_OPTION_VALUE = '__maintenance__';

export interface DailyEntryDraft {
  title?: string;
  projectId?: string;
  maintenanceProjectId?: string;
  date?: string;
  notes?: string;
}

interface DailyEntryModalProps {
  open: boolean;
  editingWorkLog?: WorkLog | null;
  initialDraft?: DailyEntryDraft | null;
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  tasks: Task[];
  meetings: Meeting[];
  visits: CustomerVisit[];
  workLogs: WorkLog[];
  onClose: () => void;
  onSave: (entry: Omit<WorkLog, 'id' | 'createdAt'>) => void;
  onOpenMaintenanceSettings?: () => void;
}

export const DailyEntryModal: React.FC<DailyEntryModalProps> = ({
  open,
  editingWorkLog = null,
  initialDraft = null,
  projects,
  maintenanceProjects,
  tasks,
  meetings,
  visits,
  workLogs,
  onClose,
  onSave,
  onOpenMaintenanceSettings,
}) => {
  const [title, setTitle] = useState('');
  const [projectSelection, setProjectSelection] = useState('');
  const [maintenanceProjectId, setMaintenanceProjectId] = useState('');
  const [status, setStatus] = useState<WorkLogStatus>('doing');
  const [date, setDate] = useState(getTodayISO());
  const [startTime, setStartTime] = useState(getCurrentTimeHHMM());
  const [durationUnit, setDurationUnit] = useState<'hours' | 'minutes'>('hours');
  const [durationValue, setDurationValue] = useState('1');
  const [notes, setNotes] = useState('');
  const [taskSourceMode, setTaskSourceMode] = useState<'planned' | 'task_list'>('planned');
  const [selectedTaskKey, setSelectedTaskKey] = useState('');
  const [selectedSuggestionId, setSelectedSuggestionId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );
  const maintenanceMap = useMemo(
    () => new Map(maintenanceProjects.map((m) => [m.id, m])),
    [maintenanceProjects]
  );

  useEffect(() => {
    if (!open) return;
    if (editingWorkLog) {
      setTitle(editingWorkLog.title);
      if (editingWorkLog.maintenanceProjectId) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(editingWorkLog.maintenanceProjectId);
      } else if (editingWorkLog.projectId) {
        setProjectSelection(editingWorkLog.projectId);
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      } else {
        setProjectSelection('');
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      }
      setStatus(editingWorkLog.status);
      setDate(editingWorkLog.date);
      setStartTime(editingWorkLog.startTime ?? getCurrentTimeHHMM());
      const mins = editingWorkLog.durationMinutes || 60;
      if (mins % 30 === 0) {
        setDurationUnit('hours');
        setDurationValue(String(Number((mins / 60).toFixed(2))));
      } else {
        setDurationUnit('minutes');
        setDurationValue(String(mins));
      }
      setNotes(editingWorkLog.notes ?? '');
      setTaskSourceMode('planned');
      setSelectedTaskKey('');
      setSelectedSuggestionId(null);
      setError('');
      return;
    }
    setTitle(initialDraft?.title ?? '');
    if (initialDraft?.maintenanceProjectId) {
      setProjectSelection(MAINTENANCE_OPTION_VALUE);
      setMaintenanceProjectId(initialDraft.maintenanceProjectId);
    } else if (initialDraft?.projectId) {
      setProjectSelection(initialDraft.projectId);
      setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
    } else {
      setProjectSelection('');
      setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
    }
    setStatus('doing');
    setDate(initialDraft?.date || getTodayISO());
    setStartTime(getCurrentTimeHHMM());
    setDurationUnit('hours');
    setDurationValue('1');
    setNotes(initialDraft?.notes ?? '');
    setTaskSourceMode('planned');
    setSelectedTaskKey('');
    setSelectedSuggestionId(null);
    setError('');
  }, [open, editingWorkLog, initialDraft, sortedMaintenanceProjects]);

  useBodyScrollLock(open);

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

  const activeProjectTasksForPicker = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks]
  );

  const completedProjectTasksForPicker = useMemo(
    () => tasks.filter((t) => t.status === 'done'),
    [tasks]
  );

  if (!open) return null;

  const rawDurationNum = Number(durationValue.replace(',', '.'));
  const parsedMinutes =
    Number.isFinite(rawDurationNum) && rawDurationNum > 0
      ? Math.max(
          5,
          Math.round(
            durationUnit === 'hours' ? rawDurationNum * 60 : rawDurationNum
          )
        )
      : 60;
  const { endTime, nextDay } = calculateEndTimeHHMM(startTime, parsedMinutes);
  const isMaintenanceSelected = projectSelection === MAINTENANCE_OPTION_VALUE;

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
    setError('');
  };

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
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please describe what you are doing or have completed.');
      return;
    }
    if (isMaintenanceSelected && !maintenanceProjectId) {
      setError('Please select a maintenance project or configure one in Settings.');
      return;
    }
    if (!Number.isFinite(rawDurationNum) || rawDurationNum <= 0) {
      setError(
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
    onSave({
      title: title.trim(),
      projectId: !isMaintenanceSelected && projectSelection ? projectSelection : undefined,
      maintenanceProjectId: isMaintenanceSelected ? maintenanceProjectId : undefined,
      status,
      date,
      startTime: startTime || undefined,
      endTime: calculated.endTime || undefined,
      durationMinutes: mins,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-entry-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 id="daily-entry-modal-title" className="font-display text-base font-semibold text-slate-900">
            {editingWorkLog ? 'Edit Work Log' : 'Daily Entry'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Close modal"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-4">
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block text-xs font-medium text-slate-700">
                Date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedSuggestionId(null);
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
                    if (val === MAINTENANCE_OPTION_VALUE && !maintenanceProjectId) {
                      setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                    }
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Standalone Custom Task</option>
                  <option value={MAINTENANCE_OPTION_VALUE}>Maintenance Project</option>
                  {groupedProjects.fulltime.length > 0 && (
                    <optgroup label="Full-time Projects">
                      {groupedProjects.fulltime.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {groupedProjects.freelance.length > 0 && (
                    <optgroup label="Freelance Projects">
                      {groupedProjects.freelance.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} · {p.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
            </div>

            {isMaintenanceSelected && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-900">
                    Select Maintenance Project
                  </span>
                  {onOpenMaintenanceSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenMaintenanceSettings();
                      }}
                      className="text-[11px] font-medium text-blue-600 hover:text-blue-800"
                    >
                      Manage in Settings
                    </button>
                  )}
                </div>
                {sortedMaintenanceProjects.length === 0 ? (
                  <p className="text-xs text-amber-800">
                    No maintenance projects found. Add them in the Settings menu first.
                  </p>
                ) : (
                  <select
                    value={maintenanceProjectId}
                    onChange={(e) => setMaintenanceProjectId(e.target.value)}
                    className="w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
                    No planned tasks, meetings, or visits on {formatShortDate(date)}. Enter a custom activity below.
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
                          className={`w-full px-3 py-2 text-left transition-colors ${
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
                            <span className="truncate max-w-[180px]">{item.projectLabel}</span>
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
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
              Custom Task / Activity
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (selectedSuggestionId) setSelectedSuggestionId(null);
                  if (selectedTaskKey) setSelectedTaskKey('');
                }}
                placeholder="What are you doing now or finished today?"
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
              <label className="col-span-1 sm:col-span-4 block text-xs font-medium text-slate-700">
                Start Time
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1.5 w-full min-h-[38px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  required
                />
              </label>

              <div className="col-span-1 sm:col-span-3 sm:order-3 block text-xs font-medium text-slate-700">
                <span>End Time</span>
                <div
                  className="mt-1.5 flex min-h-[38px] sm:min-h-[36px] items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs font-semibold text-slate-800 tabular-nums"
                  aria-label="Calculated end time"
                >
                  <span>{endTime || '—'}</span>
                  {nextDay && (
                    <span className="text-[10px] font-medium text-amber-700">+1d</span>
                  )}
                </div>
              </div>

              <div className="col-span-2 sm:col-span-5 sm:order-2 block text-xs font-medium text-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="daily-entry-modal-duration">Duration</label>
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
                    id="daily-entry-modal-duration"
                    type="number"
                    inputMode="decimal"
                    min={durationUnit === 'hours' ? 0.5 : 5}
                    max={durationUnit === 'hours' ? 24 : 1440}
                    step={durationUnit === 'hours' ? 0.5 : 5}
                    value={durationValue}
                    onChange={(e) => setDurationValue(e.target.value)}
                    className="w-full min-h-[38px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white px-2.5 pr-16 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-2.5 font-mono text-[11px] text-slate-400">
                    {durationUnit === 'hours'
                      ? `${parsedMinutes}m`
                      : `${Number((parsedMinutes / 60).toFixed(2))}h`}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700">Progress Status</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setStatus('doing')}
                  className={`rounded py-1.5 text-xs font-medium ${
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
                  className={`rounded py-1.5 text-xs font-medium ${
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
                placeholder="Progress details, blockers, or next step..."
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {editingWorkLog ? 'Update Entry' : 'Save Daily Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
