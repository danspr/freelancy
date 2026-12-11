import React, { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, X } from 'lucide-react';
import { CalendarMutationRequest } from '../types';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

interface ConfirmCalendarModalProps {
  request: CalendarMutationRequest | null;
  onClose: () => void;
}

export const ConfirmCalendarModal: React.FC<ConfirmCalendarModalProps> = ({
  request,
  onClose,
}) => {
  const [submitting, setSubmitting] = useState(false);

  useBodyScrollLock(Boolean(request));

  useEffect(() => {
    if (!request) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [request, submitting, onClose]);

  if (!request) return null;

  const isDelete = request.type === 'delete';

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await request.onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/45 p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-confirm-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="flex h-full w-full max-w-none flex-col justify-between bg-white p-5 sm:h-auto sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200 sm:p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                  isDelete
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : 'border-amber-200 bg-amber-50 text-amber-700'
                }`}
              >
                {isDelete ? (
                  <AlertTriangle className="h-5 w-5" />
                ) : (
                  <Calendar className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2
                  id="calendar-confirm-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  {isDelete
                    ? `Delete ${request.provider === 'outlook' ? 'Outlook' : 'Google'} Calendar Event?`
                    : `Update ${request.provider === 'outlook' ? 'Outlook' : 'Google'} Calendar Event?`}
                </h2>
                <p className="text-xs text-slate-500">
                  Confirmation required before modifying your{' '}
                  {request.provider === 'outlook' ? 'Outlook' : 'Google'} calendar
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              aria-label="Close dialog"
            >
              <X className="h-5 w-5 sm:h-4 sm:w-4" />
            </button>
          </div>

          <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <div className="font-medium text-slate-900 break-words">{request.taskTitle}</div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              {request.description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              isDelete
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {submitting
              ? 'Applying...'
              : isDelete
                ? 'Confirm Delete Event'
                : 'Confirm Update Event'}
          </button>
        </div>
      </div>
    </div>
  );
};
