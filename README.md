# Wavefront Rollout

A browser simulator for rolling out a firmware update to a fleet of security devices in staged waves. You plan the waves, press Start, and watch each of 240 made-up devices go through its update steps. Some devices fail. When a wave fails too often, the rollout stops itself so you can roll the failed devices back or choose to continue.

Inspired by problems in over-the-air (OTA) updates for large fleets of connected devices. All sites, devices and models are fictional.

**Live:** https://ssikder2.github.io/ota-rollout-planner/

## How to run

Open `index.html` in a browser. There is no build step and nothing to install, and it makes no network requests. It also works offline and when opened straight from disk.

## What you can do

- **Plan waves.** Type cumulative percentages such as `2, 10, 50, 100`. The first wave is a small canary, and each later wave updates more of the fleet.
- **Choose an offline policy.** Offline devices are either *held back* for a final catch-up wave (they reconnect at random) or *skipped*.
- **Set the halt threshold and retries.** A device that fails a step retries from the download. When its retries run out it is marked failed.
- **Watch it run.** The grid shows one square per device, grouped by site. The current wave is outlined. Tap a square to see that device's details.
- **Handle a halt.** Roll the failed devices back to their previous firmware, then resume or reset.

The sample fleet includes an intercom model with a bug in the new build, so the first run halts in the 2% canary wave. Untick the bug box to see a clean rollout.

## How it works

```
Wave plan     "2, 10, 50, 100"  ->  online devices in round-robin site order
              wave 1 = first 2%, wave 2 = next 8%, ...  (+ catch-up wave for held devices)

Each device   queued -> downloading -> installing -> rebooting -> healthy
                            ^               | step failed
                            +--- retry <----+  (retries left)
                                            +--> failed  --(operator)--> rolledBack

Each wave     run devices (max 6 start per tick) until all are finished
              failure rate = failed / devices in wave
              rate > threshold ?  HALT  :  next wave
```

| File | Role |
|---|---|
| `js/fleet.js` | Sample data: 8 sites × 30 devices, 4 models with preset failure chances |
| `js/waves.js` | Parses the percentage list and splits devices into waves |
| `js/device.js` | The per-device state machine and retry logic |
| `js/rollout.js` | Runs waves tick by tick, checks failure rates, halts, resumes, rolls back |
| `js/view.js` | Draws the grid, legend counts, wave table, log and status line |
| `js/main.js` | Connects form controls and buttons to the simulation and runs the timer |

At the start of each attempt, the simulation decides whether that attempt will fail and at which step. The device then walks through the steps over a few ticks. Each step gets a small random amount of extra time, so devices don't all move at the same moment.

## Design decisions and tradeoffs

- **Plain scripts instead of ES modules.** Browsers block modules on `file://`, so the six files are loaded in order as classic scripts. That costs explicit imports, but double-clicking `index.html` just works.
- **Fixed sample data, random simulation.** The fleet is built from simple patterns, so it looks the same on every load. Only the failures and timings are random.
- **Rollout order is round-robin across sites.** The canary touches several sites and models instead of one building. That is what catches the model-specific bug early.
- **The halt check happens when a wave finishes.** This is simple and easy to follow. A real system would also stop early once a wave's failures already exceed the limit.
- **Rolled-back devices still count as failures** in the wave's failure rate, so rolling back can't hide a bad wave.

## What I'd do next

- Halt mid-wave as soon as the failure rate is already over the limit.
- A "bake time" between waves, with health signals (crash reports, reconnect rate) instead of only install results.
- Per-model or per-site halt rules, for example pausing only the intercoms.
- A seeded random generator so a run can be replayed exactly.
- Small unit tests for `parsePercentages`, `planWaves` and `advanceDevice`.

## Credits

Built by Shams Sikder with [Claude Code](https://claude.com/claude-code). This project was AI-assisted: the code and docs were written with Claude Code and reviewed by the author.
