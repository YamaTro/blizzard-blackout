# Blizzard Blackout

Blizzard Blackout is a playable simulation for the **Winter Emergency Services** theme at Hackstead Winterfest. Wind and ice damage the town's electrical grid while snow closes its roads. Power failures leave homes cooling toward the outdoor temperature. Use the remaining routes to keep at least 80% of residents in warm homes or heated shelters.

## Play

[Play Blizzard Blackout on GitHub Pages](https://yamatro.github.io/blizzard-blackout/)

1. **Choose a storm.** Selecting a preset starts the clock. Try **Whiteout Cascade** to see the first outage at 00:10.
2. **Dispatch a response.** Clear roads, open shelters and send generators before districts are cut off.
3. **Watch the storm timeline.** Compare warm homes and estimated hypothermia cases, and check **Residents safe** against the 80% goal.

### Run locally

```sh
npm ci
npm run dev
```

Open the `/blizzard-blackout/` path shown by Vite. Select a preset to start, or press **Play** to run the default storm. **Reset** pauses the selected storm at 00:00 and restores its initial dispatch plan. Use **2×** to advance the same simulation twice as fast.

### Storm presets

| Storm | Starting situation |
| --- | --- |
| Steady Snowfall | Mild weather and one snowplow on main-road patrol. |
| Whiteout Cascade | Ice trips North Substation at 00:10. No crews or shelters are active at the start. |
| Coordinated Response | The same weather, seed and first outage as Whiteout Cascade. Plows, shelters and generators start enabled. |

- **Snowplows** prioritize main roads or residential streets. They can clear a closed segment from an accessible end.
- **Emergency shelters** admit residents from cold blocks when there is a passable route and heated space available. Closing shelters stops admissions and lets occupants stay.
- **Mobile generators** restore heat to reachable blocks and back up shelters. **Shelters first** reserves two of the six units for shelter backup.

Amber windows indicate heat. Windows turn ice blue when power fails and dim as homes get colder. Plows leave dark strips of exposed asphalt. Failed lines spark and then blink before settling into a dashed trace. The timeline uses the left axis for warm homes and the right axis for estimated hypothermia cases in homes. The safety meter counts people currently in warm homes or heated shelters.

## Build and verify

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npm run lint
```

Vite builds the static site into `dist/`. The Playwright smoke test serves that production build and drives the same controls as a player. The app runs entirely in the browser.

To run the browser checks against the public deployment, use `PLAYWRIGHT_BASE_URL=https://yamatro.github.io/blizzard-blackout/ npm run test:e2e`.

## Publish

GitHub Pages serves the `gh-pages` branch from its root. Build and publish from an authenticated checkout of `main`.

```sh
npm ci
npm run build
npx gh-pages@6.3.0 --dist dist --nojekyll
```

## Design and tools

The project creator wrote the design brief, including the theme interpretation, simulation rules for the town, power grid, roads and heat, the dispatch options, and the scenario targets and validation criteria. Codex CLI implemented the TypeScript simulation from that brief, tuned numeric coefficients against the targets, built the React and Canvas interface, and wrote and ran the automated tests. The numerical model uses fixed 250 ms steps and a seeded random sequence. It uses block-level household counts and two finite-capacity shelters to model movement through the road network.

Tools used include Vite, React, TypeScript, Tailwind CSS, HTML Canvas 2D, Vitest, Playwright and Codex CLI. GitHub Pages hosts the static build.
