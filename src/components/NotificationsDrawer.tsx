import React from 'react';
import { AlertTriangle, Bell, CheckCircle2, Clock, X } from 'lucide-react';
import { AppAlert } from '../types';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: AppAlert[];
  dismissedIds: string[];
  onDismissAlert: (id: string) => void;
  onClearDismissed: () => void;
  onNavigateAlert: (alert: AppAlert) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  alerts,
  dismissedIds,
  onDismissAlert,
  onClearDismissed,
  onNavigateAlert,
}) => {
  useBodyScrollLock(open);

  if (!open) return null;

  const activeAlerts = alerts.filter((a) => !dismissedIds.includes(a.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:justify-end bg-slate-900/35 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications and Active Alerts"
    >
      <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:max-w-md sm:border-l sm:border-slate-200">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 truncate">
              Notifications
            </h2>
            <p className="text-xs text-slate-500 truncate">
              Upcoming deadlines, visits, and budget alerts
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

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-4">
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

        <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3">
          <span className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
            <Bell className="h-3.5 w-3.5 shrink-0" />
            <span>Evaluated automatically against live tasks & budgets</span>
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
