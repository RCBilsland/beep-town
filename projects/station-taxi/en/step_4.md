## Watch for trains

You did not add a rule for level crossings. Is your taxi safe when a train comes?

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**A level crossing**</span> is a place where a railway goes across a road. Trains cannot stop quickly, so the traffic has to wait.
</p>

--- task ---

Choose **9. Mind the train** in the challenge list, under **Challenge and readings**.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Watch what your taxi does when the lights flash and the barriers come down.

Your taxi may solve the challenge in about a minute, when it has gone over 4 level crossings. Do not stop yet! It may take about three minutes to meet a train.

--- /task ---

--- task ---

Look at the number for **Red lights passed**. What did your taxi do wrong?

--- /task ---

--- collapse ---
---
title: Why did my taxi not stop?
---

None of your rules looks out for a closed level crossing. `whenever a vehicle ahead is close`{:class="labrules"} looks for vehicles, and a barrier is not a vehicle.

Going past the lights once the barriers are down counts as passing a red light.

--- /collapse ---

--- collapse ---
---
title: My taxi never meets a train
---

The fastest cars can miss the trains for a long time. Choose the **Taxi** for this test, then click **Restart** and **Drive**.

--- /collapse ---

### Stop for the train

--- task ---

From **Rules**, drag a `whenever`{:class="labrules"} block into an empty space at the bottom of your program. Choose **a level crossing is closed** from its list.

--- /task ---

--- task ---

Put a `brake`{:class="labdrive"} block inside it.

--- /task ---

### Tell your passengers

Your passengers may wonder why the taxi has stopped.

--- task ---

Put a `say`{:class="labdrive"} block below `brake`{:class="labdrive"}, such as **Waiting for the train**.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Does your taxi wait at the barrier and speak, then stop speaking when it sets off?

--- /task ---

--- collapse ---
---
title: What do the lights mean on a real level crossing?
---

Many crossings show a steady amber light first, then flashing red lights, and then the barriers come down. Drivers must stop. You can read more in [the Highway Code, rules 288 to 307](https://www.gov.uk/guidance/the-highway-code/road-works-level-crossings-and-tramways-288-to-307).

If you are walking or cycling, always wait behind the line until the lights go out and the barriers are up.

--- /collapse ---

--- save ---
