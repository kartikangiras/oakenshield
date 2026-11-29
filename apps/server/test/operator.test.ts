import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Operator } from '../src/operator.ts';

const env = { name: 'Desk', key: 'test-key' };
const row = (name: string, enabled: boolean, value: unknown = null) => ({ feature: { name }, enabled, feature_state_value: value });

describe('the desk operator in Flagsmith', () => {
  it('reads the kill switch and the seat switches, and treats a switch that does not exist as on', async () => {
    const op = new Operator(env, async url => (url.endsWith('/flags/') ? [row('desk_open', true), row('desk_turncoat', false), row('desk_dealer', true)] : {}));
    const f = await op.flags();
    assert.equal(f?.open, true);
    assert.deepEqual(f?.seats, { agent_a: true, agent_b: false, control: true });
    assert.equal(f?.dealer, true);
  });

  it('is open with every seat on and no dealer without an environment, and says nothing when Flagsmith fails', async () => {
    assert.equal(await new Operator(null).flags(), null);
    assert.equal(await new Operator(env, async () => { throw new Error('down'); }).flags(), null);
  });

  it('deals a market once, from the dealer value of the market as an identity, and asks again after a failure', async () => {
    const asked: string[] = [];
    let fail = true;
    const op = new Operator(env, async url => {
      asked.push(url);
      if (fail) { fail = false; throw new Error('down'); }
      return { flags: [row('desk_dealer', true, url.includes('aapl') ? 'agent_b' : 'control')] };
    });
    assert.equal(await op.deal('aapl-5m-1'), null);
    assert.equal(await op.deal('aapl-5m-1'), 'agent_b');
    assert.equal(await op.deal('aapl-5m-1'), 'agent_b');
    assert.equal(asked.length, 2);
    assert.deepEqual(await op.dealAll(['btc-updown-5m-1', 'aapl-5m-1']), ['control', 'agent_b']);
    assert.ok(asked.at(-1)!.endsWith('/identities/?identifier=btc-updown-5m-1'));
  });

  it('ignores a dealer value that is not a seat', async () => {
    const op = new Operator(env, async () => ({ flags: [row('desk_dealer', true, 'someone_else')] }));
    assert.equal(await op.deal('m'), null);
  });
});
