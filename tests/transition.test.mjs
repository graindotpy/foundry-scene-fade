import assert from "node:assert/strict";
import { test } from "node:test";
import { transitionFor } from "../scripts/transition.mjs";

const defaults = { style: "fade", seconds: 1.5 };

test("a scene with no transition gets the default one", () => {
  const saved = { type: null, duration: 1500, activeOnly: false };
  assert.deepEqual(transitionFor(saved, { style: "swirl", seconds: 0.7 }), { type: "swirl", duration: 700, activeOnly: false });
});

test("a scene with its own transition keeps all of it", () => {
  const saved = { type: "dots", duration: 3000, activeOnly: true };
  assert.deepEqual(transitionFor(saved, defaults), saved);
});

test("Active Only left ticked on a scene without a transition doesn't stop the default", () => {
  assert.equal(transitionFor({ type: null, duration: 1500, activeOnly: true }, defaults).activeOnly, false);
});

test("the saved transition is copied, never changed", () => {
  const saved = Object.freeze({ type: null, duration: 1500, activeOnly: false });
  transitionFor(saved, defaults);
  const own = { type: "dots", duration: 3000, activeOnly: false };
  assert.notEqual(transitionFor(own, defaults), own);
});
