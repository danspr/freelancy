import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Filter,
  Info,
  Loader2,
  X,
} from 'lucide-react';

export type NotificationTone = 'success' | 'info' | 'error';

export interface AppToast {
  id: string;
  tone: NotificationTone;
  title: string;
  detail?: string;
  dedupeKey?: string;
  durationMs: number;
  createdAt: number;
}

export interface NotifyOptions {
  dedupeKey?: string;
  durationMs?: number;
  isFilter?: boolean;
}

interface NotificationContextValue {
  notifySuccess: (title: string, detail?: string, options?: NotifyOptions) => void;
  notifyInfo: (title: string, detail?: string, options?: NotifyOptions) => void;
  notifyError: (title: string, detail?: string, options?: NotifyOptions) => void;
  notifyFilterChange: (title: string, detail?: string) => void;
  pulseProgress: (durationMs?: number) => void;
  setBackgroundBusy: (key: string, busy: boolean) => void;
  setDefaultDurationMs: (ms: number) => void;
  dismissToast: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const NOOP_CONTEXT: NotificationContextValue = {
  notifySuccess: () => {},
  notifyInfo: () => {},
  notifyError: () => {},
  notifyFilterChange: () => {},
  pulseProgress: () => {},
  setBackgroundBusy: () => {},
  setDefaultDurationMs: () => {},
  dismissToast: () => {},
};

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext) ?? NOOP_CONTEXT;
}

let toastSeq = 0;

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<AppToast[]>([]);
  const [pulseCount, setPulseCount] = useState(0);
  const [busyKeys, setBusyKeys] = useState<Record<string, boolean>>({});
  const timersRef = useRef<Map<string, number>>(new Map());
  const pulseTimersRef = useRef<Set<number>>(new Set());
  const defaultDurationMsRef = useRef<number>(1500);

  const setDefaultDurationMs = useCallback((ms: number) => {
    if (!Number.isFinite(ms)) return;
    defaultDurationMsRef.current = Math.max(500, Math.min(10000, Math.round(ms)));
  }, []);

  const clearToastTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearToastTimer(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    },
    [clearToastTimer]
  );

  const enqueueToast = useCallback(
    (
      tone: NotificationTone,
      title: string,
      detail?: string,
      options?: NotifyOptions
    ) => {
      const baseMs = defaultDurationMsRef.current;
      const durationMs =
        options?.durationMs ??
        (tone === 'error'
          ? Math.max(baseMs + 700, Math.round(baseMs * 1.4))
          : tone === 'info'
            ? Math.max(500, Math.round(baseMs * 0.85))
            : baseMs);
      const dedupeKey = options?.dedupeKey;
      const now = Date.now();

      setToasts((prev) => {
        if (dedupeKey) {
          const match = prev.find((t) => t.dedupeKey === dedupeKey);
          if (match) {
            clearToastTimer(match.id);
            const timer = window.setTimeout(() => {
              dismissToast(match.id);
            }, durationMs);
            timersRef.current.set(match.id, timer);
            return prev.map((t) =>
              t.id === match.id
                ? {
                    ...t,
                    tone,
                    title,
                    detail,
                    durationMs,
                    createdAt: now,
                  }
                : t
            );
          }
        }

        const id = `toast_${now}_${++toastSeq}`;
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);

        const next: AppToast[] = [
          ...prev,
          {
            id,
            tone,
            title,
            detail,
            dedupeKey,
            durationMs,
            createdAt: now,
          },
        ];

        // Keep max 4 visible toasts; evict oldest beyond limit
        if (next.length > 4) {
          const evicted = next.slice(0, next.length - 4);
          for (const old of evicted) {
            clearToastTimer(old.id);
          }
          return next.slice(-4);
        }
        return next;
      });
    },
    [clearToastTimer, dismissToast]
  );

  const pulseProgress = useCallback((durationMs = 160) => {
    setPulseCount((c) => c + 1);
    const timer = window.setTimeout(() => {
      pulseTimersRef.current.delete(timer);
      setPulseCount((c) => Math.max(0, c - 1));
    }, durationMs);
    pulseTimersRef.current.add(timer);
  }, []);

  const setBackgroundBusy = useCallback((key: string, busy: boolean) => {
    setBusyKeys((prev) => {
      const currentlyBusy = Boolean(prev[key]);
      if (currentlyBusy === busy) return prev;
      if (!busy) {
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: true };
    });
  }, []);

  const notifySuccess = useCallback(
    (title: string, detail?: string, options?: NotifyOptions) => {
      enqueueToast('success', title, detail, options);
    },
    [enqueueToast]
  );

  const notifyInfo = useCallback(
    (title: string, detail?: string, options?: NotifyOptions) => {
      enqueueToast('info', title, detail, options);
    },
    [enqueueToast]
  );

  const notifyError = useCallback(
    (title: string, detail?: string, options?: NotifyOptions) => {
      enqueueToast('error', title, detail, options);
    },
    [enqueueToast]
  );

  const notifyFilterChange = useCallback(
    (title: string, detail?: string) => {
      pulseProgress(160);
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        return;
      }
      enqueueToast('info', title, detail, {
        dedupeKey: 'filter-change',
        durationMs: Math.max(500, Math.round(defaultDurationMsRef.current * 0.85)),
        isFilter: true,
      });
    },
    [enqueueToast, pulseProgress]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const pulseTimers = pulseTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
      for (const timer of pulseTimers.values()) {
        window.clearTimeout(timer);
      }
      pulseTimers.clear();
    };
  }, []);

  const isProgressActive = pulseCount > 0 || Object.keys(busyKeys).length > 0;

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifySuccess,
      notifyInfo,
      notifyError,
      notifyFilterChange,
      pulseProgress,
      setBackgroundBusy,
      setDefaultDurationMs,
      dismissToast,
    }),
    [
      notifySuccess,
      notifyInfo,
      notifyError,
      notifyFilterChange,
      pulseProgress,
      setBackgroundBusy,
      setDefaultDurationMs,
      dismissToast,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {/* Global Slim Top Progress Indicator */}
      {isProgressActive && (
        <div
          className="no-print pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px] overflow-hidden bg-blue-100/80"
          role="progressbar"
          aria-label="Updating view or saving changes"
        >
          <div className="app-progress-bar h-full w-2/5 rounded-full bg-blue-600" />
        </div>
      )}

      {children}

      {/* Global Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          className="no-print pointer-events-none fixed z-[70] bottom-[72px] left-3 right-3 top-auto sm:top-auto sm:left-auto sm:bottom-5 sm:right-5 sm:w-full sm:max-w-sm flex flex-col gap-2"
          aria-live="polite"
          aria-atomic="false"
        >
          {toasts.map((toast, idx) => {
            const isFilterToast = toast.dedupeKey === 'filter-change';
            const isLatestToast = idx === toasts.length - 1;
            const borderColor =
              toast.tone === 'success'
                ? 'border-emerald-200 bg-white/95 backdrop-blur-xs sm:bg-white'
                : toast.tone === 'error'
                  ? 'border-red-200 bg-white/95 backdrop-blur-xs sm:bg-white'
                  : 'border-blue-200 bg-white/95 backdrop-blur-xs sm:bg-white';
            const barColor =
              toast.tone === 'success'
                ? 'bg-emerald-500'
                : toast.tone === 'error'
                  ? 'bg-red-500'
                  : 'bg-blue-500';

            return (
              <div
                key={toast.id}
                role={toast.tone === 'error' ? 'alert' : 'status'}
                onClick={() => dismissToast(toast.id)}
                className={`app-toast-enter pointer-events-auto relative overflow-hidden rounded-lg border ${borderColor} shadow-md sm:shadow-lg ring-1 ring-slate-900/5 cursor-pointer sm:cursor-default ${
                  isLatestToast ? '' : 'hidden sm:block'
                }`}
              >
                <div className="flex items-center sm:items-start gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5">
                  <div className="sm:mt-0.5 shrink-0">
                    {toast.tone === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : toast.tone === 'error' ? (
                      <AlertCircle className="h-4 w-4 text-red-600" />
                    ) : isFilterToast ? (
                      isProgressActive ? (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                      ) : (
                        <Filter className="h-4 w-4 text-blue-600" />
                      )
                    ) : (
                      <Info className="h-4 w-4 text-blue-600" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 leading-snug truncate sm:whitespace-normal">
                      {toast.title}
                    </div>
                    {toast.detail && (
                      <div
                        className={`mt-0.5 text-[11px] text-slate-600 leading-snug break-words line-clamp-2 ${
                          toast.tone === 'error' ? 'block' : 'hidden sm:block'
                        }`}
                      >
                        {toast.detail}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      dismissToast(toast.id);
                    }}
                    className="shrink-0 rounded p-1 sm:p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div
                  key={`${toast.id}_${toast.createdAt}`}
                  className={`app-toast-countdown h-[2px] ${barColor}`}
                  style={{ animationDuration: `${toast.durationMs}ms` }}
                />
              </div>
            );
          })}
        </div>
      )}
    </NotificationContext.Provider>
  );
};
