export function OsamaLogo({
  compact = false,
  subtitle = 'ICT Trading Intelligence',
}: {
  compact?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#D4A843]/12 border border-[#D4A843]/40 shadow-[0_0_16px_rgba(212,168,67,0.14)]">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M16 3L27 9.5V22.5L16 29L5 22.5V9.5L16 3Z"
            stroke="#D4A843"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <rect x="11" y="13" width="3" height="9" rx="1" fill="#F2CF7E" />
          <line x1="12.5" y1="10" x2="12.5" y2="24" stroke="#F2CF7E" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="18" y="10" width="3" height="10" rx="1" fill="#10B981" />
          <line x1="19.5" y1="8" x2="19.5" y2="23" stroke="#10B981" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </span>
      <div className="leading-none text-start">
        <div className="text-[15px] font-bold tracking-[0.14em] text-[#F5E6B8] whitespace-nowrap">
          OSAMA
        </div>
        {!compact && (
          <div className="text-[9.5px] font-medium tracking-[0.06em] text-[#94A3B8] mt-1 whitespace-nowrap">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
