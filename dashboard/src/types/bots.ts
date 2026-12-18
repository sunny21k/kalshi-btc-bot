type ErrorDetail = { message: string; type: string; source: string; at: string; active: boolean; recoveredAt?: string | null };
export type RuleCheck = { key: string; label: string; state: 'pass' | 'fail' | 'unknown' | 'skip'; actual: string; expected: string };
export type RuleEvaluation = {
  at: string; ticker?: string | null; rules: EntryRule[];
  rows: Array<{ ruleId: string; selected: boolean; matched: boolean; checks: RuleCheck[] }>;
  checks: RuleCheck[]; selectedRuleId: string | null; decision: string; reason: string;
};
export type BotRules = {
  schemaVersion: number;
  botId: string;
  mode: string;
  fingerprint: string;
  sections: Array<{ title: string; items: Array<{ label: string; detail: string }> }>;
  source: 'running' | 'current';
  matchesCurrent?: boolean;
  runningWithoutSnapshot?: boolean;
};
export type BotRuntime = {
  state: 'healthy' | 'degraded' | 'stale' | 'starting' | 'stopped';
  processAlive: boolean;
  managed: boolean;
  pid?: number;
  stage?: string;
  heartbeatAt?: string;
  heartbeatAgeSeconds?: number | null;
  staleAfterSeconds?: number;
  priceAgeSeconds?: number | null;
  price?: { value: string; at: string } | null;
  market?: {
    ticker?: string | null; at?: string; closeAt?: string | null;
    secondsRemaining?: number | string | null; priceDifference?: string | null;
    yesAsk?: string | null; noAsk?: string | null; spread?: string | null;
  };
  decision?: { action: string; reason: string; side?: string; strategy?: string; at: string } | null;
  ruleEvaluation?: RuleEvaluation | null;
  settings?: { entryRules?: EntryRule[] | null; entryChecks?: EntryChecks; pollSeconds?: number; scalpSettings?: ScalpSettings };
  blockers: string[];
  dailyAttempts?: number | null;
  dailyLimit?: number | null;
  lastApiError?: ErrorDetail | null;
  lastError?: ErrorDetail | null;
};

export type BotStatus = {
  supportsSettings?: boolean;
  settings?: BotPreferences;
  settingsDefaults?: BotPreferences;
  settingsFingerprint?: string;
  settingsError?: string | null;
  supportsEntryPriceRange?: boolean;
  entryPriceRange?: EntryPriceRange | null;
  entryPriceDefaults?: Array<EntryPriceRange & { label: string }>;
  entryPriceError?: string | null;
  rules?: BotRules;
  runtime?: BotRuntime;
  id: string;
  name: string;
  mode: string;
  description: string;
  running: boolean;
  pid: number | null;
  returnCode: number | null;
  logFile: string;
  supportsTradeBudget?: boolean;
  tradeBudget?: string | null;
  dailyLiveOrderLimit?: number;
};

export type BotCommand = 'start' | 'stop';
export type EntryPriceRange = { min: string; max: string };
export type EntryRule = {
  id: string; name: string; enabled: boolean; maxMinutesLeft: string; minBtcDistance: string;
  side: 'BOTH' | 'YES' | 'NO'; priceRange: EntryPriceRange; requireDirection: boolean;
};
export type EntryChecks = {
  maxSpreadCents: string; minSecondsRemaining: string; confirmationPolls: number;
  maxAskChaseCents: string; maxReversalDollars: string; requireMomentum: boolean;
};
export type ScalpSettings = {
  contracts: number; allowedSides: Array<'YES' | 'NO'>; cooldownSeconds: string;
  minSecondsRemaining: string; stopLossDollars: string; trailingActivationDollars: string; trailingGivebackDollars: string;
};
export type BotPreferences = {
  entryRules: EntryRule[]; entryPriceRange: EntryPriceRange | null;
  tradeBudget?: string; dailyLiveOrderLimit?: number; paperStopLossCents?: string;
  pollSeconds?: number; entryChecks?: EntryChecks; scalpSettings?: ScalpSettings;
};
export type BotAction = (botId: string, action: BotCommand, tradeBudget?: string, dailyLiveOrderLimit?: string, entryPriceRange?: EntryPriceRange | null) => void;

export type TabId = 'btc15_paper' | 'btc15_dual_paper' | 'btc15_direction_paper' | 'btc15_live' | 'btc15_dual_live' | 'btc15_no_live' | 'scalp_paper' | 'shadow';
