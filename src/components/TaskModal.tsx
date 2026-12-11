import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, X } from 'lucide-react';
import {
  MaintenanceProject,
  PriorityLevel,
  Project,
  ProjectCategory,
  ProjectTaskCategory,
  Task,
  TaskStatus,
} from '../types';
import {
  formatShortDate,
  getTaskPlanDates,
  getTodayISO,
  groupProjectsByCategory,
  isValidISODate,
  normalizePlanDates,
  sortMaintenanceProjects,
} from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

const MAINTENANCE_OPTION_VALUE = '__maintenance__';

interface TaskModalProps {
  open: boolean;
  projects: Project[];
  projectCategories?: ProjectCategory[];
  projectTaskCategories?: ProjectTaskCategory[];
  maintenanceProjects: MaintenanceProject[];
  editingTask: Task | null;
  defaultProjectId?: string;
  defaultPlanDate?: string;
  defaultTaskCategoryId?: string;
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
  projectCategories,
  projectTaskCategories = [],
  maintenanceProjects,
  editingTask,
  defaultProjectId,
  defaultPlanDate,
  defaultTaskCategoryId,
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
  const [taskCategoryId, setTaskCategoryId] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [planDates, setPlanDates] = useState<string[]>([]);
  const [pendingPlanDate, setPendingPlanDate] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [notes, setNotes] = useState('');
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [syncToOutlook, setSyncToOutlook] = useState(true);
  const [error, setError] = useState('');

  const sortedMaintenanceProjects = useMemo(
    () => sortMaintenanceProjects(maintenanceProjects),
    [maintenanceProjects]
  );

  const groupedProjects = useMemo(
    () => groupProjectsByCategory(projects, projectCategories),
    [projects, projectCategories]
  );

  const availableTaskCategories = useMemo(() => {
    if (!projectSelection || projectSelection === MAINTENANCE_OPTION_VALUE) return [];
    return projectTaskCategories.filter((c) => c.projectId === projectSelection);
  }, [projectTaskCategories, projectSelection]);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      if (editingTask.maintenanceProjectId) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(editingTask.maintenanceProjectId);
        setTaskCategoryId('');
      } else {
        setProjectSelection(editingTask.projectId);
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
        setTaskCategoryId(editingTask.taskCategoryId || '');
      }
      setTitle(editingTask.title);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setPlanDates(getTaskPlanDates(editingTask));
      setPendingPlanDate('');
      setDeadlineDate(isValidISODate(editingTask.deadlineDate) ? editingTask.deadlineDate : '');
      setNotes(editingTask.notes);
      setSyncToGoogle(Boolean(editingTask.googleEventId) || autoSyncDefault);
      setSyncToOutlook(Boolean(editingTask.outlookEventId) || autoSyncOutlookDefault);
    } else {
      const initialPlanDates = isValidISODate(defaultPlanDate) ? [defaultPlanDate] : [];
      const defaultIsMaintenance =
        defaultProjectId &&
        sortedMaintenanceProjects.some((m) => m.id === defaultProjectId);
      if (defaultIsMaintenance) {
        setProjectSelection(MAINTENANCE_OPTION_VALUE);
        setMaintenanceProjectId(defaultProjectId);
        setTaskCategoryId('');
      } else {
        const resolvedProjectId =
          defaultProjectId ||
          groupedProjects[0]?.projects[0]?.id ||
          (sortedMaintenanceProjects.length > 0 ? MAINTENANCE_OPTION_VALUE : '');
        setProjectSelection(resolvedProjectId);
        setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
        const validDefaultCat =
          defaultTaskCategoryId &&
          projectTaskCategories.some(
            (c) => c.id === defaultTaskCategoryId && c.projectId === resolvedProjectId
          )
            ? defaultTaskCategoryId
            : '';
        setTaskCategoryId(validDefaultCat);
      }
      setTitle('');
      setPriority('medium');
      setStatus('todo');
      setPlanDates(initialPlanDates);
      setPendingPlanDate('');
      setDeadlineDate('');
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
    defaultTaskCategoryId,
    projectTaskCategories,
    groupedProjects,
    sortedMaintenanceProjects,
    autoSyncDefault,
    autoSyncOutlookDefault,
  ]);

  useBodyScrollLock(open);

  if (!open) return null;

  const isMaintenanceSelected = projectSelection === MAINTENANCE_OPTION_VALUE;
  const hasDeadline = isValidISODate(deadlineDate);

  const handleAddPlanDate = () => {
    if (!isValidISODate(pendingPlanDate)) return;
    setPlanDates((prev) => normalizePlanDates([...prev, pendingPlanDate]));
    setPendingPlanDate('');
    setError('');
  };

  const handleRemovePlanDate = (dateToRemove: string) => {
    setPlanDates((prev) => prev.filter((d) => d !== dateToRemove));
    setError('');
  };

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

    const finalPlanDates = normalizePlanDates([
      ...planDates,
      ...(isValidISODate(pendingPlanDate) ? [pendingPlanDate] : []),
    ]);
    const finalDeadlineDate = isValidISODate(deadlineDate) ? deadlineDate.trim() : '';

    if (finalDeadlineDate && finalPlanDates.some((d) => d > finalDeadlineDate)) {
      setError('Deadline date cannot be earlier than a planned date.');
      return;
    }

    const validTaskCategoryId =
      !isMaintenanceSelected &&
      taskCategoryId &&
      availableTaskCategories.some((c) => c.id === taskCategoryId)
        ? taskCategoryId
        : undefined;

    onSave(
      {
        projectId: isMaintenanceSelected ? '' : projectSelection,
        maintenanceProjectId: isMaintenanceSelected ? maintenanceProjectId : undefined,
        taskCategoryId: validTaskCategoryId,
        title: title.trim(),
        priority,
        status,
        planDate: finalPlanDates[0] ?? '',
        planDates: finalPlanDates,
        deadlineDate: finalDeadlineDate,
        notes: notes.trim(),
        googleEventId: editingTask?.googleEventId,
        googleSyncedAt: editingTask?.googleSyncedAt,
        outlookEventId: editingTask?.outlookEventId,
        outlookSyncedAt: editingTask?.outlookSyncedAt,
        completedAt: status === 'done' ? editingTask?.completedAt || getTodayISO() : undefined,
      },
      {
        existingTask: editingTask || undefined,
        syncToGoogle:
          externalCalendarSyncEnabled && googleConnected && Boolean(finalDeadlineDate) && syncToGoogle,
        syncToOutlook:
          externalCalendarSyncEnabled && outlookConnected && Boolean(finalDeadlineDate) && syncToOutlook,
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
                if (val === MAINTENANCE_OPTION_VALUE) {
                  if (!maintenanceProjectId) {
                    setMaintenanceProjectId(sortedMaintenanceProjects[0]?.id ?? '');
                  }
                  setTaskCategoryId('');
                } else {
                  setTaskCategoryId((prev) =>
                    projectTaskCategories.some((c) => c.id === prev && c.projectId === val)
                      ? prev
                      : ''
                  );
                }
              }}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            >
              {projects.length === 0 && (
                <option value="">Select a project or maintenance project</option>
              )}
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

          {!isMaintenanceSelected && projectSelection && (
            <label className="block text-xs font-medium text-slate-700">
              Task Category <span className="font-normal text-slate-400">(Optional)</span>
              <select
                value={taskCategoryId}
                onChange={(e) => setTaskCategoryId(e.target.value)}
                disabled={availableTaskCategories.length === 0}
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  {availableTaskCategories.length === 0
                    ? 'No task categories in this project yet'
                    : 'Uncategorized'}
                </option>
                {availableTaskCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
          )}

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="task-modal-plan-date"
                  className="text-xs font-medium text-slate-700"
                >
                  Date Planned To Do{' '}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                {planDates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPlanDates([]);
                      setPendingPlanDate('');
                    }}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  id="task-modal-plan-date"
                  type="date"
                  value={pendingPlanDate}
                  onChange={(e) => setPendingPlanDate(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddPlanDate}
                  disabled={!isValidISODate(pendingPlanDate)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  title="Add planned date"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>

              {planDates.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {planDates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-mono text-[11px] font-medium text-blue-800"
                    >
                      <span>{formatShortDate(d)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePlanDate(d)}
                        className="rounded text-blue-600 hover:bg-blue-100 hover:text-blue-900"
                        aria-label={`Remove planned date ${d}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Leave empty or add one or more dates.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="task-modal-deadline-date"
                  className="text-xs font-medium text-slate-700"
                >
                  Deadline Date{' '}
                  <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                {deadlineDate && (
                  <button
                    type="button"
                    onClick={() => setDeadlineDate('')}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                id="task-modal-deadline-date"
                type="date"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {!deadlineDate && (
                <p className="text-[11px] text-slate-400">
                  Single optional target deadline date.
                </p>
              )}
            </div>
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
                      {!googleConnected
                        ? 'Sign in with Google to enable Google Calendar sync'
                        : !hasDeadline
                          ? 'Set a deadline date above to sync with Google Calendar'
                          : editingTask?.googleEventId
                            ? 'Linked — editing will prompt before updating Google Calendar'
                            : 'Creates an all-day deadline event with a 24h reminder'}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={googleConnected && hasDeadline && syncToGoogle}
                  disabled={!googleConnected || !hasDeadline}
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
                      {!outlookConnected
                        ? 'Sign in with Outlook to enable Outlook Calendar sync'
                        : !hasDeadline
                          ? 'Set a deadline date above to sync with Outlook Calendar'
                          : editingTask?.outlookEventId
                            ? 'Linked — editing will prompt before updating Outlook Calendar'
                            : 'Creates an all-day Outlook event with a 24h reminder'}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={outlookConnected && hasDeadline && syncToOutlook}
                  disabled={!outlookConnected || !hasDeadline}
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
