# Blizzard Blackout

Blizzard Blackout is a playable winter emergency simulation for Hackstead Winterfest. Wind and ice damage the town's electrical grid while snow closes its roads. Power failures leave homes cooling toward the outdoor temperature. Use the remaining routes to keep at least 80% of residents in warm homes or heated shelters.

## Play

```sh
npm ci
npm run dev
```

Press **Play** or select a storm to start. **Reset** restores the selected storm and its initial dispatch plan. Use **2×** to advance the same simulation twice as fast.

| Storm | Starting situation |
| --- | --- |
| Steady Snowfall | Mild weather and one snowplow on main-road patrol. |
| Whiteout Cascade | Ice trips North Substation at 00:10. No crews or shelters are active at the start. |
| Coordinated Response | The same weather, seed and first outage as Whiteout Cascade. Plows, shelters and generators start enabled. |

- **Snowplows** prioritize main roads or residential streets. They can clear a closed segment from an accessible end.
- **Emergency shelters** admit residents from cold blocks when there is a passable route and heated space available. Closing shelters stops admissions and lets occupants stay.
- **Mobile generators** restore heat to reachable blocks and back up shelters. **Shelters first** reserves two of the six units for shelter backup.

Amber windows indicate heat. Blue windows and an × mark blocks losing power. Plows leave dark strips of exposed asphalt and failed lines turn dashed. The timeline uses the left axis for warm homes and the right axis for estimated hypothermia cases in homes. The safety meter counts people currently in warm homes or heated shelters.

## Build and verify

```sh
npm run build
npm test
npx playwright install chromium
npm run test:e2e
npm run lint
```

Vite builds the static site into `dist/`. The Playwright smoke test serves that production build and drives the same controls as a player. The app runs entirely in the browser.

## Design and tools

The project creator authored the theme interpretation, town and disaster rules, intervention design, scenario targets and validation criteria in the design brief. Codex used that brief to implement the TypeScript simulator, choose and tune numeric coefficients against those targets, build the React and Canvas interface, and write and run the tests. The numerical model uses fixed 250 ms steps and a seeded random sequence. It uses block-level household counts and two finite-capacity shelters to model movement through the road network.

Tools used include Create Vite, React, TypeScript, Tailwind CSS with its Vite plugin, Canvas 2D, Vitest, Playwright and Codex.
