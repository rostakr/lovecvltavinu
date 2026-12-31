import { test, expect } from "@playwright/test";

// Headless Chromium defaults to software rendering on some Macs. Allow
// software WebGL on headless Linux hosts that have no graphics adapter.
test.use({
  launchOptions: async ({ browserName }, use) => {
    const args = browserName === "chromium" ? ["--enable-unsafe-swiftshader"] : [];
    if (browserName === "chromium" && process.platform === "darwin") args.push("--use-angle=metal");
    await use({ args });
  },
});
test.setTimeout(150_000);

const levels = [
  { id: "chlum", person: "farmer", motors: ["tractor"] },
  { id: "locenice", person: "farmer", motors: [] },
  { id: "nesmen", person: "ranger", motors: [] },
  { id: "besednice", person: "digger", motors: ["excavator", "excavator"] },
  { id: "malse", motors: ["car"] },
];

const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const issues = [];
  errors.set(page, issues);
  page.on("pageerror", error => issues.push(error.message));
  page.on("console", msg => {
    if (msg.type() === "error" && /WebGL|shader|THREE\./i.test(msg.text())) issues.push(msg.text());
  });
});

test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

const space = page => page.evaluate(() => window.__lovecDebug.space());
async function ready(page, id) {
  // Check the requested level as well. The last frame of the previous
  // world can still be on screen immediately after startLevel().
  await page.waitForFunction(id => {
    const s = window.__lovecDebug.space();
    return s.failedGL || (s.level === id && s.ready && s.frame >= 4);
  }, id, { timeout: 55_000 });
  const scene = await space(page);
  expect(scene).toMatchObject({ active: true, ready: true, level: id });
  await expect(page.locator("#stage3d")).toBeVisible();
  expect(scene.calls).toBeGreaterThan(0);
  expect(scene.faces).toBeGreaterThan(1_000);
  expect([...scene.camera, ...scene.player].every(Number.isFinite)).toBe(true);
  return scene;
}

async function start(page, index = 0) {
  await page.evaluate(i => window.__lovecDebug.startLevel(i), index);
  return ready(page, levels[index].id);
}

test("3D · všech pět lokalit vykreslí terén, postavy a pohyblivé stroje", async ({ page }) => {
  await page.goto("/?debug=1");
  // Observe the actual Three.js objects. A moving simulation alone is
  // insufficient if the wheels or joints stay frozen in the scene.
  await page.evaluate(() => {
    const create = window.FieldMotors;
    window.FieldMotors = (T, root, type, merge) => {
      const animate = create(T, root, type, merge);
      window.motorRoots.push(root);
      return animate;
    };
    window.motorPose = () => window.motorRoots.map(root => {
      const rotations = [];
      let meshes = 0;
      root.traverse(node => {
        if (node.isMesh) meshes++;
        if (node !== root && node.isGroup) rotations.push(node.quaternion.toArray());
      });
      return { meshes, rotations, position: root.position.toArray() };
    });
  });
  for (const [index, { id, person, motors }] of levels.entries()) {
    await test.step(id, async () => {
      await page.evaluate(() => { window.motorRoots = []; });
      const scene = await start(page, index);
      expect(scene.people).toContain("hunter");
      if (person) expect(scene.people).toContain(person);
      if (id === "nesmen") expect(scene.trees).toBeGreaterThan(0);
      expect(scene.motors).toEqual(motors);
      const poses = await page.evaluate(() => window.motorPose());
      expect(poses).toHaveLength(motors.length);
      for (const pose of poses) {
        expect(pose.meshes).toBeGreaterThan(0);
        expect(pose.meshes).toBeLessThanOrEqual(55);
        expect(pose.position.every(Number.isFinite)).toBe(true);
      }
      if (!poses.length) return;
      await page.waitForFunction(({ before, digging }) => {
        const after = window.motorPose()[0];
        const moving = after.rotations.filter((q, i) =>
          q.some((v, j) => Math.abs(v - before.rotations[i][j]) > .001)
        ).length;
        if (digging) return moving >= 3;
        const [x, , z] = after.position;
        const patrol = window.__lovecDebug.patrolSnapshot().find(p => p.type === "car" || p.type === "tractor");
        return moving >= 4 && Math.hypot(x - before.position[0], z - before.position[2]) > .04
          && Math.hypot(x * 42 - patrol.x, z * 42 - patrol.y) < .1;
      }, { before: poses[0], digging: id === "besednice" }, { timeout: 20_000 });
    });
  }
});

test("3D · otáčení a návrat kamery, chůze a sprint rozpohybují kostru i povrch bot", async ({ page, hasTouch }) => {
  await page.goto("/?debug=1");
  await page.evaluate(() => {
    const create = window.FieldCast;
    window.FieldCast = (...args) => {
      const actor = create(...args);
      if (args[3] === "hunter") window.heroSkin = actor.mesh;
      return actor;
    };
  });
  const initial = await start(page);
  const canvas = await page.locator("#game").boundingBox();
  const x = canvas.x + canvas.width * .55, y = canvas.y + canvas.height * .48;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 64, y + 32, { steps: 4 });
  await page.mouse.up();
  const rotated = await space(page);
  expect(rotated.yaw).toBeGreaterThan(initial.yaw + .1);
  expect(rotated.incline).toBeGreaterThan(initial.incline + .1);
  if (!hasTouch) {
    await page.mouse.wheel(0, 180);
    await page.waitForFunction(d => window.__lovecDebug.space().distance > d, initial.distance);
  }
  await page.keyboard.down("q");
  await page.waitForFunction(a => window.__lovecDebug.space().yaw > a + .04, rotated.yaw);
  await page.keyboard.up("q");
  const yaw = (await space(page)).yaw;
  await page.keyboard.down("e");
  await page.waitForFunction(a => window.__lovecDebug.space().yaw < a - .04, yaw);
  await page.keyboard.up("e");
  await page.keyboard.press("c");
  const reset = await space(page);
  expect(reset.yaw).toBeCloseTo(initial.yaw, 3);
  expect(reset.incline).toBeCloseTo(initial.incline, 3);
  expect(reset.distance).toBeCloseTo(initial.distance, 3);

  // Positions here are in mesh-local coordinates. Translating an entire
  // rigid character would not satisfy the vertex deformation checks.
  const pose = () => page.evaluate(() => {
    const mesh = window.heroSkin;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const shoes = [15, 19].map(joint => {
      for (let i = 0; i < skinIndex.count; i++) {
        if (skinIndex.getX(i) === joint && skinWeight.getX(i) > .9)
          return mesh.getVertexPosition(i, new window.T3.Vector3()).toArray();
      }
      throw new Error("Missing weighted boot vertex");
    });
    const bones = mesh.skeleton.bones;
    return {
      skinned: mesh.isSkinnedMesh && bones.every(b => b.isBone),
      joints: bones.map(b => b.quaternion.toArray()), shoes,
      player: window.__lovecDebug.humanSnapshot().player
    };
  });
  const idle = await pose();
  expect(idle.skinned).toBe(true);
  expect(idle.joints.length).toBeGreaterThanOrEqual(21);
  const zone = await page.locator("#moveZone").boundingBox();
  if (hasTouch) {
    await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height * .14);
    await page.mouse.down();
  } else await page.keyboard.down("w");
  await page.waitForFunction(y => window.__lovecDebug.humanSnapshot().player.y < y - 18, idle.player.y);
  const walking = await pose();
  expect(walking.player).toMatchObject({ moving: true, running: false });
  await page.keyboard.down("Shift");
  await page.waitForFunction(y => {
    const p = window.__lovecDebug.humanSnapshot().player;
    return p.running && p.y < y - 44;
  }, walking.player.y);
  const running = await pose();
  if (hasTouch) await page.mouse.up();
  else await page.keyboard.up("w");
  await page.keyboard.up("Shift");
  await page.waitForFunction(() => !window.__lovecDebug.humanSnapshot().player.moving);
  for (const [first, second] of [[idle, walking], [walking, running]]) {
    expect(second.joints.every(q => Math.abs(Math.hypot(...q) - 1) < .002)).toBe(true);
    const changed = second.joints.filter((q, i) => q.some((v, j) => Math.abs(v - first.joints[i][j]) > .01));
    expect(changed.length).toBeGreaterThanOrEqual(4);
    expect(second.shoes.some((v, i) => v.some((x, j) => Math.abs(x - first.shoes[i][j]) > .015))).toBe(true);
  }
});

test("3D · radar, klepnutí na nález a pokračování po obnovení stránky", async ({ page, hasTouch }) => {
  await page.goto("/?debug=1");
  await page.locator("#playButton").click();
  await page.locator("#briefButton").click();
  const initial = await ready(page, "chlum");
  expect(initial.hits.some(h => h.kind === "stone")).toBe(false);
  if (hasTouch) await page.locator("#actionButton").tap();
  else await page.keyboard.press("r");
  await page.waitForFunction(() => window.__lovecDebug.space().hits.some(h => h.kind === "stone"));
  const stone = (await space(page)).hits.find(h => h.kind === "stone");
  const canvas = await page.locator("#game").boundingBox();
  const x = canvas.x + stone.x, y = canvas.y + (stone.y + stone.end) / 2;
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await page.waitForFunction(() => window.__lovecDebug.snapshot().state.stones === 1, null, { timeout: 45_000 });
  const collected = await page.evaluate(() => window.__lovecDebug.stoneSnapshot());
  const state = await page.evaluate(() => window.__lovecDebug.snapshot());
  expect(state.player.y).toBeLessThan(initial.player[2] * 42 - 20);
  expect(state.state.score).toBeGreaterThan(0);

  await page.reload();
  await page.locator("#continueButton").click();
  await page.locator("#briefButton").click();
  await ready(page, "chlum");
  expect(await page.evaluate(() => window.__lovecDebug.stoneSnapshot())).toEqual(collected);
  const restored = await page.evaluate(() => window.__lovecDebug.snapshot());
  expect(restored.state.score).toBe(state.state.score);
  expect(restored.world.stones).toBe(state.world.stones);
  expect(restored.player.x).toBeCloseTo(state.player.x, 1);
  expect(restored.player.y).toBeCloseTo(state.player.y, 1);
});

test("Bez WebGL 2 zůstane hra ve 2D a radar je použitelný", async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind === "webgl2" ? null : getContext.call(this, kind, ...args);
    };
  });
  await page.goto("/?debug=1");
  await page.evaluate(() => window.__lovecDebug.startLevel(0));
  await page.waitForFunction(() => window.__lovecDebug.space().failedGL);
  expect(await space(page)).toEqual({ active: false, failedGL: true });
  await expect(page.locator("#stage3d")).toBeHidden();
  await expect(page.locator("#spaceOption")).toBeDisabled();
  await expect(page.locator("#spaceOption")).toHaveAttribute("aria-checked", "false");
  await expect(page.locator("#game")).toBeVisible();
  await page.keyboard.press("r");
  expect(await page.evaluate(() => window.__lovecDebug.snapshot().world.surfaceVisible)).toBeGreaterThan(0);
});

test("3D · vykreslení scény, výškový radar, kompas a otisky bot", async ({ page }) => {
  await page.goto("/?debug=1");
  await page.evaluate(() => {
    const T = window.T3;
    // r169 creates render() on each instance. Wrap the public constructor
    // instead of relying on private WebGL state or exposing the live scene.
    const Renderer = T.WebGLRenderer;
    window.T3 = { ...T, WebGLRenderer: class extends Renderer {
      constructor(...args) {
        super(...args);
        const draw = this.render;
        this.render = (scene, camera) => {
          if (camera.isPerspectiveCamera && scene.fog) window.sampleWorld = scene;
          if (camera.isOrthographicCamera && this.getRenderTarget() === null) window.composited = true;
          return draw.call(this, scene, camera);
        };
      }
    }};
    const land = window.FieldLand;
    window.FieldLand = (...args) => {
      const field = land(...args);
      window.soil = field.terrain;
      return field;
    };
  });
  const scene = await start(page);
  if (scene.cinematic) expect(await page.evaluate(() => !!window.composited)).toBe(true);
  const viewport = page.viewportSize();
  const dial = page.locator("#azimuth");
  if (viewport.width > 980 && viewport.height > 520) await expect(dial).toBeVisible();
  else await expect(dial).toBeHidden();
  await page.evaluate(() => {
    const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <opaque_fragment>" };
    window.soil.material.onBeforeCompile(shader);
    window.pulse = shader.uniforms.sweep.value;
  });
  await page.keyboard.press("r");
  await page.waitForFunction(() => window.pulse.w > 0 && window.pulse.z > 0);
  await page.keyboard.down("w");
  await page.waitForFunction(() => window.sampleWorld.children.some(o =>
    o.visible && o.geometry?.attributes.stamp?.array.some(t => t >= 0)));
  await page.keyboard.up("w");
  expect(await page.evaluate(() => window.sampleWorld.children
    .find(o => o.geometry?.attributes.stamp).geometry.attributes.position.array.every(Number.isFinite))).toBe(true);
});

test("3D · návštěva KD Slavie od vstupu k porotě pouze přes směrovou nápovědu", async ({ page, hasTouch }) => {
  await page.goto("/?debug=1&slavie=1");
  const press = async selector => hasTouch ? page.tap(selector) : page.click(selector);
  await press("#briefButton");
  const scene = await ready(page, "slavie");
  expect(scene.motors).toEqual([]);
  await expect(page.locator("#heatPill")).toBeHidden();
  const walk = () => press("#compassBar");
  // The guide uses the nearest empty case. The order can depend on the
  // side of the pedestal where the player stops.
  const picks = { "Původ": 0, "Zachování": 1, "Vzácnost": 3 };
  for (let i=0; i<3; i++){
    await walk();
    await expect(page.locator("#caseScreen")).toBeVisible({timeout:30000});
    const label=await page.locator("#caseTitle").textContent();
    expect(picks).toHaveProperty(label);
    await press('[data-stone-id="ukazka-'+picks[label]+'"]');
    delete picks[label];
    await expect(page.locator("#caseScreen")).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>window.__lovecDebug.hallSnapshot().slots.filter(Boolean).length)).toBe(i+1);
  }
  await walk();
  await expect(page.locator("#juryScreen")).toBeVisible({timeout:30000});
  await press("#juryButton");
  await expect(page.locator("#resultScreen")).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem("lovecVltavinuRebornSaveV5_4_2"))).toBeNull();
});
