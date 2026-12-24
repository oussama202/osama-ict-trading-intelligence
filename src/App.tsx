import { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, Menu, RefreshCw } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LiveTickerBar } from './components/LiveTickerBar';
import { LoadingScreen } from './components/LoadingScreen';
import { LoginModal } from './components/LoginModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NotificationCenter } from './components/NotificationCenter';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Sidebar } from './components/Sidebar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { useMarketData } from './hooks/useMarketData';
import type { TranslationKey } from './i18n/translations';
import { initCapacitorBridge, sendNativeNotification } from './lib/capacitorBridge';
import { analyzeElliottWaves } from './lib/elliott';
import { analyzeICT } from './lib/ict';
import { analyzeAdvancedICT } from './lib/ictAdvanced';
import { computeIctSessions } from './lib/ictSessions';
import { scanAllIctStrategies, type IctStrategyId, type IctStrategyScanResult } from './lib/ictStrategies';
import { computeTechnicalSummary } from './lib/indicators';
import type { DataProviderPreference } from './lib/liveCandle';
import {
  buildDeduplicatedAlerts,
  loadNotificationPrefs,
  saveNotificationPrefs,
  type NotificationPreferences,
  type PlatformAlert,
} from './lib/notifications';
import { DEFAULT_RISK_INPUTS } from './lib/risk';
import { generateTradingSignal } from './lib/signals';
import { analyzeSmartMoneyConcepts } from './lib/smc';
import {
  DEFAULT_SETTINGS,
  deleteCloudAnalysis,
  deleteCloudJournalEntry,
  fetchCloudAnalyses,
  fetchCloudJournal,
  fetchCloudSettings,
  loadLocalAnalyses,
  loadLocalJournal,
  loadLocalSettings,
  saveCloudAnalysis,
  saveCloudSettings,
  saveLocalAnalyses,
  saveLocalJournal,
  saveLocalSettings,
  updateCloudJournalEntry,
  upsertCloudJournalEntry,
} from './lib/storage';
import type {
  AiAnalysisReport,
  AppSettings,
  JournalEntry,
  PageId,
  RiskInputs,
  SymbolId,
  Timeframe,
  TradingSignal,
} from './lib/types';
import { AiAnalystPage } from './pages/AiAnalystPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BacktestPage } from './pages/BacktestPage';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { ElliottPage } from './pages/ElliottPage';
import { FvgPage } from './pages/FvgPage';
import { IctPage } from './pages/IctPage';
import { JournalPage } from './pages/JournalPage';
import { LiquidityPage } from './pages/LiquidityPage';
import { LiveChartPage } from './pages/LiveChartPage';
import { MarketStructurePage } from './pages/MarketStructurePage';
import { OrderBlocksPage } from './pages/OrderBlocksPage';
import { RiskPage } from './pages/RiskPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignalsPage } from './pages/SignalsPage';
import { SmcPage } from './pages/SmcPage';
import { StrategyScannerPage } from './pages/StrategyScannerPage';
import { TechnicalPage } from './pages/TechnicalPage';

const WATCHLIST_KEY = 'osama_watchlist_v1';
const PROVIDER_PREF_KEY = 'osama_provider_pref_v1';

function loadProviderPref(): DataProviderPreference {
  try {
    const raw = localStorage.getItem(PROVIDER_PREF_KEY);
    if (raw === 'goldapi' || raw === 'twelvedata' || raw === 'yahoo' || raw === 'auto') return raw;
    return 'auto';
  } catch {
    return 'auto';
  }
}

const PAGE_TITLE_KEYS: Record<PageId, TranslationKey> = {
  dashboard: 'nav.dashboard',
  'live-chart': 'nav.live-chart',
  structure: 'nav.structure',
  liquidity: 'nav.liquidity',
  fvgs: 'nav.fvgs',
  'order-blocks': 'nav.order-blocks',
  scanner: 'nav.scanner',
  technical: 'nav.technical',
  smc: 'nav.smc',
  ict: 'nav.ict',
  elliott: 'nav.elliott',
  'ai-analyst': 'nav.ai-analyst',
  signals: 'nav.signals',
  risk: 'nav.risk',
  backtesting: 'nav.backtesting',
  calendar: 'nav.calendar',
  journal: 'nav.journal',
  analytics: 'nav.analytics',
  settings: 'nav.settings',
};

function loadWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function TerminalWorkspace() {
  const { user, authReady } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [activePage, setActivePage] = useState<PageId>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const param = new URLSearchParams(window.location.search).get('page') as PageId | null;
    return param && param in PAGE_TITLE_KEYS ? param : 'dashboard';
  });
  const [symbol, setSymbol] = useState<SymbolId>('XAUUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [bootSplash, setBootSplash] = useState(true);
  const [nowTick, setNowTick] = useState(() => new Date());

  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [preferredProvider, setPreferredProvider] = useState<DataProviderPreference>(() => loadProviderPref());
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() => loadNotificationPrefs());
  const [journal, setJournal] = useState<JournalEntry[]>(() => loadLocalJournal());
  const [aiHistory, setAiHistory] = useState<AiAnalysisReport[]>(() => loadLocalAnalyses());
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [alerts, setAlerts] = useState<PlatformAlert[]>([]);
  const alertKeysRef = useRef<Set<string>>(new Set());

  const [journalDraft, setJournalDraft] = useState<Partial<JournalEntry> | null>(null);
  const [riskInputs, setRiskInputs] = useState<RiskInputs>(() => ({
    ...DEFAULT_RISK_INPUTS,
    accountBalance: settings.accountBalance,
    accountCurrency: settings.accountCurrency,
    riskPct: settings.defaultRiskPct,
    contractSize: settings.contractSize,
    tickSize: settings.tickSize,
    tickValue: settings.tickValue,
    leverage: settings.leverage,
    commissionPerLot: settings.commissionPerLot,
    maxDailyLossPct: settings.maxDailyLossPct,
    maxDrawdownPct: settings.maxDrawdownPct,
  }));

  const market = useMarketData(symbol, timeframe, autoRefresh, preferredProvider);
  const precision = symbol === 'EURUSD' || symbol === 'GBPUSD' ? 5 : 2;

  // Brief non-blocking brand splash on initial boot
  useEffect(() => {
    const id = window.setTimeout(() => setBootSplash(false), 380);
    return () => window.clearTimeout(id);
  }, []);

  // Initialize Capacitor Android native lifecycle (no-op in browsers)
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void initCapacitorBridge({
      onResume: () => {
        void market.recoverHistory();
      },
      onBackButton: () => {
        if (mobileNavOpen) {
          setMobileNavOpen(false);
          return true;
        }
        if (loginModalOpen) {
          setLoginModalOpen(false);
          return true;
        }
        if (activePage !== 'dashboard') {
          setActivePage('dashboard');
          return true;
        }
        return false;
      },
    }).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePage, mobileNavOpen, loginModalOpen]);

  // Keep IANA session clock fresh every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Hydrate Firestore cloud records when authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    async function syncFromCloud() {
      try {
        const [cloudJournal, cloudAnalyses, cloudPrefs] = await Promise.all([
          fetchCloudJournal(user!.uid),
          fetchCloudAnalyses(user!.uid),
          fetchCloudSettings(user!.uid),
        ]);
        if (!active) return;
        if (cloudJournal.length > 0) {
          setJournal(cloudJournal);
          saveLocalJournal(cloudJournal);
        }
        if (cloudAnalyses.length > 0) {
          setAiHistory(cloudAnalyses);
          saveLocalAnalyses(cloudAnalyses);
        }
        if (cloudPrefs) {
          const merged = { ...DEFAULT_SETTINGS, ...settings, ...cloudPrefs };
          setSettings(merged);
          saveLocalSettings(merged);
        }
      } catch (err) {
        console.error('Cloud sync notice:', err);
      }
    }
    void syncFromCloud();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  // Compute all real quantitative & institutional ICT engines
  const technical = useMemo(
    () => computeTechnicalSummary(market.candles, settings.indicatorParams),
    [market.candles, settings.indicatorParams],
  );
  const smc = useMemo(() => analyzeSmartMoneyConcepts(market.candles, 3), [market.candles]);
  const ict = useMemo(() => analyzeICT(market.candles), [market.candles]);
  const adv = useMemo(() => analyzeAdvancedICT(market.candles), [market.candles]);
  const sessInfo = useMemo(
    () => computeIctSessions(market.candles, nowTick, settings.displayTimezone),
    [market.candles, nowTick, settings.displayTimezone],
  );
  const elliott = useMemo(() => analyzeElliottWaves(market.candles), [market.candles]);

  const provenance = useMemo(
    () =>
      market.provenance ?? {
        status: 'unavailable' as const,
        provider: 'Pending',
        symbol,
        delayNote: 'Awaiting market candles',
        fetchedAt: new Date().toISOString(),
      },
    [market.provenance, symbol],
  );

  // Check if any high-impact news release is within +/- newsBlockMinutes of now
  const newsBlocked = useMemo(() => {
    const windowMs = Math.max(0, settings.newsBlockMinutes) * 60_000;
    if (windowMs <= 0) return false;
    const nowMs = nowTick.getTime();
    return market.calendarEvents.some((ev) => {
      if (ev.impact !== 'High' || ev.actual) return false;
      const iso = `${ev.dateUtc}T${ev.timeUtc.slice(0, 5)}:00Z`;
      const ts = Date.parse(iso);
      if (!Number.isFinite(ts)) return false;
      return Math.abs(ts - nowMs) <= windowMs;
    });
  }, [market.calendarEvents, nowTick, settings.newsBlockMinutes]);

  const htfBias = useMemo<'Bullish' | 'Bearish' | 'Neutral'>(() => {
    const d1 = market.mtfRows.find((r) => r.timeframe === 'D1')?.bias;
    const h4 = market.mtfRows.find((r) => r.timeframe === 'H4')?.bias;
    if (d1 === 'Bullish' && h4 !== 'Bearish') return 'Bullish';
    if (d1 === 'Bearish' && h4 !== 'Bullish') return 'Bearish';
    if (h4 === 'Bullish' || h4 === 'Bearish') return h4;
    return technical.latest.trendBias;
  }, [market.mtfRows, technical.latest.trendBias]);

  const scanResults = useMemo(
    () =>
      scanAllIctStrategies({
        symbol,
        timeframe,
        candles: market.candles,
        provenance,
        htfBias,
        displayTimezone: settings.displayTimezone,
        enabledStrategies: settings.enabledStrategies,
        now: nowTick,
        excludeFormingCandle: true,
        newsBlocked,
      }),
    [symbol, timeframe, market.candles, provenance, htfBias, settings.displayTimezone, settings.enabledStrategies, nowTick, newsBlocked],
  );

  const signal = useMemo(
    () => generateTradingSignal(symbol, timeframe, market.candles, provenance),
    [symbol, timeframe, market.candles, provenance],
  );

  // Compute active Entry/SL/TP lines for the live chart
  const topTradeLines = useMemo(() => {
    const topIct = scanResults.find((r) => r.action === 'BUY' || r.action === 'SELL');
    if (topIct) {
      return {
        entry: topIct.entryPrice,
        stopLoss: topIct.stopLoss,
        tp1: topIct.tp1,
        tp2: topIct.tp2,
        tp3: topIct.tp3,
        label: topIct.action,
      };
    }
    if (signal.entryLow > 0 && signal.stopLoss > 0) {
      return {
        entry: Number(((signal.entryLow + signal.entryHigh) / 2).toFixed(precision)),
        stopLoss: signal.stopLoss,
        tp1: signal.tp1,
        tp2: signal.tp2,
        tp3: signal.tp3,
        label: signal.action === 'BUY' || signal.action === 'SELL' ? signal.action : undefined,
      };
    }
    return null;
  }, [scanResults, signal, precision]);

  // Deduplicated alert stream respecting user alert toggles (+ native Android push)
  useEffect(() => {
    if (market.candles.length < 40) return;
    const fresh = buildDeduplicatedAlerts(alertKeysRef.current, {
      symbol,
      smc,
      adv,
      scanResults,
      events: market.calendarEvents,
      newsBlockMinutes: settings.newsBlockMinutes,
      prefs: notifPrefs,
    });
    if (fresh.length > 0) {
      setAlerts((prev) => [...fresh, ...prev].slice(0, 40));
      for (const a of fresh.slice(0, 2)) {
        void sendNativeNotification(a.title, a.message);
      }
    }
  }, [symbol, market.candles.length, smc, adv, scanResults, market.calendarEvents, settings.newsBlockMinutes, notifPrefs]);

  // Handlers
  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    saveLocalSettings(next);
    setRiskInputs((prev) => ({
      ...prev,
      accountBalance: next.accountBalance,
      accountCurrency: next.accountCurrency,
      riskPct: next.defaultRiskPct,
      contractSize: next.contractSize,
      leverage: next.leverage,
      commissionPerLot: next.commissionPerLot,
      maxDailyLossPct: next.maxDailyLossPct,
      maxDrawdownPct: next.maxDrawdownPct,
    }));
    if (user) {
      await saveCloudSettings(user.uid, next);
    }
  };

  const handleToggleStrategy = (id: IctStrategyId, enabled: boolean) => {
    const next: AppSettings = {
      ...settings,
      enabledStrategies: { ...settings.enabledStrategies, [id]: enabled },
    };
    setSettings(next);
    saveLocalSettings(next);
  };

  const handleToggleWatchlist = (tradeId: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(tradeId) ? prev.filter((id) => id !== tradeId) : [tradeId, ...prev];
      try {
        localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleDispatchTelegram = async (alert: PlatformAlert) => {
    const res = await fetch('/api/notify/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dedupKey: alert.dedupKey,
        title: alert.title,
        message: alert.message,
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Telegram unavailable');
    }
  };

  const handleAddJournal = async (entry: JournalEntry) => {
    const next = [entry, ...journal];
    setJournal(next);
    saveLocalJournal(next);
    if (user) {
      await upsertCloudJournalEntry(user.uid, entry);
    }
  };

  const handleUpdateJournal = async (id: string, patch: Partial<JournalEntry>) => {
    const next = journal.map((item) => (item.id === id ? { ...item, ...patch } : item));
    setJournal(next);
    saveLocalJournal(next);
    if (user) {
      await updateCloudJournalEntry(user.uid, id, patch);
    }
  };

  const handleDeleteJournal = async (id: string) => {
    const next = journal.filter((item) => item.id !== id);
    setJournal(next);
    saveLocalJournal(next);
    if (user) {
      await deleteCloudJournalEntry(user.uid, id);
    }
  };

  const handleSaveAiReport = async (report: AiAnalysisReport) => {
    let savedId = `ai_${Date.now()}`;
    if (user) {
      savedId = await saveCloudAnalysis(user.uid, report);
    }
    const stored: AiAnalysisReport = { ...report, id: savedId };
    const next = [stored, ...aiHistory].slice(0, 25);
    setAiHistory(next);
    saveLocalAnalyses(next);
  };

  const handleDeleteAiReport = async (id: string) => {
    const next = aiHistory.filter((a) => a.id !== id);
    setAiHistory(next);
    saveLocalAnalyses(next);
    if (user) {
      await deleteCloudAnalysis(user.uid, id);
    }
  };

  const handleSendSignalToRisk = (sig: TradingSignal) => {
    const mid = (sig.entryLow + sig.entryHigh) / 2;
    setRiskInputs((prev) => ({
      ...prev,
      entryPrice: Number(mid.toFixed(precision)),
      stopLoss: Number(sig.stopLoss.toFixed(precision)),
      takeProfit: Number(sig.tp2.toFixed(precision)),
    }));
    setActivePage('risk');
  };

  const handleSendIctToRisk = (res: IctStrategyScanResult) => {
    setRiskInputs((prev) => ({
      ...prev,
      entryPrice: Number(res.entryPrice.toFixed(precision)),
      stopLoss: Number(res.stopLoss.toFixed(precision)),
      takeProfit: Number(res.tp2.toFixed(precision)),
    }));
    setActivePage('risk');
  };

  const handleDraftSignalToJournal = (sig: TradingSignal) => {
    setJournalDraft({
      symbol: sig.symbol,
      timeframe: sig.timeframe,
      direction: sig.action === 'SELL' ? 'SHORT' : 'LONG',
      setupTag: `${sig.timeframe} Signal (${sig.confidence}%)`,
      entryPrice: Number(((sig.entryLow + sig.entryHigh) / 2).toFixed(precision)),
      stopLoss: Number(sig.stopLoss.toFixed(precision)),
      takeProfit: Number(sig.tp2.toFixed(precision)),
      lotSize: 0.1,
      notes: sig.rationale,
    });
    setActivePage('journal');
  };

  const handleDraftIctToJournal = (res: IctStrategyScanResult) => {
    setJournalDraft({
      symbol: res.symbol,
      timeframe: res.timeframe,
      direction: res.action === 'SELL' ? 'SHORT' : 'LONG',
      setupTag: res.strategyName,
      strategy: res.strategyName,
      session: res.sessionLabel,
      setupScore: res.score,
      entryPrice: Number(res.entryPrice.toFixed(precision)),
      stopLoss: Number(res.stopLoss.toFixed(precision)),
      takeProfit: Number(res.tp2.toFixed(precision)),
      lotSize: 0.1,
      notes: res.explanation,
    });
    setActivePage('journal');
  };

  return (
    <div className="min-h-screen flex bg-[#06070A] text-[#E6EDF3]">
      {bootSplash && <LoadingScreen />}

      <Sidebar
        activePage={activePage}
        onSelect={setActivePage}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenLogin={() => setLoginModalOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Crisp single-row top bar */}
        <header className="sticky top-0 z-30 h-16 safe-top px-3 sm:px-6 bg-[#06070A]/94 backdrop-blur-md border-b border-[#1A202C] flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label={t('nav.openMenu')}
              className="lg:hidden p-2 rounded-lg text-[#94A3B8] hover:text-[#E6EDF3] hover:bg-[#131720] shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-semibold text-[#F5E6B8] truncate whitespace-nowrap">
                {t(PAGE_TITLE_KEYS[activePage])}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <label className="sr-only" htmlFor="symbol-select">
              {t('header.instrument')}
            </label>
            <select
              id="symbol-select"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value as SymbolId)}
              dir="ltr"
              className="px-2 sm:px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg bg-[#0D1017] border border-[#232936] text-[#E6EDF3] focus:outline-none focus:border-[#D4A843]"
            >
              <option value="XAUUSD">XAUUSD</option>
              <option value="EURUSD">EURUSD</option>
              <option value="GBPUSD">GBPUSD</option>
              <option value="NAS100">NAS100</option>
              <option value="BTCUSD">BTCUSD</option>
            </select>

            <NotificationCenter
              alerts={alerts}
              onMarkAllRead={() => setAlerts((prev) => prev.map((a) => ({ ...a, read: true })))}
              onClear={() => setAlerts([])}
              onDispatchTelegram={handleDispatchTelegram}
            />

            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('header.switchLangAria')}
              data-testid="lang-switcher"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0D1017] hover:bg-[#131720] border border-[#232936] text-[#F2CF7E] transition-colors whitespace-nowrap shrink-0"
            >
              <Languages className="h-3.5 w-3.5 text-[#D4A843]" aria-hidden="true" />
              <span>{language === 'en' ? 'عربي' : 'EN'}</span>
            </button>

            <PWAInstallButton variant="header" />

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              data-testid="live-feed-toggle"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                autoRefresh
                  ? 'bg-[#10B981]/10 border-[#10B981]/35 text-[#10B981]'
                  : 'bg-[#0D1017] border-[#232936] text-[#8C99AC]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  autoRefresh
                    ? market.streamConnected
                      ? 'bg-[#10B981] animate-pulse'
                      : 'bg-[#D4A843]'
                    : 'bg-[#64748B]'
                }`}
                aria-hidden="true"
              />
              <span>{autoRefresh ? t('header.liveOn') : t('header.paused')}</span>
            </button>

            <button
              type="button"
              onClick={() => void market.refresh()}
              disabled={market.refreshing}
              aria-label={t('header.refreshAria')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0D1017] hover:bg-[#131720] border border-[#232936] text-[#E6EDF3] transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#D4A843] ${market.refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden md:inline">{t('header.refresh')}</span>
            </button>
          </div>
        </header>

        <LiveTickerBar
          symbol={symbol}
          timeframe={timeframe}
          quote={market.quote}
          precision={precision}
          connectionState={market.connectionState}
          transport={market.transport}
          activeSessionName={sessInfo.activeKillZone?.name ?? sessInfo.sessions.find((s) => s.active)?.name ?? 'Off-Session'}
          lastTickAt={market.lastTickAt}
          tickDirection={market.tickDirection}
          reconnectAttempt={market.reconnectAttempt}
        />

        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6 max-w-[1600px] w-full mx-auto">
          {market.error && (
            <div className="mb-5 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
              <span>{market.error}</span>
              <button
                type="button"
                onClick={() => void market.refresh()}
                className="underline font-medium shrink-0"
              >
                {t('header.retry')}
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              quote={market.quote}
              candles={market.candles}
              provenance={market.provenance}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              technical={technical}
              smc={smc}
              adv={adv}
              sessionClock={sessInfo.currentClock}
              sessionTzLabel={sessInfo.currentTzOffsetLabel}
              ictSessions={sessInfo.sessions}
              activeKillZoneName={sessInfo.activeKillZone?.name ?? null}
              scanResults={scanResults}
              signal={signal}
              mtfRows={market.mtfRows}
              macroTickers={market.macroTickers}
              calendarEvents={market.calendarEvents}
              newsBlocked={newsBlocked}
              watchlistCount={watchlist.length}
              settings={settings}
              precision={precision}
              loading={market.loading}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'live-chart' && (
            <LiveChartPage
              symbol={symbol}
              timeframe={timeframe}
              onChangeTimeframe={setTimeframe}
              candles={market.candles}
              provenance={market.provenance}
              technical={technical}
              smc={smc}
              ict={ict}
              elliott={elliott}
              precision={precision}
              liveActive={autoRefresh}
              streamConnected={market.streamConnected}
              connectionState={market.connectionState}
              transport={market.transport}
              lastTickAt={market.lastTickAt}
              tradeLines={topTradeLines}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
              onToggleLive={() => setAutoRefresh((v) => !v)}
            />
          )}

          {activePage === 'structure' && (
            <MarketStructurePage
              candles={market.candles}
              smc={smc}
              adv={adv}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'liquidity' && (
            <LiquidityPage
              candles={market.candles}
              smc={smc}
              ict={ict}
              adv={adv}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'fvgs' && (
            <FvgPage
              candles={market.candles}
              smc={smc}
              adv={adv}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'order-blocks' && (
            <OrderBlocksPage
              candles={market.candles}
              smc={smc}
              adv={adv}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'scanner' && (
            <StrategyScannerPage
              scanResults={scanResults}
              enabledStrategies={settings.enabledStrategies}
              precision={precision}
              newsBlocked={newsBlocked}
              onToggleStrategy={handleToggleStrategy}
              onViewOnChart={() => setActivePage('live-chart')}
              onSendToRisk={handleSendIctToRisk}
              onDraftToJournal={handleDraftIctToJournal}
            />
          )}

          {activePage === 'technical' && (
            <TechnicalPage
              technical={technical}
              params={settings.indicatorParams}
              onChangeParams={(nextParams) => {
                const updated = { ...settings, indicatorParams: nextParams };
                setSettings(updated);
                saveLocalSettings(updated);
              }}
              precision={precision}
            />
          )}

          {activePage === 'smc' && (
            <SmcPage
              candles={market.candles}
              smc={smc}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'ict' && (
            <IctPage
              candles={market.candles}
              ict={ict}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'elliott' && (
            <ElliottPage
              candles={market.candles}
              elliott={elliott}
              precision={precision}
              liveActive={autoRefresh && market.streamConnected}
              tickDirection={market.tickDirection}
              tickCount={market.tickCount}
              chartResetKey={market.chartResetKey}
            />
          )}

          {activePage === 'ai-analyst' && (
            <AiAnalystPage
              symbol={symbol}
              timeframe={timeframe}
              currentPrice={market.quote?.price ?? technical.latest.close}
              provenance={market.provenance}
              technical={technical}
              smc={smc}
              ict={ict}
              adv={adv}
              sessionClockLabel={`${sessInfo.currentClock} ${sessInfo.currentTzOffsetLabel}`}
              scanResults={scanResults}
              elliott={elliott}
              mtfRows={market.mtfRows}
              macroTickers={market.macroTickers}
              history={aiHistory}
              onSaveReport={handleSaveAiReport}
              onDeleteReport={handleDeleteAiReport}
            />
          )}

          {activePage === 'signals' && (
            <SignalsPage
              symbol={symbol}
              activeTimeframe={timeframe}
              activeSignal={signal}
              scanResults={scanResults}
              candlesByTf={market.candlesByTf}
              precision={precision}
              watchlist={watchlist}
              onToggleWatchlist={handleToggleWatchlist}
              onViewOnChart={() => setActivePage('live-chart')}
              onSendToRisk={handleSendSignalToRisk}
              onLogToJournal={handleDraftSignalToJournal}
              onSendIctToRisk={handleSendIctToRisk}
              onLogIctToJournal={handleDraftIctToJournal}
            />
          )}

          {activePage === 'risk' && (
            <RiskPage
              inputs={riskInputs}
              onChange={setRiskInputs}
              currentPrice={market.quote?.price ?? technical.latest.close}
              onUseCurrentPrice={() => {
                const spot = market.quote?.price ?? technical.latest.close;
                const atr = technical.latest.atr ?? 10;
                setRiskInputs((prev) => ({
                  ...prev,
                  entryPrice: Number(spot.toFixed(precision)),
                  stopLoss: Number((spot - atr * 1.5).toFixed(precision)),
                  takeProfit: Number((spot + atr * 3).toFixed(precision)),
                }));
              }}
            />
          )}

          {activePage === 'backtesting' && (
            <BacktestPage
              candles={market.candles}
              timeframe={timeframe}
              defaultSpread={settings.defaultSpread}
              defaultCommission={settings.commissionPerLot}
              initialCapital={settings.accountBalance}
              precision={precision}
            />
          )}

          {activePage === 'calendar' && (
            <CalendarPage
              events={market.calendarEvents}
              sourceLabel={market.calendarSource}
              macroTickers={market.macroTickers}
            />
          )}

          {activePage === 'journal' && (
            <JournalPage
              entries={journal}
              cloudSynced={Boolean(user)}
              onAdd={handleAddJournal}
              onUpdate={handleUpdateJournal}
              onDelete={handleDeleteJournal}
              draftFromSignal={journalDraft}
              onClearDraft={() => setJournalDraft(null)}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage entries={journal} initialCapital={settings.accountBalance} />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              settings={settings}
              providers={market.providers}
              preferredProvider={preferredProvider}
              onChangePreferredProvider={(next) => {
                setPreferredProvider(next);
                try {
                  localStorage.setItem(PROVIDER_PREF_KEY, next);
                } catch {
                  // Ignore storage errors
                }
              }}
              notifPrefs={notifPrefs}
              onChangeNotifPrefs={(next) => {
                setNotifPrefs(next);
                saveNotificationPrefs(next);
              }}
              onSave={handleSaveSettings}
            />
          )}
        </main>
      </div>

      <MobileBottomNav
        activePage={activePage}
        onSelect={setActivePage}
        onOpenMore={() => setMobileNavOpen(true)}
      />
      <LoginModal open={loginModalOpen} onClose={() => setLoginModalOpen(false)} />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <TerminalWorkspace />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
