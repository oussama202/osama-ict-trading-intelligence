export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1' | 'W1';

export type SymbolId = 'XAUUSD' | 'EURUSD' | 'GBPUSD' | 'NAS100' | 'BTCUSD';

export type DataSourceStatus = 'live' | 'delayed' | 'simulated' | 'unavailable';

export interface DataProvenance {
  status: DataSourceStatus;
  provider: string;
  symbol: string;
  delayNote: string;
  fetchedAt: string;
}

export interface Candle {
  time: number; // Unix timestamp in seconds (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: SymbolId;
  displayName: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  dailyHigh: number;
  dailyLow: number;
  previousClose: number;
  dailyChange: number;
  dailyChangePct: number;
  volume: number | null;
  timestamp: string;
  provenance: DataProvenance;
}

export interface MacroTicker {
  symbol: string;
  label: string;
  price: number | null;
  changePct: number | null;
  provenance: DataProvenance;
}

export interface IndicatorParams {
  rsiPeriod: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  smaPeriod: number;
  bbPeriod: number;
  bbStdDev: number;
  atrPeriod: number;
  ichimokuTenkan: number;
  ichimokuKijun: number;
  ichimokuSenkouB: number;
  volumeProfileBins: number;
}

export interface TimeValue {
  time: number;
  value: number;
}

export interface MacdPoint {
  time: number;
  macd: number;
  signal: number;
  histogram: number;
}

export interface BollingerPoint {
  time: number;
  upper: number;
  middle: number;
  lower: number;
}

export interface IchimokuPoint {
  time: number;
  tenkan: number | null;
  kijun: number | null;
  senkouA: number | null;
  senkouB: number | null;
  chikou: number | null;
}

export interface FibLevel {
  ratio: number;
  label: string;
  price: number;
  kind: 'retracement' | 'extension';
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  priceMid: number;
  volume: number;
  buyVolume: number;
  sellVolume: number;
  isPoc: boolean;
  inValueArea: boolean;
}

export interface TechnicalSummary {
  ema20: TimeValue[];
  ema50: TimeValue[];
  ema100: TimeValue[];
  ema200: TimeValue[];
  sma: TimeValue[];
  rsi: TimeValue[];
  macd: MacdPoint[];
  bollinger: BollingerPoint[];
  ichimoku: IchimokuPoint[];
  atr: TimeValue[];
  vwap: TimeValue[];
  fibs: {
    swingHigh: number;
    swingLow: number;
    direction: 'bullish' | 'bearish';
    levels: FibLevel[];
  };
  volumeProfile: {
    bins: VolumeProfileBin[];
    poc: number;
    vah: number;
    val: number;
  };
  latest: {
    close: number;
    ema20: number | null;
    ema50: number | null;
    ema100: number | null;
    ema200: number | null;
    sma: number | null;
    rsi: number | null;
    macd: number | null;
    macdSignal: number | null;
    macdHistogram: number | null;
    bbUpper: number | null;
    bbMiddle: number | null;
    bbLower: number | null;
    atr: number | null;
    vwap: number | null;
    tenkan: number | null;
    kijun: number | null;
    senkouA: number | null;
    senkouB: number | null;
    trendBias: 'Bullish' | 'Bearish' | 'Neutral';
  };
}

export interface SwingPoint {
  index: number;
  time: number;
  price: number;
  type: 'high' | 'low';
}

export interface StructureEvent {
  id: string;
  type: 'BOS' | 'CHoCH' | 'MSS';
  direction: 'bullish' | 'bearish';
  time: number;
  price: number;
  brokenIndex: number;
  originTime: number;
}

export interface PriceZone {
  id: string;
  kind: 'OB' | 'FVG' | 'Mitigation';
  direction: 'bullish' | 'bearish';
  startTime: number;
  endTime: number;
  top: number;
  bottom: number;
  midpoint: number;
  mitigated: boolean;
  label: string;
}

export interface LiquidityLevel {
  id: string;
  type: 'BSL' | 'SSL' | 'EQH' | 'EQL' | 'Inducement';
  price: number;
  time: number;
  swept: boolean;
  sweepTime?: number;
  touches: number;
  label: string;
}

export interface SmcAnalysis {
  bias: 'Bullish' | 'Bearish' | 'Ranging';
  swings: SwingPoint[];
  structureEvents: StructureEvent[];
  orderBlocks: PriceZone[];
  fairValueGaps: PriceZone[];
  mitigationBlocks: PriceZone[];
  liquidityLevels: LiquidityLevel[];
  liquiditySweeps: LiquidityLevel[];
  dealingRange: {
    high: number;
    low: number;
    equilibrium: number;
    zone: 'Premium' | 'Discount' | 'Equilibrium';
    positionPct: number;
  };
}

export interface SessionWindow {
  id: 'asian' | 'london' | 'new_york' | 'overlap';
  name: string;
  hoursUtc: string;
  active: boolean;
  volatility: 'Low' | 'High' | 'Peak';
  description: string;
}

export interface IctAnalysis {
  currentSession: SessionWindow;
  sessions: SessionWindow[];
  asianRange: {
    high: number;
    low: number;
    midpoint: number;
    startTime: number;
    endTime: number;
  } | null;
  killZones: {
    name: string;
    hoursUtc: string;
    active: boolean;
  }[];
  pdh: number | null;
  pdl: number | null;
  pwh: number | null;
  pwl: number | null;
  openingRange: {
    high: number;
    low: number;
    label: string;
  } | null;
  oteZone: {
    direction: 'bullish' | 'bearish';
    fib618: number;
    fib705: number;
    fib786: number;
    swingHigh: number;
    swingLow: number;
    inZone: boolean;
  };
  displacements: {
    time: number;
    direction: 'bullish' | 'bearish';
    bodySize: number;
    atrRatio: number;
  }[];
  judasSwing: {
    detected: boolean;
    direction: 'bullish_sweep' | 'bearish_sweep' | 'none';
    description: string;
    price?: number;
    time?: number;
  };
  silverBullet: {
    windowActive: boolean;
    activeWindowName: string;
    nextWindowUtc: string;
    setupReady: boolean;
    direction: 'bullish' | 'bearish' | 'none';
    note: string;
  };
  mssEvents: StructureEvent[];
}

export interface WaveLeg {
  label: string;
  startTime: number;
  endTime: number;
  startPrice: number;
  endPrice: number;
  delta: number;
  fibRatio: number | null;
  fibNote: string;
}

export interface WaveCount {
  id: string;
  kind: 'impulse' | 'corrective';
  direction: 'bullish' | 'bearish';
  title: string;
  legs: WaveLeg[];
  confidence: number;
  criteria: { label: string; passed: boolean; detail: string }[];
  invalidAt: number;
  targetZone: { low: number; high: number };
  summary: string;
}

export interface ElliottWaveAnalysis {
  primaryCount: WaveCount | null;
  alternativeCount: WaveCount | null;
  bullishScenario: string;
  bearishScenario: string;
  pivots: SwingPoint[];
  disclaimer: string;
}

export type SignalAction = 'BUY' | 'SELL' | 'WAIT / NO TRADE';

export interface TradingSignal {
  id: string;
  symbol: SymbolId;
  timeframe: Timeframe;
  action: SignalAction;
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskRewardTp1: number;
  riskRewardTp2: number;
  confidence: number;
  confidenceBreakdown: { factor: string; score: number; maxScore: number; note: string }[];
  supportingIndicators: string[];
  smcConfirmations: string[];
  invalidationConditions: string[];
  rationale: string;
  generatedAt: string;
  provenance: DataProvenance;
}

export interface AiAnalysisReport {
  id?: string;
  createdAt: string;
  symbol: SymbolId;
  timeframe: Timeframe;
  currentPrice: number;
  dataStatus: DataSourceStatus;
  overallBias: 'Bullish' | 'Bearish' | 'Neutral';
  confidenceLabel: string;
  higherTimeframeTrend: string;
  lowerTimeframeConfirmation: string;
  liquidityLevels: string[];
  keySupport: string[];
  keyResistance: string[];
  bullishScenario: string;
  bearishScenario: string;
  noTradeScenario?: string;
  whyWait?: string;
  potentialEntryZone: string;
  stopLoss: string;
  takeProfitLevels: string[];
  riskRewardRatio: string;
  invalidationConditions: string[];
  confluenceSummary: string;
  macroNewsImpact: string;
  caveat: string;
}

export interface RiskInputs {
  accountBalance: number;
  accountCurrency: 'USD' | 'EUR' | 'GBP' | 'CHF' | 'JPY';
  riskPct: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  contractSize: number;
  tickSize: number;
  tickValue: number;
  leverage: number;
  commissionPerLot: number;
  maxDailyLossPct: number;
  maxDrawdownPct: number;
}

export interface RiskOutputs {
  direction: 'LONG' | 'SHORT' | 'INVALID';
  stopDistance: number;
  targetDistance: number;
  recommendedLots: number;
  ouncesExposure: number;
  notionalExposure: number;
  maxFinancialRisk: number;
  commissionCost: number;
  totalRiskWithCosts: number;
  potentialProfit: number;
  netProfitAfterCosts: number;
  riskRewardRatio: number;
  requiredMargin: number;
  marginUtilizationPct: number;
  maxDailyLossAmount: number;
  maxDrawdownAmount: number;
  tradesBeforeDailyLimit: number;
  tradesBeforeMaxDrawdown: number;
  warnings: string[];
}

export type BacktestStrategyId =
  | 'ema_rsi_trend'
  | 'smc_ob_fvg'
  | 'bollinger_mean_rev'
  | 'macd_atr_momentum';

export interface BacktestConfig {
  strategy: BacktestStrategyId;
  timeframe: Timeframe;
  initialCapital: number;
  riskPerTradePct: number;
  stopAtrMultiplier: number;
  takeProfitR: number;
  spreadDollars: number;
  commissionPerLot: number;
  slippageDollars: number;
}

export interface BacktestTrade {
  id: number;
  entryTime: number;
  exitTime: number;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  lots: number;
  grossPnl: number;
  costs: number;
  netPnl: number;
  rMultiple: number;
  reason: 'TP' | 'SL' | 'EXIT';
}

export interface BacktestResult {
  config: BacktestConfig;
  totalTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  netProfit: number;
  netReturnPct: number;
  maxDrawdownDollars: number;
  maxDrawdownPct: number;
  averageRR: number;
  sharpeEstimate: number;
  expectancy: number;
  totalCosts: number;
  equityCurve: TimeValue[];
  trades: BacktestTrade[];
}

export interface EconomicEvent {
  id: string;
  dateUtc: string;
  timeUtc: string;
  title: string;
  category: 'CPI' | 'PCE' | 'NFP' | 'FOMC' | 'Rates' | 'Jobs' | 'GDP' | 'Yields' | 'DXY';
  impact: 'High' | 'Medium' | 'Low';
  currency: 'USD' | 'GLOBAL';
  actual: string | null;
  forecast: string;
  previous: string;
  goldImpactBias: 'Inverse USD' | 'Inverse Yields' | 'Safe-Haven Bidirectional' | 'Rate-Path Sensitive';
  explanation: string;
}

export interface JournalEntry {
  id: string;
  createdAt: string;
  symbol: SymbolId;
  direction: 'LONG' | 'SHORT';
  timeframe: Timeframe;
  setupTag: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice: number | null;
  lotSize: number;
  status: 'OPEN' | 'WIN' | 'LOSS' | 'BREAKEVEN';
  pnl: number | null;
  rMultiple: number | null;
  notes: string;
  ownerId?: string;
  // Local-enriched OSAMA ICT journal fields (kept compatible with deployed Firestore rules)
  strategy?: string;
  session?: string;
  setupScore?: number | null;
  mistakes?: string;
  disciplineRating?: number | null;
  screenshotDataUrl?: string | null;
}

export interface AppSettings {
  accountBalance: number;
  accountCurrency: 'USD' | 'EUR' | 'GBP' | 'CHF' | 'JPY';
  defaultRiskPct: number;
  contractSize: number;
  tickSize: number;
  tickValue: number;
  leverage: number;
  defaultSpread: number;
  commissionPerLot: number;
  maxDailyLossPct: number;
  maxDrawdownPct: number;
  displayTimezone: string;
  newsBlockMinutes: number;
  telegramAlertsEnabled: boolean;
  brokerName: string;
  enabledStrategies: Record<string, boolean>;
  indicatorParams: IndicatorParams;
  widgets: {
    showSessions: boolean;
    showMtfMatrix: boolean;
    showActiveSignal: boolean;
    showQuickRisk: boolean;
    showMacroCalendar: boolean;
    showMacroStrip: boolean;
  };
}

export interface MtfRow {
  timeframe: Timeframe;
  role: string;
  bias: 'Bullish' | 'Bearish' | 'Neutral';
  structure: 'Bullish' | 'Bearish' | 'Ranging';
  rsi: number | null;
  emaAlignment: 'Bullish' | 'Bearish' | 'Mixed';
  signal: SignalAction;
  confidence: number;
  lastClose: number;
  provenance: DataProvenance;
}

export type PageId =
  | 'dashboard'
  | 'live-chart'
  | 'structure'
  | 'liquidity'
  | 'fvgs'
  | 'order-blocks'
  | 'scanner'
  | 'technical'
  | 'smc'
  | 'ict'
  | 'elliott'
  | 'ai-analyst'
  | 'signals'
  | 'risk'
  | 'backtesting'
  | 'calendar'
  | 'journal'
  | 'analytics'
  | 'settings';
