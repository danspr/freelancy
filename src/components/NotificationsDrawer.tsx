import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, Clock, X } from 'lucide-react';
import { AppAlert, NotificationSettings } from '../types';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: AppAlert[];
  dismissedIds: string[];
  onDismissAlert: (id: string) => void;
  onClearDismissed: () => void;
  settings: NotificationSettings;
  onUpdateSettings: (next: Partial<NotificationSettings>) => void;
  onNavigateAlert: (alert: AppAlert) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  alerts,
  dismissedIds,
  onDismissAlert,
  onClearDismissed,
  settings,
  onUpdateSettings,
  onNavigateAlert,
}) => {
  if (!open) return null;

  const activeAlerts = alerts.filter((a) => !dismissedIds.includes(a.id));

  const handleToggleBrowserAlerts = async () => {
    if (!settings.browserNotificationsEnabled && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      onUpdateSettings({ browserNotificationsEnabled: perm === 'granted' });
    } else {
      onUpdateSettings({
        browserNotificationsEnabled: !settings.browserNotificationsEnabled,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35" role="dialog" aria-modal="true" aria-label="Automated Alerts and Notification Rules">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Automated Alerts & Rules
            </h2>
            <p className="text-xs text-slate-500">
              Upcoming deadlines and project budget thresholds
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close notifications drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Threshold rules */}
          <section className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Notification Rules
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Deadline lead time (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settings.deadlineLeadDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      deadlineLeadDays: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Budget warning (%)</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={settings.budgetWarningPercent}
                  onChange={(e) =>
                    onUpdateSettings({
                      budgetWarningPercent: Math.min(
                        100,
                        Math.max(10, Number(e.target.value) || 80)
                      ),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            {settings.externalCalendarSyncEnabled && (
              <>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-700">
                    Auto-sync new items to Google Calendar
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        autoSyncGoogleCalendar: !settings.autoSyncGoogleCalendar,
                      })
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      settings.autoSyncGoogleCalendar
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {settings.autoSyncGoogleCalendar ? 'Enabled' : 'Manual'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-700">
                    Auto-sync new items to Outlook Calendar
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        autoSyncOutlookCalendar: !settings.autoSyncOutlookCalendar,
                      })
                    }
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                      settings.autoSyncOutlookCalendar
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {settings.autoSyncOutlookCalendar ? 'Enabled' : 'Manual'}
                  </button>
                </div>
              </>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-700">
                Desktop browser notifications
              </span>
              <button
                type="button"
                onClick={handleToggleBrowserAlerts}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  settings.browserNotificationsEnabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {settings.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
              </button>
            </div>
          </section>

          {/* Active alerts list */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Active Notifications ({activeAlerts.length})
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
                  No upcoming deadline warnings or budget threshold alerts right now.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {activeAlerts.map((alert) => {
                  const isCritical = alert.severity === 'critical';
                  const isBudget =
                    alert.kind === 'budget_exceeded' || alert.kind === 'budget_warning';
                  return (
                    <div key={alert.id} className="p-4 flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigateAlert(alert)}
                        className="flex items-start gap-3 text-left min-w-0 flex-1 group"
                      >
                        <div className="mt-0.5 shrink-0">
                          {isBudget || isCritical ? (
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
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            {isCritical ? 'Critical Alert' : 'Warning'}
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-slate-900 group-hover:text-blue-600 truncate">
                            {alert.title}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-600">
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
        </div>

        <div className="border-t border-slate-200 px-6 py-3 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5" />
            <span>Evaluated automatically against live tasks & budgets</span>
          </span>
        </div>
      </div>
    </div>
  );
};
