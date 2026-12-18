import { sendBotAction } from '../api/dashboard';
import type { BotCommand, BotStatus, EntryPriceRange } from '../types/bots';
import { validateEntryPriceRange } from './entryPrices';

export type StartReview = { bot: BotStatus; budget?: string; dailyLimit?: string; range?: EntryPriceRange | null };
export type PendingAction = { botId: string; action: BotCommand } | null;
type State = { confirmation: StartReview | null; pending: PendingAction; error: string };

/** Capture exactly the settings that will be submitted after review. */
export function createBotActions({ getBots, load, send = sendBotAction }: {
  getBots: () => BotStatus[]; load: () => Promise<void>; send?: typeof sendBotAction;
}) {
  let state: State = { confirmation: null, pending: null, error: '' };
  const listeners = new Set<() => void>();
  const publish = (updates: Partial<State>) => { state = { ...state, ...updates }; listeners.forEach(listener => listener()); };
  const submit = async (review: StartReview, action: BotCommand) => {
    publish({ confirmation: null, pending: { botId: review.bot.id, action }, error: '' });
    let sent = false;
    try {
      await send(review.bot.id, action, review.budget, review.dailyLimit, review.range, action === 'start' ? review.bot.settingsFingerprint : undefined);
      sent = true;
      await load();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bot action failed';
      publish({ error: sent ? `Command accepted, but the dashboard could not refresh: ${message}. Check bot health before trying again.` : message });
    } finally { publish({ pending: null }); }
  };
  const botAction = async (botId: string, action: BotCommand, budget?: string, dailyLimit?: string, range?: EntryPriceRange | null) => {
    if (state.pending || state.confirmation) return;
    publish({ error: '' });
    const bot = getBots().find(item => item.id === botId);
    if (!bot) { publish({ error: 'This bot is no longer available. Refresh the dashboard.' }); return; }
    if (action === 'start') {
      try {
        if (range) validateEntryPriceRange(range);
        if (bot.settingsError) throw new Error(bot.settingsError);
        if (bot.supportsTradeBudget) {
          budget = budget?.trim() ?? bot.settings?.tradeBudget ?? bot.tradeBudget ?? '';
          if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(budget) || !/[1-9]/.test(budget)) throw new Error('Enter a positive dollar budget with at most two decimal places.');
        }
        if (bot.mode === 'live') {
          dailyLimit = dailyLimit?.trim() ?? String(bot.settings?.dailyLiveOrderLimit ?? bot.dailyLiveOrderLimit ?? '');
          if (!/^\d+$/.test(dailyLimit) || !Number.isSafeInteger(Number(dailyLimit))) throw new Error('Enter a whole-number daily order limit, or select No daily cap.');
        }
      } catch (error) { publish({ error: error instanceof Error ? error.message : 'Invalid bot settings' }); return; }
    }
    const review: StartReview = { bot: JSON.parse(JSON.stringify(bot)), budget, dailyLimit, range: range ? { ...range } : range };
    if (action === 'start' && bot.mode === 'live') { publish({ confirmation: review }); return; }
    await submit(review, action);
  };
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    botAction,
    cancelStart: () => { if (!state.pending) publish({ confirmation: null }); },
    confirmStart: async () => {
      const review = state.confirmation;
      if (!review || state.pending) return;
      const current = getBots().find(bot => bot.id === review.bot.id);
      if (!current || current.settingsFingerprint !== review.bot.settingsFingerprint) {
        publish({ confirmation: null, error: 'Settings changed while you were reviewing. Open Start again to review the latest settings.' }); return;
      }
      await submit(review, 'start');
    },
  };
}
