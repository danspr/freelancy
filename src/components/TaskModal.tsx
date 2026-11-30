import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import {
  MaintenanceProject,
  PriorityLevel,
  Project,
  Task,
  TaskStatus,
} from '../types';
import {
  addDaysISO,
  getTodayISO,
  sortMaintenanceProjects,
  splitAndSortProjects,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const MAINTENANCE_OPTION_VALUE = '__maintenance__';

interface TaskModalProps {
  open: boolean;
  projects: Project[];
  maintenanceProjects: MaintenanceProject[];
  editingTask: Task | null;
  defaultProjectId?: string;
  defaultPlanDate?: string;
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  autoSyncDefault: boolean;
  outlookConnected: boolean;
  autoSyncOutlookDefault: boolean;
  onClose: () => void;
  onSave: (
    data: Omit<Task, 'id' | 'createdAt'>,
    options: { existingTask?: Task; syncToGoogle: boolean; syncToOutlook: boolean }
  ) => void;
  onOpenMaintenanceSettings?: () => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  projects,
  maintenanceProjects,
  editingTask,
  defaultProjectId,
  defaultPlanDate,
  externalCalendarSyncEnabled,
  googleConnected,
  autoSyncDefault,
  outlookConnected,
  autoSyncOutlookDefault,
  onClose,
  onSave,
  onOpenMaintenanceSettings,
}) => {
  const [projectSelection, setProjectSelection] = useState('');
  const [maintenanceProjectId, setMaintenanceProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [planDate, setPlanDate] = useState(getTodayISO());
  const [deadlineDate, setDeadlineDate] = useState(addDaysISO(getTodayISO(), 3));
  const [notes, setNotes] = useState('');
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [syncToOutlook, setSyncToOutlook] = useState(true);
  const [error, setError] = useState('');

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedProjects = useMemo(
    () => splitAndSortProjects(projects),
    [projects]
  );

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      if (editingTask.maintenanceProjectId) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(editingTask.maintenanceProjectId);
      } else {
        setProjectSelection(editingTask.projectId);
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      }
      setTitle(editingTask.title);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setPlanDate(editingTask.planDate);
      setDeadlineDate(editingTask.deadlineDate);
      setNotes(editingTask.notes);
      setSyncToGoogle(Boolean(editingTask.googleEventId) || autoSyncDefault);
      setSyncToOutlook(Boolean(editingTask.outlookEventId) || autoSyncOutlookDefault);
    } else {
      const today = defaultPlanDate || getTodayISO();
      const defaultIsMaintenance =
        defaultProjectId &&
        sortedMaintenanceProjects.some((m) => m.id === defaultProjectId);
      if (defaultIsMaintenance) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(defaultProjectId);
      } else {
        setProjectSelection(
          defaultProjectId ||
            groupedProjects.ordered[0]?.id ||
            (sortedMaintenanceProjects.length > 0 ? MAINTENANCE_OPTION_VALUE : '')
        );
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
      }
      setTitle('');
      setPriority('medium');
      setStatus('todo');
      setPlanDate(today);
      setDeadlineDate(addDaysISO(today, 2));
      setNotes('');
      setSyncToGoogle(autoSyncDefault);
      setSyncToOutlook(autoSyncOutlookDefault);
    }
    setError('');
  }, [
    open,
    editingTask,
    defaultProjectId,
    defaultPlanDate,
    groupedProjects,
    sortedMaintenanceProjects,
    autoSyncDefault,
    autoSyncOutlookDefault,
  ]);

  useBodyScrollLock(open);

  if (!open) return null;

  const isMaintenanceSelected = projectSelection === MAINTENANCE_OPTION_VALUE;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectSelection) {
      setError('Please select a project or maintenance project first.');
      return;
    }
    if (isMaintenanceSelected && !maintenanceProjectId) {
      setError('Please select a maintenance project or configure one in Settings.');
      return;
    }
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    if (!planDate || !deadlineDate) {
      setError('Both planned date and deadline date are required.');
      return;
    }
    if (deadlineDate < planDate) {
      setError('Deadline date cannot be earlier than the planned date.');
      return;
    }

    onSave(
      {
        projectId: isMaintenanceSelected ? '' : projectSelection,
        maintenanceProjectId: isMaintenanceSelected ? maintenanceProjectId : undefined,
        title: title.trim(),
        priority,
        status,
        planDate,
        deadlineDate,
        notes: notes.trim(),
        googleEventId: editingTask?.googleEventId,
        googleSyncedAt: editingTask?.googleSyncedAt,
        outlookEventId: editingTask?.outlookEventId,
        outlookSyncedAt: editingTask?.outlookSyncedAt,
        completedAt: status === 'done' ? editingTask?.completedAt || getTodayISO() : undefined,
      },
      {
        existingTask: editingTask || undefined,
        syncToGoogle: externalCalendarSyncEnabled && googleConnected && syncToGoogle,
        syncToOutlook: externalCalendarSyncEnabled && outlookConnected && syncToOutlook,
      }
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <h2 id="task-modal-title" className="font-display text-base font-semibold text-slate-900">
            {editingTask ? 'Edit Project Task' : 'New Project Task'}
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

          <label className="block text-xs font-medium text-slate-700">
            Project
            <select
              value={projectSelection}
              onChange={(e) => {
                const val = e.target.value;
                setProjectSelection(val);
                if (val === MAINTENANCE_OPTION_VALUE && !maintenanceProjectId) {
                  setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                }
              }}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            >
              {projects.length === 0 && (
                <option value="">Select a project or maintenance project</option>
              )}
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
                  No maintenance projects configured yet. Add one in the Settings menu.
                </p>
              ) : (
                <select
                  value={maintenanceProjectId}
                  onChange={(e) => setMaintenanceProjectId(e.target.value)}
                  className="w-full rounded-md border border-amber-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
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

          <label className="block text-xs font-medium text-slate-700">
            Task Title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ship responsive dashboard layout"
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Date Planned To Do
              <input
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Deadline Date
              <input
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700">
              Priority Level
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>

            <label className="block text-xs font-medium text-slate-700">
              Task Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Completed</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Task Notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Acceptance criteria, dependencies, or links..."
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </label>

          {externalCalendarSyncEnabled && (
            <div className="space-y-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Calendar className="h-4 w-4 text-slate-500 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-800">
                      Sync deadline to Google Calendar
                    </div>
                    <div className="text-slate-500">
                      {googleConnected
                        ? editingTask?.googleEventId
                          ? 'Linked — editing will prompt before updating Google Calendar'
                          : 'Creates an all-day deadline event with a 24h reminder'
                        : 'Sign in with Google to enable Google Calendar sync'}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={googleConnected && syncToGoogle}
                  disabled={!googleConnected}
                  onChange={(e) => setSyncToGoogle(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-40"
                  aria-label="Sync deadline to Google Calendar"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs">
                  <Calendar className="h-4 w-4 text-slate-500 shrink-0" />
                  <div>
                    <div className="font-medium text-slate-800">
                      Sync deadline to Outlook Calendar
                    </div>
                    <div className="text-slate-500">
                      {outlookConnected
                        ? editingTask?.outlookEventId
                          ? 'Linked — editing will prompt before updating Outlook Calendar'
                          : 'Creates an all-day Outlook event with a 24h reminder'
                        : 'Sign in with Outlook to enable Outlook Calendar sync'}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={outlookConnected && syncToOutlook}
                  disabled={!outlookConnected}
                  onChange={(e) => setSyncToOutlook(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 disabled:opacity-40"
                  aria-label="Sync deadline to Outlook Calendar"
                />
              </div>
            </div>
          )}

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
              className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingTask ? 'Save Task' : 'Add Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
