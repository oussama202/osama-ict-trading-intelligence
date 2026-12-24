import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_INDICATOR_PARAMS } from './indicators';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { AiAnalysisReport, AppSettings, JournalEntry } from './types';

const LS_KEYS = {
  settings: 'aurumdesk_settings_v1',
  journal: 'aurumdesk_journal_v1',
  analyses: 'aurumdesk_ai_analyses_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  accountBalance: 10000,
  accountCurrency: 'USD',
  defaultRiskPct: 1.0,
  contractSize: 100,
  tickSize: 0.01,
  tickValue: 1.0,
  leverage: 100,
  defaultSpread: 0.28,
  commissionPerLot: 7.0,
  maxDailyLossPct: 3.0,
  maxDrawdownPct: 10.0,
  displayTimezone: 'Africa/Casablanca',
  newsBlockMinutes: 30,
  telegramAlertsEnabled: false,
  brokerName: 'Standard XAUUSD (100 oz/lot)',
  enabledStrategies: {},
  indicatorParams: DEFAULT_INDICATOR_PARAMS,
  widgets: {
    showSessions: true,
    showMtfMatrix: true,
    showActiveSignal: true,
    showQuickRisk: true,
    showMacroCalendar: true,
    showMacroStrip: true,
  },
};

export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      enabledStrategies: { ...(parsed.enabledStrategies ?? {}) },
      indicatorParams: { ...DEFAULT_INDICATOR_PARAMS, ...(parsed.indicatorParams ?? {}) },
      widgets: { ...DEFAULT_SETTINGS.widgets, ...(parsed.widgets ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalJournal(): JournalEntry[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.journal);
    return raw ? (JSON.parse(raw) as JournalEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalJournal(entries: JournalEntry[]): void {
  try {
    localStorage.setItem(LS_KEYS.journal, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

export function loadLocalAnalyses(): AiAnalysisReport[] {
  try {
    const raw = localStorage.getItem(LS_KEYS.analyses);
    return raw ? (JSON.parse(raw) as AiAnalysisReport[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAnalyses(reports: AiAnalysisReport[]): void {
  try {
    localStorage.setItem(LS_KEYS.analyses, JSON.stringify(reports.slice(0, 25)));
  } catch {
    // Ignore quota errors
  }
}

// Firestore Cloud Sync Operations (strictly owner-scoped)
export async function fetchCloudJournal(uid: string): Promise<JournalEntry[]> {
  const path = `users/${uid}/journal`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<JournalEntry, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudJournalEntry(uid: string, entry: JournalEntry): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/journal/${safeId}`;
  try {
    const payload = {
      ownerId: uid,
      symbol: entry.symbol,
      direction: entry.direction,
      timeframe: entry.timeframe,
      setupTag: entry.setupTag.slice(0, 80),
      entryPrice: entry.entryPrice,
      stopLoss: entry.stopLoss,
      takeProfit: entry.takeProfit,
      exitPrice: entry.exitPrice ?? null,
      lotSize: entry.lotSize,
      status: entry.status,
      pnl: entry.pnl ?? null,
      rMultiple: entry.rMultiple ?? null,
      notes: entry.notes.slice(0, 2000),
      createdAt: entry.createdAt,
    };
    await setDoc(doc(db, 'users', uid, 'journal', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudJournalEntry(
  uid: string,
  entryId: string,
  patch: Partial<Pick<JournalEntry, 'setupTag' | 'stopLoss' | 'takeProfit' | 'exitPrice' | 'lotSize' | 'status' | 'pnl' | 'rMultiple' | 'notes'>>,
): Promise<void> {
  const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/journal/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'journal', safeId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudJournalEntry(uid: string, entryId: string): Promise<void> {
  const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/journal/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'journal', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudAnalyses(uid: string): Promise<AiAnalysisReport[]> {
  const path = `users/${uid}/aiAnalyses`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as AiAnalysisReport), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudAnalysis(uid: string, report: AiAnalysisReport): Promise<string> {
  const safeId = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/aiAnalyses/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'aiAnalyses', safeId), {
      ownerId: uid,
      symbol: report.symbol,
      timeframe: report.timeframe,
      currentPrice: report.currentPrice,
      overallBias: report.overallBias,
      confidenceLabel: report.confidenceLabel.slice(0, 80),
      dataStatus: report.dataStatus,
      confluenceSummary: report.confluenceSummary.slice(0, 2000),
      bullishScenario: report.bullishScenario.slice(0, 1500),
      bearishScenario: report.bearishScenario.slice(0, 1500),
      potentialEntryZone: report.potentialEntryZone.slice(0, 240),
      stopLoss: report.stopLoss.slice(0, 240),
      riskRewardRatio: report.riskRewardRatio.slice(0, 80),
      createdAt: report.createdAt,
      takeProfitLevels: report.takeProfitLevels.slice(0, 6),
      invalidationConditions: report.invalidationConditions.slice(0, 8),
      macroNewsImpact: report.macroNewsImpact.slice(0, 1500),
    });
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudAnalysis(uid: string, analysisId: string): Promise<void> {
  const safeId = analysisId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/aiAnalyses/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'aiAnalyses', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudSettings(uid: string): Promise<Partial<AppSettings> | null> {
  const path = `users/${uid}/preferences/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'settings'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      accountBalance: d.accountBalance,
      accountCurrency: d.accountCurrency,
      defaultRiskPct: d.defaultRiskPct,
      contractSize: d.contractSize,
      leverage: d.leverage,
      defaultSpread: d.defaultSpread,
      commissionPerLot: d.commissionPerLot,
      maxDailyLossPct: d.maxDailyLossPct,
      maxDrawdownPct: d.maxDrawdownPct,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSettings(uid: string, settings: AppSettings): Promise<void> {
  const path = `users/${uid}/preferences/settings`;
  try {
    await setDoc(doc(db, 'users', uid, 'preferences', 'settings'), {
      ownerId: uid,
      accountBalance: settings.accountBalance,
      accountCurrency: settings.accountCurrency,
      defaultRiskPct: settings.defaultRiskPct,
      contractSize: settings.contractSize,
      leverage: settings.leverage,
      defaultSpread: settings.defaultSpread,
      commissionPerLot: settings.commissionPerLot,
      maxDailyLossPct: settings.maxDailyLossPct,
      maxDrawdownPct: settings.maxDrawdownPct,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
