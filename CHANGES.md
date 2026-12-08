# Survive the Airport: build 3d (plane models), built on 3c

Only the plane models changed, plus the plane collision boxes that go with them. Survival, base life, co-op/net,
Rounds, the save format and the cutscene choreography are untouched. The cutscene and the parked planes use the new
models automatically.

## 1. The story plane's wing
- **Bigger wing.** The span grows from 49 to 57 units and the root chord from 10.6 to 12.4, with the same sweep. It
  now looks like an airliner's wing next to the wide fuselage. The slats, flaps and spoilers scale with it.
- **Story plane body.** The Meadowfield Air airliner keeps its cabin, but the outside is rebuilt to the new standard:
  - **Fuselage:** one smooth skin with a rounded nose and an upswept tail cone, which is now closed. The livery is
    painted into the skin: blue cheatline, gold pinstripe and grey belly.
  - **Windows and doors:** flush cabin windows that line up with the cabin's own windows, cockpit glass, and door
    outlines.
  - **Tail:** a real airfoil fin (blue, gold cap, roundel) and swept tailplanes with blue tips.
  - **Engines and gear:** revolved engine nacelles on airfoil pylons, a belly fairing over the gear bay, and
    four-wheel bogies.
  - **Doors:** curved door panels with their swing arms.
- **Collision.** The story plane's colliders match the bigger wing.
- **Zombie routes.** The two marshal zombies that come through the fence gap now run outside the new wingtip. Their
  timing is unchanged.

## 2. Every plane rebuilt
All planes now come from one toolkit (`js/render/planes.js`): lofted smooth fuselages, airfoil wings and tails,
revolved nacelles, spinners and wheels, and windows, windshields and door outlines that follow the skin.
- **Narrow-body jet** (A320-like): real proportions, kinked trailing edge, sharklet winglets, underwing turbofans,
  twin-wheel gear.
- **Wide-body jet** (777-like): raked wingtips, big turbofans, six-wheel bogies, four door pairs.
- **Cargo jet (FreightLine):** no cabin windows, main-deck cargo door, navy cheatline, orange tail.
- **Regional turboprop** (ATR-like): high wing on a fairing, six-blade props, T-tail, sponson gear. The gallery used to
  call it "Regional jet".
- **Business jet:** pointed nose, swept wing with winglets, rear engines on stub pylons, T-tail, oval windows.
- **Light aircraft** (Cessna-like): rounded cabin and cowl, strut-braced high wing, wheel pants, two-blade prop.
  This includes the trainers inside the Flight School.
- **Cargo turboprop (FreightLine, Sherpa-like):** rounded-square body, strut-braced high wing, five-blade props, twin
  fins on a tailplane, gear sponsons.

## 3. No more floating pieces
- **What was floating.** Plane parts that weren't attached to the plane are all gone. The 3c models had 55 such
  parts across all planes, for example:
  - door posts standing off the hull
  - tail logos and spoiler plates hanging under the wing
  - door slabs poking out of the skin
  - cheatlines hovering off the fuselage
- **Map.** A cargo container that sat inside the crashed jet's wing now lies clear of the wreck.
- **New test: `tests/planeparts.mjs`.** It splits every plane model into its separate parts and joins the parts that
  touch or pass through each other. It flags anything not connected to the rest of the plane and reports where it
  is. It covers:
  - all seven types
  - the story plane with doors closed
  - the story plane with doors open and the slide out (the parked plane)
  - the cutscene skin with the doorway cut
  All pass. Against the 3c models it reports the 55 loose parts.
- **New test: `tests/planecol.mjs`.** It checks that every part of each plane a person could walk into lies inside
  that plane's collision boxes.

## 4. Collision and placement
- **Placement.** Plane positions on the map are unchanged.
- **Collision boxes.** They are refitted to the new shapes: fuselage, wing (raised to the new wing height), tailplane
  and engines. New boxes cover the turboprops' propellers. The survival, base-life, route and level tests all pass.

## Also
- **Gallery.** The gallery floor is a little darker and the light softer, so white planes no longer blend into the
  background.
- **Load time.** Each plane is built once per type and colour and then reused.

## Files
- **New:**
  - `js/render/planes.js`
  - `tests/planeparts.mjs`
  - `tests/planecol.mjs`
  - `tests/planeshots.mjs`
- **Changed:**
  - `js/render/models.js` (`planeMesh` and the GA trainer now come from `planes.js`)
  - `js/game/airliner.js` (story plane exterior, wing, colliders)
  - `js/game/map.js` and `js/game/mapx.js` (plane collision boxes, the wreck's container)
  - `js/game/cutscene.js` (two zombie routes moved outside the wingtip)
  - `js/gallery.js` (lighting, floor, regional plane's name)

---

# Survive the Airport: build 3c (intro cutscene fixes + model gallery), built on "Base life"

Only the opening cutscene changed, plus a new standalone model gallery page. Survival, base life, co-op and the
network code, Rounds and the save format are untouched: every change to a shared file only takes effect while the
cutscene is playing.

## 1. No more flicker (z-fighting)
- **Logarithmic depth buffer in the cutscene.** Depth precision is now about the same at every distance, from your
  hands (near plane 0.06) out to the fog. The game itself keeps the normal depth buffer.
- **Ground paint layers.** 15 places where two pieces of paint at the same height overlapped (taxiway, markings,
  paving patches) are now lifted 4 mm apart, one layer each. This uses a copy of the ground that only the cutscene
  draws.
- **Shadows.** A slope-scaled polygon offset on the shadow pass removes shadow acne in the low dusk light.
- **Cabin.**
  - The seat backrest, headrest, screen and tray table now share one tilted frame, so they no longer overlap at the
    tops.
  - The aisle carpet runner is lifted clear of the floor.
  - The fire-axe panel, frame and placard sit 2.5 cm apart.
  - The galley placards and the lavatory "vacant" sign are moved off the surfaces behind them.
  - The door frames fit inside the hull. They used to poke out through the skin, and one had a negative-height box
    that fought with the lintel.
  - Passengers no longer wear hi-vis vests: the vest's sides were flush with their trousers.
- **Checked shot by shot.** Every shot (cruise, approach, touchdown, taxi, marshal, boarding, axe, slide, ending) was
  re-rendered and checked.

## 2. Marshaller shot
- **Moved where you can see him.** The marshal now stands aft of the wing; the wing used to hide him. He wears a vivid
  hi-vis vest with reflective bands and waves brighter, glowing wands, under a work light.
- **Camera.** While you watch him, your head locks onto him and the view narrows to a close-up through the window.
- **The attackers' routes.** The zombies no longer run through the fence. Two come through the gap in the apron
  fence and one crosses the open apron. Their routes come from the game's navigation grid, and a test checks every leg
  against walls and fences.

## 3. Boarding
- **Everyone stays in their seat.** Passengers twist away and throw their hands up; the rows the zombies reach cower
  with their arms over their heads.
- **Clear view of the swarm.** You stand on tiptoe in the aisle and look down the cabin toward the front door through
  a slightly tighter lens. Twelve zombies pour in and come down both aisles.
- **They still stop short of you.** A drink cart is jammed in each aisle, about 11 m in front of your row.

## 4. Extended ending (about 4.5 s longer)
- **Looking back.** At the foot of the slide you get up, step back and turn to look up at the rear door.
- **The flight attendant.** She is standing in the doorway, waving you on, when two zombies come up behind her and
  grab her. She reaches out toward you and is pulled back into the dark cabin, then a third zombie steps into the
  doorway. The scene is dramatic but not gory.
- **Back to the game.** You turn and run, and the game takes over exactly as before, with the same hand-off and
  start position.
- **Doorway on the outside.** For this shot only, the cutscene's fuselage skin has the open rear doorway cut out of it.
  The parked plane in the game is unchanged.

## 5. Model gallery: `gallery.html` (main menu → Models)
- **What it shows.** Every 3D model in the game, one at a time, on a plain light background with soft studio light,
  a shadow and a slowly orbiting camera. There are 126 models:
  - all planes, including the story airliner
  - vehicles, cars and the catering truck
  - the map's buildings and every building type
  - airport props
  - all buildable pieces
  - the survivors and avatars
  - all zombie looks
  - weapons, melee tools, throwables and bags
- **Browsing.**
  - The model's name is shown as a label.
  - Previous and Next buttons (or the arrow keys) step through the models.
  - The list on the left names every model; click one to jump to it.
  - `gallery.html?i=N` opens model N; the address updates as you browse.
- **No effect on the game.** The page only reads the game's model builders. Props that are built straight into the
  map are copied out of it where they stand.

## Files
- **Changed:**
  - `js/game/cutscene.js`
  - `js/game/airliner.js` (cabin, plus the cutscene-only skin)
  - `js/engine/renderer.js` (log-depth program variants, used only when asked)
  - `js/game/view.js` (three cutscene-only options)
  - `index.html` (the Models button)
- **New:**
  - `gallery.html`
  - `js/gallery.js`

---

# Survive the Airport: "Base life" update (built on 3b)

The update covers survival mode only. The cutscene (`cutscene.js`, `airliner.js`), the co-op/network code (`js/net/`,
`net.js`, `session.js`) and Rounds mode are untouched.

## 1. Survivors at the base come alive
Each recruited survivor now has a routine instead of standing in a ring around the bed. They alternate between a
spot that fits their role and short walks to the base's chests, campfire and other structures.
- Paths go around walls and through doorways, and they pause at each stop. Anyone stuck for 12 s steps straight to
  where they were going.
- Rosa is at the campfire (a lit one first), stirring.
- Gus is at the workbench (or the generator), hammering.
- Dale stands up on a watch platform if you have one, scanning the area and shooting from there. If you don't, he
  patrols the edge of the base.
- Amara stays beside your bed.
- Reyes keeps watch at the edge of the base, looking outward, and moves to a new point now and then.
- Milo wanders from chest to chest.

At night each survivor takes a free bed near the base, so more beds means more sleepers. The rest stay up on their
routines. Sleepers lie on the mattress and don't do their jobs while asleep: Dale doesn't shoot, Gus doesn't repair
and Rosa doesn't cook. A zombie within about 16 m wakes them, with a toast ("Rosa wakes up — zombies near the base!").
They go back to bed once the danger has passed, and everyone gets up at dawn. In co-op, guests see the same routines
and sleepers.

## 2. Zombies use doorways
- A fine 0.5-unit navigation grid now covers just your base: the area around the bed, out to the structures near it,
  plus a margin. It is fine enough that a 2-unit doorway is a real opening, and open doors and gaps count too.
- The grid is rebuilt only when structures change: building, a piece breaking, a door opening or closing, or a cart
  being pushed.
- When zombies are near the base, a small flow over that grid (refreshed every 0.4 s) leads them toward the players
  and survivors inside. They walk around the walls and in through the opening.
- They only attack walls and doors when there is no open route, or when they have been stuck in place for a while.
- In testing:
  - A room with a doorway on the far side: the zombies walked around and in without touching a wall.
  - The same room fully sealed: they broke through the walls.
- Cost: rebuilding the grid takes about 0.4 ms and the flow about 0.25 ms; a whole 3-day survival run averages about
  0.12 ms per world tick.

## 3. Two-level building
- **New piece: Stairs** (5 wood, 4 nails). Place it against a watch platform and walk up with W. You can't walk into
  the side of the stairs at the high end.
- **Upper level:** standing on a watch platform or an upper floor, build mode places pieces on that level, and the
  build bar says "Building up here (level 2)". Allowed up there:
  - walls, doorways, doors, barricades and window boards, standing on a deck
  - floors, which must join the edge of a platform or another upper floor to extend the deck
  - everything else is ground-only, and the build bar says so
- **Moving around up there:** you walk on platforms and upper floors and fall when you step off the edge. You can't
  melee things below you, and zombies below can't hit you.
- **Zombies can't climb.** They tear at the platform or stairs holding you up instead. When a platform or upper floor
  is destroyed, whatever stood on it collapses.
- Ground zombies and players walk under upper floors. Upper-level walls stop bullets at their height only.

## 4. Saves and performance
- **Old saves load unchanged.** Pieces without a level are on the ground. Saves now also record the level of each
  piece and which bed is the respawn bed.
- A build-3b save was loaded in the browser in testing: same day, same 11 structures, all 6 survivors at the base
  going about their routines.
- **Co-op:** structures carry their level, and survivors carry their height, pose and activity, appended at the end
  of the existing snapshot fields.
- **Fix:** Continue now shows on the main menu as soon as the page opens when there's a saved game. Before, it only
  appeared after quitting a game.
- **Performance:** draw cost is unchanged. Base survivors add about 0.06 ms per tick, and the base grid only runs
  while a base exists and zombies are near it.

## Files
- **New:** `js/game/basenav.js`, the fine grid over the base (zombie flow, survivor paths).
- **Changed (survival only):**
  - `survival.js`: base life, zombie routing, levels, stairs, collapse, saves
  - `items.js`: stairs, `stack`/`deck` flags
  - `survmodels.js`: stairs model
  - `view.js`: raised pieces, sleeping and working survivors
  - `survhud.js`: level note on the build bar
  - `survsession.js`: standing on decks and stairs, placing on the upper level, the wake-up toast
  - `main.js`: the Continue fix
- **Shared, gated** so nothing changes for Rounds:
  - `nav.js`: colliders marked as raised, deck or stairs; Rounds has none
  - `world.js`: a bullet ray respects a raised piece's bottom height (`y0`), which only survival pieces have

## Tested
- **Node simulations:**
  - Survivor routines (time at their role spots, Dale on the platform), night beds, waking and going back to sleep.
  - Doorway routing vs a sealed room.
  - Climbing stairs, building up top, upper floors, walking off the edge, collapse, save/load.
  - The earlier survival, job and 3-day simulations.
- **In the browser:**
  - The old save via Continue, base life and climbing stairs with W, the level-2 build bar and night sleepers.
  - The full survival suite, survival co-op (two windows) and the cutscene hand-off.
  - Rounds solo, Rounds co-op and the long Rounds simulation all still pass.
  - No console errors.
