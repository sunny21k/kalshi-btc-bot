import React from 'react';
import { fetchNbaRoster, fetchNbaSlate } from '../api/nba';
import type { NbaMatchup, NbaRoster } from '../types/sports';

type State = { date: string; games: NbaMatchup[]; rosters: Record<string, NbaRoster>; loading: boolean; error: string };
export function useNbaSchedule(date: string) {
  const [attempt, setAttempt] = React.useState(0);
  const [state, setState] = React.useState<State>({ date, games: [], rosters: {}, loading: true, error: '' });
  React.useEffect(() => {
    const controller = new AbortController(), { signal } = controller;
    setState({ date, games: [], rosters: {}, loading: true, error: '' });
    void (async () => {
      try {
        const games = await fetchNbaSlate(date, signal, attempt > 0);
        if (signal.aborted) return;
        const teams = [...new Map(games.flatMap(game => [game.away, game.home].map(team => [`${game.season}:${team.id}`, { team, season: game.season }] as const))).entries()];
        setState({ date, games, rosters: Object.fromEntries(teams.map(([key]) => [key, { players: [], state: 'loading' as const }])), loading: false, error: '' });
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(4, teams.length) }, async () => {
          while (!signal.aborted) {
            const entry = teams[next++];
            if (!entry) return;
            const [key, { team, season }] = entry;
            let roster: NbaRoster;
            try { roster = { players: await fetchNbaRoster(team.id, season, signal, attempt > 0), state: 'ready' }; }
            catch (error) { roster = { players: [], state: 'error', error: error instanceof Error ? error.message : 'Roster unavailable.' }; }
            if (!signal.aborted) setState(current => ({ ...current, rosters: { ...current.rosters, [key]: roster } }));
          }
        }));
      } catch (error) { if (!signal.aborted) setState({ date, games: [], rosters: {}, loading: false, error: error instanceof Error ? error.message : 'NBA schedule unavailable.' }); }
    })();
    return () => controller.abort();
  }, [date, attempt]);
  const visible = state.date === date ? state : { date, games: [], rosters: {}, loading: true, error: '' };
  return { ...visible, reload: () => setAttempt(value => value + 1) };
}
