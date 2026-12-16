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
  mobileMenuOpen: boolean;
}

const MOBILE_PRIMARY_TABS: Array<{
  id: WorkspaceSection;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'daily_tasks', shortLabel: 'Daily', icon: CheckCircle2 },
  { id: 'tasks', shortLabel: 'Tasks', icon: ListTodo },
  { id: 'calendar', shortLabel: 'Calendar', icon: Calendar },
  { id: 'projects', shortLabel: 'Projects', icon: FolderKanban },
  { id: 'logs', shortLabel: 'Work Log', icon: CheckSquare },
];

const MOBILE_FALLBACK_TABS: Array<{
  id: WorkspaceSection;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'visits', shortLabel: 'Visits', icon: MapPin },
  { id: 'budgets', shortLabel: 'Budgets', icon: Wallet },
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

const GRID_COLS_CLASS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
};

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onSelectSection,
  projectDetailContext = null,
  currentUser,
  mobileMenuOpen,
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
  const authorizedPrimary = MOBILE_PRIMARY_TABS.filter(
    (item) => currentUser.role === 'admin' || allowedSet.has(item.id)
  );
  const visibleTabs =
    authorizedPrimary.length > 0
      ? authorizedPrimary
      : MOBILE_FALLBACK_TABS.filter(
          (item) => currentUser.role === 'admin' || allowedSet.has(item.id)
        ).slice(0, 5);

  if (visibleTabs.length === 0) {
    return null;
  }

  const gridCols = GRID_COLS_CLASS[visibleTabs.length] ?? 'grid-cols-5';

  return (
    <nav
      aria-label="Quick Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur-sm lg:hidden no-print pb-[env(safe-area-inset-bottom)]"
    >
      <div className={`mx-auto grid h-16 max-w-lg ${gridCols} items-stretch px-1`}>
        {visibleTabs.map((tab) => {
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
      </div>
    </nav>
  );
};
