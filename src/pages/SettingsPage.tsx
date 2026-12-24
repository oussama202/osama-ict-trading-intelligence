import { useEffect, useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { ProviderStatus } from '../hooks/useMarketData';
import type { DataProviderPreference } from '../lib/liveCandle';
import type { NotificationPreferences } from '../lib/notifications';
import type { AppSettings } from '../lib/types';

interface Props {
  settings: AppSettings;
  providers: ProviderStatus | null;
  preferredProvider: DataProviderPreference;
  onChangePreferredProvider: (next: DataProviderPreference) => void;
  notifPrefs: NotificationPreferences;
  onChangeNotifPrefs: (next: NotificationPreferences) => void;
  onSave: (next: AppSettings) => Promise<void>;
}

interface SystemStatusResponse {
  provider?: string;
  twelveDataConfigured?: boolean;
  finnhubConfigured?: boolean;
  geminiConfigured?: boolean;
  telegramConfigured?: boolean;
  mt5ExecutionMode?: string;
}

const BROKER_PRESETS: Record<string, { label: string; contractSize: number; tickSize: number; tickValue: number }> = {
  'Standard XAUUSD (100 oz/lot)': { label: 'Standard XAUUSD (100 oz/lot)', contractSize: 100, tickSize: 0.01, tickValue: 1.0 },
  'Mini XAUUSD (10 oz/lot)': { label: 'Mini XAUUSD (10 oz/lot)', contractSize: 10, tickSize: 0.01, tickValue: 0.1 },
  'Micro XAUUSD (1 oz/lot)': { label: 'Micro XAUUSD (1 oz/lot)', contractSize: 1, tickSize: 0.01, tickValue: 0.01 },
  Custom: { label: 'Custom', contractSize: 100, tickSize: 0.01, tickValue: 1.0 },
};

export function SettingsPage({
  settings,
  providers,
  preferredProvider,
  onChangePreferredProvider,
  notifPrefs,
  onChangeNotifPrefs,
  onSave,
}: Props) {
  const { user, signInWithGoogle, logOut, authError } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [sysStatus, setSysStatus] = useState<SystemStatusResponse | null>(null);
  const [tgMessage, setTgMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/system/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setSysStatus(data as SystemStatusResponse);
      })
      .catch(() => {
        // Ignore offline errors
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    await onSave(draft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleTestTelegram = async () => {
    setTgMessage('Sending test alert...');
    try {
      const res = await fetch('/api/notify/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dedupKey: `test:${Date.now()}`,
          title: 'OSAMA ICT Terminal Test',
          message: 'Connectivity verification from OSAMA ICT Trading Intelligence.',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!res.ok) {
        setTgMessage(data.error || 'Telegram bot token/chat ID not configured on server.');
      } else {
        setTgMessage('Test alert dispatched to Telegram.');
      }
    } catch {
      setTgMessage('Unable to reach Telegram notification proxy.');
    }
  };

  const applyPreset = (name: string) => {
    const p = BROKER_PRESETS[name];
    if (!p || name === 'Custom') {
      setDraft({ ...draft, brokerName: name });
      return;
    }
    setDraft({
      ...draft,
      brokerName: name,
      contractSize: p.contractSize,
      tickSize: p.tickSize,
      tickValue: p.tickValue,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PWAInstallButton variant="card" />

      {/* Language & Direction */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#F5E6B8]">{t('set.languageTitle')}</h2>
          <p className="text-xs text-[#8C99AC] mt-1">{t('set.languageSub')}</p>
        </div>
        <div className="flex items-center gap-1.5 p-1 bg-[#06070A] rounded-lg border border-[#232936] shrink-0">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${
              language === 'en' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
            }`}
          >
            English (LTR)
          </button>
          <button
            type="button"
            onClick={() => setLanguage('ar')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${
              language === 'ar' ? 'bg-[#D4A843] text-[#06070A]' : 'text-[#8C99AC] hover:text-[#E6EDF3]'
            }`}
          >
            العربية (RTL)
          </button>
        </div>
      </section>

      {/* Account & Cloud Sync */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-base font-semibold text-[#E6EDF3]">{t('set.accountTitle')}</h1>
          <p className="text-xs text-[#8C99AC] mt-1">
            {user ? t('set.signedIn', { email: user.email ?? '' }) : t('set.guest')}
          </p>
          {authError && <p className="text-xs text-[#FCA5A5] mt-1">{authError}</p>}
        </div>
        {user ? (
          <button
            type="button"
            onClick={logOut}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#131720] text-[#E6EDF3] border border-[#232936] hover:bg-[#1C2332] whitespace-nowrap shrink-0"
          >
            {t('set.signOut')}
          </button>
        ) : (
          <button
            type="button"
            onClick={signInWithGoogle}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A] whitespace-nowrap shrink-0"
          >
            {t('set.signIn')}
          </button>
        )}
      </section>

      {/* Session Timezone & News Volatility Gate */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#F5E6B8]">ICT Timezone & News Protection</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">Display Timezone (DST-Aware IANA)</span>
            <select
              value={draft.displayTimezone}
              onChange={(e) => setDraft({ ...draft, displayTimezone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
            >
              <option value="Africa/Casablanca">Africa/Casablanca (Morocco Default)</option>
              <option value="UTC">UTC</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">News Volatility Block Window (minutes)</span>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={120}
              step={5}
              value={draft.newsBlockMinutes}
              onChange={(e) => setDraft({ ...draft, newsBlockMinutes: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
        </div>
      </section>

      {/* Broker Specs & Presets */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F5E6B8]">{t('set.brokerTitle')}</h2>
          <select
            aria-label="Broker Contract Preset"
            value={draft.brokerName in BROKER_PRESETS ? draft.brokerName : 'Custom'}
            onChange={(e) => applyPreset(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg bg-[#06070A] border border-[#232936] text-[#F2CF7E]"
          >
            {Object.keys(BROKER_PRESETS).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.accountBalance')}</span>
            <input
              type="number"
              dir="ltr"
              value={draft.accountBalance}
              onChange={(e) => setDraft({ ...draft, accountBalance: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.accountCurrency')}</span>
            <select
              dir="ltr"
              value={draft.accountCurrency}
              onChange={(e) => setDraft({ ...draft, accountCurrency: e.target.value as AppSettings['accountCurrency'] })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] text-[#E6EDF3]"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="CHF">CHF</option>
              <option value="JPY">JPY</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.riskPct')}</span>
            <input
              type="number"
              dir="ltr"
              step={0.1}
              value={draft.defaultRiskPct}
              onChange={(e) => setDraft({ ...draft, defaultRiskPct: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.contractSize')}</span>
            <input
              type="number"
              dir="ltr"
              value={draft.contractSize}
              onChange={(e) => setDraft({ ...draft, contractSize: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('bt.spread')}</span>
            <input
              type="number"
              dir="ltr"
              step={0.01}
              value={draft.defaultSpread}
              onChange={(e) => setDraft({ ...draft, defaultSpread: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.commission')}</span>
            <input
              type="number"
              dir="ltr"
              step={0.5}
              value={draft.commissionPerLot}
              onChange={(e) => setDraft({ ...draft, commissionPerLot: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.leverage')}</span>
            <input
              type="number"
              dir="ltr"
              value={draft.leverage}
              onChange={(e) => setDraft({ ...draft, leverage: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.maxDaily')}</span>
            <input
              type="number"
              dir="ltr"
              step={0.5}
              value={draft.maxDailyLossPct}
              onChange={(e) => setDraft({ ...draft, maxDailyLossPct: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[#8C99AC]">{t('risk.maxDd')}</span>
            <input
              type="number"
              dir="ltr"
              step={0.5}
              value={draft.maxDrawdownPct}
              onChange={(e) => setDraft({ ...draft, maxDrawdownPct: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-[#06070A] border border-[#232936] font-mono text-[#E6EDF3]"
            />
          </label>
        </div>
      </section>

      {/* Dashboard Widgets */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#F5E6B8]">{t('set.widgetsTitle')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            { key: 'showMacroStrip' as const, label: t('set.wMacroStrip') },
            { key: 'showActiveSignal' as const, label: t('set.wActiveSignal') },
            { key: 'showSessions' as const, label: t('set.wSessions') },
            { key: 'showMtfMatrix' as const, label: t('set.wMtfMatrix') },
            { key: 'showQuickRisk' as const, label: t('set.wQuickRisk') },
            { key: 'showMacroCalendar' as const, label: t('set.wMacroCalendar') },
          ].map((w) => (
            <label
              key={w.key}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#06070A] border border-[#1E2633]"
            >
              <span className="text-[#CBD5E1]">{w.label}</span>
              <input
                type="checkbox"
                checked={draft.widgets[w.key]}
                onChange={(e) =>
                  setDraft({ ...draft, widgets: { ...draft.widgets, [w.key]: e.target.checked } })
                }
                className="h-4 w-4 accent-[#D4A843]"
              />
            </label>
          ))}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#D4A843] text-[#06070A] hover:bg-[#E1B95A]"
          >
            {t('set.saveBtn')}
          </button>
          {savedNotice && <span className="text-xs text-[#10B981]">{t('set.savedNotice')}</span>}
        </div>
      </section>

      {/* Market Data Source & Notification Preferences */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F5E6B8]">Preferred Market Data Source</h2>
            <p className="text-xs text-[#8C99AC] mt-0.5">
              Select the streaming provider priority. Delayed or unavailable feeds are never disguised as LIVE.
            </p>
          </div>
          <select
            data-testid="provider-select"
            value={preferredProvider}
            onChange={(e) => onChangePreferredProvider(e.target.value as DataProviderPreference)}
            className="px-3 py-2 text-xs rounded-lg bg-[#06070A] border border-[#232936] text-[#F2CF7E]"
          >
            <option value="auto">Auto (Twelve Data → Gold-API → Yahoo Proxy)</option>
            <option value="goldapi">Gold-API Spot XAU (Live)</option>
            <option value="twelvedata">Twelve Data API (Live when keyed)</option>
            <option value="yahoo">Yahoo Finance COMEX Proxy (Delayed)</option>
          </select>
        </div>

        <div className="border-t border-[#1A202C] pt-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#F5E6B8]">Push &amp; In-App Alert Preferences</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs" data-testid="notif-prefs-grid">
            {(
              [
                ['buySetup', 'ICT BUY Setup'],
                ['sellSetup', 'ICT SELL Setup'],
                ['liquiditySweep', 'Liquidity Sweep'],
                ['bullMss', 'Bullish MSS'],
                ['bearMss', 'Bearish MSS'],
                ['fvgRetest', 'FVG Formation / Retest'],
                ['entryTriggered', 'Entry Triggered'],
                ['tpReached', 'Take Profit (TP) Reached'],
                ['slReached', 'Stop Loss (SL) Reached'],
                ['highImpactNews', 'High-Impact Economic News'],
              ] as Array<[keyof NotificationPreferences, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#06070A] border border-[#1E2633]"
              >
                <span className="text-[#CBD5E1]">{label}</span>
                <input
                  type="checkbox"
                  checked={notifPrefs[key]}
                  onChange={(e) => onChangeNotifPrefs({ ...notifPrefs, [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#D4A843]"
                />
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* Server Status, Telegram & MT5 Safety Lock */}
      <section className="bg-[#0D1017] border border-[#1E2633] rounded-xl p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F5E6B8]">{t('set.feedsTitle')} & Execution Safety</h2>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#10B981]">
            <ShieldCheck className="h-3.5 w-3.5" />
            {sysStatus?.mt5ExecutionMode ?? 'SIGNAL_ONLY_DISABLED'}
          </span>
        </div>
        <div className="divide-y divide-[#1A202C]">
          <div className="py-2 flex justify-between gap-2">
            <span className="text-[#8C99AC]">{t('set.primaryFeed')}</span>
            <span className="text-[#E6EDF3]" dir="ltr">
              {providers?.twelveDataConfigured ? 'Twelve Data (Live Server Feed)' : 'Gold-API / Yahoo Finance Exchange Proxy'}
            </span>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <span className="text-[#8C99AC]">{t('set.calendarFeed')}</span>
            <span className="text-[#E6EDF3]" dir="ltr">
              {providers?.finnhubConfigured ? 'Finnhub Economic Calendar' : 'Built-in Reference Gold Driver Schedule'}
            </span>
          </div>
          <div className="py-2 flex justify-between gap-2">
            <span className="text-[#8C99AC]">{t('set.aiService')}</span>
            <span className={providers?.geminiConfigured ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
              {providers?.geminiConfigured ? t('set.aiReady') : t('set.aiMissing')}
            </span>
          </div>
          <div className="py-2 flex justify-between items-center gap-2">
            <span className="text-[#8C99AC]">Telegram Bot Relay (Server Env)</span>
            <div className="flex items-center gap-3">
              <span className={sysStatus?.telegramConfigured ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                {sysStatus?.telegramConfigured ? 'Configured' : 'Not Configured'}
              </span>
              <button
                type="button"
                onClick={() => void handleTestTelegram()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#131720] hover:bg-[#1C2332] border border-[#232936] text-[#F2CF7E]"
              >
                <Send className="h-3 w-3" /> Test
              </button>
            </div>
          </div>
        </div>
        {tgMessage && <div className="text-[11px] text-[#D4A843]">{tgMessage}</div>}
        <p className="text-[11px] text-[#64748B]">
          MT5 auto-execution is permanently locked in signal-only mode until an authorized backend bridge is explicitly provisioned and unlocked.
        </p>
      </section>
    </div>
  );
}
