## Plan a longer round

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

One rule gave your car a second stop. More rules can make a whole round. This time, there are fewer instructions.

</div>
<div>

![The whole map of Lakeside park from above, with a label on each place](images/map.png){:width="360px"}

</div>
</div>

--- task ---

Choose **9. Camping trip** in the challenge list, under **Challenge and readings**. Some campers need food from the shop.

--- /task ---

Here is the round your car should make:

1. Red house
2. School
3. Shop
4. Campsite

--- task ---

Your car already goes from the red house to the school. Add a rule for what it does after it has stopped at the **school**.

--- /task ---

--- task ---

Add another rule for what it does after it has stopped at the **shop**.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Your car should make all four stops in about a minute and a half, and solve **Camping trip** at the last one.

--- /task ---

--- task ---

Where do you think it will go after the campsite? Decide before you look.

--- /task ---

### Make it yours

--- task ---

Tell your passengers where they are going. Add a `say`{:class="labdrive"} block to each of your last three rules, such as **Next stop, school!**

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**, and check that your car says the right thing on each part of the round.

--- /task ---

--- collapse ---
---
title: Give me a clue about the rules
---

Each one needs `whenever I last stopped at the`{:class="labrules"} with the place it is leaving, and `head for the`{:class="labplaces"} with the place it is going to.

After the school, it goes to the shop. After the shop, it goes to the campsite.

--- /collapse ---

--- collapse ---
---
title: My car misses out a stop
---

- Read your rules in order, like a chain. Does each one start where the last one ended?
- Check the place in both menus of each rule.
- Do two of your rules start with the same place? Only the higher one will be used.

--- /collapse ---

--- save ---
