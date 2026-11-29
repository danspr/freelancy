import React from 'react';

interface MicrosoftSignInButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}

export const MicrosoftSignInButton: React.FC<MicrosoftSignInButtonProps> = ({
  onClick,
  disabled = false,
  label = 'Sign in with Outlook',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-[38px] items-center gap-2.5 rounded-[4px] border border-[#747775] bg-white px-3 text-[13px] font-medium text-[#1f1f1f] hover:bg-slate-50 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 21 21"
        className="h-[16px] w-[16px] shrink-0"
        aria-hidden="true"
      >
        <rect x="1" y="1" width="9" height="9" fill="#f25022" />
        <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
        <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
        <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
      </svg>
      <span>{label}</span>
    </button>
  );
};
