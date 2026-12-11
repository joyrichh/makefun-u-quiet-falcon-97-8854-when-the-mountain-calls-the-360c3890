# Round Five — Pursuit, Return History And Readable Evidence

Historical verification: round-seven code and capture freshness supersede this
record; see `ROUND7.md`. The round-five images really were taken and viewed;
that historical fact is not proof of a round-seven browser re-render.
The round-seven code was re-rendered and the frames re-captured by the lead in
real Chrome outside the sandbox (screenshots commit `f63283d`, viewed report
`e8bb59f`); the round-five JPEGs below are retained only as historical evidence.

Round-five implementation: `7f8b3bf`, parent `0f60a70`. The lead's real-Chrome
capture and viewing of all four round-five frames is committed at `9d47672`.
This round-six update reconciles documentation only; game code, checks,
screenshots and the capture report are unchanged. Nothing is downloaded,
borrowed, submitted, pushed or published.

## Mechanics

- **5A:** deterministic floor-path BFS reaches around corners, keeps pursuit
  through a sideways detour, and routes blocked close-range attacks around
  terrain rather than attacking through it. Forecasts share the resolver.
- **5B:** rockfall chooses an unoccupied middle-band cell. Living enemies on
  other newly blocked terrain flee to the nearest unoccupied floor square.
  The climb and independent rope-gated flood remain real gear gates.
- **5C:** den selection combines weighted kill counts (seeded regional scent
  sensitivity) and travel time relative to the journey. Twelve travel turns
  still trigger the synthetic preference, but normal trips no longer saturate
  all candidates. Tests vary only recorded kill history before settlement and
  require both complete return journeys in each counted pair.

## Presentation

- **5D:** every supporting label and the intent headline is at least **13px**;
  forecast values are **14px**. Text uses measured panel bounds and ellipsis,
  never sub-minimum shrinking. Gear and clue wording are shortened to fit.
  The lead's capture script now measures actual Chrome text widths and fonts.
- **5E:** GEAR SPENT includes rope, pitons and oil, validated against actual
  collected oil minus remaining oil, including the curse's six-oil rite.
- **5F:** round-four screenshots are **TAKEN/verified**: captured/viewed by the
  lead and reproduced byte-identically by Hermes. Their historical record is
  in `ROUND4.md`; the current round-five captures are also **TAKEN/verified**,
  captured and viewed by the lead at `9d47672`.
- **5G:** the fourth card metric, **POS**, measures nearest-foe distance gained
  by the player's step before enemy movement. It communicates Withdraw's
  spatial value without falsely promising next-turn safety.
- **5H:** a nine-by-five shallow thaw basin surrounds a five-cell deep-water
  column. Deep water remains rope gated; shallow `,` cells change terrain and
  provide flanking space. Den carving runs before water installation.
- **5I:** the outcome panel occupies **(621,101), 635×278** in the journal
  area. The full ASCII map and stance cards remain visible, alongside outcome,
  quest result, health, regions/crossings, turns, kills, all gear, and credits.
- **5J:** full-route benchmarking now compares adaptive three-turn lookahead
  against Hold, Flurry and fixed Hold/Flurry alternation using identical
  routing/rest/camp rules. Wins decide comparisons; raw total HP loss and turn
  counts include early deaths and must not be mistaken for equal-length trips.
- **5K:** frames show **relic / beast / relic / curse**. The end replay settles
  the curse, returns home, and reports **“DEATHS 0 — flawless; death ends a run.”**
  A separate actual death fixture checks termination and the DEATHS 1 panel.

## Verification

The resume session independently reruns the complete `round5-check.mjs` and
`round1-check.mjs`; both exit successfully. The original eight logged history
pairs were insufficient evidence, not a reason to lower the majority bar.
Across all 30 attempted seeds, **24 pairs complete both journeys**, and den
placement differs in **16/24 (66.67%)**. The harness now reports unsuccessful
pairs explicitly and reads font sizes from rendered commands rather than
reporting hard-coded expected sizes. No mechanics are rewritten merely to
replace work already present in the interrupted session's patch.

### Required Matrix (1–14)

1. **5A — PASS:** **300/300 seeds**, **2,687/2,687 reachable fixtures**
   approach; **0 stalled seeds/fixtures**. The Hermes seed `731205`, R3
   sapper moves `(20,7) → (19,4)` in **4 turns**, adjacent to `(20,4)`,
   along the five-step floor path. The same controlled fixtures using the
   former greedy rule stall in **296/300 seeds** (4/300 fully approach),
   versus 0/300 with BFS. This stronger search is not the earlier Hermes
   131/300-fixture sample. Thirteen regions lack an eligible reachable
   near-player fixture and are counted separately, not passed as fixtures.
2. **5B — PASS:** **1,000 seeds**, all initial enemies preserved;
   **10,342 living enemies** after transformation; **0 on rockfall**, and
   all stand on traversable terrain.
3. **5C — PASS:** all seeds `731200–731229` attempted; **24 completed
   pairs / 48 paired victories**, **16/24 differing dens (66.67%)**,
   exceeding the unchanged strict-majority bar. Even treating every incomplete
   pair as non-differing gives **16/30 (53.33%)** of all attempted pairs.
   The six incomplete pairs
   (`731209, 731212, 731217, 731218, 731225, 731228`) are excluded only
   because both journeys did not finish, and the harness logs each run's
   outcome and stopping point. The two outbound states in every counted
   pair differ only in recorded kills (all regions 0 versus 9); seeded
   rockfall/flood and den coordinates stay identical. Synthetic tests:
   **40/40 kill pairs, 40/40 twelve-turn pairs, 40/40 eleven-turn controls**.
4. **5D — PASS, lead captured and viewed:** rendered commands in all
   **4 frames** use minimum **13px** text, **13px** intent and three
   **14px** forecast lines. The committed real-Chrome `shots/report.json`
   records **0 right-edge overflows** and maximum right edge **1254.28**
   within the 1280px canvas. Panel-bounded ellipsis replaces shrinking.
   The lead viewed full-width and half-width sheets; major labels and
   metrics remain readable, but fine print is not reliably readable at
   half width. No fresh sandbox browser measurement is claimed.
5. **5E — PASS:** end replay reports **“GEAR SPENT 4 rope / 2 pitons /
   47 oil”**. Independently summing original oil, uncollected oil and
   remaining inventory yields **47 actually consumed**, including the
   six-oil curse rite. The former relic replay's 69 is not reused for the
   new curse replay.
6. **5F — PASS:** capture-status searches across `README.md`, `SPEC.md`,
   `ROUND5.md` and `ROUND4.md` find **0 stale capture claims**. Round-four
   captures are historical TAKEN/verified evidence; current round-five
   screenshots are TAKEN/verified by the lead at `9d47672`. Historical
   round-three evidence remains explicitly historical.
7. **5G — PASS:** forecasts below are **DEAL/TAKE/BREATH/POS**:
   - Cover: **Hold 3/1/0/0; Flurry 6/0/-2/0; Withdraw 0/1/0/1**.
   - Return: **Hold 1/0/0/0; Flurry 4/0/-2/0; Withdraw 0/0/0/1**.
   Withdraw uniquely wins POS in **2/2 required frames**. Encounter:
   **Hold 1/5/+1/0; Flurry 2/0/-2/0; Withdraw 0/0/+2/1**.
8. **5H — PASS:** same-seed (`731229`), same-region (R3), same actual
   journey prefix: **45/675 terrain cells differ = 6.67%**, exceeding
   3%. The basin retains **5 deep-water gate records**; open gates remain
   `:`, unopened gates remain `~`, and at least one is visibly rendered.
9. **5I — PASS, lead viewed the captured end frame:** map rectangle
   **(24,101), 573×260** remains alongside the compact outcome panel
   **(621,101), 635×278**. Canvas commands retain `@` and all three
   stance cards. Outcome, quest settlement, regions, turns, kills, health,
   rope/pitons/oil, deaths and credits are present. The lead captured and
   viewed this map-retained curse-victory frame at `9d47672`; no new
   sandbox capture is needed or performed in this docs-only round.
10. **5J — PASS:** the full **30-seed four-way** comparison is below.
    Adaptive wins **25**, versus **1 / 0 / 4**. There are **0 baseline-only
    victories**, and **0 shared wins where a baseline preserves more HP**.
11. **5K — PASS:** cover **relic**, encounter **beast**, return **relic**,
    end **curse**: **3 distinct quest kinds / 4 deterministic replays**.
    End line: **“DEATHS 0 — flawless; death ends a run.”** A real cold-death
    fixture separately produces **DEATHS 1**, with subsequent action refused.
12. **Full regression — PASS:** `node round1-check.mjs` completes all
    **30 seeds**. **80,551/80,551** forecasts match (**100%**) with player
    position checks, including **32,400 matrix actions**, **70,827 moves**,
    **9,724 waits**, **16,890 two-enemy actions** and **910 crossings**.
    Both seed `731204` loadouts win: rope **10 HP / 825 turns**, pitons
    **2 HP / 832 turns**, using distinct low/high gates and breath caps
    **6 / 4**. All **300 quest destinations** are checked: relic R9 **98**;
    curse R7/R8 **49/52**; beast R5/R6 **49/52**. Den checks total **120**
    as detailed in item 3. Adaptive-versus-Hold is **25/30 versus 1/30**,
    with **0 Hold-only victories**. Both retained `round3-check.mjs` and
    `round4-check.mjs` exit successfully: **4,489 gate records**, **909
    curse-oil cases**, **1,728 intent checks / 0 mismatches**, **300/300
    rope access routes**, **300/300 piton access routes**, **0 erased
    announced floods**, **0 gearless rockfall routes**.
13. **Packaging — PASS:** two independent `main.ts` outputs are
    byte-identical and each dossier matches unchanged `buildDossier`
    bytes. Final dossier measurements, screenshot sizes and the final
    documentation commit belong only in `../round5-dossier-manifest.json`
    in the bounty directory, outside `entry/`. Game **11 entries /
    65,795 bytes**; index **1,518 bytes**. Current round-five genuine
    JPEGs are **1280×480**, **156,969 / 150,485 / 153,871 / 147,805 bytes**
    in cover/encounter/return/end order, within every cap. Game sources have
    no executable network calls or forbidden dynamic-code/storage APIs; the embedded SVG
    favicon's XML namespace is not a network request. JavaScript syntax and
    `git diff --check` pass. The round-six documentation corrections form
    one commit directly above `9d47672`.
14. **Screenshots — TAKEN/verified for round five:** the lead captured
    all **4** real-Chrome framebuffer renders, viewed them and committed
    them at `9d47672`. All four deterministic replays pass offline.
    This docs-only round leaves images and `shots/report.json` unchanged.

### Four-Way Full-Route Benchmark

| Policy | Victories | Kills | HP lost | Turns | Remaining HP |
| --- | ---: | ---: | ---: | ---: | ---: |
| Adaptive (three-turn lookahead) | 25/30 | 227 | 1,259 | 19,604 | 307 |
| Hold only | 1/30 | 145 | 1,399 | 9,172 | 4 |
| Flurry only | 0/30 | 88 | 1,250 | 4,930 | 0 |
| Hold/Flurry alternation | 4/30 | 209 | 1,484 | 13,795 | 25 |

**Victories are the decisive metric.** Raw HP loss and turns include early
deaths, so Flurry's lower aggregate HP loss is not claimed as an adaptive
HP-loss win. Routing, camps, rest and seeds are identical across policies.
Every baseline win is also an adaptive win with at least as much remaining HP.

### Stretch Geometry — Deliberately Deferred

`node round5-check.mjs geometry` measures **300 seeds / 2,700 regions**:
**2,700/2,700** retain the shared row-seven span, with **2,536 distinct tile
layouts** but **0 new geometry archetypes**. The one two-room grammar is
retained. A second archetype would change the separating bands used by the
exclusive loadout fork, rockfall climb-around and flood gates, risking the
**600/600** access-route checks for an optional feature. No unimplemented
second archetype is claimed.

Reproduce with `node round5-check.mjs`, `node round1-check.mjs`,
`node round3-check.mjs`, `node round4-check.mjs`, two separate
`MAKEFUN_OUTPUT_DIR` builds of `main.ts`, and `node round2-build-check.mjs
<first-output> <second-output>`. Named round-five probes (`pursuit`,
`rockfall`, `history`, `shots`, `geometry`) can also run independently.

## Verified Capture Record

The historical round-five screenshots are TAKEN/verified: the lead captured them
in real Chrome, viewed all four, and committed them at `9d47672`.

| Frame | Quest | Region | Seed | Bytes | Dimensions |
| --- | --- | --- | --- | ---: | --- |
| `1-cover.jpg` | relic | R3 | `731229` | 156,969 | 1280×480 |
| `2-encounter.jpg` | beast | R5 | `731209` | 150,485 | 1280×480 |
| `3-return.jpg` | relic | R3 | `731229` | 153,871 | 1280×480 |
| `4-end.jpg` | curse victory | R1 | `731200` | 147,805 | 1280×480 |

`shots/report.json` records `viewed: true`, no browser errors, no external
requests and no measured right-edge overflows. The lead also viewed the
half-width contact sheet (640×240 per frame): headlines, quest titles, stance
cards with DEAL/TAKE/BREATH/POS, health/breath and the outcome remain readable;
fine gear descriptions, clue text and intent detail are not reliably readable
at half width. No new Chrome launch, capture, image editing or report rewrite
runs in this sandbox session.

After the final rebuild, `../round5-dossier-manifest.json` records the final
commit, dossier measurements and these screenshot sizes outside the entry.
Keeping measured dossier values external avoids stale self-references after
entry edits. The regression helpers now distinguish the completed round-five
captures from round-seven freshness; `ROUND7.md` is the current handoff.

The outside kit/transcript check remains a lead task due to the known sandbox
restriction; it is not attempted here. A second outbound geometry archetype is
deliberately deferred: it would touch the fork/rockfall separating bands and
jeopardize the proven gear-gating invariants for an optional stretch goal.
