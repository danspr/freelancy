import React from 'react';
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MapPin,
  Plus,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  LocalUser,
  Project,
  ProjectDetailSection,
  WorkspaceSection,
} from '../types';
import { projectStatusLabel } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

export interface SidebarProjectDetailContext {
  project: Project;
  categoryLabel: string;
  activeDetailSection: ProjectDetailSection;
  counts: {
    tasks: number;
    expenses: number;
    visits: number;
    workLogs: number;
  };
  onSelectDetailSection: (section: ProjectDetailSection) => void;
  onBackToProjects: () => void;
}

interface SidebarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  projectDetailContext?: SidebarProjectDetailContext | null;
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
  onNewDailyEntry: () => void;
  onNewTask: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'daily_tasks', label: 'Daily Task', icon: CheckCircle2 },
  { id: 'projects', label: 'Projects & Tasks', icon: FolderKanban },
  { id: 'tasks', label: 'All Tasks', icon: ListTodo },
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
  projectDetailContext = null,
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
  onNewDailyEntry,
  onNewTask,
}) => {
  const isReadOnly = currentUser.role === 'viewer';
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

  const projectDetailItems: Array<{
    id: ProjectDetailSection;
    label: string;
    count?: number;
    icon: React.FC<{ className?: string }>;
  }> = projectDetailContext
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        {
          id: 'task',
          label: 'Task',
          count: projectDetailContext.counts.tasks,
          icon: ListTodo,
        },
        {
          id: 'budget',
          label: 'Budget',
          count: projectDetailContext.counts.expenses,
          icon: Wallet,
        },
        {
          id: 'visit',
          label: 'Visit',
          count: projectDetailContext.counts.visits,
          icon: MapPin,
        },
        {
          id: 'work_log',
          label: 'Work Log',
          count: projectDetailContext.counts.workLogs,
          icon: Clock,
        },
      ]
    : [];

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
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh w-[248px] flex-col overflow-hidden border-r border-slate-200 bg-white transition-transform duration-150 lg:static lg:h-full lg:shrink-0 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => {
              const home = visibleNavItems[0]?.id ?? 'dashboard';
              if (projectDetailContext) {
                projectDetailContext.onBackToProjects();
              }
              handleNav(home);
            }}
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            <img
              src="/src/assets/images/freelancy_app_icon_1796069454425.jpg"
              alt="Freelancy"
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-md shrink-0 object-cover"
            />
            <span>Freelancy</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav
          className="min-h-0 flex-1 space-y-1 px-3 py-4 overflow-y-auto overscroll-contain"
          aria-label={
            projectDetailContext ? 'Project Detail Navigation' : 'Workspace Navigation'
          }
        >
          {projectDetailContext ? (
            <>
              <button
                type="button"
                onClick={() => {
                  projectDetailContext.onBackToProjects();
                  onCloseMobile();
                }}
                className="mb-3 flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span>Back to Projects</span>
              </button>

              <div className="mb-3 border-b border-slate-200 px-2 pb-3">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: projectDetailContext.project.accentColor }}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-semibold text-slate-700 truncate">
                    {projectDetailContext.project.code}
                  </span>
                </div>
                <div className="mt-1 font-display text-sm font-bold text-slate-900 break-words leading-snug">
                  {projectDetailContext.project.name}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                  {projectDetailContext.categoryLabel} ·{' '}
                  {projectStatusLabel(projectDetailContext.project.status)}
                </div>
              </div>

              {projectDetailItems.map((item) => {
                const Icon = item.icon;
                const isActive =
                  projectDetailContext.activeDetailSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      projectDetailContext.onSelectDetailSection(item.id);
                      onCloseMobile();
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.count === 'number' && (
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          isActive ? 'text-blue-600' : 'text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </>
          ) : (
            visibleNavItems.map((item) => {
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
            })
          )}
        </nav>

        <div className="shrink-0 border-t border-slate-200 bg-white p-4 space-y-3">
          <div className="space-y-2">
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onNewTask();
                  }}
                  className="flex lg:hidden w-full min-h-[42px] items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>New Task</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCloseMobile();
                    onNewDailyEntry();
                  }}
                  className="flex lg:hidden w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <CheckSquare className="h-4 w-4 shrink-0 text-slate-500" />
                  <span>Daily Entry</span>
                </button>
              </>
            )}

            <PWAInstallButton variant="sidebar" />

            <button
              type="button"
              onClick={() => {
                onOpenAlerts();
                onCloseMobile();
              }}
              className="flex w-full min-h-[42px] items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
          </div>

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

          <div className="border-t border-slate-200 pt-3 space-y-2.5 px-1">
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
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
