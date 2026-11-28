# The plan file

```json
{
  "name": "Up or down: momentum against reversal",
  "flag": "trader",
  "environment": "Arena",
  "hypothesis": "A playbook written by an agent calls five minute markets better than a coin.",
  "control": "coin",
  "versions": {
    "agent_a": { "by": "Agent A", "hypothesis": "…", "value": { "any": "json" }, "predicts": { "control": 0.5, "agent_a": 0.52, "agent_b": 0.51 } },
    "agent_b": { "by": "Agent B", "hypothesis": "…", "file": "b.json" }
  },
  "split": { "agent_a": 33, "agent_b": 33 },
  "goal": { "event": "trade_won", "name": "Trade won" },
  "guardrails": [{ "event": "trade_placed", "name": "Trade placed" }],
  "rule": { "min_per_arm": 240, "win_above": 0.95, "harm_below": 0.05 },
  "protect": ["Arena"]
}
```

| Field | Meaning |
|---|---|
| `flag` | The flag the code reads with `getExperimentFlag`. Created (switched off elsewhere) if missing. |
| `environment` | Name or client-side key. `"create_environment": true` makes it if missing. |
| `project` | Only when the directory is not bound to a project (`flagsmith init`). |
| `control` | The value visitors get today. The code must treat it as "show what we show now". |
| `versions` | One to four challengers. The key becomes the variation key the SDK reports. `value` is text or JSON (stored as text, 20,000 characters at most); `file` reads it from a file beside the plan. |
| `versions.*.predicts` | Optional: the author's predicted conversion rate per arm. `verdict` scores it. |
| `split` | Percent of visitors per challenger. Control gets the rest. Default: equal shares. |
| `goal.event` | The event the code sends with `trackEvent`. A metric counting visitors who sent it at least once is created, or reused if the environment has one. |
| `guardrails` | Events that must not get worse. |
| `watch` | Optional: events that carry a number, such as `[{ "event": "paper_profit", "name": "Profit per market", "aggregation": "mean" }]`. `aggregation` is `mean`, `sum` or `count` per visitor. A metric is created and attached, `verdict` reports Flagsmith's numbers for it under `watch`, and no rule reads it. |
| `rule` | See `rule.md`. `min_per_arm` is the sample every arm needs before outcomes are read. |
| `protect` | Extra environment names or keys that need the person's own `approve`. |

Files written beside the plan: `duel.seal.json` (what was started), `duel.verdict.json` (the full
result table, the rule, prediction scores), `duel.approvals.json` (a person's terminal approvals).
