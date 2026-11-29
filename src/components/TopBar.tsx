import React from 'react';
import { Bell, CheckSquare, LogOut, Menu, Plus } from 'lucide-react';
import { LocalUser } from '../types';

interface TopBarProps {
  breadcrumb: string;
  alertCount: number;
  onOpenAlerts: () => void;
  currentUser: LocalUser;
  onLogout: () => void;
  onOpenSettings?: () => void;
  onNewDailyEntry: () => void;
  onNewTask: () => void;
  onOpenMobileNav: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  breadcrumb,
  alertCount,
  onOpenAlerts,
  currentUser,
  onLogout,
  onOpenSettings,
  onNewDailyEntry,
  onNewTask,
  onOpenMobileNav,
}) => {
  const isReadOnly = currentUser.role === 'viewer';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="truncate text-sm font-medium text-slate-600">
          <span className="text-slate-400">Workspace</span>
          <span className="mx-2 text-slate-300">/</span>
          <span className="font-display font-semibold text-slate-900">{breadcrumb}</span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenAlerts}
          className="relative inline-flex h-[38px] items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          aria-label={`View notifications (${alertCount} active)`}
        >
          <Bell className="h-4 w-4 text-slate-500" />
          <span className="hidden sm:inline">Alerts</span>
          {alertCount > 0 && (
            <span className="font-mono tabular-nums font-semibold text-amber-700">
              ({alertCount})
            </span>
          )}
        </button>

        {!isReadOnly && (
          <>
            <button
              type="button"
              onClick={onNewDailyEntry}
              className="inline-flex h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <CheckSquare className="h-4 w-4 text-slate-500" />
              <span>Daily Entry</span>
            </button>

            <button
              type="button"
              onClick={onNewTask}
              className="inline-flex h-[38px] items-center gap-1.5 rounded-md bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </button>
          </>
        )}

        <div className="hidden md:flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 h-[38px] text-xs text-slate-700">
          {onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="max-w-[140px] truncate font-medium text-slate-800 hover:text-blue-600"
              title="Open account & integration settings"
            >
              {currentUser.displayName}
            </button>
          ) : (
            <span className="max-w-[140px] truncate font-medium text-slate-800">
              {currentUser.displayName}
            </span>
          )}
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-medium whitespace-nowrap shrink-0"
            title="Sign out of workspace"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
};
