import React from 'react';
import { fetchNbaHistory } from '../api/nba';
import { rosterProfile } from '../lib/nbaFeed';
import type { NbaProfile, NbaSelection } from '../types/sports';

export function useNbaPlayerHistory(selection: NbaSelection | null, season = selection?.matchup.season ?? 0) {
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<{ key: string; profile: NbaProfile | null; loading: boolean; error: string }>({ key: '', profile: null, loading: false, error: '' });
  const key = selection ? `${selection.player.id}:${selection.matchup.id}:${season}` : '';
  React.useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    const profile = rosterProfile(selection);
    setState({ key, profile, loading: true, error: '' });
    void fetchNbaHistory(selection, controller.signal, attempt > 0, season).then(games => {
      if (!controller.signal.aborted) setState({ key, profile: { ...profile, games }, loading: false, error: '' });
    }).catch(error => { if (!controller.signal.aborted) setState({ key, profile, loading: false, error: error instanceof Error ? error.message : 'Player history unavailable.' }); });
    return () => controller.abort();
  }, [key, attempt]);
  const visible = state.key === key ? state : { key, profile: selection ? rosterProfile(selection) : null, loading: !!selection, error: '' };
  return { ...visible, reload: () => setAttempt(value => value + 1) };
}
