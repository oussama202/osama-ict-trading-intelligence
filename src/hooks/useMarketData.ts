import { useCallback, useEffect, useRef, useState } from 'react';
import { computeTechnicalSummary } from '../lib/indicators';
import {
  computeReconnectDelayMs,
  computeTickDirection,
  isMarketClosedForSymbol,
  mergeLiveTickIntoCandles,
  type ConnectionState,
  type DataProviderPreference,
  type TickDirection,
} from '../lib/liveCandle';
import { analyzeSmartMoneyConcepts } from '../lib/smc';
import { generateTradingSignal } from '../lib/signals';
import type {
  Candle,
  DataProvenance,
  EconomicEvent,
  MacroTicker,
  MarketQuote,
  MtfRow,
  SymbolId,
  Timeframe,
} from '../lib/types';

export interface ProviderStatus {
  twelveDataConfigured: boolean;
  finnhubConfigured: boolean;
  geminiConfigured: boolean;
  supportedSymbols: { id: SymbolId; displayName: string }[];
}

export type StreamTransport = 'ws' | 'sse' | 'polling' | 'none';

interface StreamTickPayload {
  symbol: SymbolId;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  volumeDelta?: number;
  marketClosed?: boolean;
  timestamp: string;
  unixTime: number;
  provenance: DataProvenance;
  seq?: number;
  duplicate?: boolean;
}

const MTF_ROLES: { timeframe: Timeframe; role: string }[] = [
  { timeframe: 'D1', role: 'Overall Trend' },
  { timeframe: 'H4', role: 'Market Structure' },
  { timeframe: 'H1', role: 'Liquidity & Order Blocks' },
  { timeframe: 'M15', role: 'Entry Confirmation' },
  { timeframe: 'M5', role: 'Precise Execution' },
];

function getApiBase(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  return configured ? configured.replace(/\/+$/, '') : '';
}

function getWsUrl(symbol: SymbolId, provider: DataProviderPreference): string {
  const configured = (import.meta.env.VITE_WS_BASE_URL as string | undefined)?.trim();
  const qs = `symbol=${encodeURIComponent(symbol)}&provider=${encodeURIComponent(provider)}`;
  if (configured) {
    return `${configured.replace(/\/+$/, '')}/ws/market?${qs}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/market?${qs}`;
}

export function useMarketData(
  symbol: SymbolId,
  timeframe: Timeframe,
  liveEnabled = true,
  preferredProvider: DataProviderPreference = 'auto',
) {
  const [quote, setQuote] = useState<MarketQuote | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [provenance, setProvenance] = useState<DataProvenance | null>(null);
  const [macroTickers, setMacroTickers] = useState<MacroTicker[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<EconomicEvent[]>([]);
  const [calendarSource, setCalendarSource] = useState('');
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [mtfRows, setMtfRows] = useState<MtfRow[]>([]);
  const [candlesByTf, setCandlesByTf] = useState<
    Partial<Record<Timeframe, { candles: Candle[]; provenance: DataProvenance }>>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Live tick stream & connection health state
  const [streamConnected, setStreamConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('RECONNECTING');
  const [transport, setTransport] = useState<StreamTransport>('none');
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [gapRecoveries, setGapRecoveries] = useState(0);
  const [tickDirection, setTickDirection] = useState<TickDirection>('flat');
  const [tickCount, setTickCount] = useState(0);
  const [lastTickAt, setLastTickAt] = useState<string | null>(null);
  const [chartResetKey, setChartResetKey] = useState(0);

  const prevPriceRef = useRef<number | null>(null);
  const lastTickTimeRef = useRef<number | null>(null);
  const lastTickPriceRef = useRef<number | null>(null);
  const timeframeRef = useRef<Timeframe>(timeframe);
  timeframeRef.current = timeframe;
  const recoveryInFlightRef = useRef(false);

  const apiBase = getApiBase();

  const deriveConnectionState = useCallback(
    (prov: DataProvenance | null, connected: boolean, isReconnecting = false, closedHint?: boolean): ConnectionState => {
      if (closedHint || isMarketClosedForSymbol(symbol)) return 'MARKET CLOSED';
      if (!liveEnabled) return prov?.status === 'live' ? 'DELAYED' : 'DISCONNECTED';
      if (isReconnecting) return 'RECONNECTING';
      if (!connected) return 'DISCONNECTED';
      if (prov?.status === 'live') return 'LIVE';
      if (prov?.status === 'delayed') return 'DELAYED';
      return 'DELAYED';
    },
    [symbol, liveEnabled],
  );

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError(null);
      try {
        const provQ = `&provider=${encodeURIComponent(preferredProvider)}`;
        const [qRes, cRes] = await Promise.all([
          fetch(`${apiBase}/api/market/quote?symbol=${encodeURIComponent(symbol)}${provQ}`),
          fetch(
            `${apiBase}/api/market/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}${provQ}`,
          ),
        ]);
        if (!qRes.ok || !cRes.ok) {
          throw new Error('Market data API returned an error status.');
        }
        const qData = (await qRes.json()) as MarketQuote;
        const cData = (await cRes.json()) as { candles: Candle[]; provenance: DataProvenance };
        prevPriceRef.current = qData.price;
        setQuote(qData);
        setCandles(cData.candles);
        setProvenance(cData.provenance);
        setCandlesByTf((prev) => ({ ...prev, [timeframe]: cData }));
        if (!silent) {
          setChartResetKey((k) => k + 1);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load market data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [apiBase, symbol, timeframe, preferredProvider],
  );

  const recoverHistory = useCallback(async () => {
    if (recoveryInFlightRef.current) return;
    recoveryInFlightRef.current = true;
    try {
      const provQ = `&provider=${encodeURIComponent(preferredProvider)}`;
      const cRes = await fetch(
        `${apiBase}/api/market/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframeRef.current)}${provQ}`,
      );
      if (cRes.ok) {
        const cData = (await cRes.json()) as { candles: Candle[]; provenance: DataProvenance };
        setCandles(cData.candles);
        setProvenance(cData.provenance);
        setGapRecoveries((n) => n + 1);
      }
    } catch {
      // Non-fatal gap recovery attempt
    } finally {
      recoveryInFlightRef.current = false;
    }
  }, [apiBase, symbol, preferredProvider]);

  // Fetch static/slow macro + calendar + providers once
  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        const [mRes, calRes, provRes] = await Promise.all([
          fetch(`${apiBase}/api/market/macro`),
          fetch(`${apiBase}/api/market/calendar`),
          fetch(`${apiBase}/api/market/providers`),
        ]);
        if (!active) return;
        if (mRes.ok) {
          const mData = (await mRes.json()) as { tickers: MacroTicker[] };
          setMacroTickers(mData.tickers);
        }
        if (calRes.ok) {
          const calData = (await calRes.json()) as { events: EconomicEvent[]; sourceLabel: string };
          setCalendarEvents(calData.events);
          setCalendarSource(calData.sourceLabel);
        }
        if (provRes.ok) {
          const pData = (await provRes.json()) as ProviderStatus;
          setProviders(pData);
        }
      } catch {
        // Non-blocking meta failure
      }
    }
    void loadMeta();
    return () => {
      active = false;
    };
  }, [apiBase]);

  // Load selected symbol/timeframe immediately and keep baseline candles synced every 60s
  useEffect(() => {
    prevPriceRef.current = null;
    lastTickTimeRef.current = null;
    lastTickPriceRef.current = null;
    setTickDirection('flat');
    setTickCount(0);
    void fetchAll(false);
    if (!liveEnabled) return;
    const id = window.setInterval(() => {
      void fetchAll(true);
    }, 60_000);
    return () => window.clearInterval(id);
  }, [fetchAll, liveEnabled]);

  // Shared tick ingestion with duplicate suppression, out-of-order rejection, and gap recovery
  const handleIncomingTick = useCallback(
    (tick: StreamTickPayload) => {
      if (tick.symbol !== symbol || !Number.isFinite(tick.price) || tick.price <= 0) return;

      setStreamConnected(true);
      setReconnectAttempt(0);
      setProvenance(tick.provenance);
      setConnectionState(deriveConnectionState(tick.provenance, true, false, tick.marketClosed));

      const dir = computeTickDirection(prevPriceRef.current, tick.price);
      prevPriceRef.current = tick.price;
      setTickDirection(dir);
      setTickCount((c) => c + 1);
      setLastTickAt(tick.timestamp);

      const dec = symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2;
      const round = (v: number) => Math.round(v * 10 ** dec) / 10 ** dec;

      setQuote((prev) => {
        if (!prev || prev.symbol !== symbol) return prev;
        const change = round(tick.price - prev.previousClose);
        const changePct =
          prev.previousClose > 0
            ? Math.round(((tick.price - prev.previousClose) / prev.previousClose) * 10000) / 100
            : 0;
        return {
          ...prev,
          price: tick.price,
          bid: tick.bid,
          ask: tick.ask,
          spread: tick.spread,
          dailyHigh: Math.max(prev.dailyHigh, tick.price),
          dailyLow: Math.min(prev.dailyLow, tick.price),
          dailyChange: change,
          dailyChangePct: changePct,
          timestamp: tick.timestamp,
          provenance: tick.provenance,
        };
      });

      setCandles((prevCandles) => {
        if (prevCandles.length === 0) return prevCandles;
        const merged = mergeLiveTickIntoCandles(prevCandles, tick.price, tick.unixTime, timeframeRef.current, {
          volumeDelta: tick.volumeDelta,
          lastTickTimeSec: lastTickTimeRef.current,
          lastTickPrice: lastTickPriceRef.current,
        });
        if (!merged || merged.rejectedOutOfOrder) return prevCandles;
        lastTickTimeRef.current = tick.unixTime;
        lastTickPriceRef.current = tick.price;
        if (merged.gapDetected) {
          void recoverHistory();
        }
        return merged.candles;
      });
    },
    [symbol, deriveConnectionState, recoverHistory],
  );

  // Real-time WebSocket stream with ping/pong heartbeat, exponential backoff, SSE fallback & resume reconnect
  useEffect(() => {
    if (!liveEnabled) {
      setStreamConnected(false);
      setTransport('none');
      setConnectionState(isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'DISCONNECTED');
      return;
    }

    let disposed = false;
    let ws: WebSocket | null = null;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;
    let pingTimer: number | null = null;
    let attempt = 0;
    let wsConsecutiveFailures = 0;
    let hasConnectedOnce = false;

    const clearTimers = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const closeStreams = () => {
      clearTimers();
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          // Ignore close errors
        }
        ws = null;
      }
      if (es) {
        es.close();
        es = null;
      }
    };

    const startSseFallback = () => {
      if (disposed || es) return;
      setTransport('sse');
      setConnectionState(isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'RECONNECTING');
      es = new EventSource(
        `${apiBase}/api/market/stream?symbol=${encodeURIComponent(symbol)}&provider=${encodeURIComponent(preferredProvider)}`,
      );
      es.addEventListener('open', () => {
        if (disposed) return;
        setStreamConnected(true);
        if (hasConnectedOnce) void recoverHistory();
        hasConnectedOnce = true;
      });
      es.addEventListener('tick', (ev: Event) => {
        if (disposed) return;
        try {
          const tick = JSON.parse((ev as MessageEvent).data) as StreamTickPayload;
          handleIncomingTick(tick);
        } catch {
          // Ignore malformed SSE frame
        }
      });
      es.addEventListener('error', () => {
        if (disposed) return;
        setStreamConnected(false);
        setConnectionState(isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'RECONNECTING');
      });
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      const delay = computeReconnectDelayMs(attempt);
      attempt += 1;
      setReconnectAttempt(attempt);
      setStreamConnected(false);
      setConnectionState(isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'RECONNECTING');
      if (wsConsecutiveFailures >= 2 && !es) {
        startSseFallback();
      }
      retryTimer = window.setTimeout(() => {
        if (!disposed) connectWs();
      }, delay);
    };

    const connectWs = () => {
      if (disposed) return;
      if (es) {
        es.close();
        es = null;
      }
      setConnectionState(isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'RECONNECTING');

      try {
        ws = new WebSocket(getWsUrl(symbol, preferredProvider));
      } catch {
        wsConsecutiveFailures += 1;
        startSseFallback();
        return;
      }

      ws.onopen = () => {
        if (disposed) return;
        wsConsecutiveFailures = 0;
        attempt = 0;
        setReconnectAttempt(0);
        setTransport('ws');
        setStreamConnected(true);
        if (hasConnectedOnce) {
          void recoverHistory();
        }
        hasConnectedOnce = true;
        // Periodic client heartbeat ping
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // Handled by onclose
            }
          }
        }, 12_000);
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(event.data)) as StreamTickPayload & {
            type?: string;
            marketClosed?: boolean;
          };
          if (msg.type === 'pong') return;
          if (msg.type === 'connected' || msg.type === 'subscribed') {
            if (msg.marketClosed) {
              setConnectionState('MARKET CLOSED');
            }
            return;
          }
          if (msg.type === 'status') {
            setStreamConnected(false);
            setConnectionState(msg.marketClosed || isMarketClosedForSymbol(symbol) ? 'MARKET CLOSED' : 'DISCONNECTED');
            return;
          }
          if (msg.type === 'tick') {
            handleIncomingTick(msg);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onerror = () => {
        if (disposed) return;
        wsConsecutiveFailures += 1;
      };

      ws.onclose = () => {
        if (disposed) return;
        clearTimers();
        ws = null;
        wsConsecutiveFailures += 1;
        scheduleReconnect();
      };
    };

    connectWs();

    const handleResume = () => {
      if (disposed || document.visibilityState === 'hidden') return;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        closeStreams();
        attempt = 0;
        connectWs();
      } else {
        void recoverHistory();
      }
    };

    const handleOffline = () => {
      if (disposed) return;
      setStreamConnected(false);
      setConnectionState('DISCONNECTED');
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    window.addEventListener('offline', handleOffline);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
      window.removeEventListener('offline', handleOffline);
      closeStreams();
      setStreamConnected(false);
    };
  }, [apiBase, symbol, preferredProvider, liveEnabled, handleIncomingTick, recoverHistory]);

  // Multi-timeframe matrix comparison
  useEffect(() => {
    let active = true;
    async function loadMtf() {
      try {
        const provQ = `&provider=${encodeURIComponent(preferredProvider)}`;
        const results = await Promise.all(
          MTF_ROLES.map(async ({ timeframe: tf, role }) => {
            const res = await fetch(
              `${apiBase}/api/market/candles?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(tf)}${provQ}`,
            );
            if (!res.ok) return null;
            const data = (await res.json()) as { candles: Candle[]; provenance: DataProvenance };
            const tech = computeTechnicalSummary(data.candles);
            const smc = analyzeSmartMoneyConcepts(data.candles, 3);
            const sig = generateTradingSignal(symbol, tf, data.candles, data.provenance);
            const emaAlign: MtfRow['emaAlignment'] =
              tech.latest.ema20 !== null && tech.latest.ema50 !== null
                ? tech.latest.close > tech.latest.ema20 && tech.latest.ema20 > tech.latest.ema50
                  ? 'Bullish'
                  : tech.latest.close < tech.latest.ema20 && tech.latest.ema20 < tech.latest.ema50
                    ? 'Bearish'
                    : 'Mixed'
                : 'Mixed';
            return {
              tf,
              data,
              row: {
                timeframe: tf,
                role,
                bias: tech.latest.trendBias,
                structure: smc.bias,
                rsi: tech.latest.rsi,
                emaAlignment: emaAlign,
                signal: sig.action,
                confidence: sig.confidence,
                lastClose: tech.latest.close,
                provenance: data.provenance,
              } as MtfRow,
            };
          }),
        );
        if (!active) return;
        const valid = results.filter((r): r is NonNullable<typeof r> => r !== null);
        setMtfRows(valid.map((v) => v.row));
        setCandlesByTf((prev) => {
          const next = { ...prev };
          for (const v of valid) {
            next[v.tf] = v.data;
          }
          return next;
        });
      } catch {
        // Non-blocking MTF error
      }
    }
    void loadMtf();
    return () => {
      active = false;
    };
  }, [apiBase, symbol, preferredProvider]);

  return {
    quote,
    candles,
    provenance,
    macroTickers,
    calendarEvents,
    calendarSource,
    providers,
    mtfRows,
    candlesByTf,
    loading,
    refreshing,
    error,
    streamConnected,
    connectionState,
    transport,
    reconnectAttempt,
    gapRecoveries,
    tickDirection,
    tickCount,
    lastTickAt,
    chartResetKey,
    refresh: () => fetchAll(true),
    recoverHistory,
  };
}
