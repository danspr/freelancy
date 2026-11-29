import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Filter, X } from 'lucide-react';
import { PriorityLevel, Project, ProjectStatus, Task, TaskStatus, WorkTrack } from '../types';
import { taskStatusLabel, trackLabel } from '../utils/format';
import { ProjectGanttTimeline } from './ProjectGanttTimeline';

interface ProjectsGanttModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  tasks: Task[];
  onEditTask: (task: Task) => void;
  onOpenNewTask: (projectId?: string) => void;
}

const STATUS_ORDER: Record<ProjectStatus, number> = {
  active: 0,
  on_hold: 1,
  completed: 2,
  archived: 3,
};

export const ProjectsGanttModal: React.FC<ProjectsGanttModalProps> = ({
  isOpen,
  onClose,
  projects,
  tasks,
  onEditTask,
  onOpenNewTask,
}) => {
  const [scopeFilter, setScopeFilter] = useState<string>('all'); // 'all', ProjectStatus, or 'project:<id>'
  const [trackFilter, setTrackFilter] = useState<'all' | WorkTrack>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | TaskStatus>('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | PriorityLevel>('all');

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const orderedProjects = useMemo(() => {
    return [...projects].sort((a, b) => {
      const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      if (statusDiff !== 0) return statusDiff;
      return a.startDate.localeCompare(b.startDate);
    });
  }, [projects]);

  const visibleProjects = useMemo(() => {
    return orderedProjects.filter((p) => {
      if (trackFilter !== 'all' && p.track !== trackFilter) return false;
      if (scopeFilter === 'all') return true;
      if (scopeFilter.startsWith('project:')) {
        return p.id === scopeFilter.slice('project:'.length);
      }
      return p.status === scopeFilter;
    });
  }, [orderedProjects, trackFilter, scopeFilter]);

  const hasTaskFilters = taskStatusFilter !== 'all' || taskPriorityFilter !== 'all';
  const hasAnyFilter = scopeFilter !== 'all' || trackFilter !== 'all' || hasTaskFilters;

  const resetFilters = () => {
    setScopeFilter('all');
    setTrackFilter('all');
    setTaskStatusFilter('all');
    setTaskPriorityFilter('all');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="All Projects Gantt Chart"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 border border-blue-100">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 truncate">
                All Projects Gantt Chart
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Visual task sequence timelines across {visibleProjects.length} of {projects.length} projects. Click any task bar to edit.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            aria-label="Close Gantt chart"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span className="sr-only sm:not-sr-only">Scope:</span>
            </span>

            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              aria-label="Filter projects in Gantt chart"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none max-w-[220px]"
            >
              <option value="all">All Projects ({projects.length})</option>
              <option value="active">Active Only</option>
              <option value="on_hold">On Hold Only</option>
              <option value="completed">Completed Only</option>
              <option value="archived">Archived Only</option>
              <optgroup label="Specific Project">
                {orderedProjects.map((p) => (
                  <option key={p.id} value={`project:${p.id}`}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </optgroup>
            </select>

            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(['all', 'fulltime', 'freelance'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTrackFilter(t)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    trackFilter === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'all' ? 'All Tracks' : trackLabel(t)}
                </button>
              ))}
            </div>

            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value as 'all' | TaskStatus)}
              aria-label="Filter tasks by status"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Task Statuses</option>
              <option value="todo">{taskStatusLabel('todo')}</option>
              <option value="in_progress">{taskStatusLabel('in_progress')}</option>
              <option value="done">{taskStatusLabel('done')}</option>
            </select>

            <select
              value={taskPriorityFilter}
              onChange={(e) => setTaskPriorityFilter(e.target.value as 'all' | PriorityLevel)}
              aria-label="Filter tasks by priority"
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
            >
              <X className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Scrollable Gantt List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {visibleProjects.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-900">
                No projects match the current filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Reset filters or create a project to view its Gantt timeline.
              </p>
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          ) : (
            visibleProjects.map((project) => {
              const projectItems = tasks.filter((t) => {
                if (t.projectId !== project.id) return false;
                if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
                if (taskPriorityFilter !== 'all' && t.priority !== taskPriorityFilter) return false;
                return true;
              });
              return (
                <ProjectGanttTimeline
                  key={project.id}
                  project={project}
                  tasks={projectItems}
                  onEditTask={onEditTask}
                  onOpenNewTask={onOpenNewTask}
                  showProjectHeader
                  isFiltered={hasTaskFilters}
                />
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
