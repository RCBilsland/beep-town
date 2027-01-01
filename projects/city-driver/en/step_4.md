## Busy junctions

The car stops for red lights now. Is it ready to go back to work?

--- task ---

**Test:** Click **Restart**, then **Drive**, and let it work for four minutes. Watch all the numbers.

--- /task ---

There was a second fault. You could not see it before, because you were looking at the first one.

--- task ---

Work out what is wrong, in the same way as before:

- Which number went up?
- What should the car have done?
- Which rule is missing?

--- /task ---

--- task ---

Add the rule.

--- /task ---

--- task ---

**Test:** Click **Restart**, then **Drive**. Your car should solve **Green for go**, and work for four minutes with no mistakes.

--- /task ---

--- collapse ---
---
title: Give me a clue
---

The number that goes up is **Pushed in**. The car joined a road in front of somebody who had to brake. You fixed this fault in your very first project.

--- /collapse ---

--- collapse ---
---
title: Show me the blocks
---

Add `whenever I must give way`{:class="labrules"} at the bottom of the program, with a `brake`{:class="labdrive"} block inside.

--- /collapse ---

--- collapse ---
---
title: Do I still need the rule for traffic lights?
---

Try it! Drag the traffic light rule out of the way and test again.

A red light also means that you must give way, so `whenever I must give way`{:class="labrules"} covers both. Keeping both rules does no harm, and it makes your program easier for somebody else to read.

--- /collapse ---

--- save ---
