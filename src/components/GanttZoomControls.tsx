import React from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import {
  GANTT_ZOOM_CONFIG,
  GANTT_ZOOM_ORDER,
  GanttZoomLevel,
} from '../utils/ganttZoom';

interface GanttZoomControlsProps {
  zoom: GanttZoomLevel;
  onChange: (nextZoom: GanttZoomLevel) => void;
}

export const GanttZoomControls: React.FC<GanttZoomControlsProps> = ({
  zoom,
  onChange,
}) => {
  const currentIndex = GANTT_ZOOM_ORDER.indexOf(zoom);
  const canZoomOut = currentIndex > 0;
  const canZoomIn = currentIndex < GANTT_ZOOM_ORDER.length - 1;

  const handleZoomOut = () => {
    if (canZoomOut) {
      onChange(GANTT_ZOOM_ORDER[currentIndex - 1]);
    }
  };

  const handleZoomIn = () => {
    if (canZoomIn) {
      onChange(GANTT_ZOOM_ORDER[currentIndex + 1]);
    }
  };

  return (
    <div
      className="inline-flex items-center rounded-md border border-slate-200 bg-white divide-x divide-slate-200 shrink-0"
      role="group"
      aria-label="Timeline zoom controls"
    >
      <button
        type="button"
        onClick={handleZoomOut}
        disabled={!canZoomOut}
        title="Zoom out timeline"
        aria-label="Zoom out timeline"
        className="inline-flex items-center gap-1 rounded-l-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
      >
        <ZoomOut className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Zoom Out</span>
      </button>

      <span
        className="px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums whitespace-nowrap select-none bg-slate-50/70"
        title={`Current timeline scale: ${GANTT_ZOOM_CONFIG[zoom].label}`}
      >
        {GANTT_ZOOM_CONFIG[zoom].label}
      </span>

      <button
        type="button"
        onClick={handleZoomIn}
        disabled={!canZoomIn}
        title={canZoomIn ? 'Zoom in timeline (max day-to-day)' : 'Maximum day-to-day zoom'}
        aria-label="Zoom in timeline"
        className="inline-flex items-center gap-1 rounded-r-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
      >
        <ZoomIn className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Zoom In</span>
      </button>
    </div>
  );
};
