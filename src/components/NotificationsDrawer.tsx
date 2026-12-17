import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit2,
  MapPin,
  Plus,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AppAlert,
  NotificationSettings,
  Project,
  ReminderAlert,
  Task,
} from '../types';
import { formatShortDate } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: AppAlert[];
  dismissedIds: string[];
  onDismissAlert: (id: string) => void;
  onClearDismissed: () => void;
  onNavigateAlert: (alert: AppAlert) => void;
  settings: NotificationSettings;
  onUpdateSettings: (next: Partial<NotificationSettings>) => void;
  reminders: ReminderAlert[];
  tasks: Task[];
  projects: Project[];
  isReadOnly?: boolean;
  isPushSupported: boolean;
  devicePushSubscribed: boolean;
  pushBusy?: boolean;
  onEnableBackgroundPush: () => Promise<boolean>;
  onDisableBackgroundPush: () => Promise<void>;
  onSendTestPush: () => Promise<void>;
  onOpenNewReminder: () => void;
  onEditReminder: (reminder: ReminderAlert) => void;
  onToggleReminder: (reminder: ReminderAlert) => void;
  onDeleteReminder: (reminder: ReminderAlert) => void;
}

const REPEAT_LABELS: Record<ReminderAlert['repeat'], string> = {
  none: 'Once',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
};

function getAlertMeta(alert: AppAlert): {
  label: string;
  labelClass: string;
} {
  switch (alert.kind) {
    case 'task_planned':
      return {
        label: 'Planned Task',
        labelClass: 'text-blue-700',
      };
    case 'deadline_overdue':
      return {
        label: 'Overdue Deadline',
        labelClass: 'text-red-700',
      };
    case 'deadline_upcoming':
      return {
        label: 'Task Deadline',
        labelClass: alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700',
      };
    case 'meeting_upcoming':
      return {
        label: 'Meeting',
        labelClass: 'text-indigo-700',
      };
    case 'visit_upcoming':
      return {
        label: 'Customer Visit',
        labelClass: alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700',
      };
    case 'budget_exceeded':
    case 'budget_warning':
      return {
        label: alert.severity === 'critical' ? 'Budget Exceeded' : 'Budget Warning',
        labelClass: alert.severity === 'critical' ? 'text-red-700' : 'text-amber-700',
      };
  }
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  alerts,
  dismissedIds,
  onDismissAlert,
  onClearDismissed,
  onNavigateAlert,
  settings,
  onUpdateSettings,
  reminders,
  tasks,
  projects,
  isReadOnly = false,
  isPushSupported,
  devicePushSubscribed,
  pushBusy = false,
  onEnableBackgroundPush,
  onDisableBackgroundPush,
  onSendTestPush,
  onOpenNewReminder,
  onEditReminder,
  onToggleReminder,
  onDeleteReminder,
}) => {
  useBodyScrollLock(open);
  const [showCustomReminders, setShowCustomReminders] = useState(false);

  if (!open) return null;

  const activeAlerts = alerts.filter((a) => !dismissedIds.includes(a.id));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const sortedReminders = [...reminders].sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    const byDate = a.remindDate.localeCompare(b.remindDate);
    if (byDate !== 0) return byDate;
    return a.remindTime.localeCompare(b.remindTime);
  });

  const renderSwitch = (
    checked: boolean,
    label: string,
    onToggle: () => void
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={isReadOnly}
      onClick={onToggle}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
        checked ? 'bg-blue-600' : 'bg-slate-300'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:justify-end bg-slate-900/35 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications and Automatic Reminders"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:max-w-md sm:border-l sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 truncate">
              Reminders & Alerts
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Automatic alerts from planned tasks, deadlines, meetings & visits
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Close notifications drawer"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-5">
          {/* 1. Background Push Subscription on Device */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {devicePushSubscribed ? (
                <BellRing className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <BellOff className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  {devicePushSubscribed
                    ? 'Background Push Active on This Device'
                    : 'Background Push Off on This Device'}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-600 leading-relaxed">
                  {devicePushSubscribed
                    ? 'You will be notified automatically of planned tasks, deadlines, meetings, and visits even when Freelancy is closed.'
                    : isPushSupported
                      ? 'Enable background notifications so Freelancy alerts you automatically for scheduled tasks, deadlines, meetings, and visits without opening the app.'
                      : 'Install Freelancy to your Home Screen (iOS 16.4+) or use a Push-capable browser to receive background alerts.'}
                </p>
              </div>
            </div>

            {isPushSupported && (
              <div className="flex flex-wrap items-center gap-2">
                {devicePushSubscribed ? (
                  <>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void onSendTestPush()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5 text-blue-600" />
                      <span>{pushBusy ? 'Sending...' : 'Send Test Alert'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={() => void onDisableBackgroundPush()}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                    >
                      Turn Off
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={() => void onEnableBackgroundPush()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>{pushBusy ? 'Enabling...' : 'Enable Background Alerts'}</span>
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 2. Automatic Background Reminder Rules */}
          <section className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
            <div className="px-3.5 py-3 flex items-center justify-between gap-3 bg-slate-50/50">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900">
                  Automatic Schedule Reminders
                </div>
                <div className="text-[11px] text-slate-500">
                  Auto-triggered from your existing activities
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {settings.backgroundTaskRemindersEnabled && (
                  <input
                    type="time"
                    aria-label="Morning reminder time"
                    disabled={isReadOnly}
                    value={settings.dailyDigestTime || '08:30'}
                    onChange={(e) =>
                      onUpdateSettings({
                        dailyDigestTime: e.target.value || '08:30',
                        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                      })
                    }
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                    title="Morning summary time"
                  />
                )}
                {renderSwitch(
                  settings.backgroundTaskRemindersEnabled,
                  'Toggle automatic background reminders',
                  () =>
                    onUpdateSettings({
                      backgroundTaskRemindersEnabled:
                        !settings.backgroundTaskRemindersEnabled,
                      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
                    })
                )}
              </div>
            </div>

            {settings.backgroundTaskRemindersEnabled && (
              <>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">
                      Tasks based on Plan Date
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Morning alert at {settings.dailyDigestTime || '08:30'} for tasks planned today
                    </div>
                  </div>
                  {renderSwitch(
                    settings.remindPlannedTasksEnabled !== false,
                    'Toggle planned task reminders',
                    () =>
                      onUpdateSettings({
                        remindPlannedTasksEnabled:
                          settings.remindPlannedTasksEnabled === false,
                      })
                  )}
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">
                      Task Deadlines
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Overdue & due within {settings.deadlineLeadDays} day
                      {settings.deadlineLeadDays === 1 ? '' : 's'}
                    </div>
                  </div>
                  {renderSwitch(
                    settings.remindDeadlinesEnabled !== false,
                    'Toggle task deadline reminders',
                    () =>
                      onUpdateSettings({
                        remindDeadlinesEnabled:
                          settings.remindDeadlinesEnabled === false,
                      })
                  )}
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">
                      Meeting Reminders
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Morning summary & before start
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {settings.remindMeetingsEnabled !== false && (
                      <select
                        aria-label="Meeting reminder lead time"
                        disabled={isReadOnly}
                        value={settings.meetingLeadMinutes ?? 15}
                        onChange={(e) =>
                          onUpdateSettings({
                            meetingLeadMinutes: Number(e.target.value) || 15,
                          })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        <option value={10}>10m before</option>
                        <option value={15}>15m before</option>
                        <option value={30}>30m before</option>
                        <option value={60}>60m before</option>
                      </select>
                    )}
                    {renderSwitch(
                      settings.remindMeetingsEnabled !== false,
                      'Toggle meeting reminders',
                      () =>
                        onUpdateSettings({
                          remindMeetingsEnabled:
                            settings.remindMeetingsEnabled === false,
                        })
                    )}
                  </div>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">
                      Customer Visit Reminders
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Morning summary & before visit time
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {settings.remindVisitsEnabled !== false && (
                      <select
                        aria-label="Customer visit reminder lead time"
                        disabled={isReadOnly}
                        value={settings.visitLeadMinutes ?? 30}
                        onChange={(e) =>
                          onUpdateSettings({
                            visitLeadMinutes: Number(e.target.value) || 30,
                          })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        <option value={15}>15m before</option>
                        <option value={30}>30m before</option>
                        <option value={60}>1h before</option>
                        <option value={120}>2h before</option>
                      </select>
                    )}
                    {renderSwitch(
                      settings.remindVisitsEnabled !== false,
                      'Toggle customer visit reminders',
                      () =>
                        onUpdateSettings({
                          remindVisitsEnabled:
                            settings.remindVisitsEnabled === false,
                        })
                    )}
                  </div>
                </div>
              </>
            )}
          </section>

          {/* 3. Today & Upcoming Automatic Alerts */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Active Reminders & Alerts ({activeAlerts.length})
              </h3>
              {dismissedIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearDismissed}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  Restore dismissed ({dismissedIds.length})
                </button>
              )}
            </div>

            {activeAlerts.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white p-6 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                <p className="mt-2 text-sm font-medium text-slate-900">
                  All clear
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  No planned tasks for today, upcoming deadlines, meetings, visits, or budget alerts right now.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {activeAlerts.map((alert) => {
                  const isCritical = alert.severity === 'critical';
                  const meta = getAlertMeta(alert);
                  return (
                    <div
                      key={alert.id}
                      className="p-3.5 flex items-start justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigateAlert(alert)}
                        className="flex items-start gap-3 text-left min-w-0 flex-1 group"
                      >
                        <div className="mt-0.5 shrink-0">
                          {alert.kind === 'task_planned' ? (
                            <Calendar className="h-4 w-4 text-blue-600" />
                          ) : alert.kind === 'meeting_upcoming' ? (
                            <Users className="h-4 w-4 text-indigo-600" />
                          ) : alert.kind === 'visit_upcoming' ? (
                            <MapPin
                              className={`h-4 w-4 ${
                                isCritical ? 'text-red-600' : 'text-amber-600'
                              }`}
                            />
                          ) : alert.kind === 'budget_exceeded' ||
                            alert.kind === 'budget_warning' ||
                            isCritical ? (
                            <AlertTriangle
                              className={`h-4 w-4 ${
                                isCritical ? 'text-red-600' : 'text-amber-600'
                              }`}
                            />
                          ) : (
                            <Clock className="h-4 w-4 text-amber-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div
                            className={`text-[11px] font-semibold uppercase tracking-wide ${meta.labelClass}`}
                          >
                            {meta.label}
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-slate-900 group-hover:text-blue-600 break-words">
                            {alert.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-600 break-words">
                            {alert.detail}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissAlert(alert.id)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
                        aria-label="Dismiss notification"
                        title="Dismiss"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. Optional Extra Custom Reminders (Collapsed by default) */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/40">
            <button
              type="button"
              onClick={() => setShowCustomReminders((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <span>
                Extra one-off reminders (optional
                {reminders.length > 0 ? ` · ${reminders.length}` : ''})
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  showCustomReminders ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showCustomReminders && (
              <div className="border-t border-slate-200 p-3.5 space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500">
                    Optional custom follow-up notes unrelated to a task or meeting.
                  </p>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={onOpenNewReminder}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5 text-blue-600" />
                      <span>Add</span>
                    </button>
                  )}
                </div>

                {sortedReminders.length > 0 && (
                  <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                    {sortedReminders.map((rem) => {
                      const linkedTask = rem.taskId ? taskMap.get(rem.taskId) : undefined;
                      const linkedProject =
                        (rem.projectId ? projectMap.get(rem.projectId) : undefined) ||
                        (linkedTask?.projectId
                          ? projectMap.get(linkedTask.projectId)
                          : undefined);

                      return (
                        <div
                          key={rem.id}
                          className={`p-3 space-y-1.5 ${
                            !rem.enabled ? 'opacity-65 bg-slate-50/50' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[11px] font-semibold text-blue-700">
                                  {formatShortDate(rem.remindDate)} · {rem.remindTime}
                                </span>
                                {rem.repeat !== 'none' && (
                                  <span className="text-[11px] text-slate-500">
                                    · {REPEAT_LABELS[rem.repeat]}
                                  </span>
                                )}
                                {rem.lastSentKey && (
                                  <span className="text-[11px] text-emerald-700">
                                    · Sent
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs font-medium text-slate-900 break-words">
                                {rem.title}
                              </div>
                              {(linkedProject || linkedTask) && (
                                <div className="text-[11px] text-slate-500 truncate">
                                  {linkedProject
                                    ? `${linkedProject.code} · ${linkedProject.name}`
                                    : ''}
                                  {linkedProject && linkedTask ? ' · ' : ''}
                                  {linkedTask ? linkedTask.title : ''}
                                </div>
                              )}
                            </div>

                            {!isReadOnly && (
                              <div className="flex items-center gap-1 shrink-0">
                                {renderSwitch(rem.enabled, 'Toggle custom reminder', () =>
                                  onToggleReminder(rem)
                                )}
                                <button
                                  type="button"
                                  onClick={() => onEditReminder(rem)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  aria-label="Edit reminder"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteReminder(rem)}
                                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  aria-label="Delete reminder"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3">
          <span className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
            <Bell className="h-3.5 w-3.5 shrink-0" />
            <span>Auto-checked continuously in the background</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:hidden"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
