/**
 * Future MT5 Execution Bridge Contract — SIGNAL-ONLY BY DEFAULT.
 * No live orders are ever executed unless an authorized backend bridge is
 * explicitly configured, validated, and manually unlocked by the user.
 */
export interface Mt5SafetyConfig {
  executionEnabled: false | boolean;
  explicitUserAuthorization: boolean;
  maxPositionLots: number;
  maxDailyLossPct: number;
  preventDuplicateOrders: boolean;
  requireBrokerSpecValidation: boolean;
  emergencyStopEngaged: boolean;
}

export interface Mt5ExecutionLogEntry {
  id: string;
  timestamp: string;
  tradeId: string;
  symbol: string;
  action: 'BUY' | 'SELL';
  lots: number;
  status: 'BLOCKED_SIGNAL_ONLY' | 'REJECTED_SAFETY' | 'QUEUED';
  reason: string;
}

export const DEFAULT_MT5_SAFETY_CONFIG: Mt5SafetyConfig = {
  executionEnabled: false,
  explicitUserAuthorization: false,
  maxPositionLots: 0.5,
  maxDailyLossPct: 2.0,
  preventDuplicateOrders: true,
  requireBrokerSpecValidation: true,
  emergencyStopEngaged: true,
};

export function evaluateMt5ExecutionGate(cfg: Mt5SafetyConfig, requestedLots: number): { allowed: boolean; reason: string } {
  if (!cfg.executionEnabled) {
    return { allowed: false, reason: 'Signal-only mode active: live MT5 execution is disabled.' };
  }
  if (cfg.emergencyStopEngaged) {
    return { allowed: false, reason: 'Emergency kill-switch is engaged.' };
  }
  if (!cfg.explicitUserAuthorization) {
    return { allowed: false, reason: 'Explicit user authorization is required before execution.' };
  }
  if (requestedLots > cfg.maxPositionLots) {
    return { allowed: false, reason: `Requested ${requestedLots} lots exceeds max safety limit (${cfg.maxPositionLots}).` };
  }
  return { allowed: true, reason: 'All safety checks passed.' };
}
