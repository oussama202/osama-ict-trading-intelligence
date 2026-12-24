import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { buildSimulatedReferenceCandles } from './src/lib/marketFallback.ts';
import { REFERENCE_ECONOMIC_EVENTS } from './src/lib/economicCalendar.ts';
import { isMarketClosedForSymbol, type DataProviderPreference } from './src/lib/liveCandle.ts';
import type {
  Candle,
  DataProvenance,
  EconomicEvent,
  MacroTicker,
  MarketQuote,
  SymbolId,
  Timeframe,
} from './src/lib/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const SYMBOL_MAP: Record<
  SymbolId,
  { yahoo: string; twelveData: string; displayName: string; defaultSpread: number }
> = {
  XAUUSD: { yahoo: 'GC=F', twelveData: 'XAU/USD', displayName: 'Gold Spot / USD', defaultSpread: 0.28 },
  EURUSD: { yahoo: 'EURUSD=X', twelveData: 'EUR/USD', displayName: 'Euro / US Dollar', defaultSpread: 0.00012 },
  GBPUSD: { yahoo: 'GBPUSD=X', twelveData: 'GBP/USD', displayName: 'British Pound / USD', defaultSpread: 0.00018 },
  NAS100: { yahoo: 'NQ=F', twelveData: 'NDX', displayName: 'Nasdaq 100 Futures', defaultSpread: 1.5 },
  BTCUSD: { yahoo: 'BTC-USD', twelveData: 'BTC/USD', displayName: 'Bitcoin / USD', defaultSpread: 12.0 },
};

const YAHOO_TF_MAP: Record<Timeframe, { interval: string; range: string; resample4h?: boolean }> = {
  M1: { interval: '1m', range: '1d' },
  M5: { interval: '5m', range: '5d' },
  M15: { interval: '15m', range: '5d' },
  M30: { interval: '30m', range: '1mo' },
  H1: { interval: '60m', range: '1mo' },
  H4: { interval: '60m', range: '3mo', resample4h: true },
  D1: { interval: '1d', range: '1y' },
  W1: { interval: '1wk', range: '5y' },
};

const TWELVE_TF_MAP: Record<Timeframe, string> = {
  M1: '1min',
  M5: '5min',
  M15: '15min',
  M30: '30min',
  H1: '1h',
  H4: '4h',
  D1: '1day',
  W1: '1week',
};

const symbolSchema = z.enum(['XAUUSD', 'EURUSD', 'GBPUSD', 'NAS100', 'BTCUSD']);
const tfSchema = z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']);
const providerPrefSchema = z.enum(['auto', 'goldapi', 'twelvedata', 'yahoo']);

// Lightweight in-memory TTL cache to avoid upstream throttling
const cache = new Map<string, { expiresAt: number; payload: unknown }>();
function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry || Date.now() > entry.expiresAt) return null;
  return entry.payload as T;
}
function setCached(key: string, payload: unknown, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, payload });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function resampleTo4h(hourly: Candle[]): Candle[] {
  const buckets = new Map<number, Candle>();
  const fourHours = 14400;
  for (const c of hourly) {
    const key = Math.floor(c.time / fourHours) * fourHours;
    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, { ...c, time: key });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500, headers?: Record<string, string>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AurumDesk/1.0)',
        ...headers,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooCandles(
  yahooSymbol: string,
  timeframe: Timeframe,
): Promise<{ candles: Candle[]; meta: Record<string, unknown> } | null> {
  const spec = YAHOO_TF_MAP[timeframe];
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol,
  )}?interval=${spec.interval}&range=${spec.range}&includePrePost=false`;
  try {
    const json = (await fetchJsonWithTimeout(url)) as {
      chart?: {
        result?: Array<{
          meta?: Record<string, unknown>;
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };
    const result = json.chart?.result?.[0];
    const ts = result?.timestamp;
    const q = result?.indicators?.quote?.[0];
    if (!ts || !q || !q.open || !q.high || !q.low || !q.close) return null;

    const candles: Candle[] = [];
    for (let i = 0; i < ts.length; i++) {
      const o = q.open[i];
      const h = q.high[i];
      const l = q.low[i];
      const c = q.close[i];
      if (o == null || h == null || l == null || c == null) continue;
      candles.push({
        time: ts[i],
        open: Math.round(o * 100000) / 100000,
        high: Math.round(h * 100000) / 100000,
        low: Math.round(l * 100000) / 100000,
        close: Math.round(c * 100000) / 100000,
        volume: Math.max(0, Number(q.volume?.[i] ?? 0)),
      });
    }
    if (candles.length < 10) return null;
    const finalCandles = spec.resample4h ? resampleTo4h(candles) : candles;
    return { candles: finalCandles.slice(-300), meta: result?.meta ?? {} };
  } catch {
    return null;
  }
}

async function fetchTwelveDataCandles(symbol: SymbolId, timeframe: Timeframe): Promise<Candle[] | null> {
  const key = process.env.TWELVE_DATA_API_KEY?.trim();
  if (!key) return null;
  const sym = SYMBOL_MAP[symbol].twelveData;
  const interval = TWELVE_TF_MAP[timeframe];
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(
    sym,
  )}&interval=${interval}&outputsize=240&apikey=${encodeURIComponent(key)}`;
  try {
    const json = (await fetchJsonWithTimeout(url, 7000)) as {
      status?: string;
      values?: Array<{
        datetime: string;
        open: string;
        high: string;
        low: string;
        close: string;
        volume?: string;
      }>;
    };
    if (json.status === 'error' || !Array.isArray(json.values) || json.values.length < 10) return null;
    const parsed: Candle[] = json.values
      .map((v) => ({
        time: Math.floor(new Date(v.datetime.replace(' ', 'T') + (v.datetime.includes('Z') ? '' : 'Z')).getTime() / 1000),
        open: Number(v.open),
        high: Number(v.high),
        low: Number(v.low),
        close: Number(v.close),
        volume: Number(v.volume ?? 0),
      }))
      .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close))
      .sort((a, b) => a.time - b.time);
    return parsed.length >= 10 ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchCandlesWithProvenance(
  symbol: SymbolId,
  timeframe: Timeframe,
  preferredProvider: DataProviderPreference = 'auto',
): Promise<{ candles: Candle[]; provenance: DataProvenance }> {
  const cacheKey = `candles:${symbol}:${timeframe}:${preferredProvider}`;
  const cached = getCached<{ candles: Candle[]; provenance: DataProvenance }>(cacheKey);
  if (cached) return cached;

  const nowIso = new Date().toISOString();

  // 1. Optional Twelve Data real-time API (skipped only if user explicitly selects yahoo)
  if (preferredProvider === 'auto' || preferredProvider === 'twelvedata') {
    const tdCandles = await fetchTwelveDataCandles(symbol, timeframe);
    if (tdCandles) {
      const res = {
        candles: tdCandles,
        provenance: {
          status: 'live' as const,
          provider: 'Twelve Data',
          symbol,
          delayNote: 'Live API candle feed',
          fetchedAt: nowIso,
        },
      };
      setCached(cacheKey, res, 15_000);
      return res;
    }
  }

  // 2. Public Yahoo Finance exchange feed (delayed COMEX GC=F for XAUUSD)
  const yahooSym = SYMBOL_MAP[symbol].yahoo;
  const yf = await fetchYahooCandles(yahooSym, timeframe);
  if (yf && yf.candles.length >= 10) {
    const res = {
      candles: yf.candles,
      provenance: {
        status: 'delayed' as const,
        provider: symbol === 'XAUUSD' ? 'Yahoo Finance (COMEX GC=F Proxy)' : `Yahoo Finance (${yahooSym})`,
        symbol,
        delayNote: 'Exchange feed (~10–15 min delayed)',
        fetchedAt: nowIso,
      },
    };
    setCached(cacheKey, res, 25_000);
    return res;
  }

  // 3. Explicit deterministic simulated fallback (never disguised as live!)
  const simCandles = buildSimulatedReferenceCandles(symbol, timeframe, 240);
  const res = {
    candles: simCandles,
    provenance: {
      status: 'simulated' as const,
      provider: 'Offline Reference Dataset',
      symbol,
      delayNote: 'Simulated reference structure — external live market feeds unreachable',
      fetchedAt: nowIso,
    },
  };
  setCached(cacheKey, res, 30_000);
  return res;
}

async function fetchQuote(
  symbol: SymbolId,
  preferredProvider: DataProviderPreference = 'auto',
): Promise<MarketQuote> {
  const cacheKey = `quote:${symbol}:${preferredProvider}`;
  const cached = getCached<MarketQuote>(cacheKey);
  if (cached) return cached;

  const metaInfo = SYMBOL_MAP[symbol];
  const nowIso = new Date().toISOString();

  // Optional spot gold API check for live XAUUSD spot price
  if (symbol === 'XAUUSD' && (preferredProvider === 'auto' || preferredProvider === 'goldapi')) {
    try {
      const spot = (await fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', 4500)) as {
        price?: number;
        updatedAt?: string;
      };
      if (typeof spot.price === 'number' && Number.isFinite(spot.price) && spot.price > 500) {
        const dayData = await fetchCandlesWithProvenance('XAUUSD', 'D1');
        const lastDay = dayData.candles[dayData.candles.length - 1];
        const prevDay = dayData.candles[dayData.candles.length - 2] ?? lastDay;
        const price = Math.round(spot.price * 100) / 100;
        const spread = metaInfo.defaultSpread;
        const prevClose = prevDay ? prevDay.close : price;
        const dailyChange = Math.round((price - prevClose) * 100) / 100;
        const dailyChangePct = prevClose > 0 ? Math.round(((price - prevClose) / prevClose) * 10000) / 100 : 0;
        const q: MarketQuote = {
          symbol,
          displayName: metaInfo.displayName,
          price,
          bid: Math.round((price - spread / 2) * 100) / 100,
          ask: Math.round((price + spread / 2) * 100) / 100,
          spread,
          dailyHigh: Math.round(Math.max(price, lastDay?.high ?? price) * 100) / 100,
          dailyLow: Math.round(Math.min(price, lastDay?.low ?? price) * 100) / 100,
          previousClose: Math.round(prevClose * 100) / 100,
          dailyChange,
          dailyChangePct,
          volume: lastDay?.volume ?? null,
          timestamp: spot.updatedAt ?? nowIso,
          provenance: {
            status: 'live',
            provider: 'Gold-API Spot XAU',
            symbol,
            delayNote: 'Live spot XAU/USD quote',
            fetchedAt: nowIso,
          },
        };
        setCached(cacheKey, q, 12_000);
        return q;
      }
    } catch {
      // Proceed to candle feed fallback
    }
  }

  const [daily, intraday] = await Promise.all([
    fetchCandlesWithProvenance(symbol, 'D1', preferredProvider),
    fetchCandlesWithProvenance(symbol, 'H1', preferredProvider),
  ]);
  const last = daily.candles[daily.candles.length - 1];
  const lastIntra = intraday.candles[intraday.candles.length - 1];
  const prev = daily.candles[daily.candles.length - 2] ?? last;
  const price = lastIntra ? lastIntra.close : last.close;
  const spread = metaInfo.defaultSpread;
  const dec = symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2;
  const round = (v: number) => Math.round(v * 10 ** dec) / 10 ** dec;
  const change = round(price - prev.close);
  const changePct = prev.close > 0 ? Math.round(((price - prev.close) / prev.close) * 10000) / 100 : 0;

  const quote: MarketQuote = {
    symbol,
    displayName: metaInfo.displayName,
    price: round(price),
    bid: round(price - spread / 2),
    ask: round(price + spread / 2),
    spread,
    dailyHigh: round(Math.max(last.high, price)),
    dailyLow: round(Math.min(last.low, price)),
    previousClose: round(prev.close),
    dailyChange: change,
    dailyChangePct: changePct,
    volume: last.volume > 0 ? last.volume : null,
    timestamp: new Date((lastIntra?.time ?? last.time) * 1000).toISOString(),
    provenance: intraday.provenance,
  };
  setCached(cacheKey, quote, 15_000);
  return quote;
}

async function fetchMacroTicker(yahooSym: string, label: string): Promise<MacroTicker> {
  const nowIso = new Date().toISOString();
  const yf = await fetchYahooCandles(yahooSym, 'D1');
  if (yf && yf.candles.length >= 2) {
    const last = yf.candles[yf.candles.length - 1];
    const prev = yf.candles[yf.candles.length - 2];
    const changePct = prev.close > 0 ? Math.round(((last.close - prev.close) / prev.close) * 10000) / 100 : 0;
    return {
      symbol: yahooSym,
      label,
      price: Math.round(last.close * 1000) / 1000,
      changePct,
      provenance: {
        status: 'delayed',
        provider: `Yahoo Finance (${yahooSym})`,
        symbol: yahooSym,
        delayNote: 'Exchange feed (~10–15 min delayed)',
        fetchedAt: nowIso,
      },
    };
  }
  return {
    symbol: yahooSym,
    label,
    price: null,
    changePct: null,
    provenance: {
      status: 'unavailable',
      provider: `Yahoo Finance (${yahooSym})`,
      symbol: yahooSym,
      delayNote: 'Upstream feed unreachable from container',
      fetchedAt: nowIso,
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Basic security headers (omit X-Frame-Options to preserve iframe embedding)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/market/providers', (_req, res) => {
    res.json({
      twelveDataConfigured: Boolean(process.env.TWELVE_DATA_API_KEY?.trim()),
      finnhubConfigured: Boolean(process.env.FINNHUB_API_KEY?.trim()),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY',
      ),
      supportedSymbols: Object.entries(SYMBOL_MAP).map(([id, v]) => ({
        id,
        displayName: v.displayName,
      })),
    });
  });

  app.get('/api/market/quote', async (req, res) => {
    const parsed = symbolSchema.safeParse((req.query.symbol ?? 'XAUUSD').toString().toUpperCase());
    const provParsed = providerPrefSchema.safeParse((req.query.provider ?? 'auto').toString().toLowerCase());
    if (!parsed.success) {
      res.status(400).json({ error: 'Unsupported symbol requested.' });
      return;
    }
    const preferredProvider: DataProviderPreference = provParsed.success ? provParsed.data : 'auto';
    try {
      const quote = await fetchQuote(parsed.data, preferredProvider);
      res.json(quote);
    } catch {
      res.status(502).json({ error: 'Failed to retrieve market quote.' });
    }
  });

  app.get('/api/market/candles', async (req, res) => {
    const sym = symbolSchema.safeParse((req.query.symbol ?? 'XAUUSD').toString().toUpperCase());
    const tf = tfSchema.safeParse((req.query.timeframe ?? 'H1').toString().toUpperCase());
    const provParsed = providerPrefSchema.safeParse((req.query.provider ?? 'auto').toString().toLowerCase());
    if (!sym.success || !tf.success) {
      res.status(400).json({ error: 'Invalid symbol or timeframe parameter.' });
      return;
    }
    const preferredProvider: DataProviderPreference = provParsed.success ? provParsed.data : 'auto';
    try {
      const data = await fetchCandlesWithProvenance(sym.data, tf.data, preferredProvider);
      res.json(data);
    } catch {
      res.status(502).json({ error: 'Failed to retrieve OHLCV candles.' });
    }
  });

  app.get('/api/market/macro', async (_req, res) => {
    const cached = getCached<MacroTicker[]>('macro:tickers');
    if (cached) {
      res.json({ tickers: cached });
      return;
    }
    try {
      const tickers = await Promise.all([
        fetchMacroTicker('DX-Y.NYB', 'US Dollar Index (DXY)'),
        fetchMacroTicker('^TNX', 'US 10Y Treasury Yield (%)'),
        fetchMacroTicker('SI=F', 'Silver Futures (XAG Proxy)'),
        fetchMacroTicker('^VIX', 'Volatility Index (VIX)'),
      ]);
      setCached('macro:tickers', tickers, 60_000);
      res.json({ tickers });
    } catch {
      res.status(502).json({ error: 'Failed to fetch macro indicators.' });
    }
  });

  // Real-time modular tick fetcher backed strictly by real upstream APIs
  async function fetchFastQuoteTick(
    symbol: SymbolId,
    preferredProvider: DataProviderPreference = 'auto',
  ) {
    const metaInfo = SYMBOL_MAP[symbol];
    const dec = symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2;
    const round = (v: number) => Math.round(v * 10 ** dec) / 10 ** dec;
    const spread = metaInfo.defaultSpread;
    const nowIso = new Date().toISOString();
    const marketClosed = isMarketClosedForSymbol(symbol);

    // 1. Optional Twelve Data real-time price endpoint
    const tdKey = process.env.TWELVE_DATA_API_KEY?.trim();
    if (tdKey && (preferredProvider === 'auto' || preferredProvider === 'twelvedata')) {
      try {
        const td = (await fetchJsonWithTimeout(
          `https://api.twelvedata.com/price?symbol=${encodeURIComponent(metaInfo.twelveData)}&apikey=${encodeURIComponent(tdKey)}`,
          4000,
        )) as { price?: string };
        const p = Number(td.price);
        if (Number.isFinite(p) && p > 0) {
          const price = round(p);
          return {
            symbol,
            price,
            bid: round(price - spread / 2),
            ask: round(price + spread / 2),
            spread,
            volumeDelta: 0,
            marketClosed,
            timestamp: nowIso,
            unixTime: Math.floor(Date.now() / 1000),
            provenance: {
              status: 'live' as const,
              provider: 'Twelve Data',
              symbol,
              delayNote: marketClosed ? 'Market closed (weekend)' : 'Live API tick stream',
              fetchedAt: nowIso,
            },
          };
        }
      } catch {
        // Fall through
      }
    }

    // 2. Live spot gold quote from gold-api.com for XAUUSD
    if (symbol === 'XAUUSD' && (preferredProvider === 'auto' || preferredProvider === 'goldapi')) {
      try {
        const spot = (await fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', 4000)) as {
          price?: number;
          updatedAt?: string;
        };
        if (typeof spot.price === 'number' && Number.isFinite(spot.price) && spot.price > 500) {
          const price = round(spot.price);
          const ts = spot.updatedAt ? Date.parse(spot.updatedAt) : Date.now();
          return {
            symbol,
            price,
            bid: round(price - spread / 2),
            ask: round(price + spread / 2),
            spread,
            volumeDelta: 0,
            marketClosed,
            timestamp: spot.updatedAt ?? nowIso,
            unixTime: Number.isFinite(ts) ? Math.floor(ts / 1000) : Math.floor(Date.now() / 1000),
            provenance: {
              status: 'live' as const,
              provider: 'Gold-API Spot XAU',
              symbol,
              delayNote: marketClosed ? 'Market closed (weekend)' : 'Live spot XAU/USD tick stream',
              fetchedAt: nowIso,
            },
          };
        }
      } catch {
        // Fall through
      }
    }

    // 3. Yahoo Finance fast chart meta regularMarketPrice (explicitly marked delayed)
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        metaInfo.yahoo,
      )}?interval=1m&range=1d`;
      const json = (await fetchJsonWithTimeout(url, 4500)) as {
        chart?: {
          result?: Array<{
            meta?: { regularMarketPrice?: number; regularMarketTime?: number };
          }>;
        };
      };
      const meta = json.chart?.result?.[0]?.meta;
      if (meta && typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)) {
        const price = round(meta.regularMarketPrice);
        const unixTime =
          typeof meta.regularMarketTime === 'number' && Number.isFinite(meta.regularMarketTime)
            ? meta.regularMarketTime
            : Math.floor(Date.now() / 1000);
        return {
          symbol,
          price,
          bid: round(price - spread / 2),
          ask: round(price + spread / 2),
          spread,
          volumeDelta: 0,
          marketClosed,
          timestamp: new Date(unixTime * 1000).toISOString(),
          unixTime,
          provenance: {
            status: 'delayed' as const,
            provider: symbol === 'XAUUSD' ? 'Yahoo Finance (COMEX GC=F Proxy)' : `Yahoo Finance (${metaInfo.yahoo})`,
            symbol,
            delayNote: marketClosed ? 'Market closed (weekend)' : 'Exchange feed (~10–15 min delayed)',
            fetchedAt: nowIso,
          },
        };
      }
    } catch {
      // No upstream reachable
    }

    return null;
  }

  app.get('/api/market/stream', async (req, res) => {
    const parsed = symbolSchema.safeParse((req.query.symbol ?? 'XAUUSD').toString().toUpperCase());
    const provParsed = providerPrefSchema.safeParse((req.query.provider ?? 'auto').toString().toLowerCase());
    if (!parsed.success) {
      res.status(400).json({ error: 'Unsupported symbol requested.' });
      return;
    }
    const symbol = parsed.data;
    const preferredProvider: DataProviderPreference = provParsed.success ? provParsed.data : 'auto';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    let inFlight = false;

    const sendEvent = (event: string, data: unknown) => {
      if (closed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const pollOnce = async () => {
      if (closed || inFlight) return;
      inFlight = true;
      try {
        const tick = await fetchFastQuoteTick(symbol, preferredProvider);
        if (tick) {
          sendEvent('tick', tick);
        } else {
          sendEvent('status', { state: 'unavailable', symbol, at: new Date().toISOString() });
        }
      } finally {
        inFlight = false;
      }
    };

    // Send immediate initial tick
    void pollOnce();

    // Poll upstream feed every 4 seconds for responsive live chart updates
    const pollTimer = setInterval(() => {
      void pollOnce();
    }, 4000);

    // Keep SSE connection alive across reverse proxies
    const keepAliveTimer = setInterval(() => {
      if (!closed) res.write(': keepalive\n\n');
    }, 15_000);

    req.on('close', () => {
      closed = true;
      clearInterval(pollTimer);
      clearInterval(keepAliveTimer);
    });
  });

  app.get('/api/market/calendar', async (_req, res) => {
    const finnhubKey = process.env.FINNHUB_API_KEY?.trim();
    const events: EconomicEvent[] = [...REFERENCE_ECONOMIC_EVENTS];
    let sourceLabel = 'Reference Macro Calendar (Key US Gold Drivers)';
    let status: 'live' | 'delayed' | 'simulated' = 'delayed';

    if (finnhubKey) {
      try {
        const from = new Date().toISOString().slice(0, 10);
        const to = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
        const data = (await fetchJsonWithTimeout(
          `https://finnhub.io/api/v1/calendar/economic?from=${from}&to=${to}&token=${encodeURIComponent(
            finnhubKey,
          )}`,
          5000,
        )) as {
          economicCalendar?: Array<{
            time: string;
            country: string;
            event: string;
            impact: string;
            actual?: number | string | null;
            estimate?: number | string | null;
            prev?: number | string | null;
          }>;
        };
        const usEvents = (data.economicCalendar ?? [])
          .filter((e) => e.country === 'US' && (e.impact === 'high' || e.impact === 'medium'))
          .slice(0, 12)
          .map((e, i): EconomicEvent => ({
            id: `fh-${i}`,
            dateUtc: e.time.slice(0, 10),
            timeUtc: e.time.slice(11, 16) + ' UTC',
            title: e.event,
            category: e.event.toUpperCase().includes('CPI')
              ? 'CPI'
              : e.event.toUpperCase().includes('PCE')
                ? 'PCE'
                : e.event.toUpperCase().includes('PAYROLL') || e.event.toUpperCase().includes('NFP')
                  ? 'NFP'
                  : e.event.toUpperCase().includes('FOMC') || e.event.toUpperCase().includes('FED')
                    ? 'FOMC'
                    : e.event.toUpperCase().includes('GDP')
                      ? 'GDP'
                      : 'Jobs',
            impact: e.impact === 'high' ? 'High' : 'Medium',
            currency: 'USD',
            actual: e.actual != null ? String(e.actual) : null,
            forecast: e.estimate != null ? String(e.estimate) : '—',
            previous: e.prev != null ? String(e.prev) : '—',
            goldImpactBias: 'Inverse USD',
            explanation:
              'Live US release from Finnhub. Surprises versus forecast drive Treasury yield and DXY repricing across XAUUSD.',
          }));
        if (usEvents.length > 0) {
          events.unshift(...usEvents);
          sourceLabel = 'Finnhub Live Economic Calendar + Gold Driver Guide';
          status = 'live';
        }
      } catch {
        // Keep reference macro schedule
      }
    }

    res.json({ events, sourceLabel, status });
  });

  // Server-side AI Market Analyst (Interactions API, structured JSON)
  const analyzeBodySchema = z.object({
    symbol: symbolSchema,
    timeframe: tfSchema,
    currentPrice: z.number().finite(),
    dataStatus: z.enum(['live', 'delayed', 'simulated', 'unavailable']),
    provider: z.string().max(120),
    language: z.enum(['en', 'ar']).optional().default('en'),
    marketSnapshot: z.record(z.string(), z.unknown()),
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const parsed = analyzeBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analysis request payload.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI service is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { symbol, timeframe, currentPrice, dataStatus, provider, language, marketSnapshot } = parsed.data;
    const langInstruction =
      language === 'ar'
        ? '\n- Respond entirely in clear, professional financial Arabic. Keep ticker symbols (e.g., XAUUSD), technical acronyms (SMC, ICT, FVG, OB, RSI, MACD, EMA, VWAP), and numeric prices in standard Western digits (0-9). Keep overallBias strictly as "Bullish", "Bearish", or "Neutral".'
        : '';
    const systemInstruction = `You are a senior institutional precious metals quantitative analyst specializing in ${symbol} (Gold).
CRITICAL INTEGRITY RULES:
- Rely ONLY on the exact prices, indicators, SMC zones, ICT structures, Elliott wave counts, and macro data provided in the JSON snapshot.
- NEVER invent prices, economic release numbers, or claim guaranteed market outcomes.
- Explicitly mention if dataStatus is "simulated" or "delayed".
- Be crisp, disciplined, objective, and institutional in tone. Every price reference must stay grounded in the supplied snapshot.${langInstruction}`;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: `Analyze ${symbol} on ${timeframe}. Current price: ${currentPrice}. Feed status: ${dataStatus} (${provider}).\nMarket Snapshot JSON:\n${JSON.stringify(marketSnapshot).slice(0, 14000)}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallBias: { type: 'string', enum: ['Bullish', 'Bearish', 'Neutral'] },
              confidenceLabel: { type: 'string', description: 'Short confidence description e.g. Moderate (62%)' },
              higherTimeframeTrend: { type: 'string' },
              lowerTimeframeConfirmation: { type: 'string' },
              liquidityLevels: { type: 'array', items: { type: 'string' } },
              keySupport: { type: 'array', items: { type: 'string' } },
              keyResistance: { type: 'array', items: { type: 'string' } },
              bullishScenario: { type: 'string' },
              bearishScenario: { type: 'string' },
              noTradeScenario: { type: 'string', description: 'Why the trader should stay flat or wait' },
              whyWait: { type: 'string', description: 'Specific missing ICT confirmations before entering' },
              potentialEntryZone: { type: 'string' },
              stopLoss: { type: 'string' },
              takeProfitLevels: { type: 'array', items: { type: 'string' } },
              riskRewardRatio: { type: 'string' },
              invalidationConditions: { type: 'array', items: { type: 'string' } },
              confluenceSummary: { type: 'string' },
              macroNewsImpact: { type: 'string' },
              caveat: { type: 'string' },
            },
            required: [
              'overallBias',
              'confidenceLabel',
              'higherTimeframeTrend',
              'lowerTimeframeConfirmation',
              'liquidityLevels',
              'keySupport',
              'keyResistance',
              'bullishScenario',
              'bearishScenario',
              'noTradeScenario',
              'whyWait',
              'potentialEntryZone',
              'stopLoss',
              'takeProfitLevels',
              'riskRewardRatio',
              'invalidationConditions',
              'confluenceSummary',
              'macroNewsImpact',
              'caveat',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The AI analyst returned an empty response. Please retry.' });
        return;
      }
      const report = JSON.parse(raw) as Record<string, unknown>;
      res.json({
        ...report,
        createdAt: new Date().toISOString(),
        symbol,
        timeframe,
        currentPrice,
        dataStatus,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI analysis request failed.';
      res.status(502).json({
        error: msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
          ? 'AI rate limit reached. Please wait a moment and try again.'
          : msg.includes('API_KEY') || msg.includes('403')
            ? 'Please verify GEMINI_API_KEY in Settings > Secrets.'
            : `Unable to generate AI analysis: ${msg}`,
      });
    }
  });

  // Server-side AI Q&A Chat grounded in current market snapshot
  const chatBodySchema = z.object({
    message: z.string().min(1).max(2000),
    language: z.enum(['en', 'ar']).optional().default('en'),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          content: z.string().max(4000),
        }),
      )
      .max(12),
    marketSnapshot: z.record(z.string(), z.unknown()),
  });

  app.post('/api/ai/chat', async (req, res) => {
    const parsed = chatBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message payload.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI service is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { message, language, history, marketSnapshot } = parsed.data;
    const contextHistory = history
      .map((h) => `${h.role === 'user' ? 'Trader' : 'Analyst'}: ${h.content}`)
      .join('\n');

    try {
      const langNote =
        language === 'ar'
          ? ' Respond in professional financial Arabic while keeping tickers and numeric prices in standard Western digits (0-9).'
          : '';
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          `You are an institutional XAUUSD quantitative market analyst. Answer concisely in plain structured prose using ONLY the provided market snapshot. Never fabricate prices, news releases, or guaranteed predictions. Always note invalidation risk.${langNote}`,
        input: `Market Snapshot:\n${JSON.stringify(marketSnapshot).slice(0, 10000)}\n\nConversation:\n${contextHistory}\nTrader: ${message}`,
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: 'Empty analyst response. Please retry.' });
        return;
      }
      res.json({ reply: text });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Chat request failed.';
      res.status(502).json({ error: `Analyst reply failed: ${msg}` });
    }
  });

  // Optional server-side Telegram alert dispatch (secrets strictly in process.env)
  const telegramBodySchema = z.object({
    title: z.string().min(1).max(160),
    message: z.string().min(1).max(2000),
    dedupKey: z.string().min(1).max(180).optional(),
  });
  const sentTelegramKeys = new Set<string>();

  app.post('/api/notify/telegram', async (req, res) => {
    const parsed = telegramBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Telegram notification payload.' });
      return;
    }
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
    if (!token || !chatId) {
      res.status(503).json({
        configured: false,
        error: 'Telegram integration not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server secrets.',
      });
      return;
    }
    const { title, message, dedupKey } = parsed.data;
    if (dedupKey && sentTelegramKeys.has(dedupKey)) {
      res.json({ ok: true, duplicate: true });
      return;
    }
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `OSAMA ICT Alert\n${title}\n${message}`,
          disable_web_page_preview: true,
        }),
      });
      if (!tgRes.ok) {
        res.status(502).json({ error: 'Telegram Bot API rejected the alert.' });
        return;
      }
      if (dedupKey) {
        sentTelegramKeys.add(dedupKey);
        if (sentTelegramKeys.size > 500) {
          const first = sentTelegramKeys.values().next().value;
          if (first) sentTelegramKeys.delete(first);
        }
      }
      res.json({ ok: true, duplicate: false });
    } catch {
      res.status(502).json({ error: 'Unable to reach Telegram Bot API.' });
    }
  });

  app.get('/api/system/status', (_req, res) => {
    res.json({
      brand: 'OSAMA ICT Trading Intelligence',
      websocketPath: '/ws/market',
      sseFallbackPath: '/api/market/stream',
      availableProviders: ['auto', 'goldapi', 'twelvedata', 'yahoo'],
      twelveDataConfigured: Boolean(process.env.TWELVE_DATA_API_KEY?.trim()),
      finnhubConfigured: Boolean(process.env.FINNHUB_API_KEY?.trim()),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()),
      mt5ExecutionMode: 'SIGNAL_ONLY_DISABLED',
    });
  });

  // Mount Vite middleware in dev, or static dist in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  // HTTP server + native bidirectional WebSocket market data feed on /ws/market
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/market' });

  interface WsClientState {
    isAlive: boolean;
    symbol: SymbolId;
    provider: DataProviderPreference;
    seq: number;
    inFlight: boolean;
    lastTickKey: string;
    pollTimer?: ReturnType<typeof setInterval>;
  }

  const wsClients = new Map<WebSocket, WsClientState>();

  const sendWsJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const pushTickToClient = async (ws: WebSocket, state: WsClientState) => {
    if (state.inFlight || ws.readyState !== WebSocket.OPEN) return;
    state.inFlight = true;
    try {
      const tick = await fetchFastQuoteTick(state.symbol, state.provider);
      if (!tick) {
        sendWsJson(ws, {
          type: 'status',
          state: isMarketClosedForSymbol(state.symbol) ? 'MARKET CLOSED' : 'unavailable',
          symbol: state.symbol,
          serverTime: new Date().toISOString(),
        });
        return;
      }
      const key = `${tick.symbol}:${tick.price}:${tick.unixTime}`;
      state.seq += 1;
      const duplicate = key === state.lastTickKey;
      state.lastTickKey = key;
      sendWsJson(ws, {
        type: 'tick',
        seq: state.seq,
        duplicate,
        ...tick,
      });
    } finally {
      state.inFlight = false;
    }
  };

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url ?? '/ws/market', `http://localhost:${PORT}`);
    const symParsed = symbolSchema.safeParse((reqUrl.searchParams.get('symbol') ?? 'XAUUSD').toUpperCase());
    const provParsed = providerPrefSchema.safeParse((reqUrl.searchParams.get('provider') ?? 'auto').toLowerCase());

    const state: WsClientState = {
      isAlive: true,
      symbol: symParsed.success ? symParsed.data : 'XAUUSD',
      provider: provParsed.success ? provParsed.data : 'auto',
      seq: 0,
      inFlight: false,
      lastTickKey: '',
    };
    wsClients.set(ws, state);

    sendWsJson(ws, {
      type: 'connected',
      symbol: state.symbol,
      provider: state.provider,
      marketClosed: isMarketClosedForSymbol(state.symbol),
      serverTime: new Date().toISOString(),
    });

    void pushTickToClient(ws, state);
    state.pollTimer = setInterval(() => {
      void pushTickToClient(ws, state);
    }, 3500);

    ws.on('pong', () => {
      state.isAlive = true;
    });

    ws.on('message', (raw) => {
      state.isAlive = true;
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; symbol?: string; provider?: string };
        if (msg.type === 'ping') {
          sendWsJson(ws, { type: 'pong', serverTime: new Date().toISOString() });
          return;
        }
        if (msg.type === 'subscribe') {
          const nextSym = symbolSchema.safeParse((msg.symbol ?? state.symbol).toUpperCase());
          const nextProv = providerPrefSchema.safeParse((msg.provider ?? state.provider).toLowerCase());
          if (nextSym.success) state.symbol = nextSym.data;
          if (nextProv.success) state.provider = nextProv.data;
          state.lastTickKey = '';
          sendWsJson(ws, {
            type: 'subscribed',
            symbol: state.symbol,
            provider: state.provider,
            marketClosed: isMarketClosedForSymbol(state.symbol),
            serverTime: new Date().toISOString(),
          });
          void pushTickToClient(ws, state);
        }
      } catch {
        // Ignore malformed client message
      }
    });

    ws.on('close', () => {
      if (state.pollTimer) clearInterval(state.pollTimer);
      wsClients.delete(ws);
    });

    ws.on('error', () => {
      if (state.pollTimer) clearInterval(state.pollTimer);
      wsClients.delete(ws);
    });
  });

  // WebSocket heartbeat sweep every 15s to evict dropped connections
  const heartbeatInterval = setInterval(() => {
    for (const [ws, state] of wsClients.entries()) {
      if (!state.isAlive) {
        if (state.pollTimer) clearInterval(state.pollTimer);
        wsClients.delete(ws);
        ws.terminate();
        continue;
      }
      state.isAlive = false;
      try {
        ws.ping();
      } catch {
        // Ignore ping errors
      }
    }
  }, 15_000);

  wss.on('close', () => clearInterval(heartbeatInterval));

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`OSAMA ICT server + WS(/ws/market) listening on http://localhost:${PORT}`);
  });
}

startServer();
