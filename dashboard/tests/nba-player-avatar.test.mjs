import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { NbaPlayerAvatar } = await loadModule('../../src/components/sports/NbaPlayerAvatar.tsx');
const { NbaPlayerSummary } = await loadModule('../../src/components/sports/NbaPlayerSummary.tsx');
const { NbaGameGroup } = await loadModule('../../src/components/sports/NbaGameGroup.tsx');
const feed = await loadModule('../../src/lib/nbaFeed.ts');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const headshot = 'https://a.espncdn.com/i/headshots/nba/players/full/100.png';

test('avatars reserve space, lazily load decorative photos and retain a silhouette for absent or untrusted sources', () => {
  const html = render(NbaPlayerAvatar, { src: headshot });
  assert.match(html, /src="https:\/\/a\.espncdn\.com\/i\/headshots\/nba\/players\/full\/100.png"/);
  assert.match(html, /width="26" height="26"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /alt=""/);
  assert.match(html, /aria-hidden="true"/);
  for (const src of [undefined, null, 'https://untrusted.example/player.png']) {
    const fallback = render(NbaPlayerAvatar, { src });
    assert.doesNotMatch(fallback, /<img/);
    assert.match(fallback, /subject-silhouette/);
    assert.match(fallback, /width:26px;height:26px/);
  }
});

test('a failed photo falls back to the silhouette and a different player can still load their photo', context => {
  let failedSource = null;
  context.mock.method(React, 'useState', () => [failedSource, value => { failedSource = value; }]);
  const photo = NbaPlayerAvatar({ src: headshot }).props.children;
  assert.equal(photo.type, 'img');
  photo.props.onError();
  const failed = render(NbaPlayerAvatar, { src: headshot });
  assert.doesNotMatch(failed, /<img/);
  assert.match(failed, /subject-silhouette/);
  const nextPhoto = headshot.replace('100.png', '101.png');
  const next = render(NbaPlayerAvatar, { src: nextPhoto });
  assert.ok(next.includes(nextPhoto));
  assert.match(next, /<img/);
});

test('a selected roster player carries the same photo into the player header alongside their name', () => {
  const team = { id: '8', name: 'Detroit Pistons', code: 'DET', logo: null };
  const matchup = { id: '1', startsAt: '2026-12-31T00:00Z', state: 'pre', season: 2027, away: { ...team, id: '3', code: 'NO', name: 'New Orleans Pelicans' }, home: team };
  const player = { id: '100', name: 'Test Player', shortName: 'T. Player', role: 'G', jersey: '1', status: '', teamId: '8', headshot };
  const group = render(NbaGameGroup, { game: matchup, rosters: { '2027:8': { players: [player], state: 'ready' } }, query: '', open: true, selected: 'espn-100', onToggle() {}, onSelect() {}, onRetry() {} });
  assert.ok(group.includes(headshot));
  assert.match(group, /aria-pressed="true"/);
  assert.match(group, /<strong>Test Player<\/strong>/);
  const profile = feed.rosterProfile({ player, matchup });
  const header = render(NbaPlayerSummary, { profile, games: [], metric: 'points', line: null, side: 'over' });
  assert.ok(header.includes(headshot));
  assert.match(header, /loading="eager"/);
  assert.match(header, /width="32" height="32"/);
  assert.match(header, /Test Player/);
});
