import React, { useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { PriorityLevel, Project, Task, TaskStatus } from '../types';
import { addDaysISO, getTodayISO } from '../utils/format';

interface TaskModalProps {
  open: boolean;
  projects: Project[];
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
}

export const TaskModal: React.FC<TaskModalProps> = ({
  open,
  projects,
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
}) => {
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [planDate, setPlanDate] = useState(getTodayISO());
  const [deadlineDate, setDeadlineDate] = useState(addDaysISO(getTodayISO(), 3));
  const [notes, setNotes] = useState('');
  const [syncToGoogle, setSyncToGoogle] = useState(true);
  const [syncToOutlook, setSyncToOutlook] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setProjectId(editingTask.projectId);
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
      setProjectId(defaultProjectId || projects[0]?.id || '');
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
    projects,
    autoSyncDefault,
    autoSyncOutlookDefault,
  ]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      setError('Please select or create a project first.');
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
        projectId,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="task-modal-title" className="font-display text-base font-semibold text-slate-900">
            {editingTask ? 'Edit Project Task' : 'New Project Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <label className="block text-xs font-medium text-slate-700">
            Project
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              required
            >
              {projects.length === 0 ? (
                <option value="">No projects available</option>
              ) : (
                projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name} ({p.track === 'fulltime' ? 'Full-time' : 'Freelance'})
                  </option>
                ))
              )}
            </select>
          </label>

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

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingTask ? 'Save Task' : 'Add Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
