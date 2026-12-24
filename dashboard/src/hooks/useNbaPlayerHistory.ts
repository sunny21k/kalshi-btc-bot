import React from 'react';
import { fetchNbaHistoryScope, type HistoryProgress } from '../api/nba';
import { rosterProfile } from '../lib/nbaFeed';
import type { NbaProfile, NbaSelection, ResearchSeasonScope } from '../types/sports';

export function useNbaPlayerHistory(selection: NbaSelection | null, season: ResearchSeasonScope = selection?.matchup.season ?? 0) {
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<{ key: string; profile: NbaProfile | null; loading: boolean; error: string; warning: string; progress: HistoryProgress | null }>({ key: '', profile: null, loading: false, error: '', warning: '', progress: null });
  const key = selection ? `${selection.player.id}:${selection.matchup.id}:${season}` : '';
  React.useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    const profile = rosterProfile(selection);
    setState({ key, profile, loading: true, error: '', warning: '', progress: null });
    void fetchNbaHistoryScope(selection, controller.signal, attempt > 0, season, progress => {
      if (!controller.signal.aborted) setState(previous => ({ ...previous, progress }));
    }).then(({ games, warning }) => {
      if (!controller.signal.aborted) setState({ key, profile: { ...profile, games }, loading: false, error: '', warning, progress: null });
    }).catch(error => { if (!controller.signal.aborted) setState({ key, profile, loading: false, error: error instanceof Error ? error.message : 'Player history unavailable.', warning: '', progress: null }); });
    return () => controller.abort();
  }, [key, attempt]);
  const visible = state.key === key ? state : { key, profile: selection ? rosterProfile(selection) : null, loading: !!selection, error: '', warning: '', progress: null };
  return { ...visible, reload: () => setAttempt(value => value + 1) };
}
