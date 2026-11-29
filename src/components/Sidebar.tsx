import React from 'react';
import {
  Bell,
  Calendar,
  CheckSquare,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { LocalUser, WorkspaceSection } from '../types';

interface SidebarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  currentUser: LocalUser;
  onLogout: () => void;
  alertCount: number;
  onOpenAlerts: () => void;
  externalCalendarSyncEnabled: boolean;
  googleConnected: boolean;
  outlookConnected: boolean;
  outlookEmail?: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects & Tasks', icon: FolderKanban },
  { id: 'calendar', label: 'Calendar Timeline', icon: Calendar },
  { id: 'visits', label: 'Customer Visits', icon: MapPin },
  { id: 'budgets', label: 'Budgets & Expenses', icon: Wallet },
  { id: 'logs', label: 'Work Log & Reports', icon: CheckSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'users', label: 'Access & Users', icon: Users },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  currentUser,
  onLogout,
  alertCount,
  onOpenAlerts,
  externalCalendarSyncEnabled,
  googleConnected,
  outlookConnected,
  outlookEmail,
  mobileOpen,
  onCloseMobile,
}) => {
  const allowedSet = new Set(currentUser.allowedSections);
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.id === 'users') {
      return currentUser.role === 'admin' || allowedSet.has('users');
    }
    return currentUser.role === 'admin' || allowedSet.has(item.id);
  });

  const handleNav = (id: WorkspaceSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => {
              const home = visibleNavItems[0]?.id ?? 'dashboard';
              handleNav(home);
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Freelancy
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5 overflow-y-auto" aria-label="Workspace Navigation">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <button
            type="button"
            onClick={() => {
              onOpenAlerts();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-slate-500" />
              <span>Active Alerts</span>
            </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                alertCount > 0 ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              {alertCount}
            </span>
          </button>

          {externalCalendarSyncEnabled && (
            <div className="px-1 space-y-2 text-xs text-slate-500">
              <div>
                <div className="font-medium text-slate-700">Google Calendar</div>
                <div className="mt-0.5 truncate">
                  {googleConnected ? 'Connected · Sync ready' : 'Not connected'}
                </div>
              </div>
              <div>
                <div className="font-medium text-slate-700">Outlook Calendar</div>
                <div className="mt-0.5 truncate">
                  {outlookConnected
                    ? outlookEmail || 'Connected · Sync ready'
                    : 'Not connected'}
                </div>
              </div>
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {currentUser.displayName}
              </div>
              <div className="text-[11px] text-slate-500 capitalize truncate">
                @{currentUser.username} · {currentUser.role}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
