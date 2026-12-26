# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

An interactive 3D website, in Vietnamese, that explains how vehicles and machines work to beginners and students. Static site: Vite, TypeScript, React for the UI, plain Three.js for the 3D. The airliner is the first machine; cars, motorbikes, trains, excavators, rockets and spacecraft come later.

## Commands

```bash
npm run dev                                  # dev server
npm run check                                # typecheck + lint + tests + build, same as CI
npx vitest run tests/airliner.test.ts        # one test file
npx vitest run -t "trục quạt"                # tests by name
npm run flow                                 # recompute the airflow lines (about a minute)
```

Merging to `main` deploys to GitHub Pages through `.github/workflows/web.yml`. Pull requests only run the checks.

## Architecture

- `src/core/machine.ts` defines `Machine<S>`, the contract every machine implements. `src/core` and `src/ui` know nothing about any particular machine. To add one, create `src/machines/<name>/` and give it a `load` in `src/machines/registry.ts` (loaded lazily).
- **One model drives everything.** `step(state, params, dt)` is a pure function without Three.js. The 3D view (`build().update(state, dt)`) and the on-screen readouts both read that same state and never compute physics themselves, so picture and numbers cannot disagree.
- **The airliner has its own page**, set as `page` in the registry; `MachinePage` is the fallback for machines without one. It lives in `src/machines/airliner/show/`: `story.ts` is pure (`Tunnel` = what the visitor set, `momentAt` = everything in the scene, readouts included), `show.ts` is the Three.js scene and camera, `AirlinerPage.tsx` the controls. `rig.ts` moves the parts of the built aircraft (flaps, spoilers, gear, taking it apart, opening an engine cowl). Part names show only once the aircraft is taken apart.
- **Lift** is in `physics/lift.ts`. The wind lines come from a potential flow (`physics/flow.ts`) traced ahead of time for the attitudes in `flowSets.ts` into `show/flow-data.ts`; the browser only interpolates. Run `npm run flow` after changing the shape of the fuselage, wing or tail, and never edit that file by hand. Stall and spoiler turbulence is drawn in the shader and is illustrative.
- **Test flight** (`Place` `'bay'`) runs on `physics/flight.ts`: the visitor sets `Controls`, `fly` integrates the `Flight` state (speed, altitude, fuel, power) and `aloft` derives every number on screen, forces included. Lift always equals weight; surplus or missing thrust becomes acceleration, climb or descent. `tests/flight.test.ts` compares it with OpenAP. `story.ts` turns that state into a `Moment` (`takeToSky`) and holds the control-surface demonstrations (`steer`), whose bank, pitch and yaw amplitudes are illustrative. `air.ts` draws the clouds and the four force arrows; thrust and drag are drawn `BOOST` times longer and the page says so.
- `src/ui/Stage.tsx` owns the simulation loop: it steps the state on every rendered frame, but publishes it to React only about 10 times a second. Label positions are written straight to the DOM.
- **The part card** (`placeCallout` and `corridor` in `Stage.tsx`, shared with the airliner page) follows the pointer and expands on "Xem thêm". While it is open the viewer is put on `hold`, so hovering elsewhere does not swap it, and `reaching` keeps it alive while the pointer travels from the part to the card.
- **Parts.** A Three.js group with `userData.part = '<id>'` is a clickable part. Its id must match an entry in `content.ts` and an anchor in the view; a test enforces this both ways. The viewer clones materials per part so highlighting one part does not tint another. An `Anchor` is where the label sits (`at`), the direction the camera flies in from (`from`) and how wide a view it needs (`size`); parts that exist twice list one anchor per copy and the viewer picks the one facing the camera. Things that are not part of the machine (floor markings) go in `MachineView.scenery`.
- **Geometry is built in code**, no model files. Use `loft`, `revolve`, `sectionFace` and `smoothProfile` from `src/core/geometry/loft.ts` and `naca4` from `airfoil.ts`. `loft` fixes the face orientation by itself. Doors, windows, panel lines and movable panels are drawn on a `Surface` (a function of u, v) with `patch` and `ribbon` from `surface.ts`, lifted a few millimetres; divide them finely enough that the chord sag stays below that lift, or the skin pokes through. `offsetSurface` shares its normals with the surface it was made from. Wing sections with their flap, slat and spoiler cut-outs come from `section.ts`.
- **Paint is geometry too.** `decal.ts` turns SVG path data into flat triangles (`parsePath`, `flatten`), cuts them along any boundary (`clip`) and lays them on a surface (`drape`). The airliner's logos and lettering live as outlines in `livery/shapes.ts` and are placed in `parts/livery.ts`; the blue, gold and cream bands are separate strips of the fuselage mesh, so their edges stay sharp. A decal that crosses two parts is cut and each piece goes to its own part.
- The airliner is an A320neo in Vietnam Airlines colours (VN-A514). Its curves and detail positions were measured from real photos cited in `spec.ts` (two of the whole aircraft, a third for the nose); keep them unless you have a better measurement. The nose is not elliptical in cross-section, and the skin is flattened around each cockpit pane (`hull` is the smooth shape, `skin` the final one). Names and logos belong to their owners, so keep the disclaimer in the machine's `caveats` and in the README.
- Units are metres. Airliner axes: x runs aft, y up, z towards the left wing. Engines are modelled with the inlet at x = 0. The right wing is a mirrored clone; the engines are not mirrored because both turn the same way.
- Routing is by plain hash (`#may-bay`, `#nguon`) and `base` is `./`, so the build works under any path.

## Content rules

- Every number goes in the machine's `spec.ts` as a `Fact` with a unit, a note and a confidence: `verified` (read directly in the cited document), `estimated` (derived, or from a secondary source) or `assumed`. Never mark a figure `verified` without having opened its source. The UI shows these labels.
- UI text is Vietnamese with the English term alongside part names. Explanations have two tiers: `brief` for beginners, `detail` for more depth.
- Colours for cold air, hot gas, fuel and hydraulics in `src/core/palette.ts` carry one meaning across the whole site; do not use them as decoration.
