# Survive the Airport — Build 3b

## Build 3b changes

### Survival co-op (2–4 players, online)
- **Co-op → Host Survival** hosts the survival game for up to 4 players. If you have a save, it continues it;
  otherwise it starts a new airport, with the cutscene if that setting is on.
- Friends use the same **Join** box as before. Joining detects which mode the host is playing and switches to the
  survival airport by itself.
- Online play uses the existing Meadowfield co-op channel. **Same computer** (two windows, no internet) works too.
- **Shared world:** the host's game runs the one world, and everyone sees it. That covers the clock and day, zombies
  and hordes, everyone's buildings and chests, the containers already searched, dropped bags, pushed carts and the
  survivors with their job progress.
- **Your own things:**
  - Each player has their own health, hunger, thirst, stamina, suitcase, hotbar, flashlight battery, armor, XP,
    level, skills and learned recipes.
  - Every action (searching, crafting, building, using, giving, talking, sleeping) is done by the host for whoever
    did it, and XP and rewards go to that player.
- **Give with F:** hover an item in your suitcase and press F next to a teammate to hand them the whole stack. F next
  to a survivor still feeds or patches them up.
- **Revive with E:**
  - In co-op, at 0 health you go **down** instead of dying. You bleed out over 30 s unless a teammate holds E on you
    for 3 s; they get 20 XP.
  - If you bleed out, you drop a red bag and wake at the bed, or next to a teammate if there is no bed.
  - If nobody is left standing, the downed players die.
- **Name tags** over teammates show their health bar, or "REVIVE" with a timer when they are down. A room chip shows
  the code and the player count.
- **More players, more zombies:** more of them roam, and the night hordes are bigger.
- **Sleeping** in co-op needs everyone within about 25 m of the person at the bed.
- **Saving:** the host's save keeps every guest's character by name. Someone who leaves, or rejoins later (even in
  another session), gets their suitcase, stats and skills back.
- **Quitting:** when the host quits, the world is saved and guests return to the co-op screen with a message.
- **Rounds** co-op is unchanged (**Host Rounds**).

### Cutscene fixes (from Adrian's playtest)
1. **Tearing / flicker:**
   - The camera's depth range is now fitted to the shot: the near plane sits as far out as the cabin allows, and the
     far plane only reaches as far as the fog lets you see. The old range was 0.12 to 5200 units, which made distant
     runway markings and city roads z-fight.
   - The ground's layers (grass, paving, markings) and the city's roads and fields are pulled further apart.
   - The shadow map is snapped to whole texels so shadows no longer swim as the camera moves.
   - The camera is computed once per frame before the HUD reads it.
   - The WebGL context explicitly asks for a depth buffer and normal (non-desynchronized) presentation.
   - A change of devicePixelRatio (moving the window to another monitor, or zooming) resizes the canvas.
   - Rendering is one requestAnimationFrame loop. The only timer is the co-op host's background fallback, which
     simulates without drawing and runs only when the browser has stopped sending frames.
   - Seats, windows and stowed wing parts are kept clear of each other so no surfaces overlap.
2. **The wing:**
   - It is now a swept, tapered, lofted airfoil with real thickness, a bare-metal leading edge, panel lines, a darker
     aileron and flap-track fairings.
   - A canted winglet in the livery, a detailed engine (inlet lip, fan face, spinner, cowl seam, exhaust and core plug)
     on a pylon, a red/green nav light and a flashing white strobe at each tip.
   - The moving parts are real separate surfaces. **Leading-edge slats** and **Fowler flaps** extend on approach
     (flaps in two stages). **Spoilers** pop up at touchdown and fold down on the rollout. Everything stows for the
     taxi.
3. **The car on the taxiway** (the follow-me car) is parked off the route. The runway debris that sat under the
   wingtips is moved clear too.
4. **The wing clipping the fence and the fuel truck:**
   - The taxi route turns off earlier, clear of the field's red ARFF box.
   - After the fade it rolls into the gate from inside the apron fence line.
   - The fuel truck is parked further east.
   - A check sweeps the whole airframe along the taxi path against every object on both maps, and nothing is in the
     way.
5. **A bigger cabin:**
   - A widebody-style fuselage (radius 3.6 → 5.2) with a **2-2-2 twin-aisle** layout and a taller ceiling with sloped
     coves and centre bins.
   - Roomier seat pitch (2.2 → 2.6 units), with two windows per row lined up with your seat.
   - The parked airliner, its colliders, doors and slide all grew with it. The slide is longer, and you land a few
     metres further out.
6. **The swarm:** 9 zombies burst in through the front door and split down both aisles. A drink cart jammed across
   the right aisle and passengers shoving back in the left one stop them about halfway, where they pile up clawing.
   They never reach you.
7. **The fire axe:**
   - In the rear galley there is now a red "FIRE AXE" wall mount. "Take the axe — GO!" — your first-person arm (in
     your own shirt colour) reaches out, grabs it and carries it to the door, and your other hand comes up to
     steady it as you run. You ride the slide with it.
   - Survival then starts with the **fire axe** in your hand (hotbar 1).
   - Rounds has no cutscene and keeps its usual pistol start, so its balance is unchanged.
- The cutscene is 0.6 s longer for the grab. The service worker cache is now `mfz-v4`.

### Known limits (3b)
- Co-op needs the host's window to keep running. A minimized host window keeps simulating (on a slower timer) but
  doesn't draw.
- Online co-op still doesn't connect from the claude.ai artifact link, because that page blocks websockets. Use
  **Same computer**, or host the zip yourself (for example on Netlify).
- Building and pushing carts are done by the host, so guests see their own new walls a moment (one snapshot) later.

# Survive the Airport — Build 3

Open-world zombie survival at Meadowfield airport, for PC (keyboard and mouse, desktop browser). It grew out of
Meadowfield Zombies: the classic round-based co-op shooter is still here as **Rounds** on the main menu.

## Build 3 changes: Survive the Airport

### Menu and modes
- The title is now **Survive the Airport**. The main menu has **Continue** (when a save exists), **New Game**,
  **Rounds** (the classic solo mode), **Co-op Rounds**, Settings and Controls.
- **New Game** plays the opening cutscene. When you reach the foot of the slide, the camera pulls out and you are in
  survival mode, with the zombies from the plane already after you. A short run of tips teaches the keys.
  Settings → "Play the opening cutscene" turns it off.
- **Rounds** works as before on its own map, and now starts straight away with no cutscene, since the cutscene is the
  survival story. Co-op Rounds is unchanged.
- The first time you start or continue survival, the big map takes about a second to build ("Loading the airport…").

### The map
- About 1540 × 1040 units, roughly six times the Rounds map. It is all airport, with no doors to buy: you can walk
  anywhere from the start.
- New areas:
  - **Terminal 2**: baggage claim with three carousels, security lanes, shops, a pharmacy, a first-aid room, a crew
    lounge and a food court.
  - **Concourses C and D**, with gates, jet bridges and parked jets.
  - **The West Apron**, with catering trucks.
  - **The GA field**, with T-hangars.
  - **Two cargo hangars**, with ULD containers and freighters.
  - **A maintenance hangar**, with a fuel farm.
  - A second runway with taxiways, rental-car lots, a T2 car park and the north road.
- **Danger by area:**
  - Calm areas (aprons, car parks, runways) have few zombies and ordinary loot.
  - Risky areas (terminals, concourses, maintenance) have more of both.
  - Dangerous areas (the two security checkpoints and the cargo hangars) have the most zombies and the best loot:
    guns, ammo and rifles.
  - The area name and its danger show when you walk in. The map (M) colours each area.
- Far-away scenery is split into 120-unit chunks and skipped by distance, and shadows are only drawn near you, so
  the big map runs like the small one.

### Staying alive
- **Stats:**
  - Hunger and thirst drain over time. At zero they cost health, and stamina recovers slowly.
  - Health regenerates while you are fed and watered.
  - Sprinting uses stamina, and so does every melee swing.
- **Minimal HUD:**
  - A dot crosshair, a thin stamina bar bottom-left and a small ammo count bottom-right.
  - Warnings appear only when something is wrong: hungry, thirsty, overloaded or a low battery.
  - Interact prompts, toasts, loot pick-ups, +XP, job markers and a small job tracker.
- **The boarding pass (B)** pulls out bottom-left. It shows health, hunger, thirst and stamina, **Days Survived**,
  the time of day, your level, armor, flashlight battery and carry weight.
- **Day and night:**
  - A day lasts 20 minutes and a night 8, with dawn and dusk colours.
  - Nights are dark: your flashlight (**L**, it drains its batteries), a torch, campfires and flood lights make
    pools of light.
  - Each night brings hordes. If you are home, they head for your base.
  - You can sleep through the night in your bed, but not while zombies are hunting you.
- **Zombies:**
  - Roaming groups that wander, idle and investigate.
  - They see you, more easily at night with your flashlight on or when you sprint. They hear gunshots, searching,
    crowbarred locks and thrown bottles.
  - Three kinds: walkers, fast **runners** (from day 2) and big, slow **brutes** that hit hard (from day 3).
  - Night **hordes** of 6 + 2 per day.
  - They attack your walls and doors to get through.
- **Death:**
  - You drop everything in a red bag where you fall (marked on screen and on the map).
  - With a bed, you wake up there.
  - Without one, it is a new game.
- **Saving:** autosaves every 30 seconds, at dusk and dawn, after jobs, when you pause and when you quit. It keeps
  the time and day, your stats, inventory, skills, base and chests, containers already searched, carts moved, bags
  on the floor and every survivor's progress. **Continue** picks it up; **New Game** asks before replacing it.

### Looting, items and inventory
- **Searching:**
  - Containers sparkle when you are near: suitcases, carousel bags, vending machines, kitchens, catering trucks,
    shops, gate counters, crew and security lockers, medical cabinets, toolboxes, cargo containers, ground vehicles,
    cars, baggage carts, pallets, seat rows and the tower. There are 310 in all.
  - **Hold E** to search, with a progress bar.
  - Each kind of container has its own loot table, and more dangerous areas roll more and better items.
  - Some security, gun-shop and tower lockers are locked: you need a lockpick (quiet) or a crowbar (loud).
  - Searched containers refill after 2–3 days.
- **Items:**
  - Food: granola bars, chips, sandwiches, canned food, airline meals, plus cooked stew and hot meals.
  - Drinks: water, soda, canned coffee (refills stamina), and dirty rainwater (makes you sick unless purified).
  - Medical: bandages, first aid kits, painkillers (heal over time, reduce damage).
  - Materials: scrap, wood, cloth, duct tape, nails, wires, plastic, jet fuel, seat cushions, batteries, gunpowder.
  - Tools: hammer, crowbar, wrench, lockpicks, a water purifier, the flashlight and a torch.
  - Melee weapons: golf club, steel pipe, pipe spear, nail bat, fire axe.
  - Rare guns: P-9 pistol, Pump-12 shotgun, M4 rifle, each with its own ammo.
  - Throwables: frag grenades, molotovs (a fire area) and empty bottles (a noise lure).
  - Wearables: seat-cushion armor and backpacks.
- **The suitcase (Tab):**
  - Your inventory, seen from above as an open suitcase: 20 slots, +8 per backpack (up to 2), and a weight limit.
    Being overloaded slows you down.
  - Hover an item for an outline and a label, then press **E** to use or eat it, **G** to drop it, **F** to give it
    to a survivor, or **1–6** to put it on the hotbar.
- **Hotbar 1–6 / mouse wheel:**
  - Whatever you hold is what left click does: shoot, swing, throw, or eat and use.
  - **V** is a quick melee and **R** reloads from the ammo in your suitcase.
  - Your survivor holds the item in hand, with a swing animation.

### Crafting, building, skills
- **Crafting (C):** 19 recipes, including bandages, armor, pipe/spear/nail bat, molotovs, lockpicks, a torch, a hammer,
  the purifier, purified water, first aid kits, 9 mm / shells / 5.56 ammo, frag grenades and batteries. A
  **workbench** unlocks the advanced recipes and a **lit campfire** unlocks cooking. Each recipe shows what is missing.
- **Building (X):**
  - Pieces: walls, doorways, doors, barricades, window boards, spike traps, floors, watch platforms, campfires,
    beds, storage chests, water collectors, workbenches, generators and flood lights.
  - The pieces snap to a grid with a green or red ghost preview. Mouse wheel or 1–0 picks a piece, R rotates it,
    left click places it and right click or X finishes.
  - Every piece costs materials and has health. Zombies hit walls and doors in their way, and spike traps hurt
    whatever walks over them.
  - Doors open and close with E. A chest holds 30 stacks. The water collector fills with rainwater. Campfires burn
    wood (F adds more), and a fuelled generator powers flood lights.
- **Pushing:** about 50 baggage carts and seat rows across the aprons and terminals can be pushed to block a
  corridor.
- **Skill tree (K):**
  - Four branches of five skills: **Survivor**, **Scavenger**, **Fighter** and **Builder**. Each skill unlocks
    after the one before it, with perk-style icons and colours.
  - Searching, kills, crafting, building, jobs and every dawn give XP. Each level gives a skill point.
  - Examples: Iron Stomach, Tough, Night Eyes, Quick Hands, Keen Eye, Lucky, Pack Mule, Brawler, Marksman,
    Headhunter, Thrifty, Reinforced, **Engineer** (spike traps, generator, purifier, rifle ammo and grenades) and
    Handyman (repairs).

### Survivors and jobs
- Six survivors hide around the airport:
  - **Rosa** the cook, in the T1 food court
  - **Officer Dale**, TSA, at the T1 checkpoint
  - **Gus** the aircraft mechanic, in the maintenance hangar
  - **Nurse Amara**, in the T2 first-aid room
  - **Captain Reyes**, in the crew lounge
  - **Milo**, a kid in T2 baggage claim
- Press **E** to talk. Each one has a chain of 2–3 jobs: bring supplies, clear an area, find a specific item, turn
  the power back on, or escort them. You find the item in a tagged container, such as Reyes's flight bag at a
  Concourse C gate or Milo's teddy on a T2 carousel. Escorted survivors follow you and catch up if they get stuck.
- Rewards are XP, items, guns and new recipes. Jobs show in the tracker, with a marker on screen (pinned to the
  screen edge when off-screen) and on the map.
- After their last job, a survivor will **come to your base** (your bed). Each has a role:
  - Rosa cooks raw food in your chests.
  - Dale shoots zombies near the base.
  - Gus repairs your structures and makes building 20% cheaper.
  - Amara heals you near your bed.
  - Reyes gives +15% XP.
  - Milo brings loot back every morning.
- Survivors eat and drink from the chests at the base every dawn, and do not work on an empty stomach. Zombies attack
  them; you can heal them with F, and they can die.

### Known limits
- (Survival co-op was added in 3b, above.)
- Buildings are one level: you can't stack walls on platforms or floors.
- Zombies attack structures in their way, but they do not plan a route around a fully walled base. They come straight
  in and break through.
- Survivors at the base stand around the bed. They don't walk patrols or sleep.
- The survival save lives in this browser (localStorage). Clearing site data deletes it, and it doesn't move between
  computers.
- The online co-op service still can't connect from the claude.ai artifact link (that page blocks websockets). Use the
  "Same computer" option, or host the zip yourself.
- The service worker cache is now `mfz-v3`.

## Build 2 changes: the opening cutscene (Meadowfield Zombies)

- **Play (solo or co-op host)** now starts with an ~84-second first-person cutscene: letterbox bars, subtitles, no HUD.
  1. Cruise over a city at dusk, with its street lights coming on.
  2. The approach to Meadowfield: tower, terminal and approach lights; seatbelt ding; "Flight attendants, prepare for landing".
  3. Touchdown, reverse thrust, runway lights rushing past.
  4. Taxi past the blue taxiway lights, then roll into the east apron gate (engines spool down, seatbelt sign off,
     passengers stand).
  5. Out the window, the ground marshal with orange wands is jumped by zombies. The camera looks away; no gore.
  6. Zombies burst in through the front door and come down the aisle while passengers panic.
  7. You get up and run to the back, where the flight attendant yells "This way!", pops the rear door and the slide inflates.
  8. Down the slide.
  9. At the bottom the camera pulls out into the normal third-person game camera: the letterbox slides away, the HUD
     fades in and round 1 is already on, with the swarm coming off the front of the plane.
- **"Esc to skip"** appears after the first viewing (remembered in the browser). Settings has a
  "Play the opening cutscene" switch; with it off, Play starts the classic round mode exactly as before.
- **The airliner (Meadowfield Air):** a new, larger model that both flies the cutscene and stays parked at the
  east apron gate (it replaces the jet that was there), with its doors and slide left open after the intro.
  - Outside: lit cabin windows, doors and livery.
  - Inside: seats with screens and tray tables, overhead bins, reading lights, galleys, a lavatory, exit signs and
    floor path lights.
  - Its colliders line up with the model. In co-op the door and slide state reaches guests too.
- **Map changes:**
  - The burning wreck moved off the runway into the grass south of it, since the story flight lands on that runway.
  - The taxiway has blue edge lights on both sides, and runway 27 has approach lights and a PAPI.
  - The fuel truck moved away from the foot of the slide.
- **Sound:** cabin hum, engines and reverse thrust, rolling rumble, seatbelt dings, a muffled PA voice under the
  subtitles, touchdown, a door bang, screams, zombie groans, door pop, slide whoosh. All generated with Web Audio,
  no files.
- **Co-op:** the host watches the cutscene, and guests can join while it plays (they connect once the host is in
  the game).
- The service worker cache is now `mfz-v2`.

## Build 1b changes

- Planes: individual lit cabin windows, passenger doors, cockpit side windows, engine pylons, belly panel and a tail
  logo on the jets; windows and doors on the regional; wheel pants, a tail stripe and an antenna on the trainers.
- Cars: wheels with hubs, bumpers, grille, head- and taillights, mirrors and door seams, sedans and SUVs.
- Terminal Hall: a food court (three stalls, tables and chairs), a baggage carousel with suitcases, glowing departure
  boards, queue stanchions, vending machines, planters, bins and abandoned luggage.
- Concourses: gate screens, a coffee kiosk, extra seat rows, charging posts, carpet, plants, bins and luggage.
- Guns: rebuilt with far more detail. Every gun has a trigger guard, a textured grip, sights or optics and magazine
  details. Extras by gun:
  - P-9 Pistol: slide serrations
  - MP-9 SMG: suppressor and folding stock
  - Pump-12 Shotgun: vent rib and side-saddle shells
  - M4 Assault Rifle: red-dot optic, rail, vented handguard and muzzle brake
  - Ranger DMR: scope, bipod and cheek rest
  - Hangar Saw LMG: belt and ammo box
  - Wall-buy boards fit each gun to the board.
- Camera: tilted back a little (about 53° down instead of 58°), so you see a bit further ahead.

## Deploy

Static site, no build step. Publish this folder as-is (Netlify: `netlify.toml` is included). `index.html` is at the
root. The service worker uses its own cache (`mfz-v3`), so it never clashes with Meadowfield on the same domain.
To run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

## Controls

| Key | Action |
| --- | --- |
| **W / A / S / D** | Move. **W is always up the screen** (away from the camera), S toward it, A/D sideways. Movement never depends on which way your survivor faces. |
| **Mouse** | Aim. Your survivor turns to face the crosshair; shots go exactly where it points (onto a zombie's head for headshots). |
| **Left click** | Shoot |
| **Right click** | Aim down sights: tighter spread, slower walk, the view looks further ahead (much further with the DMR scope) |
| **R** | Reload |
| **Shift** | Sprint (uses stamina; no shooting while sprinting) |
| **E** | Interact: open doors, buy wall guns or ammo, open a store, **hold** next to a downed teammate to revive |
| **1 / 2 / mouse wheel** | Switch weapons |
| **V** | Melee (most points per kill) |
| **G** | Throw a grenade at the crosshair |
| **Space** | Jump |
| **Middle mouse (hold + drag)** | Turn the camera (W still means "away from the camera") |
| **Esc** | Pause menu (settings, controls, quit) |

Click the game to capture the mouse (pointer lock): the crosshair then cannot leave the window and moves at the
**Mouse sensitivity** setting. Inside the store and on perk cards the crosshair becomes a pointer; click, or press the number keys.

## What was built

- **Camera and controls:** angled top-down shooter camera with a fixed heading and smooth follow. Movement accelerates
  and stops smoothly. It is always relative to the camera; the mouse aims. The player collides with buildings,
  planes, vehicles and counters, and is body-blocked by zombies. Players and zombies hidden behind a building show
  as a silhouette, and the walls and roof of the building you are standing in are cut away.
- **Map:** the airport at dusk, about 600 × 510 units, in 8 zones joined by 13 doors bought with points.
  You start on the **Main Apron**, with two parked jets, a baggage train and containers as cover.
  - **Terminal Hall** (750): security checkpoint, ticket counters and seating, plus the **Skyport Outfitters** gun store.
  - **Concourse A and B** (1000 from the apron, 750 from the terminal): gate areas with jet bridges.
  - **Landside & Parking** (1250): roads, lots full of cars, the parking garage.
  - **Hangar Row & FBO** (1500): two walk-in hangars with planes inside, the fuel farm, and the FBO with the **Pilot Shop** store.
  - **Tower & Fuel Farm** (1500): control tower, fire station, cargo hangar, fuel trucks, ops bunker.
  - **Taxiway & Runway** (1500 from the apron, 1000 from the side gates): the runway with a burning crashed airliner,
    debris and edge lights.
  - The doors loop, so there are routes to kite zombies around.
  - Zombies use 57 spawn points: terminal windows, fence gaps, hangar doors and the tree line. A spawn point is
    only active once its zone is open.
- **Rounds:** zombie count, health, speed and damage grow each round, and **runners** start appearing from round 3.
  Each round starts with a big round number and a sting; there is a short break between rounds.
  - Points: 10 per hit, 60 per kill, 100 per headshot kill and 130 per melee kill. You start with 500.
  - Health regenerates.
  - Co-op: a downed player bleeds out over 30 s unless a teammate holds **E** for 3 s; bled-out players come back
    next round. It is game over when everyone is down.
  - The game-over screen shows the round reached plus each player's kills, headshots, points and downs, with
    **Restart**. Your best round is saved in the browser.
- **Perks:** at the end of rounds 5, 10, 15 and so on, the game pauses on 3 random perk cards; you pick one. Perks stack up to level 3 or 4.
  - The 12 perks are Extra Health, Speed Loader, Marathon, Double Damage, Quick Revive, Extra Mag, Rapid Fire,
    Second Wind (health regen), Points Boost, Explosive Rounds, Bowie Boost (melee) and Armor.
  - Quick Revive in solo gives one self-revive per level.
  - Owned perks show as icons on the HUD.
- **Guns:** you start with the P-9 Pistol and carry 2 guns at a time.
  - The others are the MP-9 SMG, Pump-12 Shotgun, M4 Assault Rifle, Ranger DMR (scoped, shoots through zombies)
    and Hangar Saw LMG. Each has its own damage, fire rate, magazine, reload time, spread and price.
  - The two stores sell every gun, ammo for the guns you carry (half price), grenades and an ammo crate that
    refills everything.
  - Wall-buys are spread across the map: Pistol and SMG on the apron, Shotgun in Concourse A and Landside, M4 in
    Concourse B and on the field, DMR in Hangar 2, LMG at the ops bunker.
  - Effects: low-poly gun models in hand, muzzle flash, tracers, blood, hit markers (yellow for headshots, red for
    kills), and an ammo counter with a reload hint.
- **Zombies:** six looks (traveler, ramp agent in hi-vis, pilot, flight attendant, security officer, mechanic) with glowing eyes.
  - They rise out of the ground and walk around obstacles to the nearest player, using a flow field over the map.
  - Animations: shamble, arms reaching, an attack swipe, a flinch when hit, a death fall, and heads lost to headshot kills.
  - Zombies that get stuck or fall far behind come back through a spawn point near the players.
- **HUD:**
  - Round number, health bar and stamina bar.
  - Ammo (magazine and reserve), weapon slots and grenades.
  - Points with +point popups, and perk icons.
  - Minimap: open and locked zones, doors, stores, wall-buys and zombies.
  - Crosshair that opens up with spread, interact prompts (e.g. "Press E to buy Pump-12 Shotgun — 1200") and a
    revive bar.
  - Teammate name tags, damage and low-health vignette, zone names and toasts.
- **Menus:**
  - Main menu: Play Solo, Co-op, Settings and Controls, with your name and a 🎲 look button.
  - Settings: master, music and effects volume, mouse sensitivity, camera distance, shadows, FPS counter.
  - Esc pause menu (it pauses solo games).
- **Audio:** all procedural, with no sound files.
  - A different gunshot per gun, reload clicks, dry fire, hit and headshot ticks.
  - Zombie groans and attack snarls, positioned and panned in space.
  - Round-start and round-end stings, buy chime, door rumble, explosions.
  - Low background music: a slow minor drone, a heartbeat that rises during rounds, sparse music-box notes.
- **Co-op (up to 4 players):** this reuses Meadowfield's Supabase Realtime broadcast client on its own `mfz`
  channel. The airport-specific co-op protocol is replaced with a new host-authoritative one built for this game.
  - **Host a game** shows a 5-letter room code; friends enter it under **Co-op → Join**.
  - The host runs the zombies, damage and points. Each guest moves their own survivor and sends their shots and
    purchases, which the host checks.
  - Guests see their own shots, tracers and hit markers at once.
  - Restart on the host brings the guests into the new game.
  - The host keeps the game running even when its window is in the background.
  - **Same computer** checkbox: the same game between two browser windows on one PC, with no internet needed.
    Put the two windows side by side, not as tabs: a background tab is throttled by the browser.

## Files

```
index.html            entry point (HUD and menus are HTML/CSS over the WebGL canvas)
css/style.css
js/main.js            boot, menus, settings, pause, game over, frame loop
js/engine/            WebGL2 renderer, matrix math, mesh builder (from Meadowfield; + perspective camera
                      and the "seen through walls" silhouette pass)
js/render/models.js   Meadowfield's low-poly buildings, planes, vehicles, people, trees (reused as scenery)
js/render/avatar.js   character looks (from Meadowfield)
js/net/realtime.js    Supabase Realtime broadcast client (from Meadowfield, topic renamed to mfz)
js/game/map.js        the airport map: zones, doors, walls, colliders, spawns, wall-buys, stores, signs
js/game/nav.js        navigation grid, flow field, line of sight, collision
js/game/world.js      rounds, zombies, damage, points, buying, perks, grenades, downs/revives, co-op snapshots
js/game/session.js    local player controls, interactions, effects, co-op messages
js/game/defs.js       weapon, perk and round-scaling numbers (all balancing lives here)
js/game/view.js       draws a frame: rigs, guns, doors, wall-buys, signs, particles, lighting, the airliner
js/game/airliner.js   the story airliner: skin, wings/engines, cabin interior, doors, evacuation slide
js/game/cutscene.js   the opening cutscene: flight path, first-person camera, actors, city, sound cues, subtitles
js/game/camera.js     the shooter camera
js/game/input.js      keyboard and mouse (pointer lock, virtual cursor)
js/game/audio.js      procedural sound and music
js/game/hud.js        HUD, minimap, store and perk cards
js/game/net.js        co-op transports (online / same computer)
js/game/items.js      survival data: items, melee, loot tables, recipes, buildable pieces, skills, survivors + jobs
js/game/mapx.js       the survival map extension: T2, concourses C/D, cargo, GA, maintenance, runways, areas
js/game/survival.js   the survival world: clock, stats, zombie director, looting, crafting, building, survivors, save data
js/game/survsession.js survival controls, interactions, panels' actions, lighting, autosave
js/game/survhud.js    survival HUD: dot crosshair, stamina, boarding pass, suitcase, crafting, build bar, skills, map, dialogue
js/game/survmodels.js models for buildable pieces, held tools/melee weapons, bags, carts, seat rows
sw.js                 network-first service worker, cache "mfz-v3"
manifest.webmanifest  "Survive the Airport"
icons/                new icons
```

## Tested

Build 3b, automated runs:

- **Survival co-op** in two browser windows: 15 checks, 0 failures. They cover:
  - The guest switches to survival and both windows see both players.
  - Movement sync, and each player's own hunger.
  - A guest search emptying the container on the host.
  - F giving an axe to a teammate, and the guest's axe kill counted by the host.
  - A guest-built campfire that both windows see.
  - The host going down and the guest reviving them with E.
  - The guest bleeding out and waking next to the host.
  - Leave and rejoin keeping the guest's items and XP.
  - The host quitting, with the guest told and the save keeping the guest's character.
  - No console errors.
- **Cutscene:** New Game ends at the foot of the longer slide with the fire axe in hand. Frame grabs were checked
  for the wing with slats and flaps out on approach and spoilers up at touchdown, the swarm held up mid-cabin, the
  reach for the axe on the galley wall, and carrying it down the slide.
- **Taxi clearance:** the airframe is swept along the whole taxi path against every collider on both maps, and
  nothing is hit apart from the plane's own parked colliders. The parked airliner overlaps nothing on either map.
- **Regression:** survival solo, the survival simulations, Rounds solo, Rounds co-op and the long Rounds simulation
  all pass.

Build 3, automated runs in headless Chrome and Node:

- **Survival in the browser:** the menu, New Game, minimal HUD and dot crosshair. Also tested:
  - W moving away from the camera.
  - Holding E to search a locker (progress bar, loot added).
  - The suitcase with the hover label, and eating a hovered snack with E.
  - Boarding pass, crafting, skills and map panels.
  - Crafting bandages by clicking the recipe.
  - Build mode placing a campfire and a bed.
  - An axe kill, and night with the flashlight.
  - Talking to Rosa, accepting her job, the tracker, and Esc closing the dialogue without pausing.
  - Pushing a baggage cart.
  - Pause, quit, then Continue restoring the day, base and inventory.
  - Death with a loot bag, then waking at the bed.
  - Rounds starting afterwards with its own HUD.
  - No console errors.
- **Cutscene into survival:** New Game plays the cutscene on the survival map and hands off at the foot of the
  slide, with zombies close by and an immediate save. On the second viewing Esc skips into a fresh game. Rounds
  starts with no cutscene.
- **Simulation:**
  - 3 in-game days with a melee bot: no exceptions, about 0.13 ms per tick, nightly hordes, up to 68 zombies at once.
  - Save/load round trip.
  - Every survivor's job chain end to end, including the escort, the breaker and the tagged items. All six join the
    base and are fed from a chest at dawn.
- **Performance:** at the busiest spot the camera draws about 390k of the map's 1.14M scenery vertices, in under 200
  draw calls.
- All Rounds suites pass again: controls, solo, co-op in two windows, and the long round simulation.

Build 1–2 automated runs in headless Chrome:

- **Controls:** W moved the player exactly away from the camera (alignment 1.000) at 6 camera headings with the
  character facing in different directions. S, A and D moved back, right and left relative to the camera. The
  player stopped with no slide. The character faced the mouse point to within 0.003 rad.
- **Solo play:** rounds started and mouse-aimed shots killed zombies (including headshots) and paid points. Buying
  a door, a wall gun and items in the store, switching weapons, reloading, picking a perk card, pausing with Esc,
  the game-over screen with best round saved, and Restart all worked.
- **Co-op in two windows:** join, movement sync, guest kills credited by the host, guest buying a door and a
  wall gun, revive with E, shared game over, host Restart and host quit all worked.
- **Simulation:** every door connects its two zones, nothing is reachable before it is bought, and all spawn
  points are reachable. A bot played 18 rounds with no errors and no stuck zombies.
- **Console:** no errors or warnings from the game.

Online rooms use Meadowfield's Supabase project and could not be reached from the test machine. That path uses the
unchanged Meadowfield Channel client; the same-computer mode exercises the same protocol.
