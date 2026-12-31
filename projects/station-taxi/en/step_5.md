## Design your round

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

Now it is your taxi. Decide who it is for and where it goes.

</div>
<div>

![The whole map of Railway town from above, with a label on each place](images/map.png){:width="360px"}

</div>
</div>

--- task ---

Plan your round on paper. Write down:

- Who your passengers are
- Three or four stops, in order, with the **railway station** as one of them
- What your taxi says on the way to each stop

--- /task ---

You can use the red, blue and yellow houses, the school, the shop, the hospital and the railway station.

--- task ---

Change your program to match your plan. Add one stop at a time, and test each one before you add the next.

--- /task ---

--- task ---

Add a `say`{:class="labdrive"} block to each part of the round, such as **All aboard for the station!**

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Does your taxi make every stop on your plan, in the right order?

--- /task ---

--- collapse ---
---
title: I need an idea
---

Here are the rounds from the start of this project:

- **School link:** blue house, railway station, red house, school
- **Hospital visitors:** blue house, railway station, hospital
- **Shopping trip:** shop, railway station, yellow house

You could use one of these and change a stop.

--- /collapse ---

--- collapse ---
---
title: How do I add another stop?
---

Add one more rule. Use `whenever I last stopped at the`{:class="labrules"} with the stop your taxi is leaving, and put `head for the`{:class="labplaces"} inside it with the stop it is going to.

After the last stop, your taxi goes back to the first one by itself.

--- /collapse ---

--- collapse ---
---
title: My taxi no longer says that it is waiting for a train
---

If two rules both have something to say, the higher one wins. Drag `whenever a level crossing is closed`{:class="labrules"} above the rules that choose the next stop.

--- /collapse ---

--- collapse ---
---
title: My taxi goes to the wrong place
---

- Say your rules out loud as a chain. Does each one start where the last one ended?
- Is the first stop on your plan in the block at the very top?
- Do two rules start from the same stop? Only the higher one will be used.

--- /collapse ---

--- save ---
