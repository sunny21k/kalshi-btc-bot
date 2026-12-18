import React from 'react';
import type { BotStatus } from '../types/bots';
import { createBotActions } from '../lib/botActions';

export function useBotActions(bots: BotStatus[], load: () => Promise<void>) {
  const current = React.useRef({ bots, load });
  current.current = { bots, load };
  const [actions] = React.useState(() => createBotActions({ getBots: () => current.current.bots, load: () => current.current.load() }));
  const state = React.useSyncExternalStore(actions.subscribe, actions.getSnapshot, actions.getSnapshot);
  return { botAction: actions.botAction, actionError: state.error, confirmation: state.confirmation,
    pendingAction: state.pending, confirmStart: actions.confirmStart, cancelStart: actions.cancelStart };
}
