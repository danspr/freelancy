import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Filter, X } from 'lucide-react';
import { PriorityLevel, Project, ProjectCategory, Task, TaskStatus } from '../types';
import { taskStatusLabel, trackLabel } from '../utils/format';
import { GanttZoomLevel } from '../utils/ganttZoom';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { GanttZoomControls } from './GanttZoomControls';
import { ProjectGanttTimeline } from './ProjectGanttTimeline';

interface ProjectsGanttModalProps {
  project: Project | null;
  projectCategories?: ProjectCategory[];
  onClose: () => void;
  tasks: Task[];
  onEditTask: (task: Task) => void;
  onOpenNewTask: (projectId?: string) => void;
}

export const ProjectsGanttModal: React.FC<ProjectsGanttModalProps> = ({
  project,
  projectCategories,
  onClose,
  tasks,
  onEditTask,
  onOpenNewTask,
}) => {
  const [taskStatusFilter, setTaskStatusFilter] = useState<'all' | TaskStatus>('all');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<'all' | PriorityLevel>('all');
  const [zoom, setZoom] = useState<GanttZoomLevel>('week');

  const isOpen = Boolean(project);
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!project) return;
    setTaskStatusFilter('all');
    setTaskPriorityFilter('all');
  }, [project?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const projectTasks = useMemo(() => {
    if (!project) return [];
    return tasks.filter((t) => {
      if (t.projectId !== project.id) return false;
      if (taskStatusFilter !== 'all' && t.status !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'all' && t.priority !== taskPriorityFilter) return false;
      return true;
    });
  }, [project, tasks, taskStatusFilter, taskPriorityFilter]);

  if (!project) return null;

  const hasTaskFilters = taskStatusFilter !== 'all' || taskPriorityFilter !== 'all';

  const resetFilters = () => {
    setTaskStatusFilter('all');
    setTaskPriorityFilter('all');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`${project.name} Gantt Chart`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-none flex-col overflow-hidden bg-slate-50 sm:h-auto sm:max-h-[90dvh] sm:max-w-6xl sm:rounded-xl sm:border sm:border-slate-200 sm:shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-600 border border-blue-100">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 truncate">
                {project.code} · {project.name} Gantt Chart
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {trackLabel(project.track, projectCategories)} · {project.clientOrDept}. Click any task bar to edit.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Gantt chart"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span className="sr-only sm:not-sr-only">Task Filter:</span>
            </span>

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

          <div className="flex flex-wrap items-center gap-2">
            <GanttZoomControls zoom={zoom} onChange={setZoom} />

            {hasTaskFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
              >
                <X className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Project Gantt */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-3 sm:p-5">
          <ProjectGanttTimeline
            project={project}
            projectCategories={projectCategories}
            tasks={projectTasks}
            onEditTask={onEditTask}
            onOpenNewTask={onOpenNewTask}
            showProjectHeader
            isFiltered={hasTaskFilters}
            zoom={zoom}
          />
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-slate-200 bg-white px-4 py-3 sm:hidden">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
