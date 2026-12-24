/**
 * [Grainserver] Scene Fade
 * Foundry v14 can animate the change from one scene to the next, but each scene starts with that turned off. This
 * gives every scene without a transition of its own a default one.
 *
 * Only the scene's data in memory changes, on each client, just before Foundry reads it. Nothing is saved on scenes,
 * so new scenes are covered and turning the module off leaves no trace.
 */
import { transitionFor } from "./transition.mjs";

const MOD = "grainserver-scene-fade";

Hooks.once("init", () => {
  const { NumberField, StringField } = foundry.data.fields;
  game.settings.register(MOD, "style", {
    name: "GSSF.Settings.Style.Name", hint: "GSSF.Settings.Style.Hint", scope: "world", config: true,
    // A function, so transitions that other modules add later are listed too.
    type: new StringField({ required: true, blank: false, initial: "fade", choices: () => Object.fromEntries(
      Object.entries(CONFIG.Canvas.sceneTransitions).map(([id, t]) => [id, t.label ?? `SCENE.Transition.Types.${id}`])) })
  });
  game.settings.register(MOD, "duration", {
    name: "GSSF.Settings.Duration.Name", hint: "GSSF.Settings.Duration.Hint", scope: "world", config: true,
    type: new NumberField({ required: true, nullable: false, min: 0.5, max: 10, step: 0.1, initial: 1.5 })
  });
});

// Canvas#draw calls this hook after the scene is drawn and right before it plays the transition.
Hooks.on("canvasReady", ({ scene }) => {
  if ( !scene ) return;
  Object.assign(scene.transition, transitionFor(scene._source.transition, {
    style: game.settings.get(MOD, "style"),
    seconds: game.settings.get(MOD, "duration")
  }));
});
