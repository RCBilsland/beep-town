## Decide where to go next

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

Your car remembers the last place where it stopped. You can use that to choose the next one.

</div>
<div>

![A new rule at the bottom: whenever I last stopped at the red house, head for the school](images/school-run.png){:width="300px"}

</div>
</div>

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**Memory**</span> lets a program use something that happened earlier. Your car has only one thing to remember here: its last stop.
</p>

--- task ---

From **Places**, drag `whenever I last stopped at the red house`{:class="labrules"} into an empty space at the bottom of your program.

Check that it says **red house**.

--- /task ---

--- task ---

Put `head for the school`{:class="labplaces"} inside it.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Your car should stop at the red house, wait for 2 seconds, then set off for the school.

When it stops at the school, you have solved **School run**.

--- /task ---

--- task ---

Do not stop yet! Watch where your car goes after the school. Can you work out why?

--- /task ---

--- collapse ---
---
title: Why does it go back to the red house?
---

Your rule works only while the last stop is the red house. Now the last stop is the school, so that rule has ended.

When a rule ends, your car goes back to how it started: heading for the red house. You have made a service that runs all day.

--- /collapse ---

--- collapse ---
---
title: My car does not leave the red house
---

- Check that the new rule says **red house**, and that the block inside it says **school**.
- Your car has to stand still for 2 seconds before the stop counts.
- Click **Restart**, then **Drive**, to try again.

--- /collapse ---

--- save ---
