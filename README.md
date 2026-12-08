# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Theizsst/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Theizsst/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar (model radar-3) that ranks all 226 rankable pre-token protocols in the sealed DefiLlama snapshot by implied launch value. The base value is a size curve fitted at run time on the snapshot's own 128 live-token protocols (log market cap on log TVL, slope 0.52), times a shrunk category premium, then adjusted for 7-day growth, chain reach and maturity. Every row carries a calibrated implied range and a costed farm plan: the program examines itself leave-one-out over the live protocols and sets each range from the middle half of its own held-out errors (median error x3.45, Spearman 0.386, published in the dashboard). The static dashboard shows the ranked board with filters, a per-protocol factor breakdown that the page itself recomputes and checks against board.json, a compare tray, CSV export and the live-token yardstick the model learned from. No network anywhere: the snapshot in, the board out.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

Outside the grader's container, pass any snapshot copy: `MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json`. Requires Node.js 22.18 or later; standard library only.

---

<sub>Entered on [make.fun](https://make.fun/?ref=theizsst&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
