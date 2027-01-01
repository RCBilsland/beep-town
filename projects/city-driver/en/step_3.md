## Find the fault

You have a car that somebody else programmed. Before you change anything, find out what it does wrong.

<p style="border-left: solid; border-width:10px; border-color: #0faeb0; background-color: aliceblue; padding: 10px;">
<span style="color: #08797a">**Debugging**</span> is finding and fixing the faults in a program. Start by watching closely, not by changing things.
</p>

--- task ---

Click **Challenge and readings** under the map to open it. Check that **3. Green for go** is chosen in the list.

--- /task ---

--- task ---

**Test:** Click **Drive** and watch for half a minute. Look at the numbers under the map. Which one goes up?

--- /task ---

--- task ---

Finish this sentence on paper: **The car should … but it …**

--- /task ---

--- task ---

Look at the menu in one of the **whenever** rules. Can you find a situation that would help?

--- /task ---

--- task ---

Add a rule to fix the fault.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. This time, your car should wait at the first red light.

--- /task ---

--- collapse ---
---
title: Give me a clue
---

The number that goes up is **Red lights passed**. The car should stop at red lights, but it has no rule about them.

--- /collapse ---

--- collapse ---
---
title: Show me the blocks
---

Add `whenever the traffic light says stop`{:class="labrules"} at the bottom of the program, with a `brake`{:class="labdrive"} block inside.

![The repaired program, with a new rule at the bottom: whenever the traffic light says stop, brake](images/light.png){:width="300px"}

--- /collapse ---

--- save ---
