<p align="center"><img src="docs/brand/oakenshield-mark.svg" width="88" alt="Oakenshield"></p>

# Oakenshield

**AI agents propose. Flagsmith decides.** Oakenshield is a release process for decision logic written by AI, proven on real markets. An agent writes the change, a Flagsmith flag holds it, a randomised experiment judges it on paper, guards protect the experiment, and a person approves each step.

The proof is a trading arena. Two AI agents each write a trading playbook. A coin is the control. Flagsmith deals every market to one of the three, a rule fixed in advance decides, and a person approves the start and the rollout.

An agent can write a trading strategy in a minute and argue well for it. Arguing does not settle whether it beats a coin. Oakenshield gives two agents the same fact sheet and opposite convictions: one trades with the recent move, the other against it. Each writes a playbook and attacks the other's. Then the argument stops: both playbooks and a coin trade the same five minute markets in one Flagsmith experiment, and Flagsmith deals every market to one of the three at random. The main arena trades eight US large caps, as a replay of recorded exchange sessions. A second arena trades Polymarket's crypto markets live, and it is one click away on both pages. All of it is paper trading. No order is ever placed, and there is no account, wallet or key. The agents hold no credentials. Nothing starts and nothing rolls out without a person's yes.

![The dashboard: both playbooks of the stock arena in plain words, with their right calls on the sessions the agents saw and on the sessions held back](docs/images/arena.png)

**The result on US stocks, read once on 29 November 2026: the coin stays.** On 792 recorded markets from the sessions of 23 and 24 November the coin made the right call 52.8% of the time, Turncoat 52.7% and Flagbearer 42.0%. Flagsmith gave Turncoat a 48.7% chance to beat the coin and Flagbearer 0.2%, and the rule fixed before the start asked for more than 95%. After costs both playbooks lost paper money, Turncoat $329.63 and Flagbearer $1,094.46, and the coin's gain of $162.75 is a coin's luck over 282 flips. This run is a replay of recorded sessions: the prices are from the past, and Flagsmith dealt and judged every market as it would a live one. The numbers are under [Result on US large caps](#result-on-us-large-caps).

![The decided stock arena on the dashboard: the verdict, Flagsmith's numbers for the three versions, the second reading by five minute window, each agent's prediction and who approved what](docs/images/arena-result.png)

**The result on live crypto markets, read once the same day: the coin stays.** On 748 live Polymarket markets the coin made the right call 53.8% of the time, Turncoat 52.4% and Flagbearer 46.7%. Flagsmith gave Turncoat a 37.7% chance to beat the coin and Flagbearer 4.4%. None of the three made paper money. The numbers are under [Result](#result).

In both arenas, playbooks that an AI wrote and argued well for were stopped on paper, before any of them decided anything. That is what the process is for.

![The decided crypto arena on the dashboard, with the same parts](docs/images/arena-result-crypto.png)

**Try the agents yourself at the trading desk.** Pick demo replay or real markets, US stocks or crypto, and a ticker. Switch Flagbearer, Turncoat and the coin on or off, size the position, and place your own call beside theirs. Every five minutes they call the next market with the playbooks their arena sealed, their orders fill, the market settles and the paper profit lands, on a chart with one lane of calls per agent. The desk is operated from Flagsmith: a kill switch, a switch per agent, and a dealer that can deal each market to one agent, as the arenas' flags do. Nothing is ordered, and nothing a visitor does reaches Flagsmith. See [The trading desk](#the-trading-desk).

![The trading desk with the flag dealing: Flagsmith's five switches for the desk, a replay of NVDA's latest session where each market went to the agent Flagsmith dealt it to, their banked paper profit, the order ticket and the blotter](docs/images/desk.png)

| Part | Path | What it is |
|---|---|---|
| **The arena** | `packages/arena`, `arenas/us-large-caps`, `arenas/up-or-down` | Two playbooks written by AI agents and a coin paper trade five minute markets: US large caps as a replay of recorded sessions, and Polymarket's crypto markets live. One Flagsmith experiment with three versions, where one market is one unit, says whether either playbook beats the coin. Scenarios carry the same arena to US stocks, sector funds and crypto spot, for a desk to run on its own tickers. |
| **The trading desk** | `apps/server/src/desk.ts`, `apps/dashboard/src/pages/Desk.tsx` | A page where anyone picks a market and watches the sealed playbooks and the coin trade it on paper, from public prices, and trades beside them. |
| **The `flagsmith-duel` Agent Skill** | `skills/flagsmith-duel` | The Flagsmith half of the job for any coding agent and any flag, on the Flagsmith CLI: plan, start, seal, audit, verdict, rollout. One line of JSON per step. |

## The promotion ladder

An agent can write a new rule in a minute and argue well for it. Before that rule decides anything, it climbs one rung at a time, and a person approves each climb. The arena is the second rung.

| | Rung | What it is here | State |
|---|---|---|---|
| 1 | Backtest | Each playbook is replayed on past markets. The agents saw the older ones, and the newest were held back and scored afterwards. A good backtest earns a place in the experiment and nothing more. | Built |
| 2 | Paper experiment | The arena. One Flagsmith flag holds the versions, Flagsmith deals every market to one of them at random, and a rule fixed before the start reads the result once. The prices are real, recorded for the stock arena and live for the crypto arena, and no money moves. | Built |
| 3 | Small canary | With real stakes, the winner would next decide a small share of the traffic under the same loss limit. This project stops before that rung: everything here is paper, so there is no small real exposure to take. | Not built |
| 4 | Full rollout | A person approves, Flagsmith completes the experiment with the winner, and the flag serves it to every market in that environment. Here that is still paper trading. | Built, on paper. Carried out once: the crypto arena's flag serves the coin since 29 November 2026 |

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

Everything in this section is on disk in `arenas/up-or-down/`: the brief a person wrote (`brief.json`), the whole debate (`record.json`) and the plan (`duel.json`). A run adds the seal, the trade log (`trades.jsonl`), the verdict and the approvals. The dashboard (`/app/`) is those files, rendered.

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

### Result

**The coin stays.** Neither playbook beat the coin. Experiment 1687 in the environment `Arena` was read once, on 29 November 2026 at 08:57 UTC, after every version had its 240 markets. Every number in this table is Flagsmith's.

| | Coin (control) | Flagbearer (`agent_a`) | Turncoat (`agent_b`) |
|---|---|---|---|
| Markets (Flagsmith's exposures) | 262 | 240 | 246 |
| Trade won | 53.8% (141) | 46.7% (112) | 52.4% (129) |
| Chance to beat the coin (Flagsmith) | | 4.4% | 37.7% |
| Trade placed (guardrail) | 100.0% (262) | 100.0% (240) | 100.0% (246) |
| Paper profit per market, mean (watched) | −$0.13 (−$33.61 in all) | −$1.52 (−$364.88 in all) | −$0.18 (−$44.47 in all) |
| Predicted by Flagbearer before the start | 50% | 52% | 51% |
| Predicted by Turncoat before the start | 50% | 51.5% | 52% |

- **The verdict**, as `arenas/up-or-down/duel.verdict.json` holds it: "Control 53.8%. agent_a 46.7% (4.4% chance to beat control): did not clear 95.0%. agent_b 52.4% (37.7% chance to beat control): did not clear 95.0%. Neither beats the control version, so it stays. No guardrail fell."
- **The experiment.** Number 1687 on the flag `trader`. A person approved the start on 28 November 2026 at 13:40 UTC and Flagsmith started it at 13:41 UTC. The runner dealt its first market at 15:24 UTC. The last market of the sample opened at 08:40 UTC on 29 November, its outcome reached Flagsmith at 08:47 UTC, and the verdict was read ten minutes later.
- **Flagsmith and the trade log agree.** Flagsmith counted 262, 240 and 246 markets and 141, 112 and 129 won trades. The runner's own log holds the same six numbers.
- **The split check.** p = 0.81, by this project's chi-square test on Flagsmith's visitor counts against the planned 34/33/33. The rule voids a run below 0.001. Flagsmith excluded no visitor.
- **Agent against agent.** Turncoat's rate is 5.8 points above Flagbearer's, with p = 0.20 by this project's two proportion test on Flagsmith's counts. Flagsmith compares each version with the control only. The run does not tell the two playbooks apart either.
- **Nobody made paper money.** At the prices paid, a trader needed about 54% right calls to break even: 54.2% for the coin and 53.8% for each playbook. The coin lost $33.61 on $2,620 staked, Turncoat $44.47 on $2,460 and Flagbearer $364.88 on $2,400. The coin's 53.8% is a coin's luck over 262 flips, not an edge.
- **The predictions.** Both agents predicted 50% for the coin and put themselves about two points above it. Flagbearer's mean absolute error was 3.5 points and Turncoat's 3.0. Neither predicted that the coin would have the highest rate.
- **A second reading, by window** (`check.json`, from `npm run arena -- check`). 748 settled markets in 104 five minute windows, and 10,000 draws of whole windows. Flagbearer is 7.1 points behind the coin (95% of the draws lie between −18.5 and +4.4) and ahead of it in 10.4% of the draws, where Flagsmith says 4.4%. Turncoat is 1.4 points behind (−11.9 to +8.7) and ahead in 39.4%, where Flagsmith says 37.7%. The window reading is less sure than Flagsmith's, as expected, and both fall on the same side of the 95% line.
- **Approvals** (`duel.approvals.json`). The start: `kartik`, 28 November 2026 at 13:40 UTC, code `81bc221176`. The rollout: `kartik`, 29 November 2026 at 11:22 UTC, code `6d14043f10`. The step that carries it out, `finish --approve 6d14043f10`, ran at 12:55 UTC: Flagsmith completed experiment 1687 with the control, and the skill checked that 10 of 10 test identities now get the coin.
- **Skipped before the deal: 236 markets.** 117 had no one minute prices at the decision time, 90 were no longer an even bet (one side cost more than 65 cents; 54 of these were hype and 23 zec), 12 had no order book, 12 had a book too thin for the stake and 5 had no market on Polymarket. Each was dropped before any version was asked for it. No trade was voided.
- **The loss limit never held the run.** The limit was a paper loss of $600 over the last 100 settled markets. The log has no halt. When the verdict was read the loss over the last 100 stood at $176.33.
- **The run took 17 hours, not eight.** The runner was on a laptop, and from 22:35 UTC to 07:20 UTC the laptop slept in bursts. Of the 208 five minute windows between the first market and the last, the runner traded in 104, skipped every market in 19 (15 of them the first window after a wake, when the one minute prices were not in yet) and never saw 85. A window the runner never saw was dealt to nobody, so it favoured no version. It made the run longer and spread the sample over more hours of the day. A host that stays up is the answer to it: see [On a host instead of a laptop](#on-a-host-instead-of-a-laptop).
- **The files are the run as it stood at the read.** `arenas/up-or-down/trades.jsonl` is the log up to the moment the verdict was read, 2,237 lines, and `state.json` is computed from those lines. After the read the runner traded on, because the experiment stayed open until the rollout was carried out. Those later markets are not part of this result, and the verdict is not read a second time.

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

### The stock arena: US large caps

`arenas/us-large-caps` is the first scenario written out and run, and it is the arena both pages open on. The folder holds the brief from `init`, the whole debate (`record.json`), the plan (`duel.json`), the seal, the approval, the trade log, the verdict and the second reading. **Experiment 2973 in the environment `Large caps` replayed the recorded sessions of 23 and 24 November 2026 and was read once: the coin stays.** The start made the environment, the flag `trader_large_caps` with both variations, the three metrics and the experiment, after a person approved it on their own terminal. The numbers are under [Result on US large caps](#result-on-us-large-caps).

Both agents are `opus`. They saw 5,442 past markets from the sessions of 2 to 16 November 2026, where Up won 48.7%. The 2,080 markets of 17 to 20 November were held back. The experiment replayed the recorded sessions from 23 November on, which no agent and no rehearsal had seen.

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

### Result on US large caps

**The coin stays.** Neither playbook beat the coin. Experiment 2973 in the environment `Large caps` was read once, on 29 November 2026 at 12:02 UTC, after every version had its 240 recorded markets. It is a replay of recorded sessions, those of 23 and 24 November 2026: the prices are from the past, and Flagsmith dealt and judged every market as it would a live one. Every number in this table is Flagsmith's.

| | Coin (control) | Flagbearer (`agent_a`) | Turncoat (`agent_b`) |
|---|---|---|---|
| Markets (Flagsmith's exposures) | 282 | 269 | 241 |
| Trade won | 52.8% (149) | 42.0% (113) | 52.7% (127) |
| Chance to beat the coin (Flagsmith) | | 0.2% | 48.7% |
| Trade placed (guardrail) | 100.0% (282) | 100.0% (269) | 100.0% (241) |
| Paper profit per market, mean (watched) | +$0.58 (+$162.75 in all) | −$4.07 (−$1,094.46 in all) | −$1.37 (−$329.63 in all) |
| Predicted by Flagbearer before the start | 50% | 49% | 51% |
| Predicted by Turncoat before the start | 50% | 49.5% | 51% |

- **The verdict**, as `arenas/us-large-caps/duel.verdict.json` holds it: "Control 52.8%. agent_a 42.0% (0.2% chance to beat control): did not clear 95.0%. agent_b 52.7% (48.7% chance to beat control): did not clear 95.0%. Neither beats the control version, so it stays. No guardrail fell."
- **The experiment.** Number 2973 on the flag `trader_large_caps`. A person approved the start on 29 November 2026 at 11:51 UTC and Flagsmith started it at 11:53 UTC. The replay dealt 792 recorded markets in 99 five minute windows in under four minutes, from the first window of 23 November to the window of 18:20 UTC on 24 November, where the last version reached its 240. The verdict was read at 12:02 UTC, once Flagsmith had counted every outcome.
- **Flagsmith and the trade log agree.** Flagsmith counted 282, 269 and 241 markets and 149, 113 and 127 won trades. The runner's own log holds the same six numbers.
- **The split check.** p = 0.30, by this project's chi-square test on Flagsmith's visitor counts against the planned 34/33/33. The rule voids a run below 0.001. Flagsmith excluded no visitor.
- **Agent against agent.** Turncoat's rate is 10.7 points above Flagbearer's, with p = 0.016 by this project's two proportion test on Flagsmith's counts. On these two sessions fading the move made more right calls than following it. Flagsmith compares each version with the control only, and the rule asks only whether a playbook beats the coin, which neither did.
- **Paper money.** A position is 10,000 paper dollars and a round trip costs 2. The coin gained $162.75 over 282 positions, Turncoat lost $329.63 over 241 and Flagbearer lost $1,094.46 over 269. A coin has no edge, so its gain is luck.
- **The predictions.** Both agents predicted 50% for the coin and put Turncoat at 51%. Flagbearer predicted 49% for itself and Turncoat predicted 49.5% for it. Flagbearer's mean absolute error was 3.8 points and Turncoat's 4.0.
- **A second reading, by window** (`check.json`, from `npm run arena -- check arenas/us-large-caps`). 792 settled markets in 99 five minute windows, and 10,000 draws of whole windows. Flagbearer is 10.8 points behind the coin (95% of the draws lie between −20.3 and −0.9) and ahead of it in 1.6% of the draws, where Flagsmith says 0.2%. Turncoat is 0.1 points behind the coin (−10.4 to +10.1) and ahead in 48.8%, where Flagsmith says 48.7%. Both readings fall on the same side of the 95% line.
- **Approvals** (`duel.approvals.json`). The start: `kartik`, 29 November 2026 at 11:51 UTC, code `9ac250ee65`. The rollout: not approved as this is written. The verdict asks a person to roll out the control, and until that person says yes the experiment stays open in Flagsmith.
- **Nothing was skipped and the loss limit never held the run.** Every recorded market had a price at its open and at its end. The limit was a paper loss of $1,800 over the last 100 settled markets, and the log has no halt. When the replay ended the loss over the last 100 stood at $117.48.
- **What a replay leaves out.** There is no slippage, no order that fails to fill and no feed that arrives late. It shows what the playbooks would have called on sessions they never saw, and nothing about a session that has not happened yet.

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
| Flagsmith CLI 2.0 | `skills/flagsmith-duel/scripts/duel.mjs` | Every read and write that sets up, checks, judges and ends an experiment, for every arena. `environment list` and `create`, `feature get` and `create`, `feature variant list`, `add` and `delete`, `config`, and `eval` to check what the SDK serves to test identities after a start, a rollout and a stop. `flagsmith api` with `--jq` for what the CLI has no command for yet. |
| Experimentation | The same script, through `flagsmith api` | `experiment-metrics` (made, or reused when the environment has one for the event), `experiments` (made with every variation of the flag, then started), `exposures` for the counts per version, `results` for each version's chance to beat control and the sample ratio value, and `complete` with the rollout decision, which makes the flag serve the winner. |
| Metrics with a value | The same script: `watch` in the plan | `paper_profit` is an event that carries a number. Its metric is made with the aggregation `mean` and attached to the experiment. The verdict reports Flagsmith's numbers for it and no rule reads it. |
| Multivariate flags | `trader` | Each agent's whole playbook is the JSON value of its variation, and the coin with its seed is the control value. The versions under test are data in Flagsmith, so the experiment needs no code branch per agent and the rollout needs no deploy. |
| Node SDK: experiment flags and events | `packages/arena/src/desk.ts` | `getExperimentFlag('trader', market)` once per market: Flagsmith picks the version, records the exposure and returns the playbook to trade. `trackExposureEvent` for the coin, because the SDK records an exposure only when the flag carries a variant key. `trackEvent` for `trade_placed`, `trade_won` and `paper_profit`, the last with the profit as its value. `flushEvents` after every window. |
| The flag's on and off switch | `trader` | The kill switch. While the flag is off the runner places nothing. |
| Standard flags as a product's switches | `desk_open`, `desk_flagbearer`, `desk_turncoat`, `desk_coin` in the Desk environment, read in `apps/server/src/operator.ts` | The trading desk's kill switch and one switch per trader. Off in Flagsmith, and the page follows within half a minute |
| A multivariate flag that deals by identity | `desk_dealer` in the Desk environment | Deals each desk market to one trader when a visitor lets the flag deal: the market's name is the identity, so the deal is stable and the same for everyone |
| A standard flag as the operator's switch and remote config | `arena_trading`, read in `packages/arena/src/desk.ts` with `getEnvironmentFlags` | Off pauses every version of the arena in about half a minute. Its JSON value can lower the loss limit while the arena trades and can never raise it. `npm run arena -- limits` makes the flag with `flagsmith feature create`. A person or an agent changes it with `flagsmith flag disable` and `flagsmith flag update`, or in Flagsmith's dashboard. See "Controls". |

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

To see the dashboard, run `npm run demo` and open `http://127.0.0.1:8787/app/`. It shows every arena in the `arenas` folder. `OAKENSHIELD_PRIMARY_ARENA` names the one the pages open on, and `OAKENSHIELD_ARENA_DIR` the one a runner reports to when it names none. When the dashboard is hosted elsewhere, set `ARENA_PUSH_URL` to its `/api/arena/state` address and `OAKENSHIELD_TOKEN` to its token, and the runner sends the state and the arena's files there after every change.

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

The Flagsmith half of the arena is an [Agent Skill](https://agentskills.io): one job from plan to rollout, for any coding agent and any flag, on the Flagsmith CLI. It is not tied to trading. A version's value is any text or JSON, so it settles a disagreement about a message, a price, a screen or a trading playbook the same way.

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
| `approve <plan> start\|finish\|stop` | A person's confirmation on their own terminal, needed for protected environments | No |

**Built to be cheap for the agent.** One script does every Flagsmith call and asks the CLI for only the fields it needs (`flagsmith api … --jq`). Each command prints one line of JSON with a `next` field that says what to do. The agent never reads the script, and reads the two reference files (`references/rule.md`, `references/safety.md`) only when a person asks why.

**Metrics that carry a number.** A plan can list `watch` metrics: events sent with a value, aggregated as a mean, a sum or a count. The script makes and attaches them, `verdict` reports Flagsmith's numbers for them under `watch`, and no rule reads them. The arena's paper profit is one (`references/plan.md`).

**The recorded run** (`examples/skill-demo/run.json`, kept as it happened): Claude Code with Sonnet on a small demonstration flag, four things said by a person, from the disagreement to the rollout. The two versions it settled are screens from an earlier version of this project's dashboard. The run is kept for what it measured: the skill's steps and its tokens.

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

The 205 visitors of that run were scripted at planted rates (`examples/skill-demo/visitors.mjs`), because the run measures the skill and not the screens. Its split came out uneven (50, 80 and 75 visitors; p = 0.026 by the chi square test, above the 0.001 line the rule voids at). The script has changed since the recording in small ways, all found in later rehearsals: `approve` also works when an engine such as the arena starts it, `collecting` says when Flagsmith last counted, the guardrail record names who judged each version, and a stopped run is reported as over. `SKILL.md` is 174 characters longer than in the recorded run (3,971 then, 4,145 now): a sentence on `watch` metrics, "trading playbook" in its description, and a few words that match the script more closely.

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

**Why the seal exists.** We expected Flagsmith to lock a running experiment. Checked against Flagsmith Cloud on 27 November 2026, it does not: while an experiment was running, the Admin API accepted a change of split, an edit to a version's value and the deletion of a version, and a paused experiment went on serving every version. So the lock is the skill's own. The start writes a seal (`duel.seal.json`): the experiment, the split, the metrics and a hash of every version's contents. `audit` compares Flagsmith with the seal and exits with code 2 on any difference, so it can run in CI. `verdict` and `finish` run the audit first and refuse while the seal is broken.

## Controls

The guards above keep the experiment honest. The controls below keep the run itself in bounds while it trades.

| Control | What it does |
|---|---|
| **Loss limit** | `risk` in the brief: `max_loss` 600 over the last 100 settled markets. Once those markets, every version together, have lost 600 paper dollars, the runner opens nothing for any version. All three stop, so the stop cannot favour one. |
| **Restart by a person** | A stop outlasts a restart of the runner. `npm run arena -- resume` only works in a person's own terminal and asks them to type the environment's name. The trade log records who approved it, and losses are counted afresh from there. |
| **Pause and tighten from Flagsmith** | `risk.flag` in the brief names the operator's flag, here `arena_trading`. Turn it off in Flagsmith and the runner opens nothing for any version in about half a minute, while open trades still settle. Turn it on and trading resumes. Its value, such as `{"max_loss": 450}`, lowers the loss limit while the arena trades. A value above the brief's is ignored and the runner says so. If Flagsmith does not answer, its last answer stands. Every pause and every change of the limit is a line in the trade log. |
| **Heartbeat** | The runner publishes its state at least once a minute. The dashboard shows that the runner is live, and after three quiet minutes it says when the runner was last heard. |
| **Fixed sample, read once** | 240 markets per version, set before the start. Outcomes are not fetched before that, and the first verdict is kept. |
| **Caps on every market** | 10 paper dollars a market and no more. A market is skipped, before any version is asked, when a side costs more than 65 cents a share or the order book is too thin for the stake. |
| **One runner** | A lock beside the trade log (`runner.lock`) names the runner's process and machine, and the runner touches it twice a minute. A second runner on the same machine is refused. On a host, a new container waits until the lock of the one before it has been quiet for three minutes. See "On a host instead of a laptop". |

**How the loss limit was sized.** The limit is there to catch a broken playbook or a broken feed, not ordinary bad luck. On 96 hours of past markets we simulated 4,000 runs of 720 markets with the plan's three traders. The worst stretch of 100 markets in any run lost 554 paper dollars. In one run out of 100 the worst stretch lost 455 or more, and in a typical run it lost 284. A loss of 600 over 100 markets means 21 or fewer right calls out of 100.

**Why the flag can tighten the limit and cannot loosen it.** A flag in Flagsmith can be changed from anywhere in seconds, by a person or by an agent holding a key. That is what a pause or a tighter limit needs when something looks wrong at three in the morning. It is too easy for the opposite move. So the brief's limit is the ceiling, and the runner takes the lower of the two. A pause is not the loss limit's stop: it ends when the flag is on again, while a stop by the loss limit still needs a person at their own terminal. Both are checked before any version is asked for a market, so neither can favour one.

We rehearsed it on 28 November 2026 against a disposable Flagsmith environment, with the runner trading live markets on paper. The flag was turned off at 11:25:27 UTC and the runner paused at 11:25:49. It was turned on at 11:26:07 and the runner was trading again at 11:26:20. The value `{"max_loss":450}` was set at 11:26:28 and in force at 11:26:40. A value of 5000 was set at 11:27:05 and refused at 11:27:20, with the brief's 600 back in force.

```sh
npm run arena -- limits                                              # what the Arena environment serves now
flagsmith flag disable arena_trading -e <the Arena environment's key>   # pause every version
flagsmith flag enable arena_trading -e <the Arena environment's key>    # trade again
flagsmith flag update arena_trading -e <the Arena environment's key> --value '{"max_loss":450}'
```

**Break even beside the win rate.** Beating the coin is not making money. A right call pays one dollar a share, so the share of calls a version needs right to lose nothing is what it paid, fees included, divided by the shares it bought: about 53 percent on these markets. The dashboard shows that number beside each version's share of right calls. The rule judges right calls, and paper profit is watched, not judged. A win here earns the next rung of the ladder, not real money.

**A second reading, by window.** The eight markets of one five minute window move together, so Flagsmith's chance to beat the coin, which counts every market as its own unit, is more confident than the evidence. After the verdict is read, `npm run arena -- check` reads `trades.jsonl` again: it draws whole windows with replacement, 10,000 times with a fixed seed, and writes `check.json` with each playbook's lead over the coin in right calls, the range that holds 95% of the draws, and the share of draws in which the playbook was ahead. The dashboard shows it beside Flagsmith's numbers. The check refuses to run before the verdict has been read, and it never changes the verdict: Flagsmith's numbers and the rule decide.

## The trading desk

An arena answers one question, and its page shows the answer. The desk at `/app/#/desk` is for trying the agents yourself, in four steps:

1. **Mode.** Demo replay plays the latest markets at speed, five minutes in two seconds, so every step of a trade shows: the market opens, each agent's order fills at the first price, the one minute candles come in, the position closes and its paper profit lands. Pause, step five minutes at a time or skip to the end. Real markets follows the clock: crypto around the clock, US stocks from 10:35 to 15:55 New York time. Outside the session the stock desk shows the latest session as it ended and says so.
2. **Market.** US stocks (the stock arena's eight large caps, SPY leads) or crypto (BTC, ETH, SOL, XRP, DOGE, Bitcoin leads).
3. **Agents.** Flagbearer, Turncoat and the coin each have a switch. A switch counts from the next market to open, the way a desk changes its orders and never a fill. Every agent that is on trades every market, or the visitor lets the flag deal: then Flagsmith deals each market to one of the three, as in the arenas.
4. **Trade.** Pick the size of a position, 1,000 to 100,000 paper dollars, and place your own call on the next market, up or down, beside theirs.

The chart shows one minute candles with the five minute markets as bands, one lane per agent with a triangle per call (filled when right, hollow when wrong, blinking while open) and a panel of the paper profit each one has banked. Point at a market to read what the agents read one minute before it opened and the rule that made each call, in words. The blotter lists every order and fill.

What it is, and what it is not:

- **The same traders and the same code.** The desk calls each market with the two playbooks and the coin from the arena's `record.json`, through the runner's own signal and playbook code (`packages/arena/src/signals.ts`, `playbook.ts`). For the same market it makes the same call. The coin flips on the market's name in its arena, so it flips as the arena's coin did.
- **Public prices.** Yahoo's public chart endpoint for stocks; Binance's public market data for crypto, and Coinbase's when Binance does not answer. The server asks a feed at most once every 20 seconds for one market, whatever the number of visitors.
- **Operated from Flagsmith.** The Desk environment holds five flags that the server reads with the environment's client side key, at most every 10 seconds; the page follows them within half a minute, without a deploy. `desk_open` is the kill switch: off, the server stops asking for prices and the desk shows that it is closed. `desk_flagbearer`, `desk_turncoat` and `desk_coin` seat or unseat each trader, over any visitor's switch. `desk_dealer` is a multivariate flag (the coin 34%, Flagbearer 33%, Turncoat 33%) evaluated with the market's name as the identity, the way the arenas' runner asks for `trader`, so each market is dealt once and every visitor sees the same deal. The server sends Flagsmith nothing else: no visitor, no choice, no event. Without the environment, or when Flagsmith does not answer, the desk runs open with every seat on and no dealer (`apps/server/src/operator.ts`).
- **Paper, and not a result.** A round trip costs $2 on stocks, the stock arena's cost, and $4 on crypto. Crypto at the desk is a spot position, not the Polymarket contract the crypto arena trades. Nothing is ordered and nothing is written. A desk market is not one of an experiment's markets, and its paper profit is no one's result: the results are the arenas'.

## Dashboard and API

The server shows what the runners report and serves the two built pages: the landing page at `/` and the dashboard at `/app/`. It holds no Flagsmith admin key and decides nothing. It reads Flagsmith only for the trading desk: the Desk environment's switches and dealer, with that environment's client side key. The dashboard has one page per arena (`/app/#/arena/<folder>`), and each page is that arena's files, rendered. The trading desk (`/app/#/desk`) is the one page that takes a visitor's choices. Both pages open on the US stock arena. The bar at the top of the dashboard and the switch above the landing page's scoreboard lead to the crypto arena. On both pages "The flag deals" replays the arena's latest settled paper trades one at a time: the market comes in, the switch moves to the version Flagsmith served, that version makes its call and the market settles.

| Env | Default | |
|---|---|---|
| `PORT`, `HOST` | `8787`, `127.0.0.1` | |
| `OAKENSHIELD_ARENA_DIR` | `arenas/up-or-down` | The default arena's folder: a runner that names no arena reports to it. The folders beside it are the other arenas |
| `OAKENSHIELD_PRIMARY_ARENA` | `us-large-caps` | The arena the pages open on and the first in the list. Without a brief or a record in that folder, the default arena |
| `OAKENSHIELD_TOKEN` | | The bearer token a runner sends with its reports. Without it nobody can write |
| `OAKENSHIELD_DASHBOARD_DIR` | `apps/dashboard/dist` | The built pages |
| `OAKENSHIELD_DESK_FLAGSMITH` | the key in `apps/server/desk.flagsmith.json` | The client side key of the trading desk's Flagsmith environment |

| Endpoint | |
|---|---|
| `GET /api/health` | The version, the start time and how many arenas the server can show |
| `GET /api/arenas` | Every arena: its name, venue, status and experiment number |
| `GET /api/arena?id=<folder>` | One arena: the record, seal, verdict, approvals, state and second reading, with its names, venue and loss limit. Without `id`, the arena the pages open on |
| `GET /api/desk/flags` | The trading desk's switches as Flagsmith serves them now, or null without a Desk environment |
| `GET /api/desk?market=stocks\|crypto&asset=<ticker>` | One market at the trading desk: the latest one minute prices and, for every five minute market, the price it opened at, each sealed trader's call, the seat Flagsmith dealt it to and the price it closed at. 503 while `desk_open` is off |
| `POST /api/arena/state?id=<folder>` | A runner's report of its state and files. The server keeps it in memory and shows it in place of the files deployed with it. Without `id`, the default arena |

## Development

```bash
npm test             # the arena's playbooks, venues, paper fills, ledger, runner, replay and second reading, and the server's API
npm run typecheck
npm run build        # landing page and dashboard -> apps/dashboard/dist
npm run dev          # the server and the pages with reload, on http://localhost:5173
```

Everything is plain TypeScript run directly by Node (erasable syntax only: no enums, no parameter properties, `.ts` import extensions).

```
packages/arena/src
  playbook.ts      the playbook language, the coin, and the playbook referee
  signals.ts       the ten signals, from one minute prices that have closed
  history.ts       past markets: the fact sheet, and the day held back
  agents.ts        the two agents: what each is told and asked
  llm.ts           the claude command, with no tools
  debate.ts        propose, attack, revise; the record and the plan
  scenarios.ts     ready made briefs a desk starts from
  venue.ts         a venue's driver: its markets, its fills and its settlement
  market.ts        Polymarket, read only: markets, order books, resolutions
  spot.ts          one minute prices from Binance's public data
  stocks.ts        one minute bars for US shares and funds, and the exchange's hours
  paper.ts         a paper fill from the real order book, and its settlement
  desk.ts          Flagsmith's Node SDK: who trades a market, and its events
  ledger.ts        the trade log, and the state the page shows
  runner.ts        every five minutes, for every asset, one live market
  replay.ts        the same experiment on recorded sessions
  check.ts         the second reading of the trade log, by five minute window
  host.ts          the runner on a host: its data directory, lock and health check
  cli.ts           debate, show, run, replay, and the skill's steps
skills/flagsmith-duel
  SKILL.md         the whole job in about 4,100 characters
  scripts/duel.mjs every Flagsmith step, through the Flagsmith CLI
  references/      the plan file, the rule, what is and is not guarded
arenas             one folder per arena: the brief, the debate, the plan, and what a run adds
examples/skill-demo  the recorded run of the skill, kept as it happened
apps/server/src    node:http server: the arenas' API, the trading desk and the built pages
apps/dashboard/src the landing page and the React dashboard, hand-written CSS and SVG
```

## Roadmap

- An arena where the unit is a whole five minute window, so markets that move together count once.
- An arena that runs over several days, so a result does not rest on one day's market.
- A live stock session, on a desk's own price feed.
- A workflow that audits a running arena against its seal on a schedule.
- An arena with more than two agents (the skill already takes up to four challengers).

## License

MIT
