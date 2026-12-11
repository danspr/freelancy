import React from 'react';
import {
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  MapPin,
  Menu,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import { LocalUser, ProjectDetailSection, WorkspaceSection } from '../types';
import { SidebarProjectDetailContext } from './Sidebar';

interface MobileBottomNavProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  projectDetailContext?: SidebarProjectDetailContext | null;
  currentUser: LocalUser;
  onOpenMore: () => void;
  mobileMenuOpen: boolean;
  alertCount: number;
}

const MOBILE_NAV_OPTIONS: Array<{
  id: WorkspaceSection;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'daily_tasks', shortLabel: 'Daily', icon: CheckCircle2 },
  { id: 'calendar', shortLabel: 'Calendar', icon: Calendar },
  { id: 'tasks', shortLabel: 'Tasks', icon: ListTodo },
  { id: 'projects', shortLabel: 'Projects', icon: FolderKanban },
  { id: 'visits', shortLabel: 'Visits', icon: MapPin },
  { id: 'budgets', shortLabel: 'Budgets', icon: Wallet },
  { id: 'logs', shortLabel: 'Reports', icon: CheckSquare },
  { id: 'settings', shortLabel: 'Settings', icon: Settings },
  { id: 'users', shortLabel: 'Users', icon: Users },
];

const PROJECT_DETAIL_MOBILE_TABS: Array<{
  id: ProjectDetailSection;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', shortLabel: 'Dash', icon: LayoutDashboard },
  { id: 'task', shortLabel: 'Tasks', icon: ListTodo },
  { id: 'budget', shortLabel: 'Budget', icon: Wallet },
  { id: 'visit', shortLabel: 'Visits', icon: MapPin },
  { id: 'work_log', shortLabel: 'Logs', icon: Clock },
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onSelectSection,
  projectDetailContext = null,
  currentUser,
  onOpenMore,
  mobileMenuOpen,
  alertCount,
}) => {
  if (projectDetailContext) {
    return (
      <nav
        aria-label="Project Detail Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden no-print pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
          {PROJECT_DETAIL_MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              !mobileMenuOpen && projectDetailContext.activeDetailSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => projectDetailContext.onSelectDetailSection(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? 'text-blue-600'
                    : 'text-slate-500 active:bg-slate-100 hover:text-slate-900'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <span
                    className="absolute top-0 h-0.5 w-8 rounded-full bg-blue-600"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isActive ? 'text-blue-600' : 'text-slate-500'
                  }`}
                />
                <span className="truncate max-w-full leading-none">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  const allowedSet = new Set(currentUser.allowedSections);
  const authorizedTabs = MOBILE_NAV_OPTIONS.filter(
    (item) => currentUser.role === 'admin' || allowedSet.has(item.id)
  );
  const primaryTabs = authorizedTabs.slice(0, 4);
  const primaryIds = new Set(primaryTabs.map((t) => t.id));
  const isMoreActive = mobileMenuOpen || !primaryIds.has(activeSection);

  return (
    <nav
      aria-label="Quick Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden no-print pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
        {primaryTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = !mobileMenuOpen && activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isActive
                  ? 'text-blue-600'
                  : 'text-slate-500 active:bg-slate-100 hover:text-slate-900'
              }`}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <span
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-blue-600"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  isActive ? 'text-blue-600' : 'text-slate-500'
                }`}
              />
              <span className="truncate max-w-full leading-none">
                {tab.shortLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMore}
          className={`relative flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isMoreActive
              ? 'text-blue-600'
              : 'text-slate-500 active:bg-slate-100 hover:text-slate-900'
          }`}
          aria-label="Open full navigation and quick actions"
        >
          {isMoreActive && (
            <span
              className="absolute top-0 h-0.5 w-8 rounded-full bg-blue-600"
              aria-hidden="true"
            />
          )}
          <span className="relative inline-flex">
            <Menu
              className={`h-5 w-5 shrink-0 ${
                isMoreActive ? 'text-blue-600' : 'text-slate-500'
              }`}
            />
            {alertCount > 0 && (
              <span
                className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white"
                aria-hidden="true"
              />
            )}
          </span>
          <span className="leading-none">Menu</span>
        </button>
      </div>
    </nav>
  );
};
