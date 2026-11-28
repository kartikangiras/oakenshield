import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentsOf, languageOf, namesOf } from '../src/agents.ts';
import { SCENARIOS, scenarioOf } from '../src/scenarios.ts';
import { driverOf } from '../src/venue.ts';

const today = new Date('2026-11-28T19:00:00Z');

test('every scenario is its own experiment: its own flag in its own environment', () => {
  const briefs = SCENARIOS.map(s => s.brief({ today }));
  assert.equal(new Set(SCENARIOS.map(s => s.id)).size, SCENARIOS.length);
  assert.equal(new Set(briefs.map(b => b.flag)).size, briefs.length);
  assert.equal(new Set(briefs.map(b => b.environment)).size, briefs.length);
  for (const b of briefs) {
    assert.deepEqual(b.rule, { min_per_arm: 240, win_above: 0.95, harm_below: 0.05 });
    assert.ok(b.risk && b.risk.max_loss > 0 && b.risk.over === 100, 'it trades under a loss limit');
    assert.deepEqual(languageOf(b).assets, driverOf(b.venue).kind === 'polymarket' ? languageOf(b).assets : b.venue.assets);
  }
});

test('a stock scenario replays the last six days and its agents see nothing from them', () => {
  const b = scenarioOf('us-large-caps')!.brief({ today });
  assert.deepEqual(b.venue.replay, { from: '2026-11-22', to: '2026-11-28' });
  assert.equal(b.past.end, '2026-11-22', 'what the agents study ends where the replay begins');
  assert.ok(b.past.held_hours < b.past.hours);
  assert.equal(driverOf(b.venue).source, 'yahoo');
  assert.equal(driverOf(b.venue).leader, 'spy');
});

test('a desk names its own assets and the brief speaks of those', () => {
  const b = scenarioOf('us-sectors')!.brief({ assets: ['xlk', 'xle'], today });
  assert.deepEqual(b.venue.assets, ['xlk', 'xle']);
  assert.match(b.venue.about, /two US sector funds \(xlk, xle\)/);
  assert.deepEqual(languageOf(b).assets, ['xlk', 'xle']);
  assert.equal(scenarioOf('no-such-venue'), undefined);
});

test('the agents carry the names a brief gives them, and the keys Flagsmith knows never change', () => {
  const b = scenarioOf('crypto-spot')!.brief({ today });
  assert.deepEqual(namesOf(b), { control: 'Coin', agent_a: 'Flagbearer', agent_b: 'Turncoat' });
  const named = { ...b, agents: { agent_b: { name: 'Mean reverter', conviction: 'Fade every move.' } }, control: { name: 'Dice' } };
  assert.deepEqual(namesOf(named), { control: 'Dice', agent_a: 'Flagbearer', agent_b: 'Mean reverter' });
  const agents = agentsOf(named);
  assert.deepEqual(Object.keys(agents), ['agent_a', 'agent_b']);
  assert.equal(agents.agent_b.conviction, 'Fade every move.');
  assert.equal(agents.agent_b.stance, agentsOf(b).agent_b.stance, 'what the brief leaves out keeps its default');
});
