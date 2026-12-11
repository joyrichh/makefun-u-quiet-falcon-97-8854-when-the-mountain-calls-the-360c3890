# Implementation Contract — When the Mountain Calls

This committed contract records the implemented promises in the bounty workspace's
`spec.md`, including its round-four correction from a drawn torch trail to a true
text clue. Vanilla JavaScript, static files, no build step, no network, seeded
determinism and original in-session authorship remain hard requirements.

## Game And Decisions

One adventurer `@` crosses nine connected seeded mountain regions on keyboard
turns. Exactly one quest is assigned per seed: recover the Ember Bell, break the
Rime Oath, or drive out the Hollow Hart. A true clue is read at the `?` slate in
Lantern Wood while the torch is lit. It names the destination region, landmark
and coordinates; there is no drawn trail. Relics belong to region 9's east
shrine, curses to a region 7/8 cairn, and the beast to a region 5/6 den.

Ordinary enemies have runner, flanker, brute and sapper roles with visible intent
glyphs and different patterns. Hold blocks four damage and banks counter but
raises pressure; Flurry spends breath to strike harder before an enemy attacks;
Withdraw yields ground to recover breath and avoid threats. The selected Space
stance's total damage appears in the intent headline, matching its forecast
card, including charge, pressure, kills, terrain, other enemies and cold costs.
Movement forecasts use the committed direction and predict player position.
An occupied destination selects that enemy for the bump attack, regardless
of the order of other nearby enemies; forecasts identify that same target.
Stone, rockfall and blocked diagonal corners stop attacks.
Pursuit follows deterministic shortest floor paths, including sideways detours.
The fourth card metric, POS, is the nearest-enemy distance gained by your step
before enemies move, not a promise about next-turn safety. Supporting labels
and intent headlines are at least 13px; forecast metrics are 14px. Text is
fitted within its panel without shrinking below the minimum font size.
The shipped tactical headlines preserve enemy name, HP, intent, selected
Space stance and TAKE total without ellipsis or loss of trailing fields.

Rope, torch and pitons are gathered in the pass and have real costs. Needle Gap's
cache offers two spare rope coils or two early pitons; the other pick is left
permanently. Seeded low routes contain one or three rope-consuming spans. The
three-span route can require the cache rope beyond the starting supply; early
pitons instead open the high climb. Both picks remain viable routes. Later
pitons are found in Echo Rooms. Carrying pitons caps breath at four instead of
six. Torchlight consumes oil and raises beast alert radius from three to seven.
The curse needs seven oil: six for its rite and one for the lit turn.

Every third stationary turn costs one health, including waits, gathers, torch
toggles, stash/cache actions and stationary combat. These actions share one
rest-debt counter; movement never erases debt. Once-only camps restore health
and breath. Death ends the run; there is no save, reload or meta-progression.
An automatic Space/Withdraw retreat to a legal square counts as movement:
it pays the same stride/exhaustion as that manual step, not stationary cold,
and preserves existing debt without resetting it.
If no retreat is possible, Space remains stationary and adds rest debt.

After settlement, an announced rockfall blocks an old route and requires a
piton climb; rope alone cannot bypass it. A separately seeded region floods,
and a history-reactive new den appears. Den scores weight kill counts by each
seeded region's scent sensitivity and compare travel time against the journey's
mean; normal traversal no longer saturates every candidate. A broad shallow
thaw basin (`,`) surrounds the rope-gated deep flood (`~`). The rockfall cell
avoids living enemies; beasts on other transformed barriers flee onto free
floor. Den carving cannot erase the announced flood.
Return flags and victory prose count distinct concretely changed regions,
not every visited region. The run's end reports its outcome, quest result,
regions, turns, gear spent including oil, deaths and original-code/ASCII
credits in a compact right-hand panel, retaining the map and stance cards.

## Screenshot Evidence And Packaging

Four genuine browser renders are defined in `shots.json`: an active-torch cover
beside the unpicked cache, a non-dominated ordinary encounter, a same-seed and
same-region changed return with a visible flood and differing stance forecasts,
and a curse-victory outcome. The set shows all three quest kinds. No frame is
fabricated, edited, composited or borrowed. The current round-five screenshots
are TAKEN/verified: the lead captured them in real Chrome, viewed all four,
and committed them at `9d47672`, replacing the historical round-four JPEGs.
Cover and return show relic R3 seed `731229`; encounter shows beast R5 seed
`731209`; end shows curse victory R1 seed `731200`. All are 1280×480.
The committed `shots/report.json` records viewing, zero browser errors,
zero external requests and zero measured right-edge overflows for these frames.
The lead also viewed full-width and half-width contact sheets: major labels,
stance metrics, health/breath and the outcome remain readable at half width;
fine gear, clue and intent detail is not reliably readable at that scale.
The round-seven captures were re-rendered with the fixed code in real Chrome
outside the sandbox and viewed by the lead (screenshots commit `f63283d`,
viewed report `e8bb59f`); all four are TAKEN/verified for round seven, as
recorded in `ROUND7.md`.

`main.ts` copies the static game and real screenshots and writes exactly the
unchanged kit library's `buildDossier` bytes. Two builds must be identical.
Game caps: at most 993 entries, 48 MiB, index at most 1 MiB, paths at most 1,000
UTF-8 bytes. There must be three or four screenshots, each at most 256 KiB,
long side at most 1280 and short side at least 480 pixels. The dossier is at most
1.5 MiB, with source text capped at 160 KiB. No eval, Function constructor,
service worker, cookie, external script, network asset or uncredited artwork.

The numbered six-item outline lives in `game/src/outline.js`, imported by the
browser before the other game modules, and by `main.ts`. Its first declaration
contains the whole numbered outline in the canonical dossier's source text;
the build checks its presence rather than relying on a public entry title.
Sources have clear individual jobs.
The lead performs the kit check and real-browser viewing outside this sandbox.
This fix session must not submit, create a GitHub repository, push or launch
the submit CLI.
