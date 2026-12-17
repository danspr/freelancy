import React, { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, CheckCircle2, X } from 'lucide-react';
import { Project, ReminderAlert, ReminderRepeat, Task } from '../types';
import { getTodayISO } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

export interface ReminderDraft {
  title?: string;
  message?: string;
  remindDate?: string;
  remindTime?: string;
  repeat?: ReminderRepeat;
  taskId?: string;
  projectId?: string;
}

interface ReminderModalProps {
  open: boolean;
  editingReminder: ReminderAlert | null;
  initialDraft?: ReminderDraft | null;
  tasks: Task[];
  projects: Project[];
  isPushSupported: boolean;
  devicePushSubscribed: boolean;
  subscribingPush?: boolean;
  onEnableBackgroundPush: () => Promise<boolean>;
  onClose: () => void;
  onSave: (
    data: {
      title: string;
      message: string;
      remindDate: string;
      remindTime: string;
      timezoneOffsetMinutes: number;
      repeat: ReminderRepeat;
      enabled: boolean;
      taskId?: string;
      projectId?: string;
    },
    existingId?: string
  ) => void;
}

function getDefaultTimeSoon(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() + 15);
  const mins = now.getMinutes();
  const roundedMins = Math.ceil(mins / 5) * 5;
  now.setMinutes(roundedMins, 0, 0);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const ReminderModal: React.FC<ReminderModalProps> = ({
  open,
  editingReminder,
  initialDraft,
  tasks,
  projects,
  isPushSupported,
  devicePushSubscribed,
  subscribingPush = false,
  onEnableBackgroundPush,
  onClose,
  onSave,
}) => {
  useBodyScrollLock(open);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [remindDate, setRemindDate] = useState(() => getTodayISO());
  const [remindTime, setRemindTime] = useState(() => getDefaultTimeSoon());
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [enabled, setEnabled] = useState(true);
  const [taskId, setTaskId] = useState('');
  const [projectId, setProjectId] = useState('');

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks]
  );

  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  useEffect(() => {
    if (!open) return;
    if (editingReminder) {
      setTitle(editingReminder.title);
      setMessage(editingReminder.message);
      setRemindDate(editingReminder.remindDate || getTodayISO());
      setRemindTime(editingReminder.remindTime || '09:00');
      setRepeat(editingReminder.repeat || 'none');
      setEnabled(editingReminder.enabled);
      setTaskId(editingReminder.taskId || '');
      setProjectId(editingReminder.projectId || '');
    } else {
      setTitle(initialDraft?.title || '');
      setMessage(initialDraft?.message || '');
      setRemindDate(initialDraft?.remindDate || getTodayISO());
      setRemindTime(initialDraft?.remindTime || getDefaultTimeSoon());
      setRepeat(initialDraft?.repeat || 'none');
      setEnabled(true);
      setTaskId(initialDraft?.taskId || '');
      setProjectId(initialDraft?.projectId || '');
    }
  }, [open, editingReminder, initialDraft]);

  if (!open) return null;

  const handleTaskSelect = (nextTaskId: string) => {
    setTaskId(nextTaskId);
    if (!nextTaskId) return;
    const matched = tasks.find((t) => t.id === nextTaskId);
    if (matched) {
      if (!title.trim()) {
        setTitle(`Task due: ${matched.title}`);
      }
      if (matched.projectId) {
        setProjectId(matched.projectId);
      }
      if (matched.deadlineDate && !editingReminder && !initialDraft?.remindDate) {
        const today = getTodayISO();
        if (matched.deadlineDate >= today) {
          setRemindDate(matched.deadlineDate);
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    onSave(
      {
        title: cleanTitle,
        message: message.trim(),
        remindDate: remindDate || getTodayISO(),
        remindTime: remindTime || '09:00',
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        repeat,
        enabled,
        taskId: taskId || undefined,
        projectId: projectId || undefined,
      },
      editingReminder?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={editingReminder ? 'Edit Reminder Alert' : 'New Reminder Alert'}
    >
      <div className="flex h-full w-full flex-col bg-white sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-lg sm:border sm:border-slate-200 sm:shadow-xl overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2 min-w-0">
            <BellRing className="h-4 w-4 text-blue-600 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-900 truncate">
              {editingReminder ? 'Edit Reminder Alert' : 'Create Reminder Alert'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close reminder modal"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 space-y-4">
            {/* Background push readiness banner */}
            {devicePushSubscribed ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>
                  Background push is active on this device — alerts arrive even when the app is closed.
                </span>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 space-y-2">
                <div className="flex items-start gap-2">
                  <Bell className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Enable background notifications on this device
                    </div>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      Turn on background push so this reminder notifies you even when Freelancy is closed.
                    </p>
                  </div>
                </div>
                {isPushSupported && (
                  <button
                    type="button"
                    disabled={subscribingPush}
                    onClick={() => void onEnableBackgroundPush()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>
                      {subscribingPush ? 'Enabling...' : 'Enable Background Notifications'}
                    </span>
                  </button>
                )}
              </div>
            )}

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Link to Task (Optional)</span>
              <select
                value={taskId}
                onChange={(e) => handleTaskSelect(e.target.value)}
                className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">-- Custom / Standalone Reminder --</option>
                {openTasks.map((t) => {
                  const p = t.projectId ? projectMap.get(t.projectId) : undefined;
                  return (
                    <option key={t.id} value={t.id}>
                      {p ? `[${p.code}] ` : ''}
                      {t.title}
                      {t.deadlineDate ? ` (Due ${t.deadlineDate})` : ''}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Reminder Title *</span>
              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Finish client API review or send invoice"
                className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Reminder Date *</span>
                <input
                  type="date"
                  required
                  value={remindDate}
                  onChange={(e) => setRemindDate(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Reminder Time *</span>
                <input
                  type="time"
                  required
                  value={remindTime}
                  onChange={(e) => setRemindTime(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Repeat</span>
                <select
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
                  className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="none">Once</option>
                  <option value="daily">Every Day</option>
                  <option value="weekdays">Weekdays (Mon–Fri)</option>
                  <option value="weekly">Weekly</option>
                </select>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Project (Optional)</span>
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">-- None --</option>
                  {projects
                    .filter((p) => p.status !== 'archived')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <label className="block text-xs text-slate-700">
              <span className="font-medium">Notification Message (Optional)</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Extra details shown inside the notification alert..."
                className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </label>

            {editingReminder && (
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Reminder Active
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Paused reminders will not send notifications.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => setEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                    enabled ? 'bg-blue-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] sm:min-h-[38px] rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingReminder ? 'Update Reminder' : 'Save Reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
