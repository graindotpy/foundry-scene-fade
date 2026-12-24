# [Grainserver] Scene Fade

A Foundry VTT v14 module that plays Foundry's own scene transition for every scene that doesn't have one set. The
GM-facing guide is [GUIDE.md](GUIDE.md).

## Install

Manifest URL:

```
https://github.com/graindotpy/foundry-scene-fade/releases/latest/download/module.json
```

Foundry v14 only (verified 14.371): v13 has no scene transitions. Works with any game system; tested with dnd5e 6.1.2.

## How it works

`Canvas#draw` plays `scene.transition` when a different scene is viewed, and a scene's `transition.type` starts as
`null`, which plays nothing. On `canvasReady`, which core calls right before it reads that data, the module fills in
the prepared `scene.transition` of a scene whose saved type is `null` (`scripts/transition.mjs`). The saved data
(`_source`) is never touched, so the scene's configuration still shows None and disabling the module undoes it.

A transition passed with the view request (`scene.view({ transition })`, teleport regions) replaces the scene's in
core, even when its type is `null`, so those are left alone.

World settings: `style` (a key of `CONFIG.Canvas.sceneTransitions`, default `fade`) and `duration` (seconds, 0.5-10,
default 1.5). They are read at each scene change, so no reload is needed.

## Development

- `npm test` runs the unit tests.
- `node tests/live/run-live.mjs [instance]` runs the live test on a private Foundry v14 instance with FoundryKeeper's
  `fk-live` tool (Adam-PC, with `FK_LIVE_HOME` set to the `live-test-v14` folder). Screenshots go to `scene-fade-shots`.

## Releases

Every merge to `main` publishes a GitHub release (`.github/workflows/release.yml`): version = MAJOR.MINOR from
`module.json` plus the workflow run number, and the zip + `module.json` are attached so the manifest URL above
always points at the latest build.
