/**
 * Live test of [Grainserver] Scene Fade on a private Foundry v14 instance managed by FoundryKeeper's fk-live tool
 * (Adam-PC: ~/Documents/FoundryKeeper/live-test-v14). Needs no LegendKeeper access.
 *
 *   node tests/live/run-live.mjs [instance=sf1]
 *
 * Creates the instance on first use (a copy of the test world, with the FoundryKeeper module removed so nothing
 * talks to LegendKeeper), links this checkout in as the grainserver-scene-fade module, holds the instance's test
 * lock, runs the checks in a headless Chrome as GM user claude2 plus a temporary player, then stops the server again.
 *
 * Env: FK_LIVE_HOME (default live-test-v14), FOUNDRY_USER (default claude2), HEADED=1,
 *      KEEP_UP=1 (leave the server running), SHOTS (screenshot folder, default <FK_LIVE_HOME>/scene-fade-shots).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, lstatSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const MODULE_DIR = resolve(HERE, "../..");
const HOME = resolve(process.env.FK_LIVE_HOME ?? join(homedir(), "Documents/FoundryKeeper/live-test-v14"));
const FK = join(HOME, "repo/tools/live/fk-live.mjs");
const NAME = process.argv[2] ?? "sf1";
const INST = join(HOME, "instances", NAME);
const SHOTS = resolve(process.env.SHOTS ?? join(HOME, "scene-fade-shots"));
const USER = process.env.FOUNDRY_USER ?? "claude2";
const PLAYER = "SF Player";
const MOD = "grainserver-scene-fade";
const win = process.platform === "win32";

const fk = (...args) => {
  const r = spawnSync(process.execPath, [FK, ...args], { stdio: "inherit", env: { ...process.env, FK_LIVE_HOME: HOME } });
  if (r.status !== 0) throw new Error(`fk-live ${args.join(" ")} failed (${r.status})`);
};
function link(target, at) {
  try { if (lstatSync(at)) rmSync(at, { recursive: false, force: true }); } catch {}
  symlinkSync(resolve(target), at, win ? "junction" : "dir");
}

// 1. Instance: create once, swap FoundryKeeper out for this module.
if ( !existsSync(join(INST, "instance.json")) ) fk("init", NAME);
const fkLink = join(INST, "Data/modules/foundrykeeper");
try { if (lstatSync(fkLink)) rmSync(fkLink, { recursive: false, force: true }); } catch {}
link(MODULE_DIR, join(INST, "Data/modules", MOD));
const meta = JSON.parse(readFileSync(join(INST, "instance.json"), "utf8"));
const URL_ = `http://127.0.0.1:${meta.port}`;

// 2. Lock (same format as fk-live, so `fk-live down` and the idle timer respect it).
const lockFile = join(INST, "test.lock");
const lockText = () => `scene fade live test pid ${process.pid} ${new Date().toISOString()}\n`;
try { writeFileSync(lockFile, lockText(), { flag: "wx" }); }
catch (e) {
  if (e.code !== "EEXIST") throw e;
  const pid = Number(/pid (\d+)/.exec(readFileSync(lockFile, "utf8"))?.[1]);
  let alive = false; try { process.kill(pid, 0); alive = true; } catch {}
  if (alive) { console.error(`instance ${NAME} is in use: ${readFileSync(lockFile, "utf8")}`); process.exit(1); }
  writeFileSync(lockFile, lockText());
}
let cleaned = false;
const cleanUp = () => {
  if ( cleaned ) return; cleaned = true;
  rmSync(lockFile, { force: true });
  if ( process.env.KEEP_UP ) { console.log(`KEEP_UP set: server left running (stop with fk-live stop ${NAME})`); return; }
  try { fk("stop", NAME); } catch (e) { console.error(e.message); }
};
process.on("exit", cleanUp);
process.on("SIGINT", () => process.exit(130));

// 3. Run.
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
};

/** Notes every transition Foundry really plays in window.sfPlayed. Patched in as soon as Foundry's code has loaded. */
const recorder = () => {
  window.sfPlayed = [];
  const timer = setInterval(() => {
    const T = globalThis.foundry?.canvas?.TransitionContainer;
    if ( !T ) return;
    clearInterval(timer);
    const { _captureNextScene, _play } = T.prototype;
    let type;
    T.prototype._captureNextScene = function(o) { type = o.transitionType; return _captureNextScene.call(this, o); };
    T.prototype._play = function(o) {
      window.sfPlayed.push({ scene: canvas.scene.name, type, duration: o.duration });
      return _play.call(this, o);
    };
  }, 2);
};

let browser;
try {
  fk("start", NAME);
  mkdirSync(SHOTS, { recursive: true });
  const { chromium } = await import(pathToFileURL(join(HOME, "node_modules/playwright-core/index.mjs")).href);
  browser = await chromium.launch({ channel: "chrome", headless: !process.env.HEADED,
    args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
  const errors = [];
  let phase = "login";
  const others = new Set();
  const open = async user => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    await ctx.addInitScript(recorder);
    const page = await ctx.newPage();
    page.on("pageerror", e => /scene-fade/.test(e.stack ?? "") ? errors.push(`[${phase}] ${e.stack}`) : others.add(String(e)));
    page.on("console", m => { if ( ["error", "warning"].includes(m.type()) && /scene-fade/i.test(`${m.text()} ${m.location().url}`) ) errors.push(`[${phase}] ${m.text()}`); });
    await login(page, user);
    return page;
  };
  const login = async (page, user) => {
    await page.goto(`${URL_}/join`);
    await page.selectOption('select[name="userid"], select[name="userId"]', { label: user });
    await page.click('button[name="join"]');
    await page.waitForFunction(() => window.game?.ready === true, null, { timeout: 120000 });
    await idle(page);
  };
  const idle = page => page.waitForFunction(() => !canvas.loading && !canvas.transition?.isRunning, null, { timeout: 60000 });
  const setModule = async (page, on) => {
    const changed = await page.evaluate(async ({ MOD, on }) => {
      const conf = foundry.utils.deepClone(game.settings.get("core", "moduleConfiguration"));
      if ( !!conf[MOD] === on && !conf.foundrykeeper ) return false;
      await game.settings.set("core", "moduleConfiguration", { ...conf, [MOD]: on, foundrykeeper: false });
      return true;
    }, { MOD, on });
    if ( changed ) { await page.waitForTimeout(1000); await login(page, USER); }
  };
  /** Do something to the scene named, wait for it to be on screen, and return the transitions that played. */
  const go = async (page, name, how = "view", options = {}) => {
    await idle(page);
    await page.evaluate(async ({ name, how, options }) => {
      window.sfPlayed.length = 0;
      await game.scenes.getName(name)[how](options);
    }, { name, how, options });
    await page.waitForFunction(n => canvas.scene?.name === n && !canvas.loading, name, { timeout: 60000 });
    // The transition starts a frame or two after the scene is ready.
    await page.waitForTimeout(400);
    await idle(page);
    return page.evaluate(() => window.sfPlayed);
  };
  const played = (name, got, want) => check(name, JSON.stringify(got.map(({ type, duration }) => ({ type, duration }))) === JSON.stringify(want), JSON.stringify(got));
  /** Colour of the map, above the "Game Paused" banner that darkens its middle. */
  const colour = async (page, file) => {
    const png = await page.screenshot({ path: file ? join(SHOTS, file) : undefined });
    return page.evaluate(async src => {
      const img = new Image(); img.src = src; await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      return [...g.getImageData(600, 250, 1, 1).data].slice(0, 3);
    }, `data:image/png;base64,${png.toString("base64")}`);
  };

  const page = await open(USER);
  const removeFixtures = () => page.evaluate(async PLAYER => {
    const mine = game.scenes.filter(s => s.name.startsWith("SF "));
    if ( mine.some(s => s.active) ) await game.scenes.find(s => !s.name.startsWith("SF "))?.activate();
    while ( canvas.loading ) await new Promise(r => setTimeout(r, 50));
    for ( const s of mine ) await s.delete();
    for ( const u of game.users.filter(u => u.name === PLAYER) ) await u.delete();
  }, PLAYER);
  await setModule(page, false);
  await removeFixtures();
  await page.evaluate(async PLAYER => {
    const make = async (name, color, transition) => {
      const scene = await Scene.create({ name, width: 2000, height: 1400, padding: 0, tokenVision: false, grid: { type: 0 },
        ownership: { default: 2 }, ...(transition ? { transition } : {}) });
      await scene.levels.contents[0].update({ "background.color": color });
    };
    await make("SF Red", "#c80000");
    await make("SF Blue", "#0000c8");
    await make("SF Dots", "#00a000", { type: "dots", duration: 800, activeOnly: false });
    await make("SF Active Only", "#a0a000", { type: "dots", duration: 800, activeOnly: true });
    await User.create({ name: PLAYER, role: CONST.USER_ROLES.PLAYER });
  }, PLAYER);

  phase = "module off";
  await go(page, "SF Red");
  played("without the module, Foundry plays nothing for a scene set to None", await go(page, "SF Blue"), []);

  phase = "module on";
  await setModule(page, true);
  const info = await page.evaluate(MOD => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return { foundry: game.version, dnd5e: game.system.version, active: game.modules.get(MOD)?.active, title: game.modules.get(MOD)?.title,
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown", modules: game.modules.filter(m => m.active).map(m => m.id) };
  }, MOD);
  console.log("versions", JSON.stringify(info));
  check("module active", info.active === true);
  check("title has the [Grainserver] prefix", info.title === "[Grainserver] Scene Fade", info.title);

  await page.evaluate(async MOD => { for ( const k of ["style", "duration"] ) await game.settings.set(MOD, k, game.settings.settings.get(`${MOD}.${k}`).type.initial); }, MOD);
  await go(page, "SF Red");
  played("viewing a scene set to None plays Fade for 1.5 s", await go(page, "SF Blue"), [{ type: "fade", duration: 1500 }]);
  played("and back again", await go(page, "SF Red"), [{ type: "fade", duration: 1500 }]);
  const red = await colour(page, "1-before.png");

  // Halfway through a slow fade, the map is a mix of the two scenes.
  await page.evaluate(MOD => game.settings.set(MOD, "duration", 6), MOD);
  await page.evaluate(() => { game.scenes.getName("SF Blue").view(); });
  await page.waitForFunction(() => canvas.scene?.name === "SF Blue" && canvas.transition.isRunning, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const mid = await colour(page, "2-halfway.png");
  await idle(page);
  const blue = await colour(page, "3-after.png");
  check("the two maps blend halfway through", mid[0] > 20 && mid[2] > 20 && mid[0] < red[0] && mid[2] < blue[2], JSON.stringify({ red, mid, blue }));
  check("the map is left showing the new scene", blue[2] > 100 && blue[0] < 20, JSON.stringify(blue));

  phase = "settings";
  await page.evaluate(async MOD => { await game.settings.set(MOD, "style", "swirl"); await game.settings.set(MOD, "duration", 0.6); }, MOD);
  played("a new style and length apply at the next scene change", await go(page, "SF Red"), [{ type: "swirl", duration: 600 }]);
  const form = await page.evaluate(async MOD => {
    const app = game.settings.sheet;
    await app.render({ force: true });
    await new Promise(r => setTimeout(r, 500));
    app.changeTab?.(MOD, "categories");
    const style = app.element.querySelector(`[name="${MOD}.style"]`);
    const length = app.element.querySelector(`[name="${MOD}.duration"]`);
    const label = style?.closest(".form-group")?.querySelector("label")?.textContent.trim();
    return { label, value: style?.value, options: [...(style?.options ?? [])].map(o => o.textContent.trim()), length: length?.value };
  }, MOD);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, "4-settings.png") });
  await page.evaluate(() => game.settings.sheet.close());
  check("the settings screen lists all 13 styles by name", form.label === "Transition style" && form.value === "swirl"
    && form.options.length === 13 && form.options.includes("Water Drop") && !form.options.some(o => o.includes(".")), JSON.stringify(form));
  const refused = await page.evaluate(async MOD => {
    const tried = [["style", "nonsense"], ["duration", 0], ["duration", 60]];
    for ( const [k, v] of tried ) { try { await game.settings.set(MOD, k, v); } catch {} }
    return { style: game.settings.get(MOD, "style"), duration: game.settings.get(MOD, "duration") };
  }, MOD);
  check("settings only hold a real style and a length from 0.5 to 10", form.options.length && refused.style !== "nonsense" && refused.duration >= 0.5 && refused.duration <= 10, JSON.stringify(refused));
  await page.evaluate(async MOD => { await game.settings.set(MOD, "style", "fade"); await game.settings.set(MOD, "duration", 0.8); }, MOD);

  phase = "scenes with their own transition";
  played("a scene with its own transition keeps it", await go(page, "SF Dots"), [{ type: "dots", duration: 800 }]);
  played("a scene set to Active Only stays still when only viewed", await go(page, "SF Active Only"), []);
  played("a transition asked for with the view wins", await go(page, "SF Red", "view", { transition: { type: "wind", duration: 700 } }), [{ type: "wind", duration: 700 }]);

  phase = "same scene";
  const redraw = await page.evaluate(async () => { window.sfPlayed.length = 0; await canvas.draw(); await new Promise(r => setTimeout(r, 400)); return window.sfPlayed; });
  played("redrawing the same scene plays nothing", redraw, []);
  const level = await page.evaluate(async () => {
    const [upper] = await canvas.scene.createEmbeddedDocuments("Level", [{ name: "Upper", elevation: { bottom: 10, top: 20 } }]);
    while ( canvas.loading ) await new Promise(r => setTimeout(r, 50));
    window.sfPlayed.length = 0;
    await canvas.scene.view({ level: upper.id });
    await new Promise(r => setTimeout(r, 400));
    return { on: canvas.level.id === upper.id, played: window.sfPlayed };
  });
  check("changing level in one scene plays nothing", level.on && !level.played.length, JSON.stringify(level));

  phase = "saved data";
  const saved = await page.evaluate(async () => {
    const scene = canvas.scene;
    await scene.sheet.render({ force: true });
    const shown = scene.sheet.form.elements["transition.type"].value;
    await scene.sheet.submit();
    await scene.sheet.close();
    return { shown, types: game.scenes.filter(s => ["SF Red", "SF Blue"].includes(s.name)).map(s => s._source.transition.type) };
  });
  check("nothing is saved on scenes, even after saving the scene's configuration", saved.shown === "" && saved.types.every(t => t === null), JSON.stringify(saved));
  await page.evaluate(() => game.scenes.getName("SF Blue").update({ navName: "Renamed" }));
  played("a scene edited while it wasn't viewed still fades", await go(page, "SF Blue"), [{ type: "fade", duration: 800 }]);

  phase = "player";
  await go(page, "SF Red", "activate");
  const player = await open(PLAYER);
  const first = await player.evaluate(() => window.sfPlayed);
  played("a player joining sees the scene fade in", first, [{ type: "fade", duration: 800 }]);
  await player.evaluate(() => { window.sfPlayed.length = 0; });
  played("activating a scene fades for the GM", await go(page, "SF Blue", "activate"), [{ type: "fade", duration: 800 }]);
  await player.waitForFunction(() => canvas.scene?.name === "SF Blue" && !canvas.loading, null, { timeout: 60000 });
  await player.waitForTimeout(400);
  await idle(player);
  played("and for the player", await player.evaluate(() => window.sfPlayed), [{ type: "fade", duration: 800 }]);
  await player.context().close();

  phase = "clean up";
  await removeFixtures();
  check("no errors or warnings from the module", !errors.length, errors.join("\n"));
  if ( others.size ) console.log("other page errors (not from this module):", [...others].join(" | "));
  await page.evaluate(() => game.logOut?.());
} catch (e) {
  check("run finished", false, e.stack);
} finally {
  await browser?.close().catch(() => {});
}
const passed = results.filter(r => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exitCode = passed === results.length ? 0 : 1;
