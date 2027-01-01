## Keep a safe gap

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

Your car can sense how far away the car in front is. Now you will add a rule that uses this.

</div>
<div>

![The first program with a new rule below it: whenever a vehicle ahead is close, brake](images/safe-gap.png){:width="300px"}

</div>
</div>

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**A rule**</span> has two parts: something to look out for, and what to do about it. Your car checks its rules many times every second.
</p>

--- task ---

Click **Rules** in the blocks menu. Drag `whenever a vehicle ahead is close`{:class="labrules"} into an empty space below your first block.

--- /task ---

--- task ---

Click **Drive** in the blocks menu, then put a `brake`{:class="labdrive"} block inside your new rule.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**.

When your car gets close to another one it should slow down, then speed up again once there is room. You did not need a block for speeding up. When the rule ends, the car goes back to how it started.

--- /task ---

--- task ---

Look at your blocks as the car drives. The ones in charge glow. When does the rule glow?

--- /task ---

### Solve the first challenge

--- task ---

Check that **1. A clean lap** is chosen in the list under the town.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**, and let your car go once round the main road.

When it gets back to where it started without a bump, Beep Town tells you that you have solved the challenge.

--- /task ---

--- collapse ---
---
title: My car still bumps into others
---

- Check that the **brake** block is inside the rule, not beside it.
- Check that your speed is 25. A much faster car may not be able to stop in time.
- Click **Restart** to set the bumps back to 0, then try again.

--- /collapse ---

--- save ---
