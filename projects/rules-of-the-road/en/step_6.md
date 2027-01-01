## Arrive slowly

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

Your car starts to brake at the right place, but it is going too fast to stop there. Good drivers slow down before they need to.

</div>
<div>

![The finished program: drive at the speed limit and turn left, with rules for a safe gap, level crossings, bends, giving way and junctions](images/finished.png){:width="300px"}

</div>
</div>

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**Stopping distance**</span> is how far a car travels before it stops. The faster it is going, the longer that distance is.
</p>

--- task ---

From **Rules**, drag a `whenever`{:class="labrules"} block to the very bottom of your program. Choose **a junction is near** from its list.

--- /task ---

--- task ---

Put `drive at 20 mph`{:class="labdrive"} inside it, and change the number to **15**.

--- /task ---

--- task ---

Check the order. `whenever I must give way`{:class="labrules"} must be higher on the page than `whenever a junction is near`{:class="labrules"}.

If two rules want different things, the higher one wins. Stopping matters more than slowing down, so it goes above.

--- /task ---

### Look out for trains

A railway crosses the road in four places on this map. None of your rules stops for a train, because a barrier is not a vehicle.

--- task ---

From **Rules**, drag a `whenever`{:class="labrules"} block into an empty space. Choose **a level crossing is closed** from its list, and put a `brake`{:class="labdrive"} block inside it.

--- /task ---

--- task ---

Drag `whenever a level crossing is closed`{:class="labrules"} above `whenever the signs warn of a bend`{:class="labrules"}. Move the other rules down if you need more room.

Why does it need to be higher? Think about what each rule tells your car to do.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**, and let your car go through 10 junctions. This takes about three minutes.

As you watch, look at which rule glows at each junction. First one, then the other?

--- /task ---

When your car has been through 10 junctions with no mistakes, you have solved **Good manners**.

--- task ---

Leave your car driving for two more minutes. Does it wait for a train?

--- /task ---

--- collapse ---
---
title: My car still passes a red light
---

- Is **whenever I must give way** above **whenever a junction is near**? If not, drag it by its brown edge to a higher place.
- Did it go past a closed level crossing? Check that **whenever a level crossing is closed** is above the rule for bends.
- Is the number in the junction rule 15?
- Is your vehicle the **Saloon**?
- Click **Restart** to set the mistakes back to 0, then try again.

--- /collapse ---

--- save ---
