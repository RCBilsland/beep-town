## Design your service

You have a safe car and you know how to plan a route. What will you use them for?

--- task ---

Plan your service on paper. Write down:

- Who it helps, and what it is called
- Three or four different stops from the red, blue and yellow houses, the school, the shop, the hospital and the town hall
- The order of the stops, and why you chose it
- What matters most: being quick, being safe or being comfortable

--- /task ---

--- task ---

Choose a vehicle that suits your service.

--- /task ---

--- task ---

Build your route, then add `say`{:class="labdrive"} blocks to tell people what is happening.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Does your car visit every stop in the right order?

--- /task ---

### Make it reliable

--- task ---

**Test:** Let your car work for three minutes, and write down any mistakes.

--- /task ---

--- task ---

Change **one** thing to make your service better, then run the same test again.

--- /task ---

--- collapse ---
---
title: I need an idea
---

- **City tour:** town hall, shop, hospital, school
- **Parcel courier:** shop, red house, blue house, yellow house
- **Clinic car:** red house, hospital, yellow house

You could change a stop, or find a better order.

--- /collapse ---

--- collapse ---
---
title: My car still makes mistakes now and then
---

Does it arrive at junctions too fast? In **Rules of the road**, you slowed down before them.

Add `whenever a junction is near`{:class="labrules"} at the very bottom of your program, with `drive at 15 mph`{:class="labdrive"} inside. All your rules that brake must be higher than this one.

The three services above make no mistakes in three minutes with this rule, in every vehicle.

--- /collapse ---

--- collapse ---
---
title: Can I visit the same place twice?
---

Not on one round. Your car only remembers its last stop, so it cannot tell its first visit from its second. Choose a different place each time.

--- /collapse ---

--- save ---
