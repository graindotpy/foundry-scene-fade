---
category: Around the table
audience: GM and players
---

# Scene Fade

Fades from one map to the next whenever the scene changes, without having to set it up on each scene.

## What it's for

Foundry can animate the change from one scene to another, but every scene starts with that turned off, and you'd have to pick it on each one by hand. This module turns it on everywhere: all the scenes you already have, and every new one you make.

## When to use it

Turn it on in any world and leave it on. There's nothing to do for each scene.

## How it plays at the table

- When you activate or view a scene, the old map dissolves into the new one for everybody who is moved to it.
- When someone joins the game, the scene fades in from black.
- Moving between the levels of one scene doesn't play it.
- Only the map fades. The sidebar, windows and other panels stay as they are.

## Giving one scene something different

Open the scene's configuration and pick a **Transition Type** there. A scene with its own transition keeps it, with its own length and its own **Active Only** choice.

Leaving Transition Type on **None** means the scene uses this module's transition, so one scene can't be set to have none at all while the module is on.

A teleport region has a transition of its own too. If it's set to none, teleporting to another scene through it switches straight away.

## Settings

The GM sets these for everybody, in **Configure Settings**.

| Setting | Who | Default | What it does |
| --- | --- | --- | --- |
| Transition style | GM | Fade | Which of Foundry's transitions to play, such as Fade, Swirl or Dots. |
| Transition length (seconds) | GM | 1.5 | How long it takes, from 0.5 to 10 seconds. |

The module saves nothing on your scenes. Turn it off and they go back to how they were.
