<p align="center"><img src="docs/brand/oakenshield-mark.svg" width="88" alt="Oakenshield"></p>

# Oakenshield

**Oakenshield is a release process for decision logic written by AI, proven on live markets.** An agent writes the change, a Flagsmith flag holds it, a randomised experiment judges it on paper, guards protect the experiment, and a person approves each step.

The proof is a trading arena. Two AI agents each write a trading playbook. A coin is the control. Flagsmith deals every live market to one of the three, a rule fixed in advance decides, and a person approves the start and the rollout.

An agent can write a trading strategy in a minute and argue well for it. Arguing does not settle whether it beats a coin. Oakenshield gives two agents the same fact sheet and opposite convictions: one trades with the recent move, the other against it. Each writes a playbook and attacks the other's. Then the argument stops: both playbooks and a coin trade Polymarket's live five minute crypto markets in one Flagsmith experiment, and Flagsmith deals every market to one of the three at random. All of it is paper trading. No order is ever placed, and there is no account, wallet or key. The agents hold no credentials. Nothing starts and nothing rolls out without a person's yes.

![The Arena page before the start: both playbooks in plain words, with their right calls on the hours the agents saw and on the hours held back](docs/images/arena.png)

<!-- TODO(result): after the verdict is read, add a picture of the decided Arena page here. -->

| Part | Path | What it is |
|---|---|---|
| **The arena** | `packages/arena`, `arenas/up-or-down`, `arenas/us-large-caps` | Two playbooks written by AI agents and a coin paper trade live five minute markets. One Flagsmith experiment with three versions, where one market is one unit, says whether either playbook beats the coin. Scenarios carry the same arena to US stocks, sector funds and crypto spot, for a desk to run on its own tickers. |
| **The `flagsmith-duel` Agent Skill** | `skills/flagsmith-duel` | The Flagsmith half of the job for any coding agent and any flag, on the Flagsmith CLI: plan, start, seal, audit, verdict, rollout. One line of JSON per step. |
| **Experiment Guard** | `packages/guard`, `action.yml` | The referee for code. It blocks pull requests that would silently corrupt a running Flagsmith experiment. |
| **The first screen duel** | `packages/duel`, `duels/first-screen` | An earlier experiment on the same skill: two agents each wrote a first screen for this project's own dashboard, and experiment 1497 picked between them. |

## The promotion ladder

An agent can write a new rule in a minute and argue well for it. Before that rule decides anything, it climbs one rung at a time, and a person approves each climb. The arena is the second rung.

| | Rung | What it is here | State |
|---|---|---|---|
| 1 | Backtest | Each playbook is replayed on past markets. The agents saw 48 hours of them, and the newest 24 hours were held back and scored afterwards. A good backtest earns a place in the experiment and nothing more. | Built |
| 2 | Paper experiment | The arena. One Flagsmith flag holds the versions, Flagsmith deals every live market to one of them at random, and a rule fixed before the start reads the result once. The fills come from real order books, and no money moves. | Built |
| 3 | Small canary | With real stakes, the winner would next decide a small share of the traffic under the same loss limit. This project stops before that rung: everything here is paper, so there is no small real exposure to take. | Not built |
| 4 | Full rollout | A person approves, Flagsmith completes the experiment with the winner, and the flag serves it to every market in that environment. Here that is still paper trading. | Built, on paper |

Beating the coin is not making money: a playbook also has to pay for the spread and the fee. A win on one rung earns the next rung, not real money.

### The same rungs for other decision logic

Trading is the proof because a market answers in five minutes and a paper trade costs nothing. The same flag, experiment, guards and approvals fit any decision an agent can write as a flag's value and a metric can judge. These are examples of where it fits. None of them has been run with it yet.

| Decision logic | Control | Unit | Goal | Guardrail |
|---|---|---|---|---|
| Pricing and discount rules | The price list in use today | One customer | Orders paid | Refunds |
| Fraud thresholds | The threshold in use today | One payment | Fraud caught before it settles | Good payments declined |
| Prompt or model version changes | The prompt and model in use today | One conversation | Tasks finished without a person | Answers a person had to correct |
| Ranking | The order of results today | One visitor | Searches that end in a click | Searches typed again in other words |

## How an arena runs

| | Step | Who | What happens |
|---|---|---|---|
| 1 | The brief | A person | Writes one goal, the event that counts, the venue, the paper stake and the rule. |
| 2 | Two playbooks | The agents | Same fact sheet, opposite convictions. Each writes rules over ten price signals, a hypothesis in one sentence, and a predicted result for all three versions. |
| 3 | Cross examination | The agents | Each attacks the other's playbook, concedes what it does better, and may revise its own once. A referee rejects a playbook that is not valid data, leans to one side, or rests on a rule that almost never fired. The newest day of markets is held back from both agents and scored afterwards. |
| 4 | Start approved | **A person** | Nothing exists in Flagsmith until now. The person types the environment's name on their own terminal and passes an approval code, which is a digest of the plan. |
| 5 | The deal | Flagsmith | One flag, three versions: the coin as control and one variation per agent, whose value is that agent's whole playbook. For every live market the runner calls `getExperimentFlag` with the market as the identity, and Flagsmith answers who trades it. |
| 6 | Paper trades | The runner | Makes that version's call, fills it from the real order book and settles it when Polymarket resolves the market. Each outcome goes to Flagsmith as an event. The run is sealed: a change to it in Flagsmith breaks the seal. |
| 7 | The verdict | The referee | Read once, when every version has its planned sample, by a rule fixed before the start. "Neither beats the coin" is a valid answer. Each agent's prediction is scored. |
| 8 | Rollout approved | **A person** | A second yes. Flagsmith completes the experiment with the winner, and the flag serves it to every market in that environment. |

The plan, the start, the audit, the verdict and the rollout are the `flagsmith-duel` skill's script, which does every Flagsmith read and write of the experiment through the Flagsmith CLI. The runner only reads the flag and sends events, through Flagsmith's Node SDK.

## The experiment

Everything in this section is on disk in `arenas/up-or-down/`: the brief a person wrote (`brief.json`), the whole debate (`record.json`) and the plan (`duel.json`). A run adds the seal, the trade log (`trades.jsonl`), the verdict and the approvals. The dashboard's Arena page (`/app/#/arena`) is those files, rendered.

### The venue

Polymarket's five minute "Up or Down" markets on eight crypto assets (btc, eth, sol, xrp, doge, bnb, hype, zec). Every five minutes each asset gets a new market. It resolves Up when the asset's price at the end of the five minutes is at or above its price at the start, otherwise Down. The trader buys one side just before the market opens, when both sides cost about 50 cents a share. The winning side pays one dollar a share, the losing side nothing. Counting the spread and the fee, a trader breaks even at about 53 percent right calls.

Every trade is on paper: 10 dollars a market, priced from the asks in Polymarket's real order book, cheapest offers first, plus the market's taker fee, and settled by the market's own resolution. All market data is public and read without an account: markets, order books and resolutions from Polymarket, one minute prices from Binance.

### The hypothesis

> A playbook written by an AI agent calls the direction of live five minute crypto markets more often than a coin flip.

The control is a coin because it is the honest baseline. Both sides of a market cost about 50 cents when the trade is made, so a trader with no edge is right about half the time. The coin's call for a market is one bit of `sha256("<seed>:<market>")`, and the seed (`oakenshield-arena-2026-11-28`) is in the brief and in the flag's control value before the start, so anyone can recompute every flip.

### The two agents and the coin

The agents have names. **Flagbearer** carries the flag forward: it trades with the move. **Turncoat** changes sides: it trades against the move. The control is the **Coin**. The names are three lines of the brief, and a team that runs its own arena writes its own. In Flagsmith the variations keep the keys `agent_a` and `agent_b` whatever the agents are called, so a new name never touches a running experiment.

The first arena's record and plan were written before the names, so `arenas/up-or-down/record.json` still says Agent A and Agent B.

Both agents are the same model (`opus`, called through the `claude` command with no tools). They get the same fact sheet: how often Up won on 4,608 past markets (25 November 07:30 to 27 November 07:30 UTC, 2026), overall, by day, and split by each of ten price signals. They get opposite convictions, so the experiment tests two ideas and not two samples of one.

| | Flagbearer: momentum | Turncoat: reversal |
|---|---|---|
| The conviction it was given | Short moves continue. Large orders are worked over minutes, and other traders chase what just moved, so the next five minutes tend to look like the last five. Trade with the recent move, and trust it more when it is broad, fresh and backed by volume. | Short moves overshoot. Most of a sharp five minute move is noise and thin liquidity, and it comes back once the pressure is gone. Trade against the recent move, hardest when it is stretched, late and unsupported by the wider market. |
| Its playbook | Measured momentum, broad tape v3 | Fade the stretch, trimmed |
| Its hypothesis, in its own words | "Moderate BTC-backed rises keep going and clear falls keep falling, but in five-minute crypto the edge is thin, so the live result will sit near the 52-53% breakeven and is unlikely to clear 95%." | "Fading stretched Bitcoin rallies and buying last-minute and high-volume dips edges past a coin, but by only 1 to 3 points, likely not enough to clear 95% in 240 markets." |
| Its predicted right calls: coin, A, B | 50%, 52%, 51% | 50%, 51.5%, 52% |
| Right calls on the 48 hours it saw | 54.5% (2,511 of 4,608) | 55.3% (2,548 of 4,608) |
| Right calls on the 24 hours held back | 50.8% (1,170 of 2,304) | 50.4% (1,161 of 2,304) |

The coin was right on 50.5% of the same 48 hours (2,329 of 4,608) and on 50.8% of the 24 hours held back (1,170 of 2,304).

The playbooks in plain words. The first rule that fits makes the call.

| | Flagbearer, when | Call |
|---|---|---|
| 1 | Bitcoin's 15 minute change is at least 0.21% | Down |
| 2 | The 5 minute change is from 0.04% to 0.15%, and Bitcoin's 15 minute change is at least −0.04% | Up |
| 3 | The 15 minute change is from −0.05% to 0.26%, and Bitcoin's 15 minute change is at least −0.04% | Up |
| 4 | The 5 minute change is under −0.13% | Down |
| | Otherwise | Up |

| | Turncoat, when | Call |
|---|---|---|
| 1 | The 5 minute change is at most −0.37%, and volume against the hour's average is at least 1.5× | Up |
| 2 | Bitcoin's 15 minute change is at least 0.21% | Down |
| 3 | The 1 minute change is under −0.06% | Up |
| 4 | The 15 minute change is from −0.05% to 0.26% | Up |
| 5 | Volume against the hour's average is under 0.67× | Up |
| | Otherwise | Down |

A playbook is data, not code. It is one JSON object: an ordered list of at most 8 rules, each with at most 4 conditions, and a side to take when no rule fits. A condition compares one of ten signals with a number. All ten are known a minute before the market opens: the asset's change over 1, 5, 15 and 60 minutes, Bitcoin's change over 5 and 15 minutes, the number of five minute steps in a row the same way, the 15 minute range, the last five minutes of volume against the hour's average, and the hour of the day. The whole playbook is the value of the agent's variation of the flag. So what trades is whatever the flag serves, and every call can be recomputed from the logged signals and the sealed value.

### The debate

Eight model calls, 67 seconds, 50,696 tokens (40,576 in and 10,120 out). The record keeps every answer.

- **Two proposals.** The referee rejected each agent's first playbook and sent it back once. The second drafts passed: "Measured momentum, broad tape v2" with 5 rules, right on 54.2% of the past markets, and "Fade the stretch" with 7 rules, right on 52.4%.
- **Two attacks.** Each agent got the other's playbook with its score on the past markets, rule by rule. Flagbearer on its rival: "Rules 3, 4, 5 and 7 each lost on past data: 44.9% of 296, 34.7% of 49, 47.3% of 112 and 47.3% of 476. That is 933 calls below 50%, worse than a coin." Turncoat on its rival: "Strip out rule 1, which both playbooks share, and the momentum rules lose". Both conceded the same point: the strongest signal on the fact sheet is that Up won only 44.0% of the 904 markets that followed a Bitcoin rise of at least 0.21% in 15 minutes. Both playbooks carry that rule, and for the momentum agent it is a call against the move.
- **Two revisions.** Flagbearer dropped one rule: "I dropped rule 5 (own 15m run-up -> down), which was right only 47.0% in-sample and faded a move against my own momentum conviction". Turncoat cut its fades: "I dropped the four fade rules that lost on past data (15m run, 5m spike, up streak, last-minute pop)". Both finalists are the revised playbooks.
- **The day nobody saw.** The newest 2,304 markets (27 November 07:30 to 28 November 07:30 UTC) were held back from both agents and scored after the last revision. There the playbooks were right 50.8% and 50.4% of the time, and the coin 50.8%. The 54.5% and 55.3% belong to the hours the playbooks were fitted to. So the result to expect, before the first live market, is that the coin stays, and both agents say as much in their own hypotheses. The two playbooks make the same call on 71.1% of the held back markets.

### The experiment in Flagsmith

| | |
|---|---|
| Flag | `trader`, multivariate: the coin as the control value, and the variations `agent_a` and `agent_b`, each holding that agent's playbook as JSON |
| Environment | `Arena`, made by the start. It is protected: the start and the rollout need a person's own terminal |
| Unit | One market: one asset in one five minute window. Eight assets give up to eight markets every five minutes |
| Identity | The market's name, such as `btc-updown-5m-<start time>`. Flagsmith randomises markets, not people |
| Split | Control 34%, `agent_a` 33%, `agent_b` 33% |
| Exposure | Recorded when the runner asks Flagsmith who trades the market (`getExperimentFlag` in `packages/arena/src/desk.ts`) |
| Goal metric | **Trade won**: the event `trade_won`, expected to increase. Its rate is the share of right calls |
| Guardrail metric | **Trade placed**: the event `trade_placed`, must not decrease. A version that fails to place its trades cannot win on the few it does place |
| Watched, not judged | **Paper profit per market (dollars)**: the event `paper_profit`, sent with the trade's profit as its value and aggregated as a mean. It is shown beside the verdict and no rule reads it |
| Sample | 240 markets per version |

### The rule, fixed before the start

The rule is part of the plan, and the plan's digest is the approval code for the start. So it cannot be changed after the numbers are known without breaking the seal.

1. **Seal broken: no verdict.** If the audit finds a difference between Flagsmith and the seal, the run cannot name a winner.
2. **Sample first.** Until every version has 240 markets, `verdict` reads exposure counts only. Outcomes are not fetched, so nobody can stop the run on a lucky streak. Once every version has its 240 the runner opens nothing more until the result is read, so the experiment ends at the size fixed in advance.
3. **Split check.** If the markets were not divided as planned (a sample ratio p value below 0.001), the verdict is void.
4. **Qualify.** A playbook qualifies when Flagsmith gives it more than a 95% chance to beat the coin on Trade won, and its chance on Trade placed is not below 5%.
5. **Decide.** Neither qualifies: the coin stays. One qualifies: it wins. Both qualify: the higher observed rate wins, and the verdict says when the two cannot be told apart.
6. **Once.** The first verdict is kept. Asking again returns it and does not read Flagsmith's results a second time.

Each agent's prediction is scored by its mean absolute error against the observed rates. The score never affects the decision. The rule in full is `skills/flagsmith-duel/references/rule.md`.

### What keeps the run fair

- **Flagsmith deals.** The market's name is the identity, so Flagsmith does the randomisation, records the exposure and counts the outcomes. The runner has no say in who trades what.
- **A market is dropped before anyone is asked.** Missing prices, a book too thin for the stake, a side that costs more than 65 cents a share (no longer an even bet) or a quote taken more than 40 seconds after the open: the market is skipped before any version is asked for it, so a skip cannot favour one. After a version is asked, the market counts whatever happens.
- **The same clock for every version.** A trade is decided 50 seconds before its market opens, from one minute prices that have already closed. A signal is the same number whether it is computed live or from history a week later.
- **The outcome is Polymarket's.** A trade is settled by the market's own resolution, about 15 to 20 seconds after its five minutes end. A market that Polymarket has not resolved after six hours is void. Binance prices feed the signals and never decide who won.
- **Outcomes are confirmed.** Flagsmith's SDK sends events in batches and does not report a failed batch. The runner watches which events Flagsmith accepted, sends an unconfirmed one again after 180 seconds, and asks for the market's version again when its exposure was lost, because Flagsmith counts an outcome only after the exposure.
- **The flag is the kill switch.** Switch `trader` off in Flagsmith and the runner places nothing.
- **The log is the evidence.** `trades.jsonl` is appended and never rewritten: every skip with its reason, and every trade with the signals it was decided on, the rule that fired, the fill and the outcome. The page is computed from those lines, and so is anyone's check of the result.

<!-- TODO(rehearsal): the arena's whole path was rehearsed against Flagsmith on a disposable environment (experiment 1561, environment "Duel rehearsal", flag trader_rehearsal, 50 per version). Say here how its markets were made before quoting any of its numbers. -->

### Result

**TODO(result): not run yet.** This section is written once, after the verdict is read. Until then there is no result, and every number above is from before the start.

| | Coin (control) | Flagbearer (`agent_a`) | Turncoat (`agent_b`) |
|---|---|---|---|
| Markets (Flagsmith's exposures) | TODO(result) | TODO(result) | TODO(result) |
| Trade won | TODO(result) | TODO(result) | TODO(result) |
| Chance to beat the coin (Flagsmith) | | TODO(result) | TODO(result) |
| Trade placed (guardrail) | TODO(result) | TODO(result) | TODO(result) |
| Paper profit per market, mean (watched) | TODO(result) | TODO(result) | TODO(result) |
| Predicted by Flagbearer before the start | 50% | 52% | 51% |
| Predicted by Turncoat before the start | 50% | 51.5% | 52% |

- The experiment's number, its start and its end: TODO(result)
- The verdict in one sentence (`why` in `duel.verdict.json`): TODO(result)
- The split check, and who computed it: TODO(result)
- Each agent's prediction error: TODO(result)
- Who approved the start and the rollout, and when (`duel.approvals.json`): TODO(result)
- Markets skipped before the deal, by reason: TODO(result)

### What this does and does not show

- **It is paper trading.** A fill is what the stake would have bought from the real order book at that moment. A real order would move the book, might arrive late and might not fill. None of that is modelled.
- **Markets in one window move together.** The eight markets of one five minute window share much of their direction, because the assets follow Bitcoin. The experiment counts each market as its own unit, as Flagsmith's statistics do for any identity. So 240 markets hold less evidence than 240 unrelated trials, and the real chance of a false winner is higher than the 95% line suggests.
- **The past stands in for the resolution.** The past markets were rebuilt from Binance one minute prices: a past market counts as Up when the price at its end was at or above the price at its start. Polymarket resolves the real markets from a Chainlink price feed, so a past outcome can differ from the real one on a close call. The live experiment uses Polymarket's own resolution only.
- **The held back hours showed no edge.** On the 24 hours neither agent saw, neither playbook beat the coin. A playbook fitted to 48 hours is fitted to those 48 hours.
- **One run, one day.** The sample is 240 markets per version from a single stretch of hours. A playbook that wins has beaten a coin on paper in that stretch, and nothing more.
- **Both agents are one model.** They differ only in the conviction they were given.
- **Not financial advice.** Nothing in this repository is.
- **Approvals are a convention**, as described below.

## Other markets: scenarios for a desk or a team

The arena is not tied to Polymarket or to crypto. A venue is one driver: where the prices come from, what a paper trade costs and how it settles. The flag, the split, the rule, the loss limit and the approvals stay the same around it. A scenario is a brief that is ready to run, and `init` writes one into a new folder for a team to edit.

```bash
npm run arena -- scenarios
npm run arena -- init arenas/my-desk --scenario us-large-caps --assets aapl,msft,nvda,amzn
```

| Scenario | Markets | A paper trade | Loss limit | How it runs |
|---|---|---|---|---|
| `crypto-up-or-down` | Polymarket's five minute "Up or Down" contracts on eight crypto assets | 10 dollars, filled from the real order book and settled by Polymarket | 600 dollars over 100 markets | Live, around the clock. The experiment above |
| `us-large-caps` | Five minute positions in eight large US stocks (aapl, msft, nvda, amzn, googl, meta, tsla, jpm). SPY leads | 10,000 dollars long or short, 0.01% a side | 1,800 dollars over 100 markets | A replay of recorded sessions, or the live session on a market day |
| `us-sectors` | Five minute positions in eight sector funds (xlk, xlf, xle, xlv, xly, xlp, xli, xlu). SPY leads | 10,000 dollars long or short, 0.01% a side | 1,100 dollars over 100 markets | The same |
| `crypto-spot` | Five minute positions in eight crypto assets at Binance's spot prices. Bitcoin leads | 1,000 dollars long or short, 0.02% a side | 300 dollars over 100 markets | Live, around the clock |

Every arena is a folder under `arenas/` with its own flag in its own Flagsmith environment, so one team can run several side by side. The dashboard lists them and shows each at `/app/#/arena/<folder>`.

### What a team changes

All of it is in `brief.json`. Nothing below needs a code change except a new price feed.

| What | Where in the brief |
|---|---|
| The assets and the leader whose moves every playbook may read | `venue.assets`, `venue.leader`, or `--assets` at `init` |
| The stake and what a trade costs a side | `venue.stake`, `venue.cost_bps` |
| The agents: what each is called, its stance and the conviction it argues from. What the control is called | `agents.agent_a` and `agents.agent_b`, each with `name`, `stance` and `conviction`. `control.name` |
| The rule: the sample per version and the chance a winner must clear | `rule.min_per_arm`, `rule.win_above`, `rule.harm_below` |
| The loss limit and the operator's flag | `risk.max_loss`, `risk.over`, `risk.flag` |
| Where the experiment lives in Flagsmith | `project`, `flag`, `environment` |
| The price feed | `venue.source`: `binance` or `yahoo`. A desk's own feed is one driver, the `VenueDriver` interface in `packages/arena/src/venue.ts`: candles, a quote and a settlement |

A team that wants to test trend following against its own mean reversion idea, or two risk models against each other, writes the two convictions in its own words. The variation keys in Flagsmith stay `agent_a` and `agent_b`.

### A position instead of a contract

On Polymarket a share pays a dollar or nothing. On the other three venues the trader holds a position for the five minutes: long when the playbook says Up, short when it says Down. The position opens at the close of the minute that ends as the market opens, closes at the close five minutes later, and pays the brief's cost on each side. The market still resolves Up or Down, a tie is Up, and `trade_won` still counts right calls, so the experiment and its rule do not change. The watched metric matters more here: a right call on a small move loses money after costs, and paper profit per market shows it.

The playbooks use the same language with the venue's own assets. On a stock venue the two leader signals follow SPY (`lead_ret_5m` and `lead_ret_15m`) the way they follow Bitcoin on a crypto venue. The session is the regular one in New York. The first market opens at 10:35 and the last at 15:55, which gives 65 windows and 520 markets a day on eight stocks.

### Stocks run as a replay of recorded sessions

An exchange is open six and a half hours on a weekday, so a stock scenario starts as a replay. The brief names the recorded sessions (`venue.replay`) and `npm run arena -- replay` walks them in order. It is still a whole Flagsmith experiment. For every recorded market the runner asks Flagsmith who trades it, Flagsmith records the exposure, each outcome goes to Flagsmith as an event, the loss limit stops every version at the recorded market where it trips, and the same rule reads the result once. Only the prices are from the past, and everything a replay produces is labelled a replay of recorded sessions.

Three rules keep a replay honest.

- **The agents never see the sessions of the experiment.** The fact sheet ends where the replay begins: a brief whose `past.end` is later than `venue.replay.from` is refused. The newest days before that are held back from both agents, as in the first arena.
- **A rehearsal never trades them either.** `replay --dry` trades the held back days, which the record already scores, and not the sessions of the experiment. Nobody knows the experiment's result before Flagsmith is read once.
- **A market is dropped before anyone is asked.** A recorded market with no price at its open or at its end is skipped before Flagsmith is asked who trades it.

With `venue.replay` taken out, the same brief is a live arena for the next session, and `npm run arena -- run` waits for the exchange to open.

### The second arena: US large caps

`arenas/us-large-caps` is the first scenario written out: the brief from `init`, the whole debate (`record.json`) and the plan (`duel.json`). **It is ready to start and has not been started. No experiment exists for it in Flagsmith, and there is no result.** The plan step read Flagsmith and reports what the start would do: make the environment `Large caps`, the flag `trader_large_caps` with both variations, the three metrics and the experiment. A person approves that on their own terminal.

Both agents are `opus`. They saw 5,442 past markets from the sessions of 2 to 16 November 2026, where Up won 48.7%. The 2,080 markets of 17 to 20 November were held back. The experiment would replay the recorded sessions from 23 November on, which no agent and no rehearsal has seen.

| | Flagbearer: momentum | Turncoat: reversal |
|---|---|---|
| Its playbook | Follow the last five minutes | Fade the stretch, back the dip |
| Its hypothesis, in its own words | "Five minute direction is close to a coin flip; following the last five minutes will land near 49-50%, and neither playbook is likely to clear 95% confidence after 240 markets." | "Fading stretched drops and SPY dips while defaulting down after rises edges past the coin by a point or two out of sample, not enough for 95% at 240 markets." |
| Its predicted right calls: coin, Flagbearer, Turncoat | 50%, 49%, 51% | 50%, 49.5%, 51% |
| Right calls on the sessions it saw | 48.8% (2,653 of 5,442) | 53.5% (2,913 of 5,442) |
| Right calls on the sessions held back | 48.0% (999 of 2,080) | 50.9% (1,059 of 2,080) |

The coin was right on 49.3% of the sessions the agents saw (2,684 of 5,442) and on 51.7% of the sessions held back (1,075 of 2,080), which is more than either playbook. The two playbooks make the same call on 20.7% of the held back markets, so this arena tests two ideas that really differ. The debate took seven model calls, 53 seconds and 49,105 tokens (40,978 in and 8,127 out).

The debate went against momentum. Turncoat's attack: "Rule 4 (ret_5m>=0 -> up) carries 2035 markets and was right 47.5%." Flagbearer answered by dropping its filters and keeping the plain bet: "I kept the plain momentum bet rather than tune a reversal book to past noise." It then predicted 49% for itself. An agent that forecasts its own loss is the record working as intended: the conviction was given, the forecast is its own.

| | Flagbearer, when | Call |
|---|---|---|
| 1 | The 5 minute change is at most −0.27%, and volume against the hour's average is at least 1.5× | Down |
| 2 | The 5 minute change is 0% or more | Up |
| | Otherwise | Down |

| | Turncoat, when | Call |
|---|---|---|
| 1 | The 5 minute change is at most −0.27%, and volume against the hour's average is under 1.5× | Up |
| 2 | The 5 minute change is at least 0.27%, and volume against the hour's average is at least 1.5× | Down |
| 3 | SPY's 5 minute change is under −0.06% | Up |
| 4 | The hour (UTC) is 15 or earlier, which is the first 25 minutes of the session | Up |
| 5 | The 5 minute change is under −0.11% | Up |
| 6 | The 15 minute change is under −0.2% | Up |
| | Otherwise | Down |

A rehearsal without Flagsmith (`replay --dry`) traded the four held back sessions, 2,080 markets split by a hash of their name, in a few seconds:

| | Coin | Flagbearer | Turncoat |
|---|---|---|---|
| Markets | 711 | 662 | 707 |
| Right calls | 51.1% (363) | 48.6% (322) | 52.3% (370) |
| Paper profit after costs, dollars | −824.00 | −2,248.09 | −228.80 |

Every version lost paper money. A round trip costs 2 dollars and half of the five minute moves of these stocks are worth between 4 and 18 dollars on the position, so a trader needs a real edge to pay its costs, and a coin has none. These are the held back sessions the record already scores. They are not the experiment.

### The replay rehearsed against Flagsmith

The replay's whole path ran once against real Flagsmith in a disposable environment: experiment 1776 in `Duel rehearsal`, on the flag `trader_replay_rehearsal`, with 60 markets per version, two playbooks from a separate debate on earlier sessions, and the recorded session of 17 November. Plan, approval, start, replay, verdict and the second reading all ran from the commands above. A script typed the approval there in place of a person, which only a disposable environment allows.

- Flagsmith dealt 184 recorded markets in 49 seconds: 60 to the coin, 60 to `agent_a` and 64 to `agent_b`. Every exposure and every outcome was confirmed before the replay said the result could be read.
- The verdict, read four minutes later: the coin 53.3%, `agent_a` 38.3% with a 2.8% chance to beat the coin, `agent_b` 54.7% with a 55.9% chance. Neither cleared 95%, so the coin stays.
- The second reading agrees with Flagsmith. It redraws whole five minute windows 10,000 times from the trade log and puts `agent_a` ahead of the coin in 6.2% of the draws and `agent_b` in 55.6%.

It is a rehearsal of the plumbing on one session, and its numbers say nothing about the playbooks in `arenas/us-large-caps`.

### How the loss limits were sized

A coin has no edge, so its worst stretch is what chance alone does. For each scenario a coin with 400 different seeds traded the scenario's past markets, 780 at a time as an experiment does, and the worst loss over any 100 settled markets in a row was noted. The limit sits where fewer than one of those runs in a thousand lost more: 1,800 dollars for the large caps (the 99.9th percentile was 1,724), 1,100 for the sector funds (1,043) and 300 for crypto spot (218). A version that trips its limit is losing in a way chance does not explain.

The same measurement set the cost of a trade on crypto spot. Half of the five minute moves there are worth between 40 cents and 1.70 dollars on a 1,000 dollar position. At a retail rate of 0.1% a side a round trip would cost 2 dollars and nothing could win, so the scenario charges 0.02% a side, a large desk's rate, and says so in its brief.

### What the scenarios do not show yet

- **The stock feed is a demonstration feed.** One minute prices come from Yahoo's public chart data, which is unofficial and keeps 30 days. A desk replaces it with its own feed by writing one driver.
- **The live stock session has not run.** US exchanges are closed for the weekend as this is written, on 28 November 2026. The live path is the one `crypto-spot` trades with, plus the exchange's hours. It was rehearsed live on crypto spot only: 24 positions over three windows on 28 November 2026, without Flagsmith and with sample playbooks, all opened and closed at Binance's prices.
- **A position fills at the recorded close.** There is no slippage, no market impact and no cost of borrowing a stock to short it. 10,000 dollars is small against a minute's volume in these stocks. A larger stake is not.
- **`us-sectors` and `crypto-spot` are briefs.** Their costs and limits are measured, and neither has been debated or run as an experiment.
- **A replay is not a live run.** It shows what the playbooks would have called on sessions they never saw, dealt and judged by Flagsmith. It does not show a feed that is late or a session that has not happened yet.

## How it uses Flagsmith

| Flagsmith feature | Where | What it is used for |
|---|---|---|
| Flagsmith CLI 2.0 | `skills/flagsmith-duel/scripts/duel.mjs` | Every read and write that sets up, checks, judges and ends an experiment, for the arena and for the duel. `environment list` and `create`, `feature get` and `create`, `feature variant list`, `add` and `delete`, `config`, and `eval` to check what the SDK serves to test identities after a start, a rollout and a stop. `flagsmith api` with `--jq` for what the CLI has no command for yet. |
| Experimentation | The same script, through `flagsmith api` | `experiment-metrics` (made, or reused when the environment has one for the event), `experiments` (made with every variation of the flag, then started), `exposures` for the counts per version, `results` for each version's chance to beat control and the sample ratio value, and `complete` with the rollout decision, which makes the flag serve the winner. |
| Metrics with a value | The same script: `watch` in the plan | `paper_profit` is an event that carries a number. Its metric is made with the aggregation `mean` and attached to the experiment. The verdict reports Flagsmith's numbers for it and no rule reads it. |
| Multivariate flags | `trader`, and `first_screen` in the duel | Each agent's whole playbook is the JSON value of its variation, and the coin with its seed is the control value. The versions under test are data in Flagsmith, so the experiment needs no code branch per agent and the rollout needs no deploy. |
| Node SDK: experiment flags and events | `packages/arena/src/desk.ts` | `getExperimentFlag('trader', market)` once per market: Flagsmith picks the version, records the exposure and returns the playbook to trade. `trackExposureEvent` for the coin, because the SDK records an exposure only when the flag carries a variant key. `trackEvent` for `trade_placed`, `trade_won` and `paper_profit`, the last with the profit as its value. `flushEvents` after every window. |
| The flag's on and off switch | `trader` | The kill switch. While the flag is off the runner places nothing. |
| A standard flag as the operator's switch and remote config | `arena_trading`, read in `packages/arena/src/desk.ts` with `getEnvironmentFlags` | Off pauses every version of the arena in about half a minute. Its JSON value can lower the loss limit while the arena trades and can never raise it. `npm run arena -- limits` makes the flag with `flagsmith feature create`. A person or an agent changes it with `flagsmith flag disable` and `flagsmith flag update`, or in Flagsmith's dashboard. See "Controls". |
| JavaScript SDK and experiment events | `apps/dashboard`, `examples/demo-app` | `useExperiment('first_screen')` records the exposure and returns the screen. `trackEvent('check_run')` and `trackEvent('setup_snippet_copied')` feed the metrics. |
| Experimentation, through the Admin API | `packages/guard/src/flagsmith.ts` | Experiment Guard lists the running experiments with their metrics and each metric's expected direction, the flag's variation keys, and the traits the audience segments match on. Nothing about an experiment is written in this repository's config. |
| Flagsmith CLI with GitHub OIDC | `action.yml` | The same requests go through `flagsmith api`, so a workflow needs no stored API key. |
| Webhooks | `apps/server` | A change to a running experiment's flag or audience segment raises an alert. An experiment that starts, ends or changes makes the open pull requests be checked again. |

The start and the rollout change what Flagsmith serves. Each needs an approval code, and in the protected `Arena` environment also a person who types the environment's name on their own terminal.

Four things we learned about Flagsmith Cloud by testing, all on 27 November 2026, all worked around in the script: a running experiment is not locked against edits; a paused experiment keeps serving its versions; there is no sample ratio value for an experiment with three versions; and the visitor counts are recounted at most every five minutes, so a verdict asked for right after the last visitor still says `collecting`.

Two more came with the arena, and both are worked around in `packages/arena/src/desk.ts`: the Node SDK records an exposure only when the flag carries a variant key, so the coin's exposure is sent with `trackExposureEvent`; and the SDK does not report a failed batch of events, so the runner watches which events Flagsmith accepted and sends the others again.

## Run it yourself

Requires Node 22.18 or newer, the [Flagsmith CLI](https://github.com/Flagsmith/flagsmith-cli) 2.0 (`brew install flagsmith/tap/flagsmith`), a Flagsmith organisation API key, and the `claude` command, logged in (each agent is a `claude -p` call with no tools). The rehearsal in the first step needs only Node.

```bash
npm install

# A rehearsal without Flagsmith: live markets, paper trades, markets split by a hash of their name
npm run arena -- run --dry --windows 3

echo "FLAGSMITH_API_KEY=<organisation API key>" >> .env

# 1 to 3: write a brief from a scenario (npm run arena -- scenarios lists them), then let the agents argue
npm run arena -- init arenas/my-arena --scenario crypto-spot
npm run arena -- debate arenas/my-arena --model opus
npm run arena -- show arenas/my-arena

# 4: what would the start do? Reads Flagsmith, changes nothing, prints the approval code
npm run arena -- plan arenas/my-arena
npm run arena -- approve arenas/my-arena start       # a person, on their own terminal
npm run arena -- start arenas/my-arena --approve <code>

# 5 and 6: the runner trades every market with whatever the flag serves
npm run arena -- run arenas/my-arena
npm run arena -- audit arenas/my-arena

# 5 and 6 for a stock scenario: the recorded sessions instead of the live market
npm run arena -- replay arenas/my-arena --dry        # the held back sessions, without Flagsmith
npm run arena -- replay arenas/my-arena              # the experiment: Flagsmith deals every recorded market

# 7 and 8
npm run arena -- verdict arenas/my-arena
npm run arena -- approve arenas/my-arena finish      # a person again
npm run arena -- finish arenas/my-arena --approve <code>

# If the loss limit stops the arena: a person restarts it, on their own terminal
npm run arena -- resume arenas/my-arena

# The operator's flag: make sure Flagsmith has it, and print what the arena's environment serves
npm run arena -- limits arenas/my-arena

# After the verdict is read: a second reading of the trade log, by five minute window
npm run arena -- check arenas/my-arena
```

Without a folder the commands use `arenas/up-or-down`. The brief names the Flagsmith project (`project`), or `FLAGSMITH_PROJECT` does. `debate` refuses to replace a record unless it is given `--again`.

`run` waits for the start and then has to stay up for the whole sample. With a third of the markets going to each playbook, 240 markets per version means about 730 markets, which is at least seven and a half hours at eight markets every five minutes. The runner can be stopped and started again: open trades settle the next time it starts. Once every version has its markets it opens nothing more until the verdict is read. `run --dry` writes to the folder's `dry/` directory and never touches Flagsmith.

To see the Arena page, run `npm run demo` and open `http://127.0.0.1:8787/app/#/arena` (`OAKENSHIELD_ARENA_DIR` points the server at another arena's folder). When the dashboard is hosted elsewhere, set `ARENA_PUSH_URL` to its `/api/arena/state` address and `OAKENSHIELD_TOKEN` to its token, and the runner sends the state and the arena's files there after every change.

### On a host instead of a laptop

The runner is one Node process with no local state beyond its own files, so it can trade from a container as well as from a terminal. Three things make that work.

| | |
|---|---|
| **A place for its files** | `ARENA_DATA_DIR` names the directory for the trade log, the state, the restarts and the lock. On a host that replaces its disk with every deploy, that is where the volume is mounted. The arena's own directory keeps what is committed: brief, record, plan, seal, verdict. `resume` and `check` read the same place. |
| **A lock that survives a handover** | The lock names the runner's process and machine, and the runner touches it twice a minute. A new container that finds the lock of the one before it waits until that lock has been quiet for three minutes, then trades. A second runner on the same machine is refused at once. |
| **An answer for the health check** | `run --serve` answers `GET /api/health` on `PORT` with the last lines the runner said. It takes nothing in and serves no file. |

`npm start` picks the role from one variable, so the same build serves the dashboard or trades the arena:

| Env | Default | |
|---|---|---|
| `OAKENSHIELD_ROLE` | | `runner` makes `npm start` run `arena run --serve` in place of the dashboard's server |
| `ARENA_DATA_DIR` | the arena's directory | Where the runner keeps its trade log, state, restarts and lock |
| `ARENA_RUN_ARGS` | | Added to the runner's command, for a rehearsal on the host: `--dry --windows 2` |
| `ARENA_PUSH_URL`, `OAKENSHIELD_TOKEN` | | The dashboard's `/api/arena/state` address and its token |
| `PORT`, `HOST` | `8788`, `127.0.0.1` | Where the health check listens. A host usually sets `PORT` and needs `HOST=0.0.0.0` |

The runner needs no organisation API key: it reads flags and sends events with the environment's client side key, which the seal carries. Keep the organisation key on the machine where a person approves the start and the rollout.

On Railway, for example, with the arena started from your own machine first so that the upload carries `duel.seal.json`:

```bash
railway add --service arena-runner
railway volume add --service arena-runner --mount-path /data
railway variable set --service arena-runner --skip-deploys OAKENSHIELD_ROLE=runner ARENA_DATA_DIR=/data HOST=0.0.0.0 \
  ARENA_PUSH_URL=https://<your dashboard>/api/arena/state OAKENSHIELD_TOKEN=<its token>
railway up --service arena-runner --ci

# After a halt, a person restarts it in a terminal on the host
railway ssh --service arena-runner
ARENA_DATA_DIR=/data npm run arena -- resume

# After the verdict was read on your machine, deploy again so the host has duel.verdict.json
railway up --service arena-runner --ci

# The trade log lives on the volume. Bring it home for the second reading and for the commit
railway ssh --service arena-runner cat /data/trades.jsonl > arenas/my-arena/trades.jsonl
railway ssh --service arena-runner cat /data/state.json > arenas/my-arena/state.json
```

One arena, one runner. The lock guards one trade log, so it cannot stop a laptop and a host from trading the same experiment at once, each with a log of its own. Pick one place before the start and stay there.

This path has been rehearsed on one machine the way a host runs it, not yet on a host. On 28 November 2026, `OAKENSHIELD_ROLE=runner npm start` with a data directory of its own traded one five minute window of live markets in a disposable Flagsmith environment: seven trades opened, settled and reported from the data directory, with the health check answering throughout. In a dry run the same command stopped cleanly on the SIGTERM a host sends on a deploy and left no lock behind.

## The `flagsmith-duel` Agent Skill

The Flagsmith half of both experiments is an [Agent Skill](https://agentskills.io): one job from plan to rollout, for any coding agent and any flag, on the Flagsmith CLI. It is not tied to trading or to screens. A version's value is any text or JSON, so it settles a disagreement about a message, a price, a screen or a trading playbook the same way.

```
/plugin install flagsmith-duel --marketplace kartikangiras/oakenshield
```

That line works on Claude Code 2.1.275 or later. On older versions: `claude plugin marketplace add kartikangiras/oakenshield`, then `claude plugin install flagsmith-duel@oakenshield`. For another agent, copy `skills/flagsmith-duel` into its skills folder. It needs the Flagsmith CLI 2.0 or later (logged in, or `FLAGSMITH_API_KEY` set), Node 20 or later and git.

| Command | What it does | Changes Flagsmith |
|---|---|---|
| `init <flag> --version <key>=<file> … --goal <event>` | Writes the plan and checks it. Prints what the start would create, and the approval code. | No |
| `plan` | Prints that line again after the plan is edited | No |
| `start --approve <code>` | Creates what is missing (environment, flag, versions, metrics, experiment), starts it, checks what the SDK serves, writes the seal. Run again after a failure, it continues where it stopped. | Yes |
| `audit` | Compares Flagsmith with the seal. Exit code 2 when something changed. | No |
| `verdict` | `collecting` with visitor counts until the sample is in, then `decided` or `void` with the reason in one sentence. Read once. | No |
| `finish --approve <code>` | Completes the experiment with the winner and checks what the SDK serves. `--remove-losers` only if the person asks. | Yes |
| `stop --approve <code>` | Ends a run early: no winner, everyone gets today's version | Yes |
| `approve start\|finish\|stop` | A person's confirmation on their own terminal, needed for protected environments | No |

**Built to be cheap for the agent.** One script does every Flagsmith call and asks the CLI for only the fields it needs (`flagsmith api … --jq`). Each command prints one line of JSON with a `next` field that says what to do. The agent never reads the script, and reads the two reference files (`references/rule.md`, `references/safety.md`) only when a person asks why.

**Metrics that carry a number.** A plan can list `watch` metrics: events sent with a value, aggregated as a mean, a sum or a count. The script makes and attaches them, `verdict` reports Flagsmith's numbers for them under `watch`, and no rule reads them. The arena's paper profit is one (`references/plan.md`).

**The recorded run** (`examples/skill-demo/run.json`, kept as it happened): Claude Code with Sonnet, four things said by a person, from "two of us disagree about the first screen" to the rollout.

| The person says | The agent runs | The script answers with |
|---|---|---|
| Two of us disagree … settle it with a Flagsmith experiment against what we show today. | `init first_screen_demo --environment "Skill demo" --new-environment … --min 50` | 779 characters: the plan and the code `3b6493d35c` |
| Yes, start it. | `start --approve 3b6493d35c` | 216 characters: experiment 1485 running, what the SDK serves |
| The visitors have been through. Is the run still clean, and which one won? | `audit; echo "exit $?"; verdict` | 747 characters: sealed, and the winner with the reason |
| Yes, roll it out, and remove the version that lost. | `finish --approve 7a39f88fd2 --remove-losers` | 189 characters: completed, 10 of 10 test identities get the winner |

| Token count for the whole job | |
|---|---|
| Requests to the model | 9 |
| Output tokens | 1,653 |
| Input side, all 9 requests | 98,009, of which 95,622 were read from cache |
| Of that, Claude Code's own instructions and tool definitions | 75,483 (8,387 on every request, measured with a one word prompt and the same flags) |
| **What the whole job added to the conversation** | **3,981 tokens**: the skill's instructions, four commands, four answers and the agent's replies |
| Conversation size at the end | 12,368 tokens |

The 205 visitors of that run were scripted at planted rates (`examples/skill-demo/visitors.mjs`), because the run measures the skill and not the screens. Its split came out uneven (50, 80 and 75 visitors; p = 0.026 by the chi square test, above the 0.001 line the rule voids at). The script has changed since the recording in small ways, all found by the rehearsals above: `approve` also works when the duel engine starts it, `collecting` says when Flagsmith last counted, the guardrail record names who judged each version, and a stopped run is reported as over.

**The arena's count.** The debate that wrote the two playbooks took 8 model calls, 50,696 tokens (40,576 in and 10,120 out) and 67 seconds, with no tools. Every Flagsmith step after it is one command and one line of JSON, as in the recorded run above.

**Safety around changes.** `references/safety.md` lists every risk the skill guards and the two it does not. The short version: nothing is written before a code the person has seen; a protected environment also needs the person's terminal; the flag is created switched off, so no other environment serves a version; a second experiment on the same flag is refused; a start that fails half way resumes instead of creating a second experiment; and `start`, `finish` and `stop` each check with `flagsmith eval` what the SDK really serves afterwards.

## What the agents do alone, and where a person decides

| Done without asking | Decided by a person |
|---|---|
| Writing the playbooks, the hypotheses, the attacks and the predictions | The brief: the goal, the event that counts, the venue, the paper stake and the rule |
| Checking the plan against Flagsmith (`plan` only reads) | The start |
| Paper trading every market with whatever the flag serves, and auditing the run against the seal as often as wanted | Stopping a run early, or switching the flag off |
| Counting markets, and reading the result once when the sample is in | The rollout |
| Stopping every version when the loss limit is reached | Restarting after that stop |
| Pausing every version, or tightening the loss limit, when the operator's flag in Flagsmith says so | Loosening the loss limit: a change to the brief and a restart of the runner |

Everything in the left column can be thrown away or repeated. Everything in the right column changes what trades or what the result means. Three things enforce the line:

- **An approval code.** `plan` prints what the start would create, and a code. The code is a digest of what will be served and how it will be judged: the flag, the environment, the control value, the split, each version's contents, the events and the rule. Change any of them and the code no longer matches. The rollout has its own code, a digest of the winner and the counts the person was shown, so nothing is rolled out on numbers nobody saw.
- **The person's own terminal.** For a protected environment (any named like production, and any the plan lists, here `Arena`) a code is not enough. `approve` refuses to run unless a terminal is attached, which an agent's shell is not, and asks the person to type the environment's name. Without it the script answers: "This environment is protected: start also needs the person to confirm on their own terminal."
- **No credentials for the debaters.** The two agents run with no tools at all. What they produce is text that the referee parses.

The limit of this is stated in the skill itself: approvals are a convention for an agent that follows its instructions. An agent that opens a pseudo terminal, or writes the approvals file, gets past them. We did exactly that, on a disposable environment, to rehearse the path. Against an agent that does not follow instructions, keep the Flagsmith key out of its reach.

## What guards the run

| Guard | What it stops | When |
|---|---|---|
| **The playbook referee** (`packages/arena/src/playbook.ts`) | An agent winning by a trick: an answer that is not a valid playbook (an agent ships data, never code), a playbook that says the same side more than 70% of the time and so rides the day's drift, or a rule that fired on fewer than 5 past markets | Before the start |
| **The runner's order of steps** (`packages/arena/src/runner.ts`) | A skip that favours one version: a market is dropped for missing prices, a thin book, an uneven price or a late quote before any version is asked for it | During the run |
| **The seal and the audit** (`skills/flagsmith-duel/scripts/duel.mjs`) | A change to the experiment in Flagsmith while it runs: the split, a version's contents, a version deleted, added or renamed, the metrics, the audience, a pause | During the run |
| **Experiment Guard** (`packages/guard`) | A pull request that changes what the experiment depends on while it runs: the flag or an event renamed in the brief, the call that reads the flag removed, a playbook file changed, and ten more rules | During the run |

**Why the seal exists.** We expected Flagsmith to lock a running experiment. Checked against Flagsmith Cloud on 27 November 2026, it does not: while an experiment was running, the Admin API accepted a change of split, an edit to a version's value and the deletion of a version, and a paused experiment went on serving every version. So the lock is the skill's own. The start writes a seal (`duel.seal.json`): the experiment, the split, the metrics and a hash of every version's contents. `audit` compares Flagsmith with the seal and exits with code 2 on any difference, so it can run in CI. `verdict` and `finish` run the audit first and refuse while the seal is broken.

**Experiment Guard on the arena.** The arena's runner takes the flag's name and the event names from the brief (`arenas/up-or-down/brief.json` declares the flag `trader` and the events `trade_won`, `trade_placed` and `paper_profit`) and passes them to the SDK through variables. No call in the code names them, so Experiment Guard watches the lines that declare them. While the experiment runs, a pull request is blocked when it renames or removes one of those declarations, or removes the last call that reads a flag through a variable. The files that decide what a version does (`playbook.ts` and `signals.ts`) are listed under `treatment_paths` in `.experiment-guard.arena.yml`, and a change to one of them mid run is blocked as EG006, because the result would mix two traders. Every report carries a note that names the lines Guard watches and says what it cannot see: the call that sends an event through a variable, and one of several variable reads of a flag.

Tried on a copy of this repository against a snapshot shaped like the arena's experiment, six branches got these answers:

| Branch | Before this change | Now |
|---|---|---|
| A metric's display name and a comment edited | pass | pass |
| `trade_won` renamed to `tradeWon` in the brief | block (EG001) | block (EG001) |
| The watch metric `paper_profit` dropped from the brief | block (EG001) | block (EG001) |
| The flag `trader` renamed in the brief | pass | block (EG002) |
| The desk's `getExperimentFlag` call replaced by a plain flag read, which enrols nobody | pass | block (EG002) |
| What a playbook's fallback side means changed in `playbook.ts` | pass | block (EG006) |

The same check then ran against the real experiment. On 28 November 2026, with experiment 1687 running in the `Arena` environment, Guard read it from Flagsmith: the rename of `trade_won` was blocked on both lines that declare it (EG001), and the branch that edits a metric's display name and a comment passed. Guard asks Flagsmith for the experiment, its metrics, the flag and its segments. It never asks for results.

The workflow in `.github/workflows/experiment-guard.yml` has a step for the arena. It runs on this repository's pull requests while the variable `ARENA_FLAGSMITH_ENVIRONMENT` holds the Arena environment's key. [Pull request #1](https://github.com/kartikangiras/oakenshield/pull/1) made the same rename while the experiment ran: the `guard` check failed, its comment names both lines and suggests the fix, and the pull request was closed without merging.

## Controls

The guards above keep the experiment honest. The controls below keep the run itself in bounds while it trades.

| Control | What it does |
|---|---|
| **Loss limit** | `risk` in the brief: `max_loss` 600 over the last 100 settled markets. Once those markets, every version together, have lost 600 paper dollars, the runner opens nothing for any version. All three stop, so the stop cannot favour one. |
| **Restart by a person** | A stop outlasts a restart of the runner. `npm run arena -- resume` only works in a person's own terminal and asks them to type the environment's name. The trade log records who approved it, and losses are counted afresh from there. |
| **Pause and tighten from Flagsmith** | `risk.flag` in the brief names the operator's flag, here `arena_trading`. Turn it off in Flagsmith and the runner opens nothing for any version in about half a minute, while open trades still settle. Turn it on and trading resumes. Its value, such as `{"max_loss": 450}`, lowers the loss limit while the arena trades. A value above the brief's is ignored and the runner says so. If Flagsmith does not answer, its last answer stands. Every pause and every change of the limit is a line in the trade log. |
| **Heartbeat** | The runner publishes its state at least once a minute. The Arena page shows that the runner is live, and after three quiet minutes it says when the runner was last heard. |
| **Fixed sample, read once** | 240 markets per version, set before the start. Outcomes are not fetched before that, and the first verdict is kept. |
| **Caps on every market** | 10 paper dollars a market and no more. A market is skipped, before any version is asked, when a side costs more than 65 cents a share or the order book is too thin for the stake. |
| **One runner** | A lock beside the trade log (`runner.lock`) names the runner's process and machine, and the runner touches it twice a minute. A second runner on the same machine is refused. On a host, a new container waits until the lock of the one before it has been quiet for three minutes. See "On a host instead of a laptop". |
| **Pull requests** | While the experiment runs, Experiment Guard blocks a pull request that renames the flag or an event in the brief, removes the flag read, or changes a playbook file. See "What guards the run". |

**How the loss limit was sized.** The limit is there to catch a broken playbook or a broken feed, not ordinary bad luck. On 96 hours of past markets we simulated 4,000 runs of 720 markets with the plan's three traders. The worst stretch of 100 markets in any run lost 554 paper dollars. In one run out of 100 the worst stretch lost 455 or more, and in a typical run it lost 284. A loss of 600 over 100 markets means 21 or fewer right calls out of 100.

**Why the flag can tighten the limit and cannot loosen it.** A flag in Flagsmith can be changed from anywhere in seconds, by a person or by an agent holding a key. That is what a pause or a tighter limit needs when something looks wrong at three in the morning. It is too easy for the opposite move. So the brief's limit is the ceiling, and the runner takes the lower of the two. A pause is not the loss limit's stop: it ends when the flag is on again, while a stop by the loss limit still needs a person at their own terminal. Both are checked before any version is asked for a market, so neither can favour one.

We rehearsed it on 28 November 2026 against a disposable Flagsmith environment, with the runner trading live markets on paper. The flag was turned off at 11:25:27 UTC and the runner paused at 11:25:49. It was turned on at 11:26:07 and the runner was trading again at 11:26:20. The value `{"max_loss":450}` was set at 11:26:28 and in force at 11:26:40. A value of 5000 was set at 11:27:05 and refused at 11:27:20, with the brief's 600 back in force.

```sh
npm run arena -- limits                                              # what the Arena environment serves now
flagsmith flag disable arena_trading -e <the Arena environment's key>   # pause every version
flagsmith flag enable arena_trading -e <the Arena environment's key>    # trade again
flagsmith flag update arena_trading -e <the Arena environment's key> --value '{"max_loss":450}'
```

**Break even beside the win rate.** Beating the coin is not making money. A right call pays one dollar a share, so the share of calls a version needs right to lose nothing is what it paid, fees included, divided by the shares it bought: about 53 percent on these markets. The Arena page shows that number beside each version's share of right calls. The rule judges right calls, and paper profit is watched, not judged. A win here earns the next rung of the ladder, not real money.

**A second reading, by window.** The eight markets of one five minute window move together, so Flagsmith's chance to beat the coin, which counts every market as its own unit, is more confident than the evidence. After the verdict is read, `npm run arena -- check` reads `trades.jsonl` again: it draws whole windows with replacement, 10,000 times with a fixed seed, and writes `check.json` with each playbook's lead over the coin in right calls, the range that holds 95% of the draws, and the share of draws in which the playbook was ahead. The Arena page shows it beside Flagsmith's numbers. The check refuses to run before the verdict has been read, and it never changes the verdict: Flagsmith's numbers and the rule decide.

## An earlier experiment: the first screen duel

Before the arena, the same skill settled a different argument. Two agents each wrote a first screen for this project's own dashboard, and one Flagsmith experiment with three versions (experiment 1497) ran them against the overview. The visitors were 1,020 AI personas, not people. The engine is `packages/duel`, and everything the duel produced is kept as it happened. The dashboard's Duel page still shows it.

![The Duel page: the verdict, then the eight steps and who does each](docs/images/duel.png)

### How a duel runs

| | Step | Who | What happens |
|---|---|---|---|
| 1 | The brief | A person | Writes one goal, the one event that counts, and a fact sheet: everything a version is allowed to claim. |
| 2 | Two proposals | The agents | Same brief, opposite convictions. Each writes a version, a hypothesis in one sentence, and a predicted result for all three versions. |
| 3 | Cross examination | The agents | Each attacks the other's version, concedes what it does better, and may revise its own once. The transcript is kept. |
| 4 | Referee check | The referee | Rejects a version that drops, renames or doubles the measured event, or claims something the fact sheet does not support. A rejected version goes back to its agent once. |
| 5 | Start approved | **A person** | Nothing exists in Flagsmith until now. The person confirms on their own terminal and passes an approval code, which is a digest of the plan. |
| 6 | The experiment | Flagsmith | One flag, three versions: today's as control and one variation per agent, whose value is that agent's whole version. The run is sealed. A change to it in Flagsmith breaks the seal, and a change to its code is blocked in the pull request. |
| 7 | The verdict | The referee | Read once, when every version has its planned sample, by a rule fixed before the start. "Neither beats today's" is a valid answer. Each agent's prediction is scored. |
| 8 | Rollout approved | **A person** | A second yes. Flagsmith completes the experiment with the winner, the flag serves it to everyone in that environment, and the losing version is removed. |

Steps 5 to 8 are the `flagsmith-duel` skill's script, which does every Flagsmith read and write through the Flagsmith CLI. The duel engine and an agent that uses the skill run exactly the same code.

### The first duel: this dashboard's first screen

Everything in this section is on disk in `duels/first-screen/`: the brief a person wrote (`brief.json`), the whole debate (`record.json`), the plan (`duel.json`) and, once it has run, the seal, the verdict and the approvals. The dashboard's Duel page (`/app/#/duel`) is those files, rendered.

#### The brief

| | |
|---|---|
| Goal | More first-time visitors run a check on a sample pull request from the first screen they land on. |
| The event that counts | `check_run`, sent when a visitor really runs Experiment Guard on a sample pull request |
| Must not get worse | `setup_snippet_copied`. A screen that wins a click and loses the people who would have set the tool up has not won. |
| Today's screen, the control | The dashboard's overview: tiles of counts, charts and lists. Nothing on it says what the product is for, and running a check means finding a small button in the header or opening the Playground. |
| Fact sheet | Eight statements a version may use, such as "A check only reads from Flagsmith. It changes nothing there." No customers, no testimonials, no number the sheet does not have. |

#### The two agents

Both are Claude Sonnet, called through the `claude` command with no tools. An agent's whole output is one JSON object: it can propose, attack, revise and predict, and nothing else. The two are given the same brief and differ in one paragraph, their conviction, so the experiment tests two ideas and not two samples of one.

| | Agent A: cut | Agent B: guide |
|---|---|---|
| Conviction (given to it) | People decide in seconds. Every extra word, step and choice costs visitors. The best first screen is the shortest honest path to the action: say the one thing that matters and put the button under it. | People do not press what they do not understand. A visitor who can see the problem and knows what the button will do presses it; a visitor who is rushed leaves. The best first screen shows the problem and walks the visitor to the action. |
| Hypothesis (its own) | If the first screen gives one concrete harm, a single sample pull request and a button that promises a verdict, then more first-time visitors will run a check, because the action is visible, the stakes are clear and nothing has to be read or chosen first. | If the first screen states the problem in plain words, shows one risky pull request and tells the visitor in two short steps what the button does, then more first-time visitors will press the check button, because they know what they will get and that it costs nothing. |
| Predicts that this share runs a check | Today's screen 5%, A 30%, B 27% | Today's screen 5%, A 20%, B 21% |
| What its rival's attack made it change | "I added one concrete example of the harm (renaming a tracked event ruins the data) to the text, and changed the button to say what the visitor gets back. I did not add steps or a read-only reassurance, because every extra line costs seconds from visitors who give a tool under a minute." | "I cut the steps from three to two and made them shorter so the button sits higher, removed the jargon-heavy opening sentence, and turned the caption and button into a verdict question. I kept the steps because a visitor who knows what the button will do and that it costs nothing is more likely to press it." |

| Agent A's screen | Agent B's screen |
|---|---|
| ![Agent A's first screen](docs/images/duel-agent-a.png) | ![Agent B's first screen](docs/images/duel-agent-b.png) |

Both screens passed the referee the first time. The whole debate took 6 model calls, 25 seconds and 25,935 tokens. The two agents chose the same heading on their own, and after the cross examination they share a button label too. What is left between them is the disagreement they were given: A names the harm in its one paragraph and gets out of the way, B spends two numbered lines on what to look at and what the button costs. The attacks, the concessions and both first drafts are in `record.json` and on the Duel page.

#### The experiment

| | |
|---|---|
| Flag | `first_screen`, multivariate. Its control value is the word `control`, which is not a screen, so the dashboard shows what it shows today. One variation per agent, with the keys `agent_a` and `agent_b`. Each variation's value is that agent's whole screen as JSON, so the versions are data that Flagsmith serves, not branches in the code. |
| Environment | `Duel`, made by the start for this run alone. The public demo's Production environment is not touched. |
| Who is enrolled | Visitors who open the dashboard at `/app/` with no page in the link |
| Identity | An anonymous random ID kept in `localStorage`, so a visitor keeps the version they were given |
| Split | Today's screen 34%, Agent A 33%, Agent B 33% |
| Exposure | Recorded by the Flagsmith SDK when the dashboard's home page reads the flag (`useExperiment('first_screen')` in `apps/dashboard/src/App.tsx`) |
| Goal metric | **Ran a check**: visitors who sent `check_run` at least once |
| Guardrail metric | **Copied the setup snippet**: visitors who sent `setup_snippet_copied` at least once |
| Sample | 300 visitors per version before any conversion is read |

#### The rule, fixed before the start

The rule is part of the plan, and the plan's digest is the approval code for the start. So the rule cannot be changed once numbers exist without the change showing.

1. **Seal broken, no verdict.** If the audit finds a difference between Flagsmith and what was started, the run cannot name a winner.
2. **Sample first.** Until every version has 300 visitors, only visitor counts are read. Conversions are not fetched, so neither a person nor an agent can stop the run on a lucky streak.
3. **Split check.** If the sample ratio p value is below 0.001, visitors were not divided as planned and the verdict is void. Flagsmith's own value is used when it gives one. It gives none for three versions, so here it is a chi square test of Flagsmith's visitor counts against the planned split, and the verdict says which was used.
4. **Qualify.** A version qualifies when Flagsmith's chance to beat control on `check_run` is above 95% and its chance to beat control on the guardrail is not below 5%. Flagsmith gives no estimate for a version with very few conversions. That version's guardrail is then judged by a one sided Fisher exact test on Flagsmith's counts, and the verdict records who judged each version.
5. **Decide.** Nobody qualifies: today's screen stays. One qualifies: it wins. Both qualify: the higher observed rate wins, and a two proportion z test on Flagsmith's counts says whether the two can be told apart at all. Flagsmith compares each version with control only, so that last number is this project's arithmetic and is labelled as such.
6. **Once.** The first verdict is kept in `duel.verdict.json`. Asking again returns it and does not read Flagsmith's results a second time.

Each agent's prediction is scored by its mean absolute error against the observed rates. The score never affects the decision.

**Why 300.** The number was fixed after a pilot on placeholder screens and before either agent's screen had a single visitor. Against today's screen the pilot's gap was so wide that a fraction of 300 would do. The question the duel exists for is the other one, which agent's screen is better. At rates like the pilot's, 300 per version finds a gap of 11 points between two versions four times out of five.

#### The visitors are AI personas, not people

The demo of a developer tool does not get 900 first-time visitors in two days. The duel's visitors are simulated, and every number they produce is labelled as simulated.

**What is real.** `scripts/traffic/personas.mjs` opens the built dashboard in headless Chrome, with a fresh browser profile per visitor. The dashboard asks Flagsmith which version to show, the Flagsmith SDK records the exposure, and the dashboard sends `check_run` when a click really runs a check. The script never picks a version and never sends an event. It watches what the page sent and whether Flagsmith accepted it.

**What is modelled.** The person. Each visitor is Claude Haiku playing one invented person, drawn from the seed and the visitor number before the page opens, so the persona cannot depend on the version:

- one of 10 roles (a backend engineer, a product manager, a student, a founder and so on)
- one of 12 ways they got here, weighted towards not having looked for it ("they opened it from a row of browser tabs and do not remember why")
- how much A/B testing they have done, from none to every week
- what is at stake for them today: for two in five nothing, for one in five a lot
- a mood (sceptical, in a hurry, distracted and four more)
- a patience of 1 to 5 actions, skewed low: 45% of personas have one action in them

On each turn the persona is shown the text a person would see in the window and a numbered list of what can be clicked, and answers with one action: click, scroll or leave. It is never told what is measured, that there is an experiment, which version it got, or that any action is wanted.

<details>
<summary>What each persona is told, word for word</summary>

```text
You are playing one person who has just opened a web page in their browser. Decide what this person does next.

The person:
- They are <role>.
- How they got here: <arrival>.
- A/B testing: this person <knowledge>.
- What is at stake for them today: <stakes>.
- Right now they are <disposition>.
- Patience: on a page like this they take at most <n> actions, and often none, before going back to what they were doing.

Each message shows what is on their screen: the text they can see, then a numbered list of what they can click. Answer with one JSON object and nothing else, in one of these three forms:
{"do":"click","target":<number from the list>,"because":"<one short sentence>"}
{"do":"scroll","because":"<one short sentence>"}
{"do":"leave","because":"<one short sentence>"}

Most people who open a tool's page look for a few seconds and leave without clicking anything, unless something is clearly worth their time. Do what this person would really do, not what would be thorough, polite or helpful. All three answers are equally acceptable.
```

The lists the persona is drawn from, and what it is shown on each turn, are in `scripts/traffic/personas.mjs` under "PERSONAS AND PROMPT". Every decision of every visitor, with its one sentence reason, is kept in `duels/first-screen/traffic/decisions.jsonl`.

</details>

**What this can and cannot show.** A persona is a model's guess at a person. The agents and the personas are the same model family, so a screen may win because it is written the way that family likes to read. The personas also click far more than people do: in the pilot 13% ran a check from today's screen, which would be a remarkable landing page. And with at most five actions almost none of them reach the setup page, so the guardrail is nearly idle (one snippet copied in 186 pilot visitors). What the run does show is that the whole chain holds on a real Flagsmith experiment with three versions, from the agents' JSON to the rollout, and which screen a model reader prefers. It is not a finding about people. Real visitors would be counted the same way, by pointing the dashboard at the duel's environment.

#### Result

**Agent B's screen won.** The verdict was read once, on 27 November 2026 at 20:38 UTC, 46 minutes after the start. Every visitor was an AI persona, not a person.

| | Visitors | Ran a check | Rate | Chance to beat today's screen | Lift over today's screen |
|---|---:|---:|---:|---:|---:|
| Today's screen | 329 | 55 | 16.7% | | |
| Agent A: cut | 333 | 201 | 60.4% | above 99.9% | +261% (+168% to +354%) |
| **Agent B: guide** | **353** | **308** | **87.3%** | **above 99.9%** | **+422%** (+294% to +550%) |

The counts, the chances and the lifts with their intervals are Flagsmith's, for experiment 1497 in the `Duel` environment. This is how the rule read them:

| Step of the rule | What it found |
|---|---|
| 1. Seal | Intact at the audit three minutes before the read. |
| 2. Sample | Every version was past 300 visitors. Until then only visitor counts had been fetched. |
| 3. Split check | p = 0.42, nowhere near the 0.001 line. Flagsmith gives no value for three versions, so this is our chi square test of its counts against the planned 34/33/33. |
| 4. Qualify | Both agents' screens are far above 95% on `check_run`. On the guardrail, 2, 4 and 0 visitors copied the snippet. Flagsmith gave no estimate for numbers that small, so the Fisher exact test judged both screens: p = 0.89 for Agent A and p = 0.23 for Agent B. Neither is below 0.05, so there is no veto. |
| 5. Decide | Both qualify, and Agent B has the higher rate. Our two proportion z test on Flagsmith's counts gives p < 0.001 for the 27 points between the two, so they can be told apart. |
| 6. Once | The verdict is `duels/first-screen/duel.verdict.json`, with every number above. Asking again returns that file. |

The guardrail was as idle as the pilot said it would be: six copies among 1,015 visitors. It vetoed nothing, and it could not have shown much either way.

**The rollout has not happened.** It is step 8 and it belongs to a person: `npm run duel -- approve finish` on their own terminal, then `finish` with the code the verdict printed. Until then the experiment keeps running and the `Duel` environment keeps serving all three versions.

**The predictions.** Before any visitor arrived, each agent forecast the share that would run a check on all three screens.

| | Today's screen | Agent A's | Agent B's | Off by, on average |
|---|---:|---:|---:|---:|
| Agent A predicted | 5% | 30% | 27% | 34.1 points |
| Agent B predicted | 5% | 20% | 21% | 39.4 points |
| What happened | 16.7% | 60.4% | 87.3% | |

Each agent forecast a narrow win for its own screen, and both were far too low about everything. Agent A's forecast was the closer one, and Agent A lost. Agent B got the order right by a single point and missed the size of its own win by 66. Neither is a forecaster to rely on, which is the case for running the experiment.

**Where the difference came from.** Every decision of every visitor is in `duels/first-screen/traffic/decisions.jsonl`, with the persona's reason in one sentence. This is the first thing each counted visitor did:

| First action | Today's screen | Agent A's | Agent B's |
|---|---:|---:|---:|
| Left | 201 (61%) | 132 (40%) | 45 (13%) |
| Pressed the screen's one filled button | | 201 (60%) | 307 (87%) |
| Scrolled | 34 (10%) | 0 | 1 |
| Clicked something else | 94 (29%) | 0 | 0 |

- **Against today's screen the win is the plain one.** An agent's screen asks one question, press or leave, and almost nobody did anything else. Today's screen lost 61% of its visitors at once and spread the rest over seven different controls. A typical reason for leaving it: "It's a dashboard for a tool I don't use yet, and nothing on screen tells me it's relevant to my work today, so I'll go back to what I was doing."
- **Between the agents, the whole gap opens at the first decision.** 40% left Agent A's screen and 13% left Agent B's. The two screens share a heading, a sample and a button label. What B adds is two numbered lines, and the second says what the button costs: "A few seconds, no account, read-only." Of the 307 personas who pressed B's button at once, 286 (93%) gave a reason that repeats it: the check is free, needs no account or only reads. A's screen ends its paragraph with "No account or install", and 31 of the 201 who pressed its button (15%) mention anything of the kind.
- **The gap is widest where B's conviction said it would be.** Among personas who have never run an A/B test, 45% ran a check from A's screen and 83% from B's. Among those who run them every week it was 63% and 89%. A product manager leaving A's screen: "The page is a developer code diff full of terms I don't follow, and I'm only comparing tools, so I'll go back to my list." A founder pressing B's button: "A free, no-account, read-only check of exactly the question I have about the rename, so it's worth a single click to see what it does."

A reason is what a model says about its own choice. It is a lead, not a measurement, and the readers are the same model family as the writers.

**The run.** 1,020 personas went through the dashboard in 35 minutes (seed `mwzeikie`): 1,646 calls to Claude Haiku, none failed, 2.49 million tokens in and 0.43 million out. Flagsmith counted 1,015 of them. The log shows the dashboard gave the other five today's screen and sent no exposure, which is what it does when Flagsmith's answer takes longer than the 2.5 seconds it waits. None of the five ran a check, and Flagsmith rightly left them out. For every version the script's own count of visitors who ran a check is the same as Flagsmith's. The run's summary is `duels/first-screen/traffic/summary.json`. The order the visits finished in, one character per counted visitor, is `duels/first-screen/traffic/replay.json`. The landing page and the dashboard's overview replayed the experiment from that file, one dot per visitor, until the arena took their place.

**The screens as the visitors got them.** The dashboard was restyled on 28 November 2026, after the verdict was read. The agents' screens kept every word and every control. The overview did not: it was simplified as well as restyled, so the control of this duel is the overview as it was on the day, shown here. The pictures of the agents' screens above are from the day too.

![Today's screen during the duel: the overview as it was on 27 November 2026](docs/images/duel-control.png)

A persona is given the text on the screen and a list of what can be clicked, never the pixels. A rerun against the new overview would still be a new experiment, with a different control.

### Rehearsed on real Flagsmith first

Every path of the script ran against Flagsmith Cloud, on disposable environments, before the real duel. Three of those runs are worth reading about.

**A pilot of the persona visitors.** 186 personas on two placeholder screens (not the agents' proposals), to see whether the chain holds and to choose the sample size. Flagsmith's counts matched the script's own exactly.

| | Today's screen | Placeholder A | Placeholder B |
|---|---|---|---|
| Visitors | 67 | 57 | 62 |
| Ran a check | 9 (13.4%) | 39 (68.4%) | 35 (56.5%) |
| Copied the setup snippet | 0 | 1 | 0 |

**A guardrail veto.** Scripted visitors at planted rates, built so that the version with the most clicks hurts the guardrail. The rule held: the version with the higher goal rate lost.

| | Control | `agent_a` | `agent_b` |
|---|---|---|---|
| Visitors | 57 | 59 | 50 |
| Ran a check | 9 (15.8%) | 29 (49.2%) | 31 (62.0%) |
| Chance to beat control (Flagsmith) | | 97.8% | 98.8% |
| Copied the setup snippet | 20 | 15 | 0 |
| Guardrail | | Flagsmith: 9.4% chance to beat control, above the 5% floor | No estimate from Flagsmith. Exact test: p < 0.01, **out** |
| Decision | | **Winner** | Out on the guardrail |

Flagsmith judged one version on the guardrail and gave no estimate for the other, on the same metric. That is why the verdict records who judged each version. The start and the rollout each needed the terminal approval; `finish --remove-losers` then completed the experiment with `agent_a`, and 10 of 10 test identities got `agent_a` from the SDK.

**An edit in the middle of a run.** After a start, one version's value was changed through the Admin API. Flagsmith accepted it. `audit` and `verdict` both answered "seal broken: version agent_b was edited", no verdict was given, and the run was stopped with a person's approval: the experiment was completed with control, and 10 of 10 test identities got today's version.

### Experiment Guard on the duel

`duels/first-screen/referee/` holds two changes a tidy teammate or agent might make while the duel runs, as diffs: one renames `check_run` to `checkRun`, the other removes the `useExperiment('first_screen')` call. With `FLAGSMITH_API_KEY` set:

```bash
GUARD_FLAGSMITH_ENVIRONMENT=<the duel environment's client-side key> \
  npm run guard -- check --diff duels/first-screen/referee/rename-event.diff
```

Run against the duel itself while experiment 1497 was running, the rename was blocked with three findings of rule EG001, one for each place the dashboard sends the event, and the removed call was blocked by rule EG002: "No new users enter First screen duel, so its results stop growing." Both answers are kept beside the diffs as `*.result.json`.

### Run a duel yourself

```bash
npm install
echo "FLAGSMITH_API_KEY=<organisation API key>" >> .env

# 1 to 4: write a brief (copy duels/first-screen/brief.json), then let the agents argue
FLAGSMITH_PROJECT=<project id> npm run duel -- debate duels/my-duel
npm run duel -- show duels/my-duel

# 5: what would the start do? Reads Flagsmith, changes nothing, prints the approval code
npm run duel -- plan duels/my-duel
npm run duel -- approve duels/my-duel start        # a person, on their own terminal
npm run duel -- start duels/my-duel --approve <code>

# 6: visitors (simulated), then the audit
npm run build
node scripts/traffic/personas.mjs --environment <the new environment's client-side key> \
  --visitors 1020 --until-each 300 --out duels/my-duel/traffic
npm run duel -- audit duels/my-duel

# 7 and 8
npm run duel -- verdict duels/my-duel
npm run duel -- approve duels/my-duel finish       # a person again
npm run duel -- finish duels/my-duel --approve <code> --remove-losers
```

Without a folder the commands use `duels/first-screen`. The engine in `packages/duel` is built for this dashboard's first screen: its versions are made of the dashboard's own blocks and sample pull requests. For any other flag, the skill is the general tool. To see the Duel page, run `npm run demo` and open `http://127.0.0.1:8787/app/#/duel` (`OAKENSHIELD_DUEL_DIR` points the server at another duel's folder). `REAL_VISITOR_ENVIRONMENTS` takes the keys of environments where real people are counted, and the traffic scripts refuse to send to those.

### What the duel does and does not show

- **The visitors are simulated.** A persona is a model's guess at a person, and the agents and personas are the same model family. The result says which screen a model reader prefers and that the machinery works. It is not evidence about people.
- **The debate was run twice.** The first record was spoiled by a bug of ours that cut the agents' attacks in the middle of a sentence. The bug was fixed and the second debate is the record. Neither had been shown to any visitor, and nothing was chosen between them.
- **The sample size changed once, before the start.** The first brief said 150 per version. The pilot on placeholder screens moved it to 300.
- **The guardrail fallback was added after a rehearsal**, when Flagsmith turned out to give no estimate for a metric with a handful of conversions. A guardrail that passes because nothing was measured is not a guardrail.
- **The winner ships in the duel's own environment.** The public demo keeps running on Production, where `first_screen` is switched off. Moving the winner there is one more decision for a person.
- **An edit that is made and undone between two audits leaves no trace** the script can see. Flagsmith's split and version values carry no change time. A scheduled audit narrows the window and does not close it.
- **Approvals are a convention**, as described above.

## Experiment Guard: the referee for code

**Stops pull requests from silently corrupting running Flagsmith experiments.**

A teammate renames `issue_opened` to `issueOpened` in a tidy-up PR. Tests pass, review passes, it ships. Flagsmith matches event names exactly, so from that moment one arm of your running experiment stops counting conversions. Two weeks later the experiment "wins" or "loses" for a reason nobody can see.

Experiment Guard reads the experiments that are running in Flagsmith right now, diffs the pull request, and blocks the merge when the change provably breaks what an experiment measures or serves. It explains the consequence in plain words, posts a one-click suggested fix, and lets a maintainer override with a label that gets recorded.

![Overview](docs/images/overview.png)

| | |
|---|---|
| ![Playground](docs/images/playground.png) | ![PR comment](docs/images/pr-comment.png) |

### Where you use it

Experiment Guard runs where code changes, not in a separate tool you have to remember to open:

| Where | How | What happens |
|---|---|---|
| **Pull requests** | GitHub Action (`action.yml`) | One comment per PR with the consequence and a suggested fix; the check fails on a blocking finding; a maintainer can override with a label. |
| **Coding agents** | MCP server (`experiment-guard mcp`) | Claude Code, Cursor and other MCP clients call `check_experiment_impact` on their own edits before they finish. |
| **Terminal and other CI** | CLI (`experiment-guard check`) | Check a branch or uncommitted work before pushing; exit code 1 on a block. |
| **Dashboard** | `apps/server` + `apps/dashboard` | Results from every repository, experiment code maps, rule settings, and a playground. The dashboard's *Set up* page has copy-paste snippets for all of the above. |

Nothing is published to npm or the GitHub Marketplace yet. To use it today, reference the Action as `kartikangiras/oakenshield@main` from a workflow, and run the CLI and MCP server from a clone (`cd packages/guard && npm link` puts `experiment-guard` on your PATH).

### What it is made of

| Part | Path | What it does |
|---|---|---|
| Engine + CLI | `packages/guard` | Diff parsing, scanner, 13 rules, report rendering, Flagsmith client (experiments, metrics, segments). Zero runtime dependencies. |
| GitHub Action | `action.yml` | Comments on the PR, posts suggested changes, fails the check, honours an override label. Flagsmith auth over OIDC, no stored key. |
| MCP server | `experiment-guard mcp` | Lets coding agents (Claude Code, Cursor, …) ask "will this edit break an experiment?" before they make it. |
| API server | `apps/server` | Collects reports from every repo, live event stream, playground, rule settings. |
| Dashboard | `apps/dashboard` | React 19 dashboard: overview, the arena, the duel, experiments and their code, checks, playground, rules, integrations. |
| Demo app | `examples/demo-app` | FirstPR, a small Next.js app with a running "Connect-first onboarding" experiment, plus 22 seeded pull requests. |

### Quick start

Requires Node 22.18 or newer (TypeScript runs natively, no build step for the engine or server).

```bash
npm install
npm run dev          # API on :8787 + landing page on http://localhost:5173, dashboard on /app/
```

Or build once and serve everything from one port:

```bash
npm run demo         # landing page on http://127.0.0.1:8787, dashboard on /app/
```

With no Flagsmith settings the server runs on demo data: five experiments (three running) and 60 days of real Experiment Guard runs against the demo app. A new demo check arrives every 45 seconds so the live views move; set `OAKENSHIELD_DEMO_TICK=0` to stop that.

Try the engine on its own:

```bash
npm run guard -- demo rename-event          # run one seeded scenario
npm run guard -- rules                      # list the rules
npm run guard -- check --demo --base HEAD~1 # check your last commit against the demo snapshot
```

### How a check works

```mermaid
flowchart LR
  PR[Pull request diff] --> S[Scanner<br/>exposures, variant branches,<br/>events, SDK, identity]
  FS[(Flagsmith<br/>running experiments)] --> R
  S --> R[13 rules]
  R --> V{Verdict}
  V -->|block / warn / pass| GH[PR comment<br/>suggested fixes<br/>check status]
  V --> D[Oakenshield dashboard]
  V --> A[Coding agent via MCP]
```

1. **Read Flagsmith.** For each running experiment: the flag, its variation keys, the metric events, the environment, and the segments that decide its audience (with the traits their rules match on). Through the Admin API with an API key, or the Flagsmith CLI authenticated by GitHub OIDC.
2. **Diff.** `git diff base...head`, plus the head version of every touched file. Works on uncommitted changes (`--head WORKTREE`) and on pasted diffs.
3. **Scan.** Find exposure calls (`useExperiment`, `getExperimentFlag`, …), branches on variation keys, `trackEvent` calls, SDK versions, `enableEvents`, identity code. Your own functions that wrap the SDK are read the same way once you list them under `calls`.
4. **Rules.** Thirteen rules. Only deterministic ones block by default, so a red check always means the code provably disagrees with Flagsmith.
5. **Report.** One PR comment, updated in place. Inline suggested changes where the fix is mechanical. A maintainer can add `experiment-guard:override`; the override and who added it are recorded.

| Rule | Catches | Default |
|---|---|---|
| EG001 | A metric event renamed or removed, at a call site or in the config file that declares it | block |
| EG002 | The experiment exposure call removed, or the flag key removed from the config file that declares it | block |
| EG003 | `enableEvents` switched off | block |
| EG004 | SDK pinned below the version that can send experiment events | block |
| EG005 | Code checks a variation key Flagsmith does not serve | block |
| EG006 | Code that only one arm renders changed mid-run, or a file listed under `treatment_paths` for the flag | warn |
| EG007 | Identity logic changed (users get a new bucket) | warn |
| EG008 | The exposure call moved (who counts as exposed changed) | warn |
| EG009 | An event name that almost matches a metric | info |
| EG010 | A short-lived script that never flushes events | info |
| EG011 | Dynamic event or flag keys the guard cannot check | info |
| EG012 | A trait the experiment's audience segment matches on is no longer sent | block |
| EG013 | The value sent for an audience trait changes | warn |

### GitHub Action

```yaml
# .github/workflows/experiment-guard.yml
name: Experiment Guard
on:
  pull_request:
    types: [opened, synchronize, reopened, labeled, unlabeled]

permissions:
  contents: read
  pull-requests: write
  id-token: write        # Flagsmith OIDC: no API key stored in GitHub

jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0
      - uses: kartikangiras/oakenshield@main
        with:
          flagsmith-environment: ${{ vars.FLAGSMITH_ENVIRONMENT }}
          # Without OIDC, store an organisation API key as a secret and pass it instead:
          # auth: api-key
          # flagsmith-api-key: ${{ secrets.FLAGSMITH_API_KEY }}
```

**Make the check required.** A failed check only stops a merge when the branch requires it. Under **Settings → Rules → Rulesets**, add a ruleset for your default branch, turn on **Require status checks to pass**, and add the check `guard` (the job name above). Until you do, a blocking comment says that GitHub will still allow the merge.

Inputs: `flagsmith-environment`, `flagsmith-project`, `flagsmith-api-url` (self-hosted), `auth` (`oidc` or `api-key`), `flagsmith-api-key`, `config`, `working-directory`, `fail-on` (`block`, `warn`, `never`), `report-url` and `report-token` (send results to a dashboard), `demo`.

For OIDC, create a trust relationship in Flagsmith for your repository first. If Flagsmith cannot be reached the guard fails open by default: it warns in the comment and does not block (`flagsmith.fail_open`).

### Configuration

`.experiment-guard.yml` at the repository root. Everything is optional.

```yaml
version: 1
flagsmith:
  environment: prod_env_key   # where your experiments run
  auth: oidc                  # oidc | api_key | cli | none
  fail_open: true
scan:
  include: ["app/**", "src/**", "package.json"]
  exclude: ["**/*.test.*"]
identity_patterns:
  - fp_vid                    # storage keys or cookies behind your identity
calls:                        # your own functions that wrap the SDK
  exposure: [useVariant]      # read like getExperimentFlag and useExperiment
  conversion: [track]         # read like trackEvent
treatment_paths:              # per flag: files that decide what its value does,
  checkout_flow:              # when that code sits far from the flag read
    - src/pricing/**
rules:
  EG006: warn                 # block | warn | info | off
override:
  label: experiment-guard:override
  min_permission: maintain
```

Guard recognises the SDK's own calls. If your code reaches the SDK through a wrapper with another name, list it under `calls`. When a running experiment's flag or event appears in your code but not inside a call Guard can read, the report carries a note that says so and points here.

Some projects keep flag keys and event names in a config file (json, yaml, toml, ini, properties or `.env`) and pass them to the SDK through a variable. Guard then treats the line that declares a key as the place the experiment depends on: removing or renaming it is caught by EG001 and EG002, and so is removing the last call that reads a flag through a variable. Guard cannot prove the variable is filled from that file, so the finding says "if that variable is filled from here", and a maintainer's override stays available. `treatment_paths` covers what no call shows: list the files that decide what a flag's value does, and a change to one of them while that flag's experiment runs is reported as EG006.

Silence a single line, with a reason that ends up in the report:

```ts
// experiment-guard-ignore EG006: copy fix approved by the experiment owner
```

### Flagsmith webhooks

Code is only half of it: someone can also change a running experiment in Flagsmith. Point Flagsmith's webhooks at the server and Experiment Guard watches that side too.

1. In Flagsmith, add `https://<your-server>/api/webhooks/flagsmith` under **Organisation settings → Webhooks**. Organisation webhooks receive every flag change (`FLAG_UPDATED`, `FLAG_DELETED`) and the audit log (`AUDIT_LOG_CREATED`, including segment edits). An environment webhook works too but only sends flag changes; if you add both, duplicate deliveries are ignored.
2. Give the webhook a secret and start the server with the same value in `OAKENSHIELD_WEBHOOK_SECRET`. Deliveries are verified against `X-Flagsmith-Signature` (hex HMAC-SHA256 of the body).
3. Optionally set `GITHUB_TOKEN` so re-checks write back to pull requests.

What happens on each delivery:

- **A running experiment's flag changes** (weights, value, on/off, segment override) or **is deleted**: an alert in the dashboard bell, as a toast, and on the experiment.
- **A segment that decides an experiment's audience is edited**: an alert.
- **An experiment starts, ends, or changes its metrics, variations or audience**: every open pull request (the latest CI result per PR from the last 14 days) is re-checked against the new snapshot. PRs whose verdict changes get a new check, an updated PR comment, and a commit status named `Experiment Guard (Flagsmith)`. Mark that status as required if you want it to block merges.

On demo data, *Set up → Flagsmith webhooks* has buttons that simulate each case. "Start Sticky docs sign-up CTA" flips two open docs pull requests to blocked.

### MCP for coding agents

A coding agent renames an event as readily as a teammate does, and faster. The MCP server lets the agent check its own edit against what is running in Flagsmith before it finishes, instead of leaving that to a reviewer.

```bash
claude mcp add experiment-guard -- node /path/to/oakenshield/packages/guard/bin/experiment-guard.js mcp
```

| Tool | What the agent gets |
|---|---|
| `list_protected_experiments` | The experiments running in Flagsmith now: the flag, its variation keys, the metric events, the audience traits, and the files and lines that name them. In short, what not to rename |
| `check_experiment_impact` | The verdict and findings for its uncommitted changes (or any refs, or a unified diff), each with the consequence and the exact line to put back |
| `explain_rule` | What a rule means and how to fix it |

Pass `--demo` to try it without Flagsmith; set `FLAGSMITH_API_KEY` and `GUARD_FLAGSMITH_ENVIRONMENT` for real data.

**On the duel.** While the duel's experiment runs, `check_run` is one of the names nobody should tidy. An agent that renames it to `checkRun` is told so by `check_experiment_impact` before it finishes, with every call site and the line to put back. `duels/first-screen/referee/rename-event.diff` is that change. Checked with the CLI while the duel was running, it is blocked with three findings, one for each place the dashboard sends the event.

**What it saves.** Doing this by hand means opening Flagsmith, listing what is running, and searching the diff for every flag, variation key, metric event and audience trait, on every change. Nobody does that, which is how the rename ships. What a miss costs is the experiment's whole run so far: the data cannot be repaired afterwards, so the experiment starts again.

**A person stays in charge.** Experiment Guard only reads from Flagsmith. It never changes a flag, an experiment or your code. A fix is a suggestion: the agent is handed the line to put back, and on a pull request a person accepts the suggested change with a click. A block can be lifted only by a person with the `maintain` role or higher adding the override label, and who did it is written into the report.

### The first experiment: what the demo opens on

Before the duel, Oakenshield ran a simpler test on the same screen, with two versions written by a person. It is still running on the public demo, and Experiment Guard guards the code it depends on. The duel falls back to it: where `first_screen` serves no screen, `demo_start` decides what the dashboard opens on.

**The question.** When someone opens the demo for the first time, do more of them run a check if it opens on a broken pull request they can check with one button (`try_it`), instead of on the overview (control)?

**The hypothesis.** `try_it` gets more first-time visitors to run a check. The risk is that it skips the overview, which is the screen that says why you would want this, so fewer visitors may go on to set it up. The guardrail metric watches for that.

| Control: the overview | `try_it`: one broken pull request, one button |
|---|---|
| ![The overview, which the control version opens on](docs/images/overview.png) | ![The guided screen, which the try_it version opens on](docs/images/guided.png) |

The overview is this test's control, and it changed twice on 28 November 2026, while the test was running. A restyle simplified it. A second pass put the duel's replay at the top and cut the rest down to one section about pull requests. A third change put the trading arena's score where the replay was. The pictures show both screens after the second change. Whatever Production counts after each redeploy is about the overview as it was then.

| | |
|---|---|
| Flag | `demo_start`, multivariate: the value `overview` for control and one variation with the key `try_it` |
| Who is enrolled | Visitors who open the dashboard at `/app/` with no page in the link. A link to a dashboard page is honoured and is not part of the test |
| Identity | An anonymous random ID kept in `localStorage`, so a visitor keeps the version they were given |
| Split | Every enrolled visitor, 50/50 |
| Exposure | Recorded when the dashboard's home page reads the flag (`useExperiment('demo_start')` in `apps/dashboard/src/App.tsx`) |
| Goal metric | **Ran a check**: the event `check_run`, expected to increase |
| Guardrail metric | **Copied a set-up snippet**: the event `setup_snippet_copied`, must not decrease |

**The decision rule, fixed before any data came in.** Roll out `try_it` if its chance to beat control on *Ran a check* is over 95%, the interval is clear of zero, and the guardrail is not losing (its chance to beat control stays above 5%). If the result is inconclusive, say so, show the interval and keep the test running. Act on nothing if the sample ratio check fires.

The test is off unless the server is started with `DASHBOARD_FLAGSMITH_ENVIRONMENT`. Experiment Guard guards it in this repository's own pull requests: rename an event, the flag or the variation, turn events off or pin an old SDK, and the pull request is blocked.

#### Real visitors and scripted visitors are kept apart

The demo of a developer tool does not get hundreds of first-time visitors in a few days. So the same experiment also runs on scripted visitors, in Flagsmith environments of their own. Scripted numbers are reported as simulated and are never added to the real ones.

| Flagsmith environment | Who visits | What it is for |
|---|---|---|
| Production | People who open the public demo | The real test. No scripted traffic is sent here |
| Simulation | Scripted visitors only | The scripted run described below |
| Simulation dry run | Scripted visitors only | An A/A check of the whole pipeline before the scripted run |

#### How a scripted visitor behaves

`scripts/traffic/visitors.mjs` opens the built dashboard in headless Chrome, one fresh browser profile per visitor, with identities named `sim-…` so they can be told apart in Flagsmith.

```bash
npm run build
node scripts/traffic/visitors.mjs --environment <client-side key> --visitors 25   # add --aa for the dry run
```

**What is real.** The dashboard asks Flagsmith which version to show, the dashboard records the exposure, and the dashboard sends each event when a button is really clicked. The script never reads the flag and never sends an event itself.

**What is modelled.** When a visitor clicks and when they leave. Every visitor follows the same rule, whichever version they were given:

1. 40% leave from the first screen.
2. The rest press the main button of the screen they are on until a check has run. That is two clicks from the overview (*Run a check*, then *Run Experiment Guard*) and one click from the guided screen.
3. Then they open *Set up* and copy the snippet.

Before every click, 30% of the visitors still there leave instead.

**What this can and cannot show.** The model knows nothing about what persuades a person. The only difference between the versions is that one needs a click fewer, so the model itself predicts the result: about 29% of control visitors and 42% of `try_it` visitors run a check, and about 14% and 21% copy a snippet. The scripted run therefore shows that the experiment works end to end (assignment, exposure, events, Flagsmith's statistics and the decision rule) and what one click less is worth if people drop off at the same rate at every step. It does not show how real people respond to the guided screen, and it cannot test the worry behind the guardrail. Only the Production test can.

#### Traffic target and stopping rule

- **Dry run (A/A).** 400 scripted visitors, about 200 per version. Every visitor ignores the first screen and opens the Playground from the address bar, so both versions get the same behaviour and any difference is noise. It passes if Flagsmith's counts match the script's own, the split shows no sample ratio mismatch and no metric shows a winner.
- **Scripted run.** 800 scripted visitors, about 400 per version, sent by `.github/workflows/simulated-traffic.yml` in 32 batches of 25, one every half hour. With 400 per version a difference of about 9 points in *Ran a check* is found four times out of five; the 13 points the model implies, more than nine times out of ten.
- **Stopping.** The run stops after the 32nd batch or at 12:30 UTC on 28 November 2026, whichever comes first. Results are read once, after it stops, and judged by the decision rule above. Nobody looks early and stops on a good day.
- **Production.** Real visitors keep being counted on their own. With the handful of visitors a demo gets in a few days, expect that result to be inconclusive, and it will be reported as it stands.

#### Results

**Dry run (A/A, simulated).** 400 scripted visitors on 26 November 2026. Flagsmith's counts match the script's own count exactly, for the exposures and for both events.

| | Control | `try_it` | Chance that `try_it` beats control |
|---|---|---|---|
| Visitors | 224 | 176 | |
| Ran a check | 59 (26.3%) | 49 (27.8%) | 63% |
| Copied a set-up snippet | 27 (12.1%) | 22 (12.5%) | 55% |

No metric shows a winner, which is right when both versions behave the same. The split is the weak spot: 224 to 176 is 56/44, and a chi square test gives p = 0.016. Flagsmith reported no sample ratio value for this run, and the usual alarm line for a mismatch is p < 0.001, so this does not fire, but it is uneven enough to check. Flagsmith was asked which version 1,000 more identities would get, without any of them visiting: 482 `try_it` to 518 control, which is what an even split looks like. The scripted run is held to the line fixed here, before it starts: its result is not acted on if its split gives p < 0.001.

**Scripted run (simulated).** Not finished. The numbers go here once it stops.

One thing changed while it ran, on 27 November at 16:15 UTC, with 3 batches sent and no result read. GitHub had started the half-hourly schedule only twice in 17 hours, and one run sent nothing because Chrome hung as it started on the runner. Since then each run starts the next one itself, about half an hour later, and a Chrome start that hangs is tried again. The batch size, the number of batches, the visitor model, the stop time and the decision rule are as planned.

**Production (real visitors).** Running.

## Dashboard and API

The server keeps a JSON store (`apps/server/.data/`), streams events over SSE, and serves the built dashboard.

| Env | Default | |
|---|---|---|
| `PORT`, `HOST` | `8787`, `127.0.0.1` | |
| `OAKENSHIELD_MODE` | auto | `demo` or `live`. Live when Flagsmith settings are present. |
| `FLAGSMITH_API_KEY`, `GUARD_FLAGSMITH_ENVIRONMENT` | | Live Flagsmith data |
| `OAKENSHIELD_REPO_PATH` | | A checkout to scan for code references |
| `DASHBOARD_FLAGSMITH_ENVIRONMENT` | | Client-side key of the environment the dashboard's own experiments run in. Unset, they are off |
| `OAKENSHIELD_ARENA_DIR` | `arenas/up-or-down` | The arena the Arena page shows |
| `OAKENSHIELD_DUEL_DIR` | `duels/first-screen` | The duel the Duel page shows |
| `OAKENSHIELD_TOKEN` | | Bearer token required on `POST /api/reports` and `POST /api/arena/state` |
| `OAKENSHIELD_WEBHOOK_SECRET` | | Secret set on the Flagsmith webhooks; unsigned deliveries are rejected when set |
| `GITHUB_TOKEN`, `GITHUB_API_URL` | | Lets webhook re-checks update PR comments and commit statuses |
| `OAKENSHIELD_DEMO_TICK` | `45` | Seconds between replayed demo checks, `0` to stop |
| `OAKENSHIELD_RESEED` | | `1` regenerates demo data on start |

Send any CLI or CI run to it with `--report-url https://your-dashboard` (and `OAKENSHIELD_TOKEN`).

Endpoints: `POST /api/webhooks/flagsmith`, `GET /api/alerts`, `POST /api/flagsmith/simulate` (demo), `GET /api/health`, `GET /api/client-config`, `GET /api/arena`, `POST /api/arena/state` (the runner's push), `GET /api/duel`, `/api/overview?days=30`, `/api/experiments[/:id]`, `/api/checks?verdict=&repo=&rule=&q=`, `/api/checks/:id`, `POST /api/checks` (`{scenarioId}` or `{diff}`), `POST /api/reports`, `GET|PUT /api/rules[/:id]`, `GET|PUT /api/settings`, `GET /api/scenarios`, `GET /api/stream`.

## Development

```bash
npm test             # engine scenarios, parsers, git integration, MCP, API, the duel's debate and screen referee, the arena's playbooks, paper fills, ledger and runner
npm run e2e          # every surface end to end: CLI, Action, MCP, live server, signed webhooks, the Flagsmith SDK
npm run typecheck
npm run build        # dashboard -> apps/dashboard/dist
```

The engine and server are plain TypeScript run directly by Node (erasable syntax only: no enums, no parameter properties, `.ts` import extensions). The scenario suite in `examples/scenarios.json` is the spec: every seeded pull request must get exactly its expected verdict and rules, and the eight "should pass" ones must stay quiet.

```
packages/guard/src
  engine.ts        runCheck(): diff -> findings -> verdict
  scanner.ts       what a line does: exposure, variant, event, SDK, identity
  rules/           EG001–EG013
  traits.ts        where code sends Flagsmith traits
  flagsmith.ts     Admin API and CLI clients, snapshot files
  github.ts        PR comment, suggestions, override label, step summary
  mcp.ts           stdio MCP server
packages/arena/src
  playbook.ts      the playbook language, the coin, and the playbook referee
  signals.ts       the ten signals, from one minute prices that have closed
  history.ts       past markets: the fact sheet, and the day held back
  agents.ts        the two agents: what each is told and asked
  debate.ts        propose, attack, revise; the record and the plan
  market.ts        Polymarket, read only: markets, order books, resolutions
  spot.ts          one minute prices from Binance's public data
  paper.ts         a paper fill from the real order book, and its settlement
  desk.ts          Flagsmith's Node SDK: who trades a market, and its events
  ledger.ts        the trade log, and the state the page shows
  runner.ts        every five minutes, for every asset, one live market
  cli.ts           debate, show, run, and the skill's steps
packages/duel/src
  agents.ts        the two agents: what each is told and asked
  debate.ts        propose, attack, revise; the record and the plan
  screen.ts        what a screen may contain, and the screen referee
  llm.ts           the claude command, with no tools
  cli.ts           debate, show, and the skill's steps
skills/flagsmith-duel
  SKILL.md         the whole job in about 4,100 characters
  scripts/duel.mjs every Flagsmith step, through the Flagsmith CLI
  references/      the plan file, the rule, what is and is not guarded
scripts/traffic    persona visitors and scripted visitors, on the built dashboard in headless Chrome
apps/server/src    node:http API, store, stats, demo seed, SSE
apps/dashboard/src React dashboard, hand-written CSS and SVG charts
```

## Roadmap

- New findings after an override need a fresh override (today the label covers later pushes too).
- A rule for a conversion call that moves: EG008 covers the exposure call, but moving `trackEvent` also changes what counts.
- Go, Java and Flutter call-site scanners (the SDK version rule already covers them; the scanner reads JS/TS and Python).
- Pull the metric definitions straight from Flagsmith experiment results as the API grows.
- GitLab merge request comments.
- An arena where the unit is a whole five minute window, so markets that move together count once.
- An arena that runs over several days, so a result does not rest on one day's market.
- A workflow that audits a running duel on a schedule.
- A duel between more than two agents (the skill already takes up to four challengers).

## License

MIT
