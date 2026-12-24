import type { ConnectionState, TickDirection } from '../lib/liveCandle';
import type { StreamTransport } from '../hooks/useMarketData';
import type { MarketQuote, SymbolId, Timeframe } from '../lib/types';

interface Props {
  symbol: SymbolId;
  timeframe: Timeframe;
  quote: MarketQuote | null;
  precision: number;
  connectionState: ConnectionState;
  transport: StreamTransport;
  activeSessionName: string;
  lastTickAt: string | null;
  tickDirection: TickDirection;
  reconnectAttempt: number;
}

const STATUS_STYLE: Record<ConnectionState, { dot: string; text: string; bg: string }> = {
  LIVE: { dot: 'bg-[#10B981] animate-pulse', text: 'text-[#10B981]', bg: 'bg-[#10B981]/10 border-[#10B981]/35' },
  DELAYED: { dot: 'bg-[#D4A843]', text: 'text-[#F2CF7E]', bg: 'bg-[#D4A843]/10 border-[#D4A843]/35' },
  RECONNECTING: {
    dot: 'bg-[#F59E0B] animate-pulse',
    text: 'text-[#FBBF24]',
    bg: 'bg-[#F59E0B]/10 border-[#F59E0B]/35',
  },
  DISCONNECTED: { dot: 'bg-[#EF4444]', text: 'text-[#FCA5A5]', bg: 'bg-[#EF4444]/10 border-[#EF4444]/35' },
  'MARKET CLOSED': { dot: 'bg-[#64748B]', text: 'text-[#94A3B8]', bg: 'bg-[#1E2633]/60 border-[#334155]' },
};

function formatClock(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(11, 19) + 'Z';
}

export function LiveTickerBar({
  symbol,
  timeframe,
  quote,
  precision,
  connectionState,
  transport,
  activeSessionName,
  lastTickAt,
  tickDirection,
  reconnectAttempt,
}: Props) {
  const st = STATUS_STYLE[connectionState];
  const priceColor =
    tickDirection === 'up'
      ? 'text-[#10B981]'
      : tickDirection === 'down'
        ? 'text-[#EF4444]'
        : 'text-[#F5E6B8]';
  const isUp = (quote?.dailyChangePct ?? 0) >= 0;

  return (
    <div
      data-testid="live-ticker-bar"
      dir="ltr"
      className="sticky top-16 z-20 px-3 sm:px-6 h-10 bg-[#080B10]/95 backdrop-blur border-b border-[#161D29] flex items-center gap-4 overflow-x-auto no-scrollbar text-[11px] font-mono tabular-nums whitespace-nowrap"
    >
      {/* Explicit connection status */}
      <span
        data-testid="connection-status-badge"
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[10px] font-sans font-semibold shrink-0 ${st.bg} ${st.text}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
        <span>
          {connectionState}
          {connectionState === 'RECONNECTING' && reconnectAttempt > 0 ? ` (${reconnectAttempt})` : ''}
        </span>
      </span>

      <span className="text-[#F5E6B8] font-semibold shrink-0">
        {symbol} <span className="text-[#64748B] font-normal">/{timeframe}</span>
      </span>

      <span className={`font-semibold transition-colors duration-200 shrink-0 ${priceColor}`} data-testid="ticker-price">
        {quote ? quote.price.toFixed(precision) : '—'}
      </span>

      {quote && (
        <>
          <span className={`shrink-0 ${isUp ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
            {isUp ? '+' : ''}
            {quote.dailyChangePct.toFixed(2)}%
          </span>
          <span className="text-[#64748B] shrink-0">
            B <span className="text-[#CBD5E1]">{quote.bid.toFixed(precision)}</span>
          </span>
          <span className="text-[#64748B] shrink-0">
            A <span className="text-[#CBD5E1]">{quote.ask.toFixed(precision)}</span>
          </span>
          <span className="text-[#64748B] shrink-0">
            SPR <span className="text-[#D4A843]">{quote.spread.toFixed(precision)}</span>
          </span>
          <span className="hidden md:inline text-[#64748B] shrink-0">
            H <span className="text-[#CBD5E1]">{quote.dailyHigh.toFixed(precision)}</span>
          </span>
          <span className="hidden md:inline text-[#64748B] shrink-0">
            L <span className="text-[#CBD5E1]">{quote.dailyLow.toFixed(precision)}</span>
          </span>
        </>
      )}

      <span className="hidden lg:inline text-[#64748B] shrink-0">
        SESS <span className="text-[#94A3B8] font-sans">{activeSessionName}</span>
      </span>

      <div className="ml-auto flex items-center gap-3 text-[#64748B] shrink-0">
        <span className="hidden xl:inline truncate max-w-[180px] font-sans">
          {quote?.provenance.provider ?? '—'}
        </span>
        <span className="uppercase text-[10px] text-[#94A3B8]">
          {transport === 'ws' ? 'WS' : transport === 'sse' ? 'SSE' : '—'}
        </span>
        <span>{formatClock(lastTickAt ?? quote?.timestamp ?? null)}</span>
      </div>
    </div>
  );
}
