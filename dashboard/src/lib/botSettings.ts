import type { BotPreferences, EntryRule, EntryChecks, ScalpSettings } from '../types/bots';
import { entryRangeFromPercent, pricePercent, type EntryPriceDraft } from './entryPrices';

export type RuleDraft = Omit<EntryRule, 'priceRange'> & { minPercent: string; maxPercent: string };
export type EntryChecksDraft = Omit<EntryChecks, 'confirmationPolls'> & { confirmationPolls: string };
export type ScalpSettingsDraft = Omit<ScalpSettings, 'contracts'> & { contracts: string };
export type SettingsDraft = { rules: RuleDraft[]; tradeBudget: string; dailyLimit: string; noDailyCap: boolean;
  entryPrices: EntryPriceDraft; paperStopLossCents: string; pollSeconds: string; entryChecks: EntryChecksDraft; scalpSettings: ScalpSettingsDraft };

export function settingsDraft(settings: BotPreferences): SettingsDraft {
  return {
    rules: settings.entryRules.map(({ priceRange, ...rule }) => ({ ...rule, minPercent: pricePercent(priceRange.min), maxPercent: pricePercent(priceRange.max) })),
    tradeBudget: settings.tradeBudget ?? '1.00', dailyLimit: String(settings.dailyLiveOrderLimit || 30),
    noDailyCap: settings.dailyLiveOrderLimit === 0,
    paperStopLossCents: settings.paperStopLossCents ?? '13.00',
    pollSeconds: String(settings.pollSeconds ?? 5),
    entryChecks: { maxSpreadCents: '3.00', minSecondsRemaining: '30.00', maxAskChaseCents: '5.00',
      maxReversalDollars: '10.00', requireMomentum: true, ...settings.entryChecks, confirmationPolls: String(settings.entryChecks?.confirmationPolls ?? 3) },
    scalpSettings: { cooldownSeconds: '30.00',
      minSecondsRemaining: '90.00', stopLossDollars: '0.03', trailingActivationDollars: '0.03', trailingGivebackDollars: '0.01',
      ...settings.scalpSettings, allowedSides: [...(settings.scalpSettings?.allowedSides ?? ['YES', 'NO'])], contracts: String(settings.scalpSettings?.contracts ?? 1) },
    entryPrices: { useDefaults: !settings.entryPriceRange, min: settings.entryPriceRange ? pricePercent(settings.entryPriceRange.min) : '1', max: settings.entryPriceRange ? pricePercent(settings.entryPriceRange.max) : '99' },
  };
}

export function newRule(botId: string, id = `rule-${crypto.randomUUID()}`): RuleDraft {
  return { id, name: 'New rule', enabled: true, maxMinutesLeft: '4', minBtcDistance: '10',
    side: ['btc15_paper', 'btc15_no_live'].includes(botId) ? 'NO' : 'BOTH', minPercent: botId === 'scalp_paper' ? '1' : '75',
    maxPercent: botId === 'scalp_paper' ? '99' : '92', requireDirection: false };
}

export function draftEntryRules(draft: SettingsDraft): EntryRule[] {
  return draft.rules.map(({ minPercent, maxPercent, ...rule }) => ({ ...rule,
    priceRange: { min: minPercent.trim() ? String(Number(minPercent) / 100) : '', max: maxPercent.trim() ? String(Number(maxPercent) / 100) : '' },
  }));
}

export function serializeSettings(draft: SettingsDraft, original: BotPreferences): BotPreferences {
  if (draft.rules.length > 20) throw new Error('Use at most 20 entry rules.');
  const seen = new Set<string>();
  const entryRules = draft.rules.map(rule => {
    if (!rule.name.trim() || rule.name.trim().length > 60 || /[\x00-\x1f]/.test(rule.name)) throw new Error('Each rule needs a name of 1–60 characters.');
    if (seen.has(rule.id)) throw new Error('Rule IDs must be unique.');
    seen.add(rule.id);
    for (const [label, raw, min, max] of [['Minutes remaining', rule.maxMinutesLeft, .01, 15], ['BTC distance', rule.minBtcDistance, 0, 10000000]] as const) {
      if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw.trim()) || Number(raw) < min || Number(raw) > max) throw new Error(`${label} must be between ${min} and ${max}, with at most two decimal places.`);
    }
    const { minPercent, maxPercent, ...value } = rule;
    return { ...value, name: rule.name.trim(), priceRange: entryRangeFromPercent({ useDefaults: false, min: minPercent, max: maxPercent })! };
  });
  const settings: BotPreferences = { entryRules, entryPriceRange: 'tradeBudget' in original ? null : entryRangeFromPercent(draft.entryPrices) };
  if ('tradeBudget' in original) {
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(draft.tradeBudget.trim()) || Number(draft.tradeBudget) <= 0) throw new Error('Enter a positive entry budget with at most two decimal places.');
    settings.tradeBudget = draft.tradeBudget.trim();
  }
  if ('dailyLiveOrderLimit' in original) {
    if (!draft.noDailyCap && (!/^\d+$/.test(draft.dailyLimit.trim()) || !Number.isSafeInteger(Number(draft.dailyLimit)) || Number(draft.dailyLimit) < 1)) throw new Error('Enter a whole-number daily order limit or select No daily cap.');
    settings.dailyLiveOrderLimit = draft.noDailyCap ? 0 : Number(draft.dailyLimit);
  }
  if ('paperStopLossCents' in original) {
    const raw = draft.paperStopLossCents.trim();
    if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw) || Number(raw) < 0 || Number(raw) > 100) throw new Error('Stop loss must be 0–100 cents, with at most two decimal places.');
    settings.paperStopLossCents = Number(raw).toFixed(2);
  }
  if ('pollSeconds' in original) settings.pollSeconds = wholeNumber(draft.pollSeconds, 'Poll interval', 1, 60);
  if ('entryChecks' in original) settings.entryChecks = {
    maxSpreadCents: decimalValue(draft.entryChecks.maxSpreadCents, 'Maximum spread', 0, 100),
    minSecondsRemaining: decimalValue(draft.entryChecks.minSecondsRemaining, 'Entry cutoff', 0, 899),
    confirmationPolls: wholeNumber(draft.entryChecks.confirmationPolls, 'Confirmation polls', 1, 100),
    maxAskChaseCents: decimalValue(draft.entryChecks.maxAskChaseCents, 'Maximum ask increase', 0, 100),
    maxReversalDollars: decimalValue(draft.entryChecks.maxReversalDollars, 'Maximum BTC reversal', .01, 1000000),
    requireMomentum: draft.entryChecks.requireMomentum,
  };
  if ('scalpSettings' in original) {
    const value = draft.scalpSettings;
    if (!value.allowedSides.length || new Set(value.allowedSides).size !== value.allowedSides.length || value.allowedSides.some(side => !['YES', 'NO'].includes(side))) throw new Error('Choose at least one scalp side.');
    settings.scalpSettings = {
      contracts: wholeNumber(value.contracts, 'Scalp contracts', 1, 100000), allowedSides: (['YES', 'NO'] as const).filter(side => value.allowedSides.includes(side)),
      cooldownSeconds: decimalValue(value.cooldownSeconds, 'Scalp cooldown', 0, 3600),
      minSecondsRemaining: decimalValue(value.minSecondsRemaining, 'Scalp entry cutoff', 0, 900),
      stopLossDollars: decimalValue(value.stopLossDollars, 'Scalp stop loss', .01, 1000000),
      trailingActivationDollars: decimalValue(value.trailingActivationDollars, 'Trailing activation', .01, 1000000),
      trailingGivebackDollars: decimalValue(value.trailingGivebackDollars, 'Trailing giveback', .01, 1000000),
    };
  }
  return settings;
}

function decimalValue(raw: string, label: string, min: number, max: number): string {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw.trim()) || !Number.isFinite(Number(raw)) || Number(raw) < min || Number(raw) > max) throw new Error(`${label} must be between ${min} and ${max}, with at most two decimal places.`);
  return Number(raw).toFixed(2);
}

function wholeNumber(raw: string, label: string, min: number, max: number): number {
  if (!/^\d+$/.test(raw.trim()) || !Number.isSafeInteger(Number(raw)) || Number(raw) < min || Number(raw) > max) throw new Error(`${label} must be a whole number from ${min} to ${max}.`);
  return Number(raw);
}

export function reorderRule(rules: RuleDraft[], index: number, movement: -1 | 1): RuleDraft[] {
  const target = index + movement;
  if (index < 0 || index >= rules.length || target < 0 || target >= rules.length) return rules;
  const next = [...rules];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
