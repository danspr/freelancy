import React, { useState } from 'react';
import { AlertTriangle, Calendar, X } from 'lucide-react';
import { CalendarMutationRequest } from '../types';

interface ConfirmCalendarModalProps {
  request: CalendarMutationRequest | null;
  onClose: () => void;
}

export const ConfirmCalendarModal: React.FC<ConfirmCalendarModalProps> = ({
  request,
  onClose,
}) => {
  const [submitting, setSubmitting] = useState(false);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-confirm-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg border ${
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
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700">
          <div className="font-medium text-slate-900">{request.taskTitle}</div>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            {request.description}
          </p>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className={`rounded-md px-4 py-2 text-xs font-semibold text-white transition-colors ${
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
