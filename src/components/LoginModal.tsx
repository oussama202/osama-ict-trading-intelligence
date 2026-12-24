import { LogIn, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OsamaLogo } from './OsamaLogo';

export function LoginModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signInWithGoogle, authError } = useAuth();
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0D1017] border border-[#232936] p-6 shadow-2xl space-y-6">
        <div className="flex items-start justify-between">
          <OsamaLogo />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-1.5 text-[#64748B] hover:text-[#E6EDF3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-[#F5E6B8]">Institutional Terminal Access</h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Sign in with Google to synchronize your ICT trading journal, saved AI scenario briefs, and broker risk defaults securely across devices.
          </p>
        </div>

        {authError && (
          <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
            {authError}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={async () => {
              await signInWithGoogle();
              onClose();
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#D4A843] text-[#06070A] text-xs font-semibold hover:bg-[#E1B95A] transition-colors"
          >
            <LogIn className="h-4 w-4" />
            <span>Continue with Google</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-4 rounded-lg bg-[#131720] hover:bg-[#1B212E] border border-[#232936] text-xs font-medium text-[#CBD5E1] transition-colors"
          >
            Continue in Local Guest Mode
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#64748B] pt-2 border-t border-[#1A202C]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
          <span>Signal-only workspace. No live broker order execution is enabled.</span>
        </div>
      </div>
    </div>
  );
}
