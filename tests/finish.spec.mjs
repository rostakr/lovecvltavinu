import { test, expect } from "@playwright/test";

const SAVE = "lovecVltavinuRebornSaveV5_4_2";
const LEGACY = "lovecVltavinuRebornSaveV5_2";
const RECORDS = "lovecVltavinuRebornRecordsV5_2";
const AWARD = "lovecLastAward";

const stone = (id, locality, quality, rarity = "common") => ({
  id, name: "Kámen " + id, locality, quality, rarity, weight: 2,
  value: 1000, documented: true, certified: true
});
const collection = [
  stone("a", "Chlum", 70), stone("b", "Ločenice", 86),
  stone("c", "Nesměň", 68), stone("d", "Besednice", 96, "hedgehog")
];

const read = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
async function openSave(page, key, value) {
  // Seed the slot only once. Subsequent reloads must use the game's own writes.
  await page.addInitScript(({key, value}) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(key, value);
  }, {key, value: typeof value === "string" ? value : JSON.stringify(value)});
  await page.goto("/?view=2d&debug=1", {waitUntil: "domcontentloaded"});
  await page.locator("#continueButton").click();
}

async function present(page) {
  await page.evaluate(() => window.__lovecDebug.setPlayer(882, 280));
  await page.keyboard.press("Space");
  await expect(page.locator("#juryScreen")).toHaveClass(/visible/);
  await expect(page.locator("#juryCount")).toHaveText("3 / 3");
  await expect(page.locator("#editExhibition")).toBeVisible();
}

test("Dokončená výprava se ze starého slotu podruhé neimportuje", async ({page}) => {
  const legacy = {
    version: "5.2.0", levelIndex: 4, pendingTransition: "jury", sound: false,
    stones: [{...collection[0], certified: false}]
  };
  await openSave(page, LEGACY, legacy);
  await expect(page.locator("#editExhibition")).toBeHidden();
  await page.locator('#juryList [data-stone-id="a"]').click();
  await page.locator("#juryButton").click();
  await expect(page.locator("#resultScreen")).toHaveClass(/visible/);
  expect(await read(page, SAVE)).toBeNull();
  await page.reload({waitUntil: "domcontentloaded"});
  await expect(page.locator("#titleScreen")).toHaveClass(/visible/);
  await expect(page.locator("#continueButton")).toBeHidden();
  expect(await read(page, SAVE)).toBeNull();
  expect(await read(page, LEGACY)).toEqual(legacy);
  expect(await read(page, RECORDS)).toHaveLength(1);
});

test("Po načtení lze změnit připravenou expozici bez druhé odměny a archivovat konečný výběr", async ({page}) => {
  await openSave(page, SAVE, {
    saveSchema: 2, levelIndex: 5, score: 4000, sound: false, expertiseCompleted: true,
    ending: "secured", stones: collection, stats: {filled: 3, fraud: 1, dossier: 1}
  });
  await page.locator("#briefButton").click();
  await page.evaluate(() => window.__lovecDebug.completeGoal());
  await present(page);
  const first = (await read(page, SAVE)).state;
  expect(first.exhibition).toEqual(["a", "b", "c"]);
  expect(first.score).toBeGreaterThan(4000);
  await page.reload({waitUntil: "domcontentloaded"});
  await page.locator("#continueButton").click();
  await page.locator("#editExhibition").click();
  const reopened = await read(page, SAVE);
  expect(reopened.state.pendingTransition).toBeNull();
  expect(reopened.world.runtime.slots).toEqual(first.exhibition);
  await page.evaluate(() => window.__lovecDebug.setPlayer(798, 470));
  await page.keyboard.press("Space");
  await page.locator('#caseList [data-stone-id="d"]').click();
  await present(page);
  const edited = (await read(page, SAVE)).state;
  expect(edited.exhibition).toEqual(["a", "b", "d"]);
  expect(edited.score).toBe(first.score);
  await page.locator("#juryButton").click();
  await expect(page.locator("#resultScreen")).toHaveClass(/visible/);
  const award = await read(page, AWARD);
  expect(award).toMatchObject({total: 4, trial: false, ending: "secured", bonus: 900, filled: 3});
  expect(award.stones.map(s => s.id)).toEqual(edited.exhibition);
  expect((await read(page, "lovecLastExhibit")).map(s => s.id)).toEqual(["a", "b", "c", "d"]);
  expect(await read(page, RECORDS)).toEqual([expect.objectContaining({score: award.score, title: award.title})]);
  expect(await read(page, SAVE)).toBeNull();
  await page.reload({waitUntil: "domcontentloaded"});
  await page.locator("#recordsButton").click();
  await expect(page.locator("#lastAward")).toBeVisible();
  await expect(page.locator("#recordsList li")).toHaveCount(1);
  expect(await read(page, AWARD)).toEqual(award);
});

test("Nečitelný postup zůstane po pokusu o načtení nedotčený", async ({page}) => {
  const damaged = '{"state":{"stones":[';
  await openSave(page, SAVE, damaged);
  await expect(page.locator("#storageNotice")).toContainText("nepodařilo načíst");
  await expect(page.locator("#titleScreen")).toHaveClass(/visible/);
  expect(await page.evaluate(k => localStorage.getItem(k), SAVE)).toBe(damaged);
});

test("Poškozené objekty mapy se obnoví bez ztráty sbírky a bodů", async ({page}) => {
  await openSave(page, SAVE, {
    state: {saveSchema: 2, levelIndex: 1, score: 4130, stones: collection, sound: false},
    world: {
      id: "locenice", w: 1800, h: 1200, runtime: {}, exit: {x: 100, y: 100},
      props: [], items: [null], obstacles: [], hotspots: [], patrols: [], hazards: [],
      particles: [], radarPings: []
    }
  });
  await page.locator("#briefButton").click();
  const restored = await read(page, SAVE);
  expect(restored.state.score).toBe(4130);
  expect(restored.state.stones.map(s => s.id)).toEqual(["a", "b", "c", "d"]);
  expect(restored.world.id).toBe("locenice");
  expect(restored.world.items.filter(i => i.type === "sample")).toHaveLength(9);
});

async function failJuryWrite(page, blockedKey) {
  await openSave(page, SAVE, {
    saveSchema: 2, levelIndex: 5, stones: collection, expertiseCompleted: true, sound: false
  });
  await page.locator("#briefButton").click();
  await page.evaluate(() => window.__lovecDebug.completeGoal());
  await present(page);
  const checkpoint = await read(page, SAVE);
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === key) throw new DOMException("Storage full", "QuotaExceededError");
      return write.call(this, k, v);
    };
  }, blockedKey);
  await page.locator("#juryButton").click();
  await expect(page.locator("#storageNotice")).toContainText("nepodařilo uložit");
  await expect(page.locator("#saveAward")).toBeVisible();
  return checkpoint;
}

test("Při selhání zápisu do žebříčku lze rozhodnutí poroty bezpečně zopakovat", async ({page}) => {
  const checkpoint = await failJuryWrite(page, RECORDS);
  expect(await read(page, SAVE)).toEqual(checkpoint);
  expect(await read(page, RECORDS)).toBeNull();
  await page.reload({waitUntil: "domcontentloaded"});
  await page.locator("#continueButton").click();
  await expect(page.locator("#juryCount")).toHaveText("3 / 3");
  await page.locator("#juryButton").click();
  await expect(page.locator("#resultScreen")).toHaveClass(/visible/);
  expect(await read(page, RECORDS)).toHaveLength(1);
  expect(await read(page, SAVE)).toBeNull();
});

test("Když se neuloží jen pamětní list, hra dokončenou výpravu znovu nenabídne", async ({page}) => {
  await failJuryWrite(page, AWARD);
  expect(await read(page, AWARD)).toBeNull();
  expect(await read(page, SAVE)).toBeNull();
  await page.reload({waitUntil: "domcontentloaded"});
  await expect(page.locator("#continueButton")).toBeHidden();
  await page.locator("#recordsButton").click();
  await expect(page.locator("#recordsList li")).toHaveCount(1);
  await expect(page.locator("#lastAward")).toBeHidden();
});

test("Porota odliší dvě vysoká skóre výpravy a katalog přidá 150 bodů za každou různou lokalitu", async ({page}) => {
  // Both journeys exceed the former 7,000 point cap. Two of the three exhibits
  // have the same provenance, so the catalogue should apply exactly twice.
  const stones = [collection[0], collection[1], {...collection[2], locality: "Chlum"}];
  await page.goto("/?view=2d&debug=1", {waitUntil: "domcontentloaded"});
  async function judge(score, catalog) {
    const state = {
      saveSchema: 2, levelIndex: 5, pendingTransition: "jury", expertiseCompleted: true,
      exhibition: ["a", "b", "c"], score, stones, perks: {catalog}, sound: false
    };
    await page.evaluate(({key, state}) => localStorage.setItem(key, JSON.stringify(state)), {key: SAVE, state});
    await page.reload({waitUntil: "domcontentloaded"});
    await page.locator("#continueButton").click();
    await expect(page.locator("#juryCount")).toHaveText("3 / 3");
    await page.locator("#juryButton").click();
    await expect(page.locator("#resultScreen")).toHaveClass(/visible/);
    return (await read(page, AWARD)).score;
  }
  const low = await judge(25000, 0);
  const high = await judge(90000, 0);
  expect(high).toBeGreaterThan(low);
  expect(await judge(90000, 1)).toBe(high + 2 * 150);
});

test("Ločenice po překročení cíle zachovají počet odpovědí a ukážou zbývající úkol", async ({page}) => {
  await openSave(page, SAVE, {saveSchema: 2, levelIndex: 1, stones: collection, sound: false});
  await page.locator("#briefButton").click();
  await page.locator("#pauseButton").click();
  await page.locator("#menuButton").click();
  const slot = await read(page, SAVE);
  Object.assign(slot.world.runtime, {correct: 7, real: 2, identified: 7});
  await page.evaluate(({key, slot}) => localStorage.setItem(key, JSON.stringify(slot)), {key: SAVE, slot});
  await page.locator("#continueButton").click();
  await page.locator("#briefButton").click();
  await expect(page.locator("#objectiveLabel")).toHaveText("Správně 7 ✓ · pravé 2/3");
  await page.locator("#pauseButton").click();
  await expect(page.locator("#noteGoal")).toHaveText("Správně 7 ✓ · pravé 2/3");
});
