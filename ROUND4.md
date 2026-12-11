# Round-Four Fixes And Verification

Base commit: `c841ddd`. All fixes are written with this session's own
`apply_patch` calls and revised afterward. No network, downloads, copied code,
shell heredoc writes, submission, GitHub repository creation or push occurs.
The game remains vanilla JavaScript, static and deterministic per seed.

## 1A — Uniform Recovery Cost

Every accepted stationary turn shares the same cold-rest counter: waits,
gathers, torch toggles, stash/cache actions and stationary combat. Every third
one costs one health, and moving never clears the debt. Actual turns and
movement/Space forecasts both use `spendRest()`. The stance UI, cold message,
README and committed contract state the rule.

All probes begin at **0 breath / 40 HP / 0 restDebt** with no hostile nearby.
Each executes **40 accepted turns**:

| Probe | Final Breath | Final HP | Final restDebt |
| --- | ---: | ---: | ---: |
| Alternating wait/move | 6 | 34 | 2 |
| Alternating stash/gather | 4 | 27 | 1 |
| Repeated torch toggles | 6 | 27 | 1 |
| Repeated lit-torch clue interaction | 6 | 27 | 1 |

No probe recovers for free. Wait/move forecasts match **40/40**, including
position. Partial recovery accrues debt before the third stationary turn
charges health; reaching full six breath already costs health in every probe.

## 1B — Announced Flood Survives The Den

The den is carved before the flood tile and gate are installed. Across seeds
**731200–731499**, **0/300** announced flood cells become plain floor. The
checker parses the actual `~ at x,y` announcement, compares those coordinates
with `returnChanges`, and verifies the final tile is `~` with a flood gate.
This includes the six reported failing seeds, not only surviving gate records.

## 1C — Rockfall Cannot Be Bypassed

Rockfall seals its whole map column except the blocked corridor and the
piton-gated upper traverse, including seeds whose fall lands inside a room.
The **300-seed** probe first opens every outbound gate, then changes the pass:
**0 gearless return routes**, **0 rope-only bypasses**, and **300 geared routes**
through the rockfall region. This isolates the new rockfall rather than
mistaking an unopened outbound gate for successful return gating.

## 1D — Cache Picks Open Different Access

Needle Gap has **one low span on 150/300 seeds** and **three on 150/300**. Each
span consumes its own rope. On **54/300 seeds**, the low route requires the
cache's extra rope beyond the starting supply. The high route requires the
cache's early pitons on **300/300 seeds**, before the later Echo Rooms supply.
On those 54 seeds, some cache tool is necessary even for initial fork access;
neither a longer walk nor the starting rope alone crosses it.

Both picks are executed through their own gates on **300/300 seeds each**;
there are **0 gearless outbound fork routes**. The full round-one loadout
checks also complete both entire journeys for seed **731204**:

| Pick | Route | Victory HP | Turns | Fork Breath Cap | Fork Tool Cost |
| --- | --- | ---: | ---: | ---: | --- |
| Rope | Low, three spans | 19 | 829 | 6 | 3 rope total |
| Pitons | High climb | 12 | 834 | 4 | 1 piton |

## 1E — Truthful Intent Damage

The headline states **SPACE [selected stance] TOTAL [damage]**, using the same
forecast as the stance card, rather than an understated species constant.
It includes charge, pressure, Flurry exposure, cancelled attacks, walls,
retreat, all enemies and stationary cold costs.

**1,728 single-enemy cases** plus **12 two-enemy cases** have **0 mismatches**
between rendered headline damage and matching stance forecast. Coverage
includes **864 cold-charge cases**, **576 wall blocks**, and **96 kill
cancellations** across all four roles, all intents and all three stances.

## 1F — Visible Intent Beside The Player

Intent markers choose an unoccupied neighboring floor or wall, never the
player, another hostile, another intent marker or a terrain gate. The canvas
draw-command probe puts an enemy immediately left of the player and verifies
that the final map retains **both `!` and `@`**, at different coordinates.
This is a renderer test, not a browser screenshot or visual-capture claim.

## 2B — Tactical Return Frame

The return replay brings the living den sapper into striking range while the
flood at **23,7** remains visible and uncovered in the final draw calls.
The same seed/region cover and return share their actual action prefix;
**5 terrain cells differ**, with the flood and den corridor visible on the map.

Return frame: **seed 731229, region 3, turn 756, 11 HP**. Its three forecasts
are distinct (DEAL / TAKE / BREATH):

| Hold | Flurry | Withdraw |
| --- | --- | --- |
| 1 / 1 / 0 | 4 / 1 / -2 | 0 / 1 / 0 |

The one incoming damage in each card is the upcoming stationary cold charge,
not a circle attack. The selected intent headline explicitly reports the
same total as the matching card.

## 2C — Second Quest Kind In The Four Frames

`shots.json` and the replay states agree on **two quest kinds**:

| Frame | Seed | Region | Quest | Turn | HP |
| --- | --- | ---: | --- | ---: | ---: |
| Cover | 731229 | 3 | Relic | 124 | 24 |
| Encounter | 731209 | 5 | Beast | 209 | 7 |
| Return | 731229 | 3 | Relic | 756 | 11 |
| Victory | 731229 | 1 | Relic | 860 | 2 |

All **4 replays** are deterministic. The encounter is an ordinary brute, not
the quest boss: Hold **1/5/+1**, Flurry **2/0/-2**, Withdraw **0/0/+2**. There
are **0 pairwise dominance relationships**; Flurry kills before the heavy blow,
Hold banks counter, and Withdraw restores more breath while yielding ground.
The lead's capture assertions now accept these mechanics, require differing
return forecasts, and require at least two quest kinds.

## 10 — Spec And Clue Agree

The bounty workspace's `spec.md` now describes the implemented true text clue,
not a drawn torch trail. The committed `SPEC.md` records the same correction,
and README explicitly says that the slate gives region/landmark/coordinates,
not a drawn trail. The regression checker still verifies **270 lit-clue region
renders with 0 decorative trail marks**.

## 11/12 — Correct Historical Round-Three Record

`ROUND3.md` now correctly records **9 visited regions / 2 changed places** for
seed 731229, because flood and den share region 3. It records the lead's real
**2026-12-10 19:27 UTC** capture/viewing, correct historical image sizes, and
the historical round-three packaging verification. Dossier measurements are
not embedded in entry files; current measurements belong to the external
manifest referenced by `ROUND5.md`.

## Low Items

- The map legend now includes **`? CLUE`** without changing the slate glyph.
- **2E:** contact-sheet shrink readability remains unverified for these new
  frames. It requires the lead's genuine capture and visual review, not
  inferred success from canvas commands or the previous screenshots.

## 13 — Full Regression And Packaging

`node round1-check.mjs` completes with exit **0**:

- **61,587/61,587 forecasts match (100%)**, including player position,
  health, breath, counter and enemy state on every checked action.
- **32,400 matrix actions**; **53,274 moves**, **8,313 waits**, **16,710
  two-enemy cases**, and **559 region crossings**.
- Seeds **731200–731229**: adaptive **18/30 (60%)** versus Hold-only **2/30
  (6.7%)**. Remaining-health totals **261 vs 13**, averages **8.7 vs 0.4**.
  **0 seeds** where Hold wins and adaptive loses, and no shared win where
  Hold has more remaining health.
- Both complete loadout journeys pass, along with **2** cache-keyboard
  checks, **80** paired den-history checks and **40** below-threshold controls.
- **300 quest destinations**: relic R9 **98**; curse R7/R8 **49/52**;
  beast R5/R6 **49/52**. All three completion conditions pass.

`node round3-check.mjs` also passes: **3,399 visible gate records / 0 plain-floor
gates**, blocked-wall damage **0**, clear-path runner damage **5**, **32** corner
checks, **909** nonnegative curse-oil cases including **101 exactly-six-oil
refusals**, and independent flood/rockfall regions on **30/30 seeds**.
`node round4-check.mjs` passes all numbered probes above. All JavaScript module
syntax checks and `git diff --check` pass.

Two `main.ts` builds are byte-identical, and both dossiers match the unchanged
`buildDossier` library byte for byte:

- Captured round-four dossier at `0f60a70`: independently rebuilt and verified
  by Hermes. This historical record does not embed dossier measurements.
- Game: **11 entries / 63,796 bytes**; index **1,518 bytes**.
- Four captured round-four JPEGs: **1280x480**, sizes **146,566 / 141,917 /
  144,204 / 81,690 bytes**. These historical sizes meet all image caps;
  `ROUND5.md` records the current replacement frames and their sizes.

## Handoff And Reproduction

**Round-four screenshots TAKEN/verified.** Following the historical builder
handoff, the lead captured and viewed all four genuine renders, committed them
in `0f60a70`, and Hermes independently reproduced them byte for byte. The
historical round-four sandbox session itself did not capture images. The lead
subsequently captured and viewed the round-five replacement frames at `9d47672`;
those are the current JPEGs. See `ROUND5.md` for their verified capture record.

The kit check is intentionally not attempted here, as requested due to the
known sandbox `git EPERM`; the lead runs it outside. No code or documentation
item remained knowingly open at that handoff. Round-four browser capture is
now verified, as is the later round-five lead capture/viewing. The outside kit
check remains a separate lead task. There is no submission or push here.

Reproduce mechanics with `node round4-check.mjs`, `node round3-check.mjs`, and
`node round1-check.mjs`. Set `MAKEFUN_OUTPUT_DIR` to two different writable
workspace paths and run `node main.ts` twice, then run
`node round2-build-check.mjs <first output> <second output>`.
