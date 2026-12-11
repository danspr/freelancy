import React from 'react';
import { ArrowLeft, Bell, CheckSquare, Menu, Plus } from 'lucide-react';
import { LocalUser } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  breadcrumb: string;
  mobileBreadcrumb?: string;
  onBack?: () => void;
  backLabel?: string;
  alertCount: number;
  onOpenAlerts: () => void;
  currentUser: LocalUser;
  onNewDailyEntry: () => void;
  onNewTask: () => void;
  onOpenMobileNav: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  breadcrumb,
  mobileBreadcrumb,
  onBack,
  backLabel = 'Back',
  alertCount,
  onOpenAlerts,
  currentUser,
  onNewDailyEntry,
  onNewTask,
  onOpenMobileNav,
}) => {
  const isReadOnly = currentUser.role === 'viewer';

  return (
    <header className="shrink-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3 border-b border-slate-200 bg-white px-3 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {!onBack && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            aria-label={`Back to ${backLabel}`}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="hidden min-[420px]:inline">Back</span>
          </button>
        )}

        <div className="truncate text-sm font-medium text-slate-600 min-w-0">
          <span className="hidden sm:inline text-slate-400">Workspace</span>
          <span className="hidden sm:inline mx-2 text-slate-300">/</span>
          {mobileBreadcrumb ? (
            <>
              <span className="font-display font-semibold text-slate-900 sm:hidden">
                {mobileBreadcrumb}
              </span>
              <span className="hidden sm:inline font-display font-semibold text-slate-900">
                {breadcrumb}
              </span>
            </>
          ) : (
            <span className="font-display font-semibold text-slate-900">{breadcrumb}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {!isReadOnly && (
          <>
            <button
              type="button"
              onClick={onNewDailyEntry}
              className="hidden lg:inline-flex h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <CheckSquare className="h-4 w-4 text-slate-500" />
              <span>Daily Entry</span>
            </button>

            <button
              type="button"
              onClick={onNewTask}
              className="hidden lg:inline-flex h-[38px] items-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </button>
          </>
        )}

        <div className={onBack ? 'hidden lg:inline-flex' : 'inline-flex'}>
          <PWAInstallButton variant="header" />
        </div>

        <button
          type="button"
          onClick={onOpenAlerts}
          className="relative inline-flex h-10 sm:h-[38px] min-w-[40px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-label={`View notifications (${alertCount} active)`}
          title="Notifications"
        >
          <Bell className="h-4 w-4 text-slate-600" />
          <span className="hidden sm:inline">Alerts</span>
          {alertCount > 0 && (
            <span className="font-mono tabular-nums font-semibold text-amber-700">
              ({alertCount})
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
