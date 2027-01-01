# Beep Town

A browser prototype in which children use blocks to program a self-driving car. It uses the circuit and models from the Driving demo, with [Blockly](https://www.npmjs.com/package/blockly) for the blocks and [Three.js](https://www.npmjs.com/package/three) for the 3D view.

## Start it

```bash
cd "Self-driving lab"
npm install
npm run dev
```

Then open http://localhost:5173.

## Test it on a Chromebook

1. On this computer, build the page and serve it to your network:

   ```bash
   npm run build
   npm run preview -- --host
   ```

2. On a Chromebook on the same network, open the "Network" address shown, for example `http://192.168.1.20:4173`. Some school networks block connections between devices. If so, copy the `dist` folder to any web host.
3. Choose **About** in the Settings menu, then **Speed test**, and leave the page in front for 20 seconds. The target is 30 frames a second or more on the oldest device you need to support.
4. Copy the details from the report. Nothing is sent anywhere.
5. Repeat with **Better** graphics, in the Settings menu, if the first result is comfortable.

## Put it on GitHub Pages

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) can host Beep Town and the projects page for nothing, at an address that works anywhere. This folder is the whole repository.

1. Make a repository on GitHub, and push this folder to its `main` branch.
2. In the repository, open **Settings**, then **Pages**. Under **Build and deployment**, choose **GitHub Actions** as the [source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. In the **Actions** tab, run **Publish on GitHub Pages**. After that, it runs each time something is pushed to `main`.

Beep Town is then at `https://<account>.github.io/<repository>/`, and the projects are at `projects.html` below that.

- **Shared worlds run in a browser,** as GitHub Pages only sends files. The page that makes a world runs it, for others on the same network. See [Without a server](#without-a-server).
- **The site is public.** Children's programs and ticks stay in their own browser, and Beep Town sends nothing, except in shared worlds. GitHub [logs the IP address of each visitor](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).
- **Privacy note:** `privacy.html`, linked from the About box and the projects page. It is in English only. Change it, and its date, whenever what the page keeps or sends changes.
- **Limits:** [a site can be up to 1 GB, with about 100 GB of downloads a month](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). This one is about 23 MB in all, and a visitor only downloads the parts they use.
- `npm run build:pages` makes the same files in `dist-pages`, to look at first. `dist` is not touched.
- `licences.txt` in each build has the licences of Blockly, Three.js, PeerJS, what PeerJS uses and the Nunito font, which must go with them. The About box links to it. Blockly's licence is also in `public/blockly-media`, with its pictures and sounds.

## What is in it

- **Sensors:** distance to the vehicle ahead, distance to a closed level crossing, direction to the lane centre, speed, top speed, distance to the next junction, whether the way is clear, whether the roundabout is next, junctions passed, and what the road signs say. The coloured beam and white dots follow the way the car plans to go.
- **Actions:** drive at a speed, brake, steer, follow the lane, choose a turn, choose a roundabout exit, and say. Cars indicate by themselves unless an Advanced program chooses otherwise.
- **Maps:** eleven, from the small town to large ones made for sharing. See below.
- **Make a map:** choose the land, size, roads and traffic, and share the result as a 10 letter code. See below.
- **Trains, level crossings and boats:** trains and boats on most maps, which move by themselves. A car has to wait at the barriers. See below.
- **Road signs:** speed limits, give way signs and warnings on every map, which a car can read. See below.
- **Empty roads:** untick **Traffic** in the World menu to check a program with no other vehicles about. A shared world can be made without traffic too. See [Without traffic](#without-traffic).
- **Traffic lights:** on five of the larger maps. The traffic obeys them, and cars can sense them. See below.
- **Places:** six named places on every map but the World circuit that a car can be sent to, and one special place on each larger map. See below.
- **Addresses:** every road has a name and every part of it a number, so a car can be sent anywhere. See below.
- **Decisions:** if and else, comparisons, and / or / not, and basic sums.
- **Garage:** 20 vehicles, each with its own top speed, acceleration, brakes and cornering. Press the vehicle's picture beside the controls. The choice is remembered on that device.
- **Body colours:** 15 of the vehicles can be painted in the garage. Each remembers its colour on that device, and others see it in a shared world. The taxi and the emergency vehicles keep their own colours, so that everyone knows what they are.
- **Tools:** buttons with pictures for Drive or Pause (▶ or ⏸), One decision (⏭), Restart (↻) and Different traffic (crossing arrows), whose names show when you point at them. In a shared world, Pause is Stop (⏹). Tick boxes for **Show sensors** and **Look both ways at junctions** are beside them. Also glowing blocks, and a log that explains each choice.
- **Code:** make several sets of code, each with a name, and download or upload them as files. See [Your code](#your-code).
- **Menus:** Code, Blocks, Examples, World and Settings along the top. Projects is at the right, then languages under the globe. **About**, at the bottom of Settings, says who made the app, which version it is, and credits Kenney and Blockly. The number comes from `version` in `package.json`. A **Beta** badge shows beside the title while that number contains `-beta`, such as `1.0.0-beta.1`. The speed test is there too, and a link to the privacy note.
- **Views:** click the button at the top left of the picture, and choose a view from those that pop out: behind the car, the driver's seat, from above or the whole map. The button then shows the picture of the view in use.
- **Sizes:** drag the line between the blocks and the world to give either more room, or move to it with Tab and use the arrow keys. Double-click it to put it back. On a narrow page the line runs across, between the world above and the blocks below. The device remembers both places.
- **Full screen:** the button at the top right of the picture fills the screen with the world and its controls. Press it again, or Escape, to come back. The menus and blocks are out of sight until then. Where a browser cannot use the full screen, as on some phones, it fills the browser's window instead.
- **Live values:** with Advanced blocks, click the **Live values** tab at the left of the picture to slide out a panel of what the car senses and remembers, with the frames a second at the bottom. Click it again to put it away.
- **Challenge and readings:** click this bar under the controls to open the readings, the challenge and "Why did it do that?". Click it again to put them away. It starts closed, and the device remembers if it is open.
- **Local map:** click the tab at the right of the picture to slide out a map of the roads around the car. The car stays in the middle, pointing up, and the map turns round it. The small compass shows which way is north. Zoom with **+** and **−**, or by scrolling over it. It shows road names, places, parcels still to deliver and the other vehicles. Someone who is only watching sees the car they follow. The device remembers which tabs are out, and the zoom.
- **Simple blocks:** choose **Simple** in the Blocks menu for rules such as "whenever a vehicle ahead is close, brake". New users start here. See below.
- **Advanced blocks:** choose **Advanced** in the Blocks menu for pedals, details of approaching vehicles, and memory. See below.
- **Challenges:** seventeen in the town, and eleven to thirteen on each larger map but the World circuit, which has one, listed below, each with goals, a hint and a tick when solved. Four are against the clock and two have emergencies.

Changes to the blocks take effect at once. Code is saved in the browser on that device only.

### Your code

- **A new visit starts with no code.** Loading the page again in the same tab keeps what was open, as changing the language or graphics does that.
- **Name:** type it in the **Code name** box at the top. It starts as Untitled. A name that is taken gets a number, such as "Untitled 2".
- **Saving** is by itself, from the first change. An example that is only looked at is not saved. Opening an example, or anything else, never replaces other code.
- **Saved code**, in the Code menu, lists every set with when it was last opened. Click a name to open it, or use the icons beside it to download or delete it. The one that is open cannot be deleted.
- **Download** makes a `.beeptown.json` file with the name, blocks, level and units. **Upload** opens one as new code, and changes its speeds to the units in use. A file with blocks that this version does not have is refused.
- A program saved before there could be several becomes the first set, and opens once by itself.

`src/codes.js` has the storage and files, and `src/mycode.js` the page. Each set has its own `lab-code-` key in the browser's storage.

## How it is made

| File | Purpose |
|---|---|
| `src/arrows.js` | The arrow keys and touch areas for driving by hand |
| `src/menus.js` | The drop-down menus at the top |
| `src/sim/maps.js` | Every map, drawn in text |
| `src/sim/mapcode.js` | Reads and writes map codes |
| `src/sim/generate.js` | Makes a map's plan from a code |
| `src/making.js` | The Make a map page |
| `src/sim/road.js` | Builds a map's ground: tiles, hills, trees, buildings and walls |
| `src/sim/mounds.js` | Shapes the hill that each tunnel goes through |
| `src/sim/network.js` | Builds a map's lanes: turns, crossroads, roundabouts and who gives way |
| `src/sim/addresses.js` | Works out road names, numbers and addresses, and what is at any point |
| `src/markings.js` | Paints arrows on one way roads and the waiting lines of single track roads |
| `src/sim/decks.js` | Works out the bridges: height, ramps, railings and pillars |
| `src/sim/railways.js` | The track, the train timetable and the level crossings |
| `src/sim/boats.js` | Where the boats are at any time |
| `src/sim/nature.js` | Small plants and rocks, and the size each is drawn |
| `src/moving.js` | Draws the trains, barriers and boats |
| `src/names.js` | Draws the name plates, building numbers, and names on the whole map |
| `src/sim/signs.js` | Decides where road signs stand and what the speed limits are |
| `src/signs.js` | Paints the road signs |
| `src/sim/lights.js` | When the traffic lights change, and where they stand |
| `src/lights.js` | Draws the traffic lights |
| `src/sim/sim.js` | Movement, sensors, traffic, contact and laps |
| `src/sim/interpreter.js` | Runs programs, with a limit on their length |
| `src/sim/events.js` | Notices when things change, and runs timers |
| `src/sim/vehicles.js` | Every vehicle's size and driving profile |
| `src/sim/gearbox.js` | Every vehicle's gears and engine revs |
| `src/sim/outline.js` | Vehicle footprints |
| `src/sim/units.js` | Miles and kilometres per hour, and converting the speeds in a program |
| `src/sim/words.js` | Looks phrases up in a language and fills their gaps |
| `src/lang/` | The translations, one file for each language |
| `src/i18n.js`, `src/start.js` | The list of languages, and starting the page in the chosen one |
| `src/splash.js` | Opening and closing the loading screen, which covers the page on the first visit and the picture of the world when another one loads, or saying what went wrong. Its picture and style are at the top of `index.html`, so that it is seen before anything else arrives |
| `src/sim/sides.js` | The two sides of the road: how far a car can keep to each, and swapping left and right |
| `src/sim/town.js` | The buildings, and the kinds of place a car can be sent to |
| `src/shared.js` | The browser's side of a shared world |
| `src/invite.js` | The link to a shared world, and copying it |
| `src/towns.js` | Runs shared worlds, called towns in the code, and checks what browsers send |
| `src/direct.js`, `src/peers.js` | Connect browsers to a world that one of them runs |
| `src/hub.js`, `src/host-worker.js` | Run a world in the browser that made it, apart from the page |
| `src/wire.js` | What both ends of a shared world agree on |
| `server/towns.js` | Answers web requests for shared worlds |
| `server/files.js` | Sends the files of the built page, compressed, and says how long browsers may keep them |
| `server/share.js` | Serves the page and its towns to a network |
| `src/challenges.js` | The challenges and their goals |
| `src/starts.js`, `src/starts-worker.js` | Where the traffic can start, and trying a program from every start |
| `projects.html`, `src/projects.js`, `src/projects.css` | The projects page |
| `src/path.js` | The learning path: the order of the projects, and the map and challenges of each |
| `src/markup.js` | Turns the text of a project into a page |
| `projects/` | The text, pictures and programs of each project |
| `projects/pictures.js` | Takes a project's pictures from Beep Town |
| `src/blocks.js`, `src/compile.js` | The blocks, and turning them into program data |
| `src/view.js` | The 3D drawing |
| `src/download.js` | Downloads models, and knows how much of them has arrived |
| `src/layout.js` | The line between the blocks and the world, and full screen |
| `src/flying.js` | The camera that a watching host can fly |
| `src/localmap.js` | The local map, drawn flat from the same map data |
| `src/mirror.js` | The rear view mirror in the driver's view |
| `src/look.js` | How the blocks look: shape, lettering, colours, pictures, and the menu of picture buttons |
| `src/paint.js` | The body colours, and which vehicles can have them |
| `src/studio.js` | Takes the small pictures of painted vehicles |
| `src/lamps.js` | Finds the headlamps and rear lamps in each vehicle's model, and chooses their colours |
| `src/engines.js` | What each vehicle sounds like, and which can be heard |
| `src/railsounds.js` | Which trains and level crossings can be heard, and what each sounds like |
| `src/volume.js` | The speaker button and its volume slider |
| `src/sound.js` | Plays the sounds from where the vehicles, trains and crossings are |
| `tools/engine-loops.js` | Cuts loops from recordings of real engines, sirens, trains and level crossings |
| `src/main.js` | The page |

Nothing in `src/sim` depends on the browser, so the shared world server runs the same code. The world moves in fixed steps of 1/60 second and cars decide 20 times a second, so results do not depend on screen speed.

Run the tests with `npm test`.

## Maps

Choose one in the World menu, or when making a shared world. The choice is remembered on that device.

| Map | Size in squares | Cars in a shared world | Traffic | What it is good for |
|---|---|---|---|---|
| Town | 9 by 7 | 12 | 8 | Learning, and the timed challenges. A railway passes behind the houses |
| Countryside | 21 by 15 | 20 | 12 | Longer journeys, gentle slopes, a farm, a river with bridges, a single track road and a railway |
| High hills | 21 by 17 | 20 | 10 | Gears, climbing and braking downhill, tunnels, a single track road, a lookout and a timber railway |
| Big city | 23 by 19 | 20 | 16 | Giving way: crossroads, two roundabouts, one way roads, a flyover and a town hall. A railway runs round two sides |
| Island coast | 23 by 17 | 20 | 12 | Beaches, a long bridge across the bay and a lighthouse, with ships out at sea |
| Desert | 24 by 24 | 20 | 10 | Fast cars, long straights, a flyover, two crossroads, a giant oval roundabout with five exits, a service station and a goods railway |
| Harbour | 25 by 17 | 20 | 11 | Docks, warehouses, a goods railway that loops through the port, a one way road, and ships |
| Factory town | 25 by 17 | 20 | 12 | Factories, chimneys and paved yards, a canal with bridges, traffic lights, a roundabout with three exits, a goods railway and a toy factory |
| Railway town | 26 by 19 | 20 | 11 | Level crossings: a main line, a steam railway in a loop, a large roundabout, a one way road and a station |
| Lakeside park | 23 by 19 | 20 | 10 | Quiet roads through an autumn forest, a roundabout with three exits, a campsite and boats on a lake |
| World circuit | 45 by 32 | 12 | None | A race track for lap times, with a pit lane. It passes through farmland, snow, desert, beach, forest and a town |

- Every map but the World circuit has the red, blue and yellow houses, school, shop and hospital, so the same program works on all of them.
- **Tunnels:** every tunnel goes through a hill, in the Town and in High hills. The hill is made to fit the space between the roads, railways and buildings around it, and the road below keeps its own height. Cars cannot drive over it.
- **Hills:** climbing slows a car, and heavy vehicles most. Brakes work less well downhill. "Steepness of the hill", in the Advanced Sense menu, is 0 on the flat, about 25 on the steepest climb and less than 0 going down. Slopes pull about twice as hard as real ones, so that they matter. The traffic is not affected.
- **Crossroads:** one road has priority and goes straight through. It is the main road round the outside, then usually the one running east to west. Except where there are traffic lights, the other road has white lines and give way signs, and "I must give way" and "the way is clear" tell a program what to do.
- **Wide bends:** every map but the Town has some corners that are two squares wide instead of one, so cars can take them faster and more smoothly.
- **Roundabouts:** most have four exits. Factory town and Lakeside park have one with three, and the Desert has one with five. The roundabouts in Railway town and the Desert are larger, with straight sides.
- **Keeping junctions clear:** if the road beyond a junction is full and someone is waiting to cross, "the way is clear" is false and the traffic waits at the line. Otherwise busy streets, above all in the Big city, would lock up. In the same way, nobody joins a roundabout while the road they want to leave by is full, if that would block someone going another way.
- **The sea and rivers** stop a car, like a wall.

### World circuit

A race track on an island, about 2.5 km round at the size of the squares. Everyone drives the same way, anticlockwise, and there is no built-in traffic. The only challenge is [Lap times](#lap-times).

- **Round the lap:** Grand Prix Straight, a bridge over the sea by a palm beach (Palm Bay Drive), desert (Red Rock Run), snowy mountains with a tunnel (Snow Pass), a lake (Alpine Descent), an autumn forest (Golden Wood Road) and farmland (Windmill Bends).
- **Pit lane:** cars start in a pit box, and join the straight at the end of the lane. "Head for the pits" chooses the way back in. From the pits, it means a whole lap first. The limit there is 30 mph, and 120 on the rest of the track. Going over it does not spoil a lap.
- **Timing:** a lap runs from the chequered line to the line again. The first is timed from where the car crosses the line after leaving the pits. The pit lane crosses the line too, so stopping there ends a lap. A car has to go round nearly all of the track for it to count.
- **Shared worlds:** up to 12 cars, each with its own pit box.

### Make a map from a code

Choose **Make a map** in the World menu. Pick the land (countryside, town, city, forest, desert or industrial), the size (small to extra large), how many roads there are, how busy they are, and any railway, water, hills, roundabouts, one way roads or single track roads. **Another like this** makes a different map from the same choices.

- **The code is the whole map.** It has 10 letters and numbers, such as `22M00-001AK`, and holds the choices and one number that settles the rest. Any device with this version of the page makes the same map from it. Nothing is stored or sent. The device only remembers which map was last in use, as it does for the others.
- **To share a map,** give someone the code, or press **Copy link**. The link is this page's address with `?map=` and the code, so it works only for people who can open that address.
- A wrong letter, or two swapped, is noticed. The letters I, L, O and U are never used, and capitals and dashes do not matter.
- **Industrial land** has factories beside most roads, with chimneys, tanks and stacked cargo in paved yards behind them.
- **Extra large maps** are up to 35 by 27 squares, with more roads and traffic. Columns after Z are AA, AB and so on. A shared world on one still has room for 20 cars.
- **Railway:** a loop, a main line that leaves the map, or both, with level crossings. Most of these maps also have a station.
- **Water:** a river with bridges, a lake, or the sea all round, each with boats. Big ships are only on the sea, where most maps also have a lighthouse.
- **Hills:** gentle or steep. Roads stay level at junctions, roundabouts and level crossings.
- **Roundabouts:** **Some** gives at least one, away from the main road, with three or four exits. Larger maps may have more. **Large** makes one of them bigger, from 5 by 5 to 7 by 7 squares, on every size of map but small.
- **Wide bends:** most maps have some, at corners with enough space.
- **Older codes** still make exactly the map they always did, with ordinary corners and roundabouts. **Another like this** makes a new kind of code. A copy of the page from before wide bends were added cannot open the new codes, and says so.
- **One way roads:** one, or up to two on a large map and three on an extra large one. Every road can still be reached from every other.
- **Single track roads:** one short piece, with space to queue at each end. Traffic heading south or east has priority, so at busy times the other end can wait for half a minute or more.
- Some choices do not go together, so the page turns them off. A railway never crosses water, so a small map has no room for a loop as well as a river or lake, and a map in the sea cannot have a main line. Small maps also have room for only one or two kinds of special road. `goTogether` in `src/sim/generate.js` has all the rules.
- Every map has the six usual places, named roads, signs and zebra crossings. Crossroads away from the main road have traffic lights.
- **Challenges:** every map has at least seven, and more to suit its roads and places. See [Challenges](#challenges).
- **Shared worlds** can use these maps too. See [Shared worlds](#shared-worlds).
- They have no tunnels, flyovers or parking.

**Changing the generator:** a code must always make the same map. So if a change to `src/sim/generate.js`, or to how `src/sim/road.js` chooses buildings and trees, would alter one, keep the old way for old codes and add a new version. `test/generate.test.js` fails if a known code makes a different map.

### Bridges, single track roads and one way roads

| Kind of road | Where | What it means for a program |
|---|---|---|
| Bridge over a road | Castle Street over Queen Street in the Big city, and Mirage Road over Lizard Road in the Desert | Vehicles above and below do not notice each other. The ramps count as hills, so "steepness of the hill" is not 0 |
| Bridge over water | Island coast, over the bay. Countryside, three over the river, and Factory town, three over the canal | The Island coast bridge has ramps and railings. The river bridges are flat |
| Single track road | Willow Lane in the Countryside and Bluebell Lane in High hills | There is room for one vehicle at a time. Traffic heading south or east has priority. The other end has a give way sign, and "I must give way" and "the way is clear" work there as at a junction |
| One way road | King Street (north) and Garden Street (south) in the Big city, Warehouse Road (west, between Cargo Lane and Sailor Road) in the Harbour, Buffer Road (south) in Railway town, and the whole of the World circuit, with its Pit Lane | "At the next junction I can turn left", and the same for straight on and right, is false where that road is one way against the car. The wrong end has no entry signs |

- The Town has none of these, so it stays the simplest map.
- A single track road is not counted as a junction, so it does not use up a turn or change "junctions passed".
- There is no room to pull over on bridges, one way roads or single track roads.
- `src/sim/decks.js` works out the bridges, and `src/markings.js` paints the arrows and the waiting lines.

### Railways and level crossings

| Map | Railway | Level crossings |
|---|---|---|
| Town | Behind the houses, off both edges of the map | None |
| Big city | Along the north and east, off the map | None |
| Countryside | North to south, off both edges | 4 |
| High hills | North to south, off both edges | 3 |
| Desert | From the west to the north, off both edges | 3 |
| Harbour | A loop round the port | 4, none on the main road |
| Factory town | From the north to the east, off both edges | 4 |
| Railway town | A main line off both edges, and a loop | 7 |

- The lights follow the UK order: [a steady amber light, then flashing red lights, then the barriers](https://www.gov.uk/guidance/the-highway-code/road-works-level-crossings-and-tramways-288-to-307). The barriers are down for 2 seconds before a train arrives. With **Reduce motion** set on the device, the red lights stay lit instead of flashing.
- **A program needs a rule or a block for level crossings, or it drives past the lights.** The rule "whenever a level crossing is closed" is at every level. It applies when the barriers are down, or when the lights flash and there is still room to stop. It starts in time for the vehicle's speed, and stops it about 0.65 vehicle lengths from the barrier: see [Simple blocks](#simple-blocks). It lasts until the lights go out. With **Starter** and **Advanced**, "vehicle lengths to closed level crossing" in the Sense menu is the same distance as a number. It is 8 when the crossing is open or none is near. On maps with crossings, **Level crossing ahead** under the picture shows it too.
- **Vehicles and crossings are sensed apart.** A closed crossing does not start "whenever a vehicle ahead is close", and it does not change "vehicle lengths to vehicle ahead", "closing speed on vehicle ahead" or the coloured beam. A program that only keeps a safe gap drives past the lights. All the examples stop at a closed crossing. So do the finished programs of the learner projects whose maps have crossings, **Rules of the road** and **Station taxi**, and the safe rules in **Your own service**. The Simple ones, "First drive" and "React to other vehicles" use the rule. The others brake at 4 vehicle lengths, so they stop further back than the rule does, except "Drive with the pedals", which works the distance out from its speed.
- To keep the track clear, a car also has to wait if there is not enough road beyond the crossing. The traffic does the same. "Vehicle lengths to vehicle ahead" and "a vehicle ahead is close" both show this, as a vehicle beyond the crossing is in the way and the crossing is not closed.
- Driving past the lights once the barriers are down counts as passing a red light. A train never stops. It pushes a car aside, which counts as a bump.
- Emergency vehicles have to wait too.
- There is a warning sign before each one, so "the signs warn of a level crossing" works.
- Where a train is depends only on the time, like the traffic lights, so everyone in a shared world sees the same.
- `src/sim/railways.js` has the track, the timetable and the crossings, and `src/moving.js` draws them.

### Boats

The Island coast and Harbour have ships out at sea, and smaller boats closer in. The Countryside river, the canal in Factory town and the lake in the park have only small boats. The tests check that every boat keeps to the water and that big ships stay at least 2 squares from land. Boats are for looking at: no car can reach them. See `src/sim/boats.js`.

### Road signs

Every map has signs on the driver's side of the road, in the style of [UK signs](https://www.gov.uk/guidance/the-highway-code/traffic-signs).

| Sign | What it tells a car |
|---|---|
| Red circle with a number | The speed limit, from that sign until the next one |
| Triangle pointing down | Give way at the end of this road |
| Triangle pointing up | A warning: bend, junction, roundabout, traffic lights, zebra crossing, school, steep hill, tunnel, bridge, level crossing or single track road |
| Blue circle with an arrow | One way road |
| Red circle with a white bar | No entry. It stands at the wrong end of a one way road. Cars do not sense it, as the road is not offered as a turn |

- Limits are 30 mph in the town, city, harbour, factory town and park, 40 in the countryside, hills, coast and railway town, 60 in the desert and 120 on the World circuit, with 30 in its pit lane. They drop to 20 by schools and zebra crossings, and are at most 30 on short roads. In km/h the signs show 30, 50, 60 and 100.
- **Signs do not control a car.** The program has to read them and choose what to do. The built-in traffic drives at about 20 mph, so it keeps within every limit. An emergency vehicle on a call may go faster.
- **Simple:** "drive at the speed limit", and rules for "the signs warn of a bend" and "the signs warn of a crossing or school". **Starter** adds the speed limit as a number and "the signs warn of" anything. **Advanced** adds the limit on the next sign, what the next sign is, and how far away it is. All are in the Signs menu.
- A car reads signs up to 12 vehicle lengths ahead on the way it plans to go. "The signs warn of" is true from 4 vehicle lengths before the sign until the car has passed what it warns of.
- The example "Obey the road signs" solves the challenge "Read the signs" on every map. Going over a limit by more than 1 mph counts as a mistake there. A car has 1.5 seconds to slow down after passing a sign.
- Signs are placed by `src/sim/signs.js`, so a new map gets them without any extra work. Cars cannot hit them.

### Traffic lights

| Map | Where |
|---|---|
| Big city | All five crossroads |
| Desert | The crossroads that is not on the main road |
| Factory town | The crossroads |
| Countryside, Island coast | One T-junction each |

The other maps have none, and there are none on any main road, so programs that only drive laps are not affected.

- The lights follow the UK order: red, red and amber, green, amber. [Only green means go](https://www.gov.uk/guidance/the-highway-code/light-signals-controlling-traffic). They change faster than most real ones: green lasts 7 seconds and the whole cycle 21.
- **Programs that already give way stop at red lights without any changes**, because "the way is clear" is false until the light is green. When turning across the traffic on green, a car still gives way to oncoming vehicles.
- **Simple:** "whenever the traffic light says stop". **Starter** adds "the traffic light is" red, red and amber, amber or green. **Advanced** adds "seconds until the light changes". All are in the Signs menu.
- Lights are sensed within 8 vehicle lengths of the line.
- Passing a red light counts as a mistake in every challenge. What matters is the light as the front of the car crosses the line. The traffic always obeys, except an emergency vehicle on a call, which goes through once the way is clear. So may a child's emergency vehicle with its lights flashing.
- The example "Stop at traffic lights" solves the challenge "Green for go".
- To add lights to a T-junction on a new map, use the letter `x`. Crossroads away from the main road have them automatically. The timing is at the top of `src/sim/lights.js`.

### Drive on the left or the right

Cars drive on the left to begin with. Choose **Right**, under Drive on the, in the Settings menu to swap. The choice is remembered on that device. A shared world uses the side its maker chose, for everyone in it.

- The world becomes a mirror image, so the stop lines, giving way, the direction round the roundabout and the driver's seat all change sides together. The map is mirrored too: a house that was in the west is now in the east.
- Left and right in the blocks always mean what the driver sees. A program that chooses left or right, or looks out for vehicles from one side, needs changing by the child. That is a good exercise in itself.
- Examples open ready for the chosen side, and challenges are reworded: "Three right turns" becomes "Three left turns", because it is about crossing the traffic.
- Both sides are equally hard, with the same target times. `test/sides.test.js` checks that mirrored programs drive exactly the same way on every map.

The rest of this page describes driving on the left. For the right, swap left and right, and count exits anticlockwise.

### Miles or kilometres per hour

Speeds are in mph to begin with. Choose **km/h** in the Settings menu to swap. The choice is remembered on that device. In a shared world, everyone can use their own.

- The blocks, the speedometer, the readings, the speed limits and "Why did it do that?" all change together.
- Speeds already in the blocks are converted to whole numbers where that is close enough, so 30 mph becomes 48 km/h. The car drives almost exactly as before, and changing back gives the same whole numbers.
- A number counts as a speed if it goes into "drive at", or is compared with or added to a speed. The page asks the child to check their numbers when it cannot be sure, such as when a speed is kept in a variable or used to work out a pedal.
- Changing units clears the undo history of the blocks.
- The simulation always works in mph, so challenges are equally hard in both. `test/units.test.js` drives every example both ways.

The speeds in the rest of this page are in mph.

### Languages

The page is in English to begin with. Open the **globe** menu at the top for Welsh, German, Spanish or French. The page reloads, the program stays as it was, and the choice is remembered on that device.

- Everything a child reads changes: the blocks, their help, the challenges, the messages and the car's explanations.
- In a shared world, everyone can use their own language. Choose it before joining, as the menu is off inside a world.
- Names that children give to variables, and words they write in "say" blocks, are never translated.
- Car names in a shared world, such as Quick Panda, are the same for everyone, so they stay in English. So do this page and the server's messages in the terminal.
- Blockly has no Welsh, so the words of its own blocks and menus are in `src/lang/cy.js`. Its less common ones, such as screen reader text, are still in English.

**Ask a fluent speaker to check a language before a class relies on it.** The translations were written by Claude and have not been checked by anyone else.

Each language is one file in `src/lang/`, with the English on the left and the translation on the right. To correct a phrase, change the right side only, and keep gaps such as `{name}` and `%1`. Where one English phrase needs two translations, add a key that ends with `|` and the block's type, such as `'ahead|car_other'`.

To add a language, copy one of those files, then add it to `src/i18n.js` and `src/lang/all.js`. `npm test` lists any phrase that is missing. A phrase with no translation is shown in English.

### Draw a map by hand

Maps are text drawings in `src/sim/maps.js`, with one letter for each square. The letters are explained at the top of that file. For example, this is a small loop with a road through the middle, a school and some houses:

```text
#########
#.h.#.h.#
#...#...#
#.S.#...#
#########
```

These marks make the special roads:

| Mark | What it draws |
|---|---|
| `@` | Corner of a wide bend. It needs a plain straight road, `#`, on each side of it, and open land inside it |
| `O` with `o` round it | Roundabout. The `o` squares make a ring 3 by 3, or a rectangle at least 4 squares each way with one `O` and any land inside. It needs at least 2 roads. In a larger one, they can meet it anywhere along its straight sides, at least 3 squares apart |
| `n` | Single track road |
| `>` `<` `^` `V` | One way road in that direction. It may turn corners, drawn with the mark for the new direction, and runs from one junction to the next, neither of them a roundabout. Places a car can be sent to cannot be beside it, because cars stop on both sides of the road |
| `=` | Bridge, at least 5 squares long. The first two and last two are ramps |
| `+` | Part of a bridge with a road passing beneath |
| `r` | River |
| `b` | Road across a river |

Railways, boats and small scenery are lists beside the drawing, because they can go beyond its edge:

| List | What it holds |
|---|---|
| `railways` | The corners of each line, and its trains. Add `loop: true` to join it up. Otherwise both ends must be 3 squares outside the drawing. It crosses a road by itself, but only a straight one with no other special mark, at least 2 squares from the middle of a junction |
| `boats` | A place to moor, or a loop to sail |
| `buildings` | Buildings that stand somewhere in particular, such as chimneys. Their sizes are in `src/sim/town.js` |
| `things` | Small scenery, such as tents and cargo containers |
| `zones` | Parts of the map with a landscape of their own, each with the squares it covers and what differs from the theme |

`circuit` makes a map a race track, where everyone goes the same way round. It gives the square with the timing line, how wide the line is, and the pit boxes where cars start.

A real map also needs the other places, unless it is a circuit, set back at least 2 squares from a junction. Add it to `MAPS` with a name, a theme, some traffic and, if wanted, hills. It then appears in both lists. `test/maps.test.js` checks it: that every road leads to every other, that nothing overlaps, that somebody gives way wherever paths cross, and that no road is too steep.

## Projects

`projects.html` is a separate page with the learning path: six projects, from the town up to a map that children make. It never loads Beep Town, so it opens quickly, and it can stay open in another tab or on another device. It follows the [3-2-1 structure of the Raspberry Pi Foundation's paths](https://www.raspberrypi.org/blog/free-coding-resources-children-young-people-digital-making-independence/): three Explore projects, two Design projects and one Invent project.

- All six are written in full: **First drive**, **Rules of the road**, **Special delivery**, **Station taxi**, **City driver** and **Your own service**. The last one has no map, challenges or starting blocks of its own, so Beep Town keeps the ones that are open in its tab.
- **Open Beep Town** opens Beep Town in its own tab, on the project's map, with its blocks and first challenge. If that tab already has blocks open, or the child has saved some from that project before, those open and Beep Town asks whether to keep them or start with the project's own. Either way, saved code is not lost. **Projects**, in Beep Town, goes back.
- Opening a project sets **Drive on the** to Left, because the projects are written for that.
- Ticks for tasks and questions are kept on the device. On the same device and address, the page also shows which of the project's challenges have been solved in Beep Town.
- **Print** prints every step of a project, without the answers to the quiz.
- The projects are in English only for now.

To write another project, make a folder in `projects/` with its `id` from `src/path.js`. The files follow the Code Club layout, so they can be used there too: `en/meta.yml`, `en/step_1.md` and so on, `en/quiz1/`, `en/images/`, and `en/resources/starter.json` with the blocks to start from. For pictures of blocks and Beep Town, list them in `en/resources/pictures.json`, start Beep Town, then run:

```bash
npm run pictures first-drive http://localhost:5173
```

`test/projects.test.js` checks that every picture and block named in a project exists, and drives the programs of each written project to check that every step does what its text says. The projects are tested with the saloon.

Challenges are ticked separately on each map. Those solved before this was added stay ticked on every map.

## Challenges

These are in the town. A clean lap, Read the signs, Good manners (not in the desert), Three right turns, Make way (not in the city), School run, Parcel round and Answer the call are on the larger maps too, except the World circuit.

| Challenge | Goal | Needs |
|---|---|---|
| A clean lap | Drive once round the main road | Keeping a safe gap |
| Read the signs | Drive a lap without going over the speed limit | Reading signs, slowing for schools and crossings |
| Into town | Turn off, use the roundabout and rejoin the main road | Choosing a turn, giving way |
| All four side roads | Drive along every side road | Choosing a useful exit |
| Good manners | Go through 10 junctions where you may have to give way | Reliable giving way |
| Three right turns | Turn right 3 times at T-junctions | Changing plan after the first junction |
| Every exit | Use the 1st, 2nd and 3rd exits | Planning by counting junctions |
| Make way | Let an emergency vehicle past, then finish the lap | Noticing flashing lights, pulling over, setting off again |
| School run | Collect a passenger from the red house and take them to the school | Heading for a place, stopping, deciding where to go next |
| Parcel round | Collect from the shop and deliver to three houses | Planning the order of several stops |
| Answer the call | Drive an emergency vehicle to two calls | Following a route, stopping in the right place, giving way in a hurry |

Each larger map has one of its own. Four share Green for go, and three share Mind the train:

| Challenge | Map | Goal |
|---|---|---|
| Green for go | Big city, Island coast, Desert, Factory town | Go through 3 sets of traffic lights without passing a red one |
| Harvest | Countryside | Collect from the farm, then deliver to the shop and school |
| Up to the lookout | High hills | Climb to the lookout, then go down to the hospital |
| City errands | Big city | Stop at the town hall, hospital and school |
| Round the bay | Island coast | Take supplies from the shop to the lighthouse |
| Desert crossing | Desert | Stop at the service station, then the hospital and school |
| Mind the train | Railway town, Harbour, Factory town | Go over 4 level crossings without passing the lights once the barriers are down |
| Load the ship | Harbour | Take goods from the shop to the docks |
| Toys for the shop | Factory town | Take toys from the toy factory to the shop |
| Catch the train | Railway town | Take a passenger from the blue house to the station |
| Camping trip | Lakeside park | Take food from the shop to the campsite |

### Lap times

This is the only challenge on the World circuit, and it is nowhere else. Leave the pits, drive a clean lap, then stop in the pits.

- The page shows the time of the lap in progress, the last lap and the best one. Each vehicle has its own best lap, kept on that device.
- A lap with a bump, a push in or time off the road does not count. Unlike other challenges, the next lap can still be clean, so there is no need to restart.
- The example "Rules for a lap" solves it gently, in the Simple blocks. Faster laps need speeds chosen for each bend.
- There is no traffic, so there is nothing to check from other starting places, and laps count although the world is empty.

### On maps from codes

Maps from codes have A clean lap, Read the signs, Three right turns, School run, Parcel round and the two deliveries below. These are added where the map has what they need:

| Challenge | Where | Goal |
|---|---|---|
| Green for go | Maps with traffic lights | Go through 3 sets of traffic lights without passing a red one |
| Mind the train | Maps with a main line | Go over 4 level crossings without passing the lights once the barriers are down |
| Catch the train | Maps with a station | Take a passenger from the blue house to the station |
| Lighthouse supplies | Maps with a lighthouse | Take supplies from the shop to the lighthouse |
| Round and out | Maps with a roundabout | Go through a roundabout twice |
| One way only | Maps with a one way road | Drive all the way along a one way road twice |
| Take turns | Maps with a single track road | Go through a single track road twice |

- The brief says where to find the roundabout or road. The deliveries' addresses come from the code, so they are the same for everyone with that map.
- Good manners, Make way, Answer the call and the timed challenges are left out, because they cannot be solved in time on every layout or have not been checked there.

Every map also has two deliveries, each with its own addresses. Boards on the map show where the parcels go, and disappear as they arrive:

| Challenge | Goal | Needs |
|---|---|---|
| First delivery | Collect from the shop and deliver to one address | Heading for an address, deciding where to go next |
| Delivery round | Collect from the shop and deliver to three addresses, in any order | Planning a round. On most of the maps, at least one address has no building |

Against the clock, in the town, with a 30 mph speed limit (not in shared worlds):

| Challenge | Goal | Time | Needs |
|---|---|---|---|
| Quickest round | Collect from the shop and deliver to three addresses | 52 s | Finding the best of 6 orders. The starter blocks are enough |
| Town tour | Use the 1st, 2nd and 3rd exits and make 4 right turns | 50 s | A good route. The starter blocks are enough |
| Mind the gap | Go through 10 junctions where you may have to give way | 68 s | Using gaps that "the way is clear" refuses |
| Ten right turns | Turn right 10 times at T-junctions | 95 s | Judging gaps from more than one side |

- The speed limit makes better decisions count, not faster driving. The clock uses simulated time, so a slow computer and Pause make no difference.
- After each Restart the traffic starts in the same place, so the same program and vehicle always take the same time. The target and the best clean time count only from the usual start. The best time is kept on that device.
- The target times came from test runs. In the starting position the page uses, a program that relies on "the way is clear" at 30 mph takes about 76 seconds for "Mind the gap" and 99 for "Ten right turns". One that judges gaps takes about 66 and 89.
- "Judge the gap yourself" is a good starting point for "Mind the gap", but is too slow until it is improved.
- For "Quickest round", the best order takes about 43 seconds in the saloon at 30 mph and 51 in the loader, the slowest vehicle. No other order takes less than 53, even in the fastest car, so any vehicle can be used.
- The other three targets were set with the saloon. Slow or long vehicles may not manage them.

A challenge is solved only with no bumps, no pushing in, no red lights passed and no time off the road since the last restart. The "Junctions and roundabout" example solves the second, third and fourth, so you may prefer children to try those first. Add or change challenges in `src/challenges.js`; `test/challenges.test.js` checks that each can be solved.

**Different traffic:** a program could solve a challenge by repeating a pattern that worked once, without looking at anything. So after a clean finish, Beep Town also drives the program with the traffic in three other starting places, out of sight, and ticks the challenge only if there are no mistakes there either.

- If one goes wrong, the page says what happened, and **Different traffic** then shows that start. Otherwise the button goes round the starts in turn. **Restart** keeps the start in use, so a child can repeat a problem while fixing it. Choosing a challenge or a map goes back to the usual start.
- The starts are fixed, not random, so everyone gets the same checks. They are in `src/starts.js`. Trains, traffic lights and emergency calls keep the same times from every start.
- It cannot catch everything. A challenge where traffic hardly matters, such as A clean lap, can still be solved with a pattern.
- In a shared world the traffic never starts again, so a clean finish there counts at once. If the check itself cannot run, the finish counts too.

### Without traffic

Untick **Traffic** in the World menu to take the built-in vehicles off the road, and tick it to bring them back. Either starts the world again. The choice is remembered on that device.

- Everything else stays: signs, traffic lights, trains and level crossings.
- **Challenges are not ticked and best times are not kept,** except on the World circuit, because most are about other vehicles. After a clean finish, the page says to do it again in a world with traffic.
- "Make way" is not offered, as it needs an emergency vehicle in the traffic. With **Emergencies** ticked, calls still come to a child who drives an emergency vehicle.
- Opening a project turns the traffic back on, because its challenges need it.
- For a shared world, untick **Traffic** when making it. The only vehicles are then the ones people drive, and this cannot be changed later. Anyone who wants the road to themselves can make a world of their own.

## Simple blocks

The car follows its lane by itself. Children say how it starts, then add rules:

```text
when the car starts
    drive at 25 mph
whenever a vehicle ahead is close
    brake
```

- A rule applies while its situation lasts. The car then goes back to how it started, so no rule is needed to set off again.
- Situations: a vehicle ahead is close (2 vehicle lengths), I must give way, a junction is near (3), the roundabout is next, I am near my destination (2), flashing lights are near (7), the signs warn of a bend, the signs warn of a crossing or school, the traffic light says stop, a level crossing is closed, and where I last stopped. Each distance has to grow a little before the rule ends, so that the car does not jerk.
- **Stopping at a line:** the rules for a traffic light and a closed level crossing start in time for the vehicle's speed. **brake** in them presses only as hard as it takes, so every vehicle stops about 0.65 vehicle lengths from the line. It brakes fully if a vehicle ahead is within 2.5 lengths. If a light turns amber too late to stop, the vehicle carries on. The figures are `STOP_SHORT` and `START_BRAKING` in `src/sim/interpreter.js`, and `test/stopping.test.js` checks every vehicle. **brake** anywhere else still brakes fully. That includes "I must give way", which starts 1 length from the line: step 5 of **Rules of the road** needs it to stop too late at speed.
- If two rules want different things, the higher one on the page wins. Only the blocks in charge glow, and "Why did it do that?" names the situation.
- Changes to "when the car starts" also apply at once.
- Tests solve seven challenges with these blocks alone: A clean lap, Into town, Good manners, Make way, School run, Parcel round and Lap times. Others, such as Every exit, may need counting or comparing, which starts at **Starter**.
- "whenever" blocks are in the **Rules** menu at every level, once each and nowhere else. Children choose the situation from the list on the block. A program without "again and again" always follows its lane by itself, whichever level is chosen.
- To add a situation, add a line to `SITUATIONS` in `src/sim/interpreter.js`.

## How the blocks look

`src/look.js` gives [Blockly](https://docs.blockly.com/guides/configure/appearance/css/) its own look here:

- **Menu:** a picture button for each kind of block. When there are more than eight, or the screen is small, each button is one line.
- **Groups:** Starter and Advanced have the same menus in the same order, and Advanced adds to them. Lines separate driving the car (Rules, Drive, Engine, Sense), the world around it (Junctions, Places, Signs, Vehicles, Emergencies) and thinking (Decide, Numbers, Memory, Functions).
- **Colours:** each menu has its own, shared by its blocks.
- **Pictures on blocks:** on every block that starts something or does something. Blocks that fit inside others have none, so that long sums and questions stay short. A test checks that no block is missed.
- **Shape:** rounder corners, and a hump on blocks that start something. If a program from before this has blocks that would now touch, they are moved apart as it opens.
- **Lettering:** [Nunito](https://www.npmjs.com/package/@fontsource/nunito), sent with the page and never from another site. Its licence is in `licences.txt`.
- **Shadows:** only with **Better** graphics, to leave more time for the 3D view on slower devices.

None of this is saved with a program.

## Driving by hand

The **the (up) arrow is pressed** block, in the Sense menu from Starter up, lets children drive by hand to explore a map. What each arrow does is up to their program:

```text
again and again
    if <the [up] arrow is pressed>
        drive at 25 mph
    else
        drive at 0 mph
```

- The example "Drive with the arrows" uses all four.
- **Touch:** the picture shows a touch area for each arrow in the program, and no others. Two can be held at once, so a car can steer and speed up together.
- **Keys:** the arrow keys do the same. While the blocks or a menu have the keyboard, the arrow keys move there instead, so click the picture to drive.
- **Challenges are off** while a program uses an arrow, and until the next Restart after the blocks are taken out. No lap time or best time is kept.
- **Shared worlds** have no arrows. The block is not in the menu there, and is always false in a program that already has it. The page says so on joining.
- The program makes 20 decisions a second. A shorter tap still counts for one decision.

## Events

At the Advanced level, the **Rules** menu also has events, for moments when something changes:

```text
when [the vehicle ahead] [slows down]
    for the next 2 seconds
        drive at 12 mph
```

| Block | What it does |
|---|---|
| when (vehicle) (does something) | Runs once when a vehicle starts or stops indicating, slows down, stops, moves off, appears, goes out of sight or turns on flashing lights |
| when (condition) becomes true | Runs once each time any condition changes to true |
| that vehicle | The distance, speed or state of the vehicle that caused the event |
| for the next (n) seconds | Does something for a while, then goes back to normal driving |
| after (n) seconds | Does something once, later. The blocks below it do not wait |

- Vehicles can be ahead, behind, oncoming, or, near a junction, from the left, from the right or across it. At a junction any vehicle on that side can cause the event.
- If a vehicle is already doing something when it comes into view, that counts, so a program does not miss it. A happening has to stop for half a second before it can count again.
- "Whenever" rules come before "for the next (n) seconds", so a safety rule still works.
- A speed or turn set directly in an event lasts until something else changes it. With an "again and again" block, that is almost at once, so use "for the next (n) seconds" or a variable there.
- The "React to other vehicles" example combines rules and events.
- Events are in `src/sim/events.js`. To add one, add it to `HAPPENINGS` and `look`.

## Advanced blocks

| Menu | Blocks |
|---|---|
| Rules | Events: see above |
| Drive | Pull over and stop, follow the lane keeping left or right, and indicate |
| Engine | Press accelerator and press brake, each from 0 to 100%. Gears and revs: see below |
| Vehicles | For the vehicle ahead, behind or coming towards you: distance, speed, and whether it is indicating, slowing down, stopped, flashing its lights, an emergency vehicle or a long vehicle. Also, the distance to the nearest flashing lights |
| Sense | Closing speed on the vehicle ahead, bend in the road ahead, steepness of the hill, whether there is room to pull over, seconds since the start |
| Emergencies | Whether you have been called, how far it is, which way to go, a block that chooses the way, and flashing lights on or off |
| Junctions | For the 1st, 2nd or 3rd vehicle from the left, ahead or right: seconds away, vehicle lengths away, speed, and the same facts as in the Vehicles menu. Also, which ways the next junction offers |
| Decide, Numbers | True and false, the smaller or larger of two numbers |
| Memory | Variables, which last from one decision to the next until Restart |
| Functions | Name some blocks, then use that name as a block of its own: see below |

- Approaching vehicles are seen up to 12 vehicle lengths away, once your car is within 8 vehicle lengths of the junction. At the roundabout, they come only from the right.
- "Seconds away" assumes the vehicle keeps its speed. It is 0 while the vehicle is crossing, and 10 if it has stopped or nobody is there.
- The 3D view shows the first vehicle from each side, and every variable.
- Switching back to Starter hides the extra blocks from the menus. Programs that use them still work.
- Five examples use them: "Judge the gap yourself", "Drive with the pedals", "Change gear yourself", "Watch other vehicles" and "Make your own functions".

### Functions

The **Functions** menu has three blocks to start with. Put blocks inside the first and give it a name, and the menu gains a block with that name:

```text
to [slow down]
    drive at 10 mph
    say "Careful"

whenever [a vehicle ahead is close]
    slow down
```

- A function can be used in any number of places. Changing it changes them all, and renaming it renames the blocks that use it. Deleting it deletes them too.
- A function can have inputs, so that each block that uses it can give it something different, and it can give back a value: see below.
- A function can use others, or itself, up to 50 deep. The limit on the length of a program counts every block each time it runs.
- "After" and "for the next (n) seconds" in a function are timed separately for each block that uses it.
- They are Blockly's own [function blocks](https://docs.blockly.com/guides/create-custom-blocks/procedures/overview/), and are saved in the same way.

To add an input, press the cog on the function, drag **input name** into **inputs**, and name it. The menu then has a block for the input, to use inside the function:

```text
to [drive gently] with: speed
    drive at (speed) mph

when the car starts
    drive gently with: speed (20)
```

- An input belongs to its function. Changing it there changes nothing outside, even a variable with the same name, and it starts again each time the function is used.
- Outside its function, or in another function, the same block is an ordinary variable. It is 0 unless the program has set it.
- "After" and "for the next (n) seconds" remember the inputs that they started with.
- A new input is 0 in the blocks that already use the function. Renaming or reordering inputs keeps what was put in them.
- When the units of a program change, a speed given to an input does not. The page asks the child to check their numbers.

The second block in the menu makes a function that gives back a value. Its own block then fits wherever a number, or true or false, goes:

```text
to [safe speed] with: gap
    return (gap) × (10)

again and again
    drive at (safe speed with: gap (vehicle lengths to vehicle ahead)) mph
```

- It can have blocks above **return**, which run first. They are for working things out, but can drive the car too. To give back different things at different times, use **if … return**, or set a variable or an input there and return that.
- If nothing is put next to **return**, it gives back 0. So does a block whose function is switched off.
- In "when … becomes true", the function only works out its value, many times a second. Blocks in it that drive the car, speak or wait do nothing there, but variables do change.
- The log shows what it gave back, such as "safe speed (20)".

The third block, **if … return**, goes inside a function. When its condition is true, the function stops there:

```text
to [safe speed] with: gap
    if (gap) < (2) return (0)
    return (gap) × (10)
```

- In a function that gives nothing back, it has no place for a value, and only stops the function.
- The program carries on after the block that used the function. Other functions in use are not stopped.
- Inside "after" or "for the next (n) seconds", it stops only the blocks in there, as the function itself has finished by then.
- Outside a function it is switched off, with a warning.

The example "Make your own functions" uses all three blocks. "I must stop" gives back true or false. "Drive carefully" uses it, and is itself used twice, with a slower speed when the roundabout is next. Changing either one changes the driving everywhere.

### Your own indicators

The **indicate** block, in the Drive menu, sets the car's indicators: left, right, off or automatic. It lasts until the program changes it, so remember to stop indicating after a turn.

- Without the block, a car shows the turn its program has chosen.
- A signal can be wrong or missing. That does not change where the car goes and is not counted as a mistake, but other programs that trust it may be misled. This is a good discussion: when should a car believe a signal?
- The built-in traffic always signals correctly. "The way is clear" and "I must give way" use the route a car is really taking, not its indicators.

### Manual gears

Cars change gear by themselves unless the program has a gear block. Any gear block turns on manual gears for that car, and taking them all away goes back to automatic.

The **Engine** menu has the blocks: select gear 1 to 6 or automatic gears, change up or down a gear, my gear, my engine revs and my highest revs.

- A low gear pulls harder but runs out of revs, so it limits the speed. A high gear at a low speed hardly pulls. A gear that is too low for the speed slows the car.
- Each change takes a tenth of a second, when the engine cannot pull.
- Changing up at around 80 to 90% of the highest revs beats automatic. Forgetting to change is much slower.
- A gear above the vehicle's highest gives its highest. The future racer has one gear.
- Vehicles rev very differently, so compare "my engine revs" with a part of "my highest revs". The example "Change gear yourself" does this.
- In the driver's seat, the rear view mirror shows the road behind, with left and right swapped as in a real one. In a narrow window it moves towards the driver so that it can still be seen.
- **Looking left and right:** in the driver's seat, press the arrow at the side of the picture to look that way, and press it again to look ahead. Holding the arrow, or the Q or E key, looks only until it is let go. The driver leans to the side window, so the frame of the car does not hide what is coming at a junction. It changes only the picture: the car's sensors already see all round, and the program drives as before. The arrow keys are for [driving by hand](#driving-by-hand).
- **Looking both ways by itself:** while the car waits to give way, the driver looks right, left and right again, then ahead, and repeats until the car moves off. When driving on the right it starts with the left. At a roundabout the driver looks only towards the traffic coming round. It does not happen at traffic lights, on single track roads, or while the car is paused, and pressing an arrow takes over. Turn it off with **Look both ways at junctions**, below the picture, which can only be changed in the driver's seat. It starts turned off on a device that is set to reduce motion.
- In the driver's seat, the band round the speedometer is the rev counter, with a red part at the top. The number in the middle is the gear: white on blue for automatic, blue on yellow for manual.

### Surrounding vehicles

- Vehicles ahead and behind are seen up to 8 vehicle lengths away along the lane. Oncoming ones are seen in a straight line, so not round a bend.
- Red lights show at the back of any vehicle that is slowing down, matching what a program senses.
- "Not indicating" is false when nobody is there. Use "there" to check for a vehicle.

### Emergencies

- Tick **Emergencies** in the Settings menu, or choose the "Make way" or "Answer the call" challenge. The ambulance or police car in the traffic then answers one call after another, with lights flashing. A warning sign floats beside the road where it is needed.
- It drives at up to 40 mph and slows to 20 at junctions. Where it can, it goes past a programmed car, so there is something to respond to.
- Traffic in front of it, on either side of the road, pulls over and stops until it has passed. Traffic at junctions waits for it. "The way is clear" is false while it approaches.
- Nobody pulls over at junctions, on bends, on the roundabout or in the tunnel. "There is room to pull over" tells a program where it can.
- "Pull over and stop" does the whole job: slow down, find room, give way at junctions, move left and stop. "Follow the lane, keeping left" moves over without stopping.
- A car counts as holding up an emergency vehicle if it is caught up and drives on past places with room to stop.
- A child can drive the emergency vehicle: with its lights on, traffic makes way for it too. "Follow the lane, keeping right" passes vehicles that have pulled over.
- **Answering calls:** with Emergencies ticked, calls come to a child who drives a police car, police tractor, ambulance or fire engine, not to the traffic. The "Answer the call" challenge lends an ambulance to a child who has chosen something else, and gives their own vehicle back afterwards.
- A call is answered by stopping within two and a half vehicle lengths of the warning sign for 3 seconds, with lights flashing. The next one follows 4 seconds later. A child's call has no time limit.
- "Choose the way to the emergency" picks the turns. "The way to the emergency is left" and so on let a program pick them itself. If it takes another turn, the way is worked out again.
- Keeping right to overtake is up to the child, and so is meeting oncoming traffic head on: neither vehicle can then move, and **Restart** is needed.
- In code, `sim.setEmergencies(true)` starts them. It also starts the world again.
- If something blocks the way for 45 seconds, the call is dropped.

### Flashing lights

- The police car, police tractor, ambulance and fire engine have them. A child driving one uses the "flashing lights" block. In the traffic, they flash while an emergency vehicle is answering a call.
- Each side flashes 1.25 times a second, below the [W3C limit of three flashes a second](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html). They stay lit without flashing if the device is set to reduce motion.

## Vehicles

- Sizes are measured from the models. The driving figures are chosen for variety and are not real specifications. Change them in `src/sim/vehicles.js`.
- "My top speed" lets one program suit every vehicle. The "Suit any vehicle" example drives at a quarter of it plus 10 mph, which the tests check on the main road with all 25.
- Asking for more than a vehicle's top speed is allowed; it goes as fast as it can.
- "Follow the lane" adjusts its steering to suit each vehicle. A child's own steering program may need changing for a longer or shorter one.
- "Vehicle lengths" always means the length of the saloon, whichever vehicle is chosen.
- Long vehicles swing wide, so others wait while one turns into a side road.
- The loader and the bin lorry nearly fill their lane. "Follow the lane" keeps them slightly further from the middle of the road, so "Lane centre" reads about 5 to the right (to the left when driving on the right). They then pass others at 25 mph without touching. Faster than that, heavy vehicles run wide on sharp bends.
- `npm test` drives every vehicle, in traffic, along the main road, side roads and roundabout.

## Sound

Every vehicle has its own engine sound. All but one are made from recordings of real engines. The page makes up the future racer's, as there is nothing like it to record: a throbbing hum, a shimmering chord and a turbine's whistle. Press the speaker at the top right of the picture, beside the full screen button, to turn it off or on. A volume slider drops down below it when the mouse is over it, or at the first tap on a touch screen. Both choices are remembered on that device.

- No two vehicles sound the same: each has its own recording or pitch, gears and range of revs. The sound follows the gear the car is really in, automatic or manual. It rises with speed, drops as it changes gear, and is louder when gaining speed.
- Sounds come from where each vehicle is, as heard from the current view: left or right, louder when close, and slightly higher in pitch when approaching. In the driver's seat, the windows muffle them. From above and in the whole map view, they are quieter.
- A siren sounds while an emergency vehicle's lights flash, and stops after it has been still for 4 seconds, as when parked at an emergency. Each has its own, from recordings of British sirens: the ambulance wails and then yelps, the police car yelps, the fire engine uses two notes, and the police tractor wails.
- Only the 8 nearest vehicles are played, with sirens always first.
- **Trains** have an engine sound at the front and wheels that are heard from whichever part of the train is closest. Steam, goods, timber, electric and bullet trains all sound different. The 2 nearest are played, up to 26 squares away.
- A train sounds its horn 3 seconds before a level crossing, or its whistle if it is a steam train. Where crossings are close together, it waits at least 15 seconds before the next.
- **Level crossings** sound an alarm from when the lights come on until they go out. The two notes were recorded at a crossing in Norfolk.
- **Crashes** make a sound where they happen, louder when faster: vehicles that hit each other, and cars that hit a tree, a building or a train. Each bump is heard once, even if the vehicles stay pressed together.
- It is silent while paused or while the page is hidden. Browsers allow sound only after the first click or key press.
- The page also makes a sound for each vehicle from its cylinders and exhaust note, and makes the tyres. It has sirens of its own too, which play only if a recording has not arrived. These are chosen to be believable. They are not measurements of real vehicles.
- Vehicles that share a recording are set apart by pitch. An idling engine sounds wrong when played much faster, so its pitch rises more gently than the revs. The page's own sound plays if a recording cannot be downloaded.

The recordings are all [CC0](https://creativecommons.org/publicdomain/zero/1.0/), from Freesound, which the About box credits. Its logo there is [from Freesound's own code](https://github.com/MTG/freesound/blob/master/freesound/static/bw-frontend/public/logos/logo-text.svg), belongs to Freesound and is not CC0:

| Vehicle | File in `public/sounds` | Made from |
|---|---|---|
| Sedan, sports hatchback | `car-interior.mp3` | [Car Engine interior](https://freesound.org/people/NachtmahrTV/sounds/556692/) by NachtmahrTV |
| Sports sedan, police car | `v8-idle.mp3` | [v8 engine rev](https://freesound.org/people/overmedium/sounds/651534/) by overmedium |
| Delivery truck, flatbed delivery truck | `diesel-truck.mp3` | [Diesel Truck Idling Front](https://freesound.org/people/ibirdfilm/sounds/128160/) by ibirdfilm |
| SUV, luxury SUV | `classic-v8.mp3` | [Classic Car Idle](https://freesound.org/people/jackthemurray/sounds/348430/) by jackthemurray |
| Taxi, van, ambulance | `diesel-car.mp3` | [Diesel engine idle and gas](https://freesound.org/people/Iridiuss/sounds/399773/) by Iridiuss |
| Truck, flatbed truck | `diesel-pickup.mp3` | [Diesel idle 1](https://freesound.org/people/C-V/sounds/565598/) by C-V |
| Fire engine | `bus.mp3` | [Bus Engine Idling](https://freesound.org/people/bikesnbassboi/sounds/540398/) by bikesnbassboi |
| Garbage truck | `garbage-truck.mp3` | [Noisy Garbage truck](https://freesound.org/people/mmplisskin/sounds/254228/) by mmplisskin |
| Tractors | `combine.mp3` | [engine big truck diesel combine](https://freesound.org/people/kyles/sounds/637514/) by kyles |
| Race car | `v12.mp3` | [Lambo idle and rev](https://freesound.org/people/cheesepuff/sounds/112075/) by cheesepuff |
| Ambulance siren | `siren-ambulance.mp3` | [Siren Ambulance British](https://freesound.org/people/SoundingSam/sounds/706294/) by SoundingSam |
| Fire engine siren | `siren-fire.mp3` | [Siren fire engine British](https://freesound.org/people/SoundingSam/sounds/706295/) by SoundingSam |
| Police car siren | `siren-police.mp3` | [Sirens](https://freesound.org/people/deleted_user_2104797/sounds/325280/), by a user who has since left |
| Police tractor siren | `siren-tractor.mp3` | [Siren police car British](https://freesound.org/people/SoundingSam/sounds/706296/) by SoundingSam |
| Steam trains | `steam.mp3` | [Steam train passing by](https://freesound.org/people/Stek59/sounds/578759/) by Stek59 |
| Goods trains | `diesel-train.mp3` | [Engine Train Idle](https://freesound.org/people/Wakerone/sounds/417553/) by Wakerone |
| Timber trains | `diesel-shunter.mp3` | [Diesel loco idling and departing](https://freesound.org/people/odilonmarcenaro/sounds/234678/) by odilonmarcenaro |
| City and double-deck trains | `electric-train.mp3` | [Accelerating S-Bahn](https://freesound.org/people/HolophonicAudioLab/sounds/174023/) by HolophonicAudioLab |
| Bullet trains | `fast-train.mp3` | [Train, electric, medium, fast, passing by](https://freesound.org/people/golovlev.sound/sounds/631588/) by golovlev.sound |
| Wheels of every train | `train-wheels.mp3` | [Train on Railway Loop](https://freesound.org/people/MeijstroAudio/sounds/402074/) by MeijstroAudio |
| Train horn | `train-horn.mp3` | [Locomotive Horn (whistle)](https://freesound.org/people/kangaroovindaloo/sounds/278176/) by kangaroovindaloo |
| Steam whistle | `steam-whistle.mp3` | [Steam Whistle](https://freesound.org/people/Bidone/sounds/71778/) by Bidone |
| Level crossings | `crossing-alarm.mp3` | [Train passing at level crossing](https://freesound.org/people/TheGeckoGeek/sounds/712799/) by TheGeckoGeek |
| Crashes | `crash.mp3` | [Car Crash](https://freesound.org/people/squareal/sounds/237375/) by squareal |

To add another, put the original in `audio-sources` (too large for git), describe the part to use in `tools/engine-loops.js`, and run `node tools/engine-loops.js`. It needs ffmpeg. Then add the file, with the seconds, revs and gain it prints, to `RECORDED` in `src/engines.js`, or to `RAIL` in `src/railsounds.js` for a train or crossing, or to `RECORDED_SIRENS` for a siren.

For a class sharing one room, headphones are a good idea, or sound on the host's screen only.

## Addresses

- Every road has a name and every roundabout too. A road goes round corners and straight on at junctions, and stops at another road, a roundabout or a square listed in the map's `ends`. No name is used on two maps.
- Numbers go by distance: each half square of road, about 6 metres, has one odd number on the left and one even number on the right, counting away from the middle of the map. So numbers have gaps where nothing is built, and a new building never changes the others. Rural addresses in Australia [also count by distance](https://www.qld.gov.au/environment/land/place-names/addresses), and in the UK, Great Yarmouth, for example, puts [odd numbers on the left, going out from the town centre](https://www.great-yarmouth.gov.uk/article/8919/Guidelines-and-examples).
- **Places without a building:** a field gate, a beach or a lay-by has the number of the road beside it, and a car can be sent to that number. Junctions are known by the roads that meet there. A point away from any road, such as the middle of a forest or the sea, is "near" its closest address, and also has a square such as B4.
- A building set back behind another has a letter: 14, then 14A.
- **Click anywhere in the picture** to read what is there and its address. The whole map view shows the road names, and the letters and numbers of the squares. Name plates stand along the kerb at the ends of the roads, as on a real street, and can be read from both sides. The shortest roads have a plate at one end only. Building numbers stand in front of the buildings. The address of the car is shown at the bottom right.
- "Head for number 5 Mill Lane" works like "head for the school": it chooses the turns, and the program does the rest. The number can be a sum or a variable, so a program can count along a road. "Vehicle lengths to my destination" and "I am near my destination" work with it. "My last stop was number 5 Mill Lane", and the rule like it, let each delivery decide the next. An address that is not on the map is ignored, and the log says so.
- When driving on the right, the map is mirrored, so odd numbers are on the right. The squares keep their letters from left to right.
- For a new map, list its `streets`, as described in `src/sim/addresses.js`. A map does not load if any of its roads has no name, or more than one.

## Buildings and places

- The buildings come from Kenney's [City Kit (Suburban)](https://kenney.nl/assets/city-kit-suburban) and [City Kit (Commercial)](https://kenney.nl/assets/city-kit-commercial), drawn at 70% of their size to suit the vehicles. They are solid: hitting one counts as a bump.
- The places are the red, blue and yellow houses, the school, the shop and the hospital. Each has a name board, and the road outside a car's destination is marked. The kits have no school or hospital, so ordinary buildings stand in for them.
- "Head for the school" chooses every turn and exit. It takes the shortest way, on whichever side of the road is nearer, unless there is a queue on it and coming from the other side looks quicker. The program still steers, sets the speed, gives way and stops.
- A stop counts after 2 seconds standing still within two and a half vehicle lengths, on either side of the road. "My last stop was the shop" then lets a program decide where to go next.
- Buildings are part of each map's drawing. To use another model, copy it into `public/models/homes` or `public/models/city` and add its size to `src/sim/town.js`. To add a kind of place, add it to `PLACES` there and to a map's `marks`. `npm test` checks that nothing overlaps.
- The nature, industry, boat and train models are copied from the kit folders by `tools/lab_models.py`. Run it from the kit folder, `python3 tools/lab_models.py`, after changing any of them. It also gives the rail tiles the road kit's grass. Trees, large rocks and tents are solid. Flowers, crops and containers are not.
- The lighthouse is made by `src/view.js`, because the kits have none. So are the World circuit's grandstands and gantry.
- Indicators and brake lights use the lamps in each vehicle's own model. The racing cars, tractors and loader have none, and nor does the back of the ambulance, so small lamps appear there when lit.
- Coloured roofs are made from the green ones when the page loads, by `src/view.js`.

## Shared worlds

Several people can drive their own cars in the same world. This is how it works with `npm run share`. On GitHub Pages no server is needed, with the differences [below](#without-a-server).

1. On one computer, run `npm run share` and leave it running. It prints the address for other devices on the same network.
2. One person opens that address, chooses **Shared world** in the World menu, then **Make a new world**, gives it a name such as Class 5 Monday and chooses a map. For a map someone has made, choose **Type a map code…**, or pick it by name if it is the last one used on that device. Untick **Traffic** to have only the cars people drive. It is given a 4 digit number. Tick **Only watch** first to host without a car.
3. Everyone else opens the same address, chooses **Shared world** and types the number. Or the host presses **Copy link**, beside the number at the top of the page, and sends them the link. It opens the page with the number filled in, so they only press **Join**.
4. Everyone presses **Drive**. Changes to a program take effect while the car is moving.

- Someone who only watches does not use one of the places for cars. They see the whole world across the page, or can follow any car from behind, from the driver's seat or from above. The **Watch** menu includes the traffic. Up to 6 people can watch, by ticking **Only watch** when making or joining a world. They cannot see programs, sensors or speech.
- **Flying:** a host who is only watching can also choose **Fly freely** in the **Watch** menu, to take the camera anywhere over the map. It sets off from wherever the view was. Following a car or choosing **Whole world** lands it again.
  - Drag the picture to look round, and scroll to move towards or away from the middle of it.
  - The up and down arrow keys fly forwards and backwards, and left and right turn. Page Up and Page Down change the height. W, A, S and D also move, with E and Q for up and down, and Shift goes faster. R and F tilt the camera to look up and down. There are buttons for touch screens.
  - The local map follows the camera. Nobody else can see where it is. It can pass through buildings, but not the ground.
- The person who made the world is its host, whether watching or driving. The **Manage cars** tab, at the top right of the picture, slides out a list of every driver. Click it again to put it away. The host can:
  - **Stop** a car, which takes it off the road. Its driver is told, and can press **Drive** again.
  - **Restart** a car from a starting place, using its driver's current program and vehicle. This also starts a stopped car.
  - **Remove** a car, which sends its driver back to their own town. They can join again if they still have the number, unless the world is locked.
  - **Lock** the world, so that nobody new can join. Everyone already there carries on. A driver who reloads the page has one minute to press **Join** again in the same tab; after that the host must unlock the world to let them in.
- **The link** is this page's address with `?world=` and the number. If the host's own address is `localhost`, which only works on that computer, the link has the computer's address on the network instead. Only people who can open that address can use it, and not while the world is locked. If the browser does not allow copying, it shows the link to copy by hand.
- The host stays the host after closing the page, by joining again with the number in the same browser.
- A world in the town holds up to 12 drivers as well as the usual traffic, and one on a larger map holds up to 20, so a class of 30 needs two larger ones. A map from a code holds from 7 to 20, shown when it is chosen. One computer can run up to 30 worlds, although this many busy at once has not been tested. Cars sense, give way to and bump into each other as they do with traffic.
- Everyone who joins a world with a map from a code gets the map without typing its code. It stays in their World menu after they leave, unless they were already using another made map.
- Emergencies, **One decision** and the speed test are switched off, because they would affect everyone.
- A car that stands still for 30 seconds is taken off the road, so that it does not block others. In a full world this can also happen to a car in a long queue, mostly in the Big city: press Drive to go again.
- Cars start away from the places others stop at while there is room. The starting place differs, so challenges against the clock would not be fair and are not offered in a shared world.
- Programs work as they do alone, functions included.
- Drivers do not type a name: cars are given names such as Lucky Rabbit. Speech blocks are shown only to the person who wrote them, and programs are not sent to other people.
- Nothing is stored. If a connection drops, the car is taken off the road and the person's place is kept for one minute. Once they are back, the page tells them to press **Drive** again. An empty world stays for 8 hours, so it can be made before a lesson. Stopping `npm run share` ends every world.
- There are no accounts and the connection is not encrypted. The number keeps classes apart but is not a password: anyone on the network can make a world, or join one by guessing. Use it behind the school's firewall and do not put it on the internet as it stands.
- Some school networks stop devices from reaching each other. Check this before a lesson.
- **Slow networks:** a first visit downloads about 1.5 MB, most of it 3D models. Browsers keep the files, so later visits download very little. A count shows how much of a map has arrived. If the page is put on another web server, turn on gzip there for `.glb` files too, or a first visit is about 8 MB.
- To keep it to one computer for testing, run `HOST=127.0.0.1 npm run share`.

### Without a server

A build for GitHub Pages (`npm run build:pages`) has shared worlds that need no server of yours. The browser that makes a world runs it, and the others connect straight to that browser with [WebRTC](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API).

1. One person opens the page, chooses **Shared world**, then **Make a new world**. It is given a 6 digit number.
2. Everyone else opens the same page on the same network, chooses **Shared world** and types the number, or opens the link from the host's **Copy link** button.

- **Keep the host's page open.** Closing or reloading it, choosing **Leave**, or letting the computer sleep ends the world for everyone. The page asks first where it can. It can be behind another tab, as the world runs in a [worker](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API).
- **Updates do not stop it.** Publishing an update removes the old version's files, so a page fetches what shared worlds need soon after it opens. If it could not, it asks for the page to be loaded again.
- **It needs the internet to join.** Browsers cannot find each other alone, so the public service of [PeerJS](https://peerjs.com/docs/) introduces them. [Programs and pictures of the world do not go through it](https://github.com/peers/peerjs-server), but it does see each device's IP address and connection details. Check that your school allows this. Those already in a world carry on if the service stops.
- **It works only within one network.** No servers are set up to find a way across the internet. Some school networks also stop devices from reaching each other, or from finding each other by [the private names that browsers use in place of addresses](https://datatracker.ietf.org/doc/html/draft-ietf-mmusic-mdns-ice-candidates). The page says so after about 15 seconds.
- Connections between browsers [are always encrypted](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Using_data_channels). The number is still not a password, so lock the world once everyone is in.
- The host's computer sends every picture of the world to each device, so choose a reasonably quick one.
- To try it on your own network before publishing, run `npm run dev -- --mode pages --host` and open the "Network" address on each device. That only sends the page: the world still runs in the host's browser.

## Junctions

- At a crossroads, every turn is possible. At a T-junction, the car goes straight on if there is no turn the chosen way, or left if the road ends. The car starts in the lane that has every side road on its left.
- Exits are counted clockwise. Where four roads meet: 1st left, 2nd straight on, 3rd right, 4th back the way it came. At any roundabout the last exit goes back, and a program that asks for a later exit than there is takes the last one.
- Leaving a side road, give way to the main road. Turning right, give way to oncoming traffic. At the roundabout, give way to vehicles already on it.
- Pulling out counts as pushing in only if the way was not clear and a driver with priority is then held up, within 2.5 seconds. A child who judges a safe gap is not marked down.

## Limits

- Cars use only one lane of a roundabout, however large it is.
- "The way is clear" relies on other vehicles keeping to the turn they have chosen. A program that changes its mind at the last moment can still surprise you.
- Half of the traffic in the town, and all of it on the larger maps, uses the side roads, in a fixed pattern.
- A car stuck against a tree cannot reverse. Use Restart.
- Shared worlds have been tested with two browser tabs on one Mac, and in automatic tests, but not on Chromebooks or a school network. Worlds that run in a browser have been tested with two copies of Chrome on one Mac, connected within that Mac, and between two devices on one network with the published page.

Only the saloon has a real cockpit. In the driver's view, the other vehicles use its dashboard at their own height, without their own bodywork. The tractors, the loader and the racing cars have one seat, so there the driver, wheel and dial are in the middle.

The cockpit has one working speedometer, drawn by `src/view.js`. Its model differs from the one in the Driving demo. To rebuild it, run this from the kit folder:

```bash
python3 tools/make_cockpit_sedan.py "Vehicles/kenney_car-kit" "Self-driving lab/public/models/vehicles" 0.12 --one-dial
```

Models are from Kenney (www.kenney.nl), CC0, or built from his. See `public/models/License-car-kit.txt` and `public/models/License-city-kit-commercial.txt`. The suburban buildings are [also CC0](https://kenney.nl/assets/city-kit-suburban), and so are the [industrial buildings](https://kenney.nl/assets/city-kit-industrial), [nature](https://kenney.nl/assets/nature-kit), [boats](https://kenney.nl/assets/watercraft-kit) and [trains](https://kenney.nl/assets/train-kit).
