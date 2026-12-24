import { OsamaLogo } from './OsamaLogo';

export function LoadingScreen({ label = 'Initializing ICT Engines...' }: { label?: string }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#06070A] text-[#E6EDF3]"
      role="status"
      aria-live="polite"
    >
      <div className="relative flex flex-col items-center gap-5">
        <div className="scale-125">
          <OsamaLogo />
        </div>
        <div className="w-48 h-1 rounded-full bg-[#131720] overflow-hidden border border-[#1E2633]">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#D4A843] to-transparent animate-[pulse_1.1s_ease-in-out_infinite]" />
        </div>
        <p className="text-xs font-mono text-[#64748B] tracking-wide">{label}</p>
      </div>
    </div>
  );
}
