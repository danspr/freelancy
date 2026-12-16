import React, { useLayoutEffect, useRef } from 'react';

interface FormattedNumberInputProps {
  value: number | '';
  onChange: (value: number | '') => void;
  onBlur?: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  prefix?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  className?: string;
  id?: string;
  'aria-label'?: string;
}

const NUMBER_FORMATTER = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function formatNumberInputValue(value: number | ''): string {
  if (value === '') return '';
  if (!Number.isFinite(value)) return '';
  return NUMBER_FORMATTER.format(Math.max(0, Math.round(value)));
}

function getCursorPosAfterDigitCount(formatted: string, digitCount: number): number {
  if (digitCount <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) {
      seen += 1;
      if (seen === digitCount) {
        return i + 1;
      }
    }
  }
  return formatted.length;
}

export const FormattedNumberInput: React.FC<FormattedNumberInputProps> = ({
  value,
  onChange,
  onBlur,
  onKeyDown,
  prefix = 'Rp',
  placeholder = '0',
  required = false,
  disabled = false,
  min,
  max,
  className = '',
  id,
  'aria-label': ariaLabel,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingDigitsBeforeCursorRef = useRef<number | null>(null);

  const formattedValue = formatNumberInputValue(value);

  useLayoutEffect(() => {
    const targetCount = pendingDigitsBeforeCursorRef.current;
    if (targetCount === null || !inputRef.current) return;
    pendingDigitsBeforeCursorRef.current = null;
    const nextCursor = getCursorPosAfterDigitCount(formattedValue, targetCount);
    inputRef.current.setSelectionRange(nextCursor, nextCursor);
  }, [formattedValue]);

  const applyDigitsString = (digitsOnly: string, digitsBeforeCursor: number) => {
    if (digitsOnly === '') {
      pendingDigitsBeforeCursorRef.current = 0;
      onChange('');
      return;
    }
    let parsed = parseInt(digitsOnly, 10);
    if (!Number.isFinite(parsed)) return;
    if (typeof max === 'number' && parsed > max) {
      parsed = max;
    }
    pendingDigitsBeforeCursorRef.current = digitsBeforeCursor;
    onChange(parsed);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cursor = e.target.selectionStart ?? raw.length;
    const digitsBefore = raw.slice(0, cursor).replace(/\D/g, '').length;
    const digitsOnly = raw.replace(/\D/g, '');
    applyDigitsString(digitsOnly, digitsBefore);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    const el = inputRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (start !== end) return;

    // Smoothly delete across thousand separator dots
    if (e.key === 'Backspace' && start > 0 && !/\d/.test(formattedValue[start - 1])) {
      e.preventDefault();
      const digitsBefore = formattedValue.slice(0, start).replace(/\D/g, '').length;
      if (digitsBefore <= 0) return;
      const allDigits = formattedValue.replace(/\D/g, '');
      const removeIdx = digitsBefore - 1;
      const nextDigits = allDigits.slice(0, removeIdx) + allDigits.slice(removeIdx + 1);
      applyDigitsString(nextDigits, removeIdx);
    } else if (
      e.key === 'Delete' &&
      start < formattedValue.length &&
      !/\d/.test(formattedValue[start])
    ) {
      e.preventDefault();
      const digitsBefore = formattedValue.slice(0, start).replace(/\D/g, '').length;
      const allDigits = formattedValue.replace(/\D/g, '');
      if (digitsBefore >= allDigits.length) return;
      const nextDigits =
        allDigits.slice(0, digitsBefore) + allDigits.slice(digitsBefore + 1);
      applyDigitsString(nextDigits, digitsBefore);
    }
  };

  const handleBlur = () => {
    if (typeof min === 'number' && value !== '' && value < min) {
      onChange(min);
    }
    onBlur?.();
  };

  return (
    <div className="relative">
      {prefix && (
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-slate-400 select-none">
          {prefix}
        </span>
      )}
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formattedValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        className={`w-full rounded-md border border-slate-200 bg-white py-2 pr-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500 ${
          prefix ? 'pl-9' : 'pl-3'
        } ${className}`}
      />
    </div>
  );
};
