import { useState } from 'react';
import { Bell, CheckCheck, Send, Trash2 } from 'lucide-react';
import type { PlatformAlert } from '../lib/notifications';

interface Props {
  alerts: PlatformAlert[];
  onMarkAllRead: () => void;
  onClear: () => void;
  onDispatchTelegram?: (alert: PlatformAlert) => Promise<void>;
}

export function NotificationCenter({ alerts, onMarkAllRead, onClear, onDispatchTelegram }: Props) {
  const [open, setOpen] = useState(false);
  const [tgStatus, setTgStatus] = useState<string | null>(null);
  const unreadCount = alerts.filter((a) => !a.read).length;

  const handleTg = async (alert: PlatformAlert) => {
    if (!onDispatchTelegram) return;
    setTgStatus('Sending...');
    try {
      await onDispatchTelegram(alert);
      setTgStatus('Dispatched');
    } catch (e) {
      setTgStatus(e instanceof Error ? e.message : 'Telegram unavailable');
    }
    window.setTimeout(() => setTgStatus(null), 3000);
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="ICT Alerts"
        data-testid="alerts-bell-btn"
        className="relative inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#0D1017] hover:bg-[#161B26] border border-[#232936] text-[#CBD5E1] transition-colors"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D4A843] text-[#06070A] text-[10px] font-bold flex items-center justify-center font-mono">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            className="absolute end-0 mt-2 w-80 sm:w-96 max-h-[70vh] flex flex-col rounded-xl bg-[#0D1017] border border-[#232936] shadow-2xl z-50 overflow-hidden"
            data-testid="alerts-popover"
          >
            <div className="px-4 py-3 border-b border-[#1A202C] flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#F5E6B8]">OSAMA ICT Alerts ({alerts.length})</div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-[#E6EDF3]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Read
                  </button>
                )}
                {alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={onClear}
                    className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#EF4444]"
                    aria-label="Clear alerts"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {tgStatus && (
              <div className="px-4 py-1.5 bg-[#D4A843]/10 text-[11px] text-[#F2CF7E] border-b border-[#1A202C]">
                {tgStatus}
              </div>
            )}

            <div className="overflow-y-auto divide-y divide-[#1A202C]">
              {alerts.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#64748B]">
                  No ICT sweeps, MSS, or setup alerts detected yet.
                </div>
              ) : (
                alerts.slice(0, 20).map((a) => (
                  <div
                    key={a.id}
                    className={`px-4 py-3 space-y-1 text-xs ${a.read ? 'opacity-70' : 'bg-[#131720]/60'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-semibold ${
                          a.severity === 'bull'
                            ? 'text-[#10B981]'
                            : a.severity === 'bear'
                              ? 'text-[#EF4444]'
                              : a.severity === 'gold'
                                ? 'text-[#D4A843]'
                                : 'text-[#CBD5E1]'
                        }`}
                      >
                        {a.title}
                      </span>
                      {onDispatchTelegram && (
                        <button
                          type="button"
                          onClick={() => void handleTg(a)}
                          title="Send to Telegram"
                          className="p-1 text-[#64748B] hover:text-[#D4A843]"
                        >
                          <Send className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-relaxed" dir="ltr">
                      {a.message}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
