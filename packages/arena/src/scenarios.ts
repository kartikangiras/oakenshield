/*
 * The scenarios: ready made briefs a desk starts from. Each one names a venue, its assets, what
 * a paper trade costs there and the limits it trades under. The experiment is the same in all of
 * them: two playbooks and a coin, one flag, one rule fixed before the start, read once.
 * `init` writes a scenario's brief into a new directory; from there it is the desk's to edit.
 */
import type { Brief } from './agents.ts';
import type { Asset } from './playbook.ts';

export interface Scenario {
  id: string;
  title: string;
  /** One line for the catalogue. */
  about: string;
  /** When its markets trade, and how. */
  runs: string;
  /** The brief, for the assets asked for or the scenario's own. `today` is the day it is written. */
  brief(o?: { assets?: Asset[]; today?: Date }): Brief;
}

const DAY = 86_400_000;
const date = (d: Date) => d.toISOString().slice(0, 10);
const list = (assets: Asset[]) => assets.join(', ');
const count = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);

/** What every scenario shares: the metrics, the rule and the split. */
const shared = {
  event: { key: 'trade_won', name: 'Trade won' },
  guardrails: [{ key: 'trade_placed', name: 'Trade placed' }],
  watch: [{ key: 'paper_profit', name: 'Paper profit per market (dollars)', aggregation: 'mean' as const }],
  placed: 'trade_placed',
  rule: { min_per_arm: 240, win_above: 0.95, harm_below: 0.05 },
  split: { agent_a: 33, agent_b: 33 },
};

/*
 * The loss limits are sized on recorded prices: a coin trading a scenario's past markets, 780 at
 * a time as an experiment does, lost more than the limit over 100 settled markets in fewer than
 * one run in a thousand. A version that trips it is losing in a way chance does not explain.
 * The cost of a trade on crypto spot is a large desk's: at a retail rate of a tenth of a percent
 * a side, a round trip costs more than the usual five minute move and nothing can win.
 */

/**
 * A stock scenario is a replay: the feed keeps one minute prices for 30 days, and the exchange
 * is open six and a half hours a day. The agents study the three weeks before the last six
 * days and never see those; the experiment then trades them. Run on a market day with
 * `replay` taken out of the brief, the same brief trades the live session.
 */
function sessions(today: Date): { replay: { from: string; to: string }; past: Brief['past'] } {
  const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const from = new Date(to.getTime() - 6 * DAY);
  return { replay: { from: date(from), to: date(to) }, past: { hours: 20 * 24, held_hours: 5 * 24, end: date(from) } };
}

const stocks = (o: { id: string; title: string; about: string; flag: string; environment: string; name: string; goal: string; assets: Asset[]; what: string; moves: string; risk: Brief['risk'] }): Scenario => ({
  id: o.id, title: o.title, about: o.about,
  runs: 'A replay of the last recorded sessions now; the live session from 10:35 to 15:55 New York time on market days.',
  brief({ assets = o.assets, today = new Date() } = {}) {
    const s = sessions(today);
    return {
      name: o.name, flag: o.flag, environment: o.environment, goal: o.goal, ...shared,
      venue: {
        kind: 'position', source: 'yahoo', leader: 'spy', assets, stake: 10_000, cost_bps: 1, replay: s.replay,
        about: `Five minute markets on ${count(assets.length)} ${o.what} (${list(assets)}), built from the one minute prices of the regular session in New York. Every five minutes from 10:35 to 15:55 each of them gets a market. It resolves Up when its price at the end of the five minutes is at or above its price at the start (a tie is Up), otherwise Down. The trader opens a position of 10,000 paper dollars as the market opens, long for Up and short for Down, and closes it five minutes later. A side costs one hundredth of a percent of the position, so a round trip costs 2 dollars; ${o.moves} SPY, the fund that follows the S&P 500, is the leader: its moves are the two lead_ signals. It is not traded.`,
      },
      coin: { seed: `oakenshield-${o.id}-${date(today)}` },
      past: s.past,
      ...(o.risk ? { risk: o.risk } : {}),
    };
  },
});

export const SCENARIOS: Scenario[] = [
  {
    id: 'crypto-up-or-down',
    title: 'Crypto, up or down',
    about: 'Polymarket\'s five minute "Up or Down" markets on eight crypto assets: a binary contract, filled from the real order book, settled by Polymarket.',
    runs: 'Live, around the clock. About 95 markets an hour on eight assets.',
    brief({ assets = ['btc', 'eth', 'sol', 'xrp', 'doge', 'bnb', 'hype', 'zec'], today = new Date() } = {}) {
      return {
        name: 'Up or down: momentum against reversal', flag: 'trader_up_or_down', environment: 'Up or down',
        goal: 'A playbook written by an AI agent calls the direction of live five minute crypto markets more often than a coin flip.', ...shared,
        venue: {
          kind: 'polymarket', assets, stake: 10, max_price: 0.65,
          about: `Polymarket's five minute "Up or Down" markets on ${count(assets.length)} crypto assets (${list(assets)}). Every five minutes each asset gets a new market. It resolves Up when the asset's price at the end of the five minutes is at or above its price at the start (a tie is Up), otherwise Down. The trader buys one side just before the market opens, when both sides cost about 50 cents a share. The winning side pays one dollar a share, the losing side nothing. Counting the spread and the fee, a trader breaks even at about 52 to 53 percent right calls.`,
        },
        coin: { seed: `oakenshield-crypto-up-or-down-${date(today)}` },
        past: { hours: 72, held_hours: 24 },
        risk: { max_loss: 600, over: 100, flag: 'up_or_down_trading' },
      };
    },
  },
  stocks({
    id: 'us-large-caps', title: 'US large caps',
    about: 'Five minute positions in eight large US stocks, long or short, priced from the one minute bars of the regular session. SPY leads.',
    flag: 'trader_large_caps', environment: 'Large caps', name: 'US large caps: momentum against reversal',
    goal: 'A playbook written by an AI agent calls the next five minutes of a large US stock more often than a coin flip.',
    assets: ['aapl', 'msft', 'nvda', 'amzn', 'googl', 'meta', 'tsla', 'jpm'], what: 'large US stocks',
    moves: 'half of the five minute moves of these stocks are worth between 4 and 18 dollars on that position.',
    risk: { max_loss: 1800, over: 100 },
  }),
  stocks({
    id: 'us-sectors', title: 'US sector funds',
    about: 'Five minute positions in eight sector funds, from technology to utilities, long or short. SPY leads.',
    flag: 'trader_sectors', environment: 'Sectors', name: 'US sectors: momentum against reversal',
    goal: 'A playbook written by an AI agent calls the next five minutes of a US sector fund more often than a coin flip.',
    assets: ['xlk', 'xlf', 'xle', 'xlv', 'xly', 'xlp', 'xli', 'xlu'], what: 'US sector funds',
    moves: 'half of the five minute moves of these funds are worth between 2 and 10 dollars on that position.',
    risk: { max_loss: 1100, over: 100 },
  }),
  {
    id: 'crypto-spot',
    title: 'Crypto spot',
    about: 'Five minute positions in eight crypto assets, long or short, priced from Binance\'s one minute spot prices. Bitcoin leads.',
    runs: 'Live, around the clock. 96 markets an hour on eight assets.',
    brief({ assets = ['btc', 'eth', 'sol', 'xrp', 'doge', 'bnb', 'hype', 'zec'], today = new Date() } = {}) {
      return {
        name: 'Crypto spot: momentum against reversal', flag: 'trader_spot', environment: 'Crypto spot',
        goal: 'A playbook written by an AI agent calls the next five minutes of a crypto asset more often than a coin flip.', ...shared,
        venue: {
          kind: 'position', source: 'binance', leader: 'btc', assets, stake: 1000, cost_bps: 2,
          about: `Five minute markets on ${count(assets.length)} crypto assets (${list(assets)}), built from Binance's one minute spot prices, around the clock. Every five minutes each asset gets a market. It resolves Up when the asset's price at the end of the five minutes is at or above its price at the start (a tie is Up), otherwise Down. The trader opens a position of 1,000 paper dollars as the market opens, long for Up and short for Down, and closes it five minutes later. A side costs two hundredths of a percent of the position, a large desk's rate, so a round trip costs 40 cents; half of the five minute moves are worth between 40 cents and 1.70 dollars on that position. Calling the direction right is the measure; paying for the trades is the harder test.`,
        },
        coin: { seed: `oakenshield-crypto-spot-${date(today)}` },
        past: { hours: 72, held_hours: 24 },
        risk: { max_loss: 300, over: 100, flag: 'spot_trading' },
      };
    },
  },
];

export const scenarioOf = (id: string): Scenario | undefined => SCENARIOS.find(s => s.id === id);
