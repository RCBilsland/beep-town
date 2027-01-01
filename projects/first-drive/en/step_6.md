## Drive into town

<div style="display: flex; flex-wrap: wrap">
<div style="flex-basis: 200px; flex-grow: 1; margin-right: 15px;">

So far your car has stayed on the main road. Now you will send it through the town, where it has to wait for other people.

</div>
<div>

![The finished program, with a turn and a roundabout exit in the first block and two rules](images/into-town.png){:width="300px"}

</div>
</div>

--- task ---

Choose **3. Into town** in the challenge list, under **Challenge and readings**.

--- /task ---

--- task ---

From **Drive**, add `at the next junction turn left`{:class="labdrive"} inside `when the car starts`{:class="labrules"}, below your speed.

--- /task ---

--- task ---

Add `at the roundabout take the 2nd exit`{:class="labdrive"} below that.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Your car should indicate, turn off the main road and go round the roundabout.

--- /task ---

--- task ---

You may be told that the challenge is solved. Do not stop yet! Leave the car driving for a minute and a half, and watch **Pushed in** under the town.

Sooner or later your car pulls out in front of somebody. It was only lucky the first time.

--- /task ---

### Wait your turn

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**Give way**</span> means let the other traffic go first. Your car can tell when it has to give way at a junction or a roundabout.
</p>

--- task ---

From **Rules**, drag another `whenever a vehicle ahead is close`{:class="labrules"} into a space below your other rule.

Click **a vehicle ahead is close** on the block, and choose **I must give way** from the list. The block now says `whenever I must give way`{:class="labrules"}.

--- /task ---

--- task ---

Put a `brake`{:class="labdrive"} block inside your new rule.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Leave the car driving for a minute and a half again. This time **Pushed in** should stay at 0.

--- /task ---

--- collapse ---
---
title: My car goes straight past the turning
---

- Check that the turn and roundabout blocks are inside **when the car starts**, not on their own.
- Click **Restart** after you change them, because those blocks run only when the car sets off.
- Open the **Settings** menu and check that **Drive on the** is set to **Left**. This project is written for driving on the left.

--- /collapse ---

--- save ---
