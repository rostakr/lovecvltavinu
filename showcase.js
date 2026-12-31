// The same display serves the placed collection in Slavie, older saved
// games with a manual selection, and the final award. Judging stays in game.js.
window.Showcase = (() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const number = value => Math.round(Number(value) || 0).toLocaleString("cs-CZ");
  const points = value => number(value) + " b.";
  const awarded = value => number(value) + (value === 1 ? " bod" : value >= 2 && value <= 4 ? " body" : " bodů");
  const grams = value => Number(value || 0).toFixed(2).replace(".", ",") + " g";
  const grade = stone => stone.rarity === "hedgehog" ? 2200 :
    stone.rarity === "rare" ? 1100 : stone.rarity === "good" ? 400 : 120;
  const sprite = stone => stone.rarity === "hedgehog" ? 3 :
    stone.rarity === "rare" ? 4 : stone.rarity === "good" ? 1 :
    [0, 2, 5][Math.abs(Math.round(stone.weight * 100)) % 3] || 0;

  // Stone labels can originate in legacy saves and must remain plain text.
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function exhibit(stage, stones, target, remove) {
    const lineup = node("div", "museum-line");
    const note = node("p", "museum-caption");
    const title = node("span", "museum-label", "Výstavní sál KD Slavie");
    stage.classList.add("museum-stage");
    stage.removeAttribute("aria-hidden");
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "Vystavené kameny");
    note.setAttribute("aria-live", "polite");
    const prompt = !target ? "Mimo soutěž" : remove ?
      (stones.length ? "Klepnutím na vystavený kámen ho odebereš." : "Vyber kámen ze seznamu.") :
      "Klepni na kámen a prohlédni si jeho hodnocení.";
    note.textContent = prompt;
    lineup.style.setProperty("--places", Math.max(1, target));
    for (let i = 0; i < Math.max(target, 1); i++) {
      const stone = stones[i];
      const slot = node(stone ? "button" : "div", "museum-slot");
      const glass = node("span", "museum-glass");
      const label = node("span", "museum-plaque");
      glass.append(node("span", "museum-plinth"));
      slot.append(glass, label);
      lineup.append(slot);
      if (!stone) {
        slot.classList.add("vacant");
        glass.append(node("span", "museum-empty", target ? ["I", "II", "III"][i] : "—"));
        label.append(node("strong", "", target ? "Volné místo" : "Bez exponátů"));
        continue;
      }

      slot.type = "button";
      const art = node("span", "stone-art");
      const cell = sprite(stone);
      art.style.backgroundPosition = (cell % 3 * 50) + "% " + (Math.floor(cell / 3) * 50) + "%";
      art.setAttribute("aria-hidden", "true");
      glass.append(art);
      label.append(node("strong", "", stone.name), node("span", "", stone.locality),
        node("small", "", grams(stone.weight) + " · " + stone.quality + " %"));
      const description = stone.name + ", " + stone.locality + ", " + grams(stone.weight) +
        ", stav " + stone.quality + " %, původ " + (stone.documented ? "doložený" : "nedoložený");
      slot.setAttribute("aria-label", (remove ? "Odebrat " : "Hodnocení · ") + description);
      if (remove) {
        slot.append(node("span", "museum-remove", "×"));
        slot.addEventListener("click", () => remove(stone));
      } else {
        slot.setAttribute("aria-pressed", "false");
        slot.addEventListener("click", () => {
          const selected = slot.getAttribute("aria-pressed") !== "true";
          for (const other of lineup.querySelectorAll("button"))
            other.setAttribute("aria-pressed", String(selected && slot === other));
          note.textContent = selected ?
            "Stav " + points(stone.quality * 28) + " · Původ " + points(stone.documented ? 950 : 0) +
            " · Vzácnost " + points(grade(stone)) : prompt;
        });
      }
    }
    stage.replaceChildren(title, lineup, note);
  }

  function preview(chosen, target, options = {}) {
    const screen = byId("juryScreen"), list = byId("juryList");
    const stage = screen.querySelector(".exhibition-hall");
    const locked = Boolean(options.locked);
    const cards = [...list.querySelectorAll(".stone-card")];
    const byStone = new Map(cards.map(card => [card.dataset.stoneId, card]));
    screen.classList.add("museum");
    screen.classList.toggle("curated", locked || !target);
    for (const card of cards)
      card.setAttribute("aria-pressed", String(card.classList.contains("selected")));

    // Keep the game's selection set, button state and keyboard focus in sync.
    const manual = !locked && target && chosen.every(s => byStone.has(s.id));
    const remove = stone => {
      const card = byStone.get(stone.id);
      if (!card || card.disabled) return;
      card.click();
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    let report = screen.querySelector(".museum-estimate");
    if (!report) {
      report = node("div", "museum-estimate");
      report.setAttribute("role", "status");
      report.setAttribute("aria-atomic", "true");
      list.after(stage, report);
    }
    exhibit(stage, chosen, target, manual ? remove : null);
    const quality = chosen.reduce((sum, s) => sum + s.quality * 28, 0);
    const origin = chosen.filter(s => s.documented).length;
    const variety = new Set(chosen.map(s => s.locality)).size;
    const rarity = chosen.reduce((sum, s) => sum + grade(s), 0);
    const bonus = Number(options.bonus) || 0;
    const localityPoints = options.localityPoints || 700;
    const total = quality + origin * 950 + variety * localityPoints + rarity + bonus;
    let hint = "Za každou lokalitu získáš " + localityPoints + " bodů. Doložený původ přidá 950 bodů za každý kámen.";
    if (!target) hint = "Porota zohlední průběh výpravy. Příště si před cestou do Slavie nech nálezy certifikovat.";
    else if (locked) hint = "Za rozmístění ve vitrínách máš " + awarded(bonus) + ". Porota ještě připočte body z výpravy.";
    else if (origin < chosen.length) hint = "Certifikát potvrzuje pravost. Doložený původ navíc přidá 950 bodů za každý kámen.";
    else if (chosen.length > variety) hint = "Každou lokalitu porota započítá jen jednou. Nová lokalita by přidala " + localityPoints + " bodů za pestrost.";
    else if (chosen.length === target) hint = chosen.length === 1 ?
      "Za doložený původ získáš 950 bodů. Za každý procentní bod stavu přidá porota dalších 28 bodů." :
      "Všechny nálezy mají doložený původ a každý pochází z jiné lokality.";
    const review = node("div", "museum-subtotal");
    review.append(node("span", "", "Za vitrínu"), node("strong", "", points(total)));
    const split = node("div", "museum-split");
    for (const [label, value] of [["Stav", quality], ["Původ", origin * 950], ["Pestrost", variety * localityPoints], ["Vzácnost", rarity]]) {
      const row = node("div");
      row.append(node("span", "", label), node("b", "", number(value)));
      split.append(row);
    }
    report.replaceChildren(review, split, node("p", "", hint));
    report.hidden = !target;
  }

  function epilogue(chosen, state, details) {
    if (state.trial) {
      const bonus = Number(details.bonus) || 0;
      const placement = bonus === 900 ?
        "Každý zapůjčený kámen jsi přiřadil ke správnému tématu. Za rozmístění máš plných 900 bodů." :
        "Za rozmístění máš " + awarded(bonus) + " z 900. Do první vitríny patří doložený původ, do druhé dobrý stav a do třetí vzácnost.";
      return placement + " Ukázková výstava se do rekordů nezapisuje.";
    }
    const endings = {
      caught: "Na nábřeží jsi dohnal Frantu. Složka s podklady k jeho vzorku je zpátky u pořadatelů.",
      escaped: "Franta utekl i se složkou. Pořadatelé naštěstí měli kopie a mohli jeho vzorek prověřit.",
      secured: "Ve fotoarchivu jsi zajistil kopii podkladů k Frantovu vzorku a předal pořadatelům vše potřebné. Honbě po nábřeží ses vyhnul."
    };
    const lines = [];
    if (endings[details.ending]) lines.push(endings[details.ending]);
    const filled = Number(state.stats?.filled) || 0;
    if (!chosen.length) {
      lines.push("Do Slavie jsi dorazil jako host. Při další výpravě si před výstavou nech potvrdit pravost nálezů.");
    } else if (chosen.some(s => s.rarity === "hedgehog")) {
      lines.push("Teď už můžeš v klidu obdivovat ježka z Besednice. Jen za jeho vzácnost získáváš 2 200 bodů.");
    } else if (filled) {
      const profiles = filled === 1 ? "jeden profil" : number(filled) + (filled <= 4 ? " profily" : " profilů");
      lines.push("V Nesměni jsi zasypal " + profiles + ". Porota ti za to připsala " + awarded(filled * 220) + ".");
    } else {
      const best = chosen.reduce((a, b) => a.quality >= b.quality ? a : b);
      lines.push("Nejlépe zachovaný kus má na štítku „" + best.locality + "“. Za stav získal " + awarded(best.quality * 28) + ".");
    }
    return lines.join(" ");
  }

  function result(chosen, state, details) {
    const screen = byId("resultScreen");
    screen.classList.add("museum");
    let stage = screen.querySelector(".museum-stage");
    if (!stage) {
      stage = node("div", "museum-stage");
      byId("resultTitle").after(stage, node("div", "museum-story"));
      const footer = node("div", "museum-actions");
      footer.append(screen.querySelector(".result-event-invite"), screen.querySelector(".result-event-link"),
        byId("againButton"), byId("saveAward"), byId("resultRecordsButton"));
      screen.querySelector(".result-card").append(footer);
    }
    exhibit(stage, chosen, chosen.length, null);
    const story = screen.querySelector(".museum-story");
    story.replaceChildren(node("h3", "", "Po vyhlášení"), node("p", "", epilogue(chosen, state, details)));

    // Display the actual jury figures. The expedition component can contain
    // fractions, so round once for display and reconcile against the award.
    const stats = byId("resultStats");
    const { quality, provenance, diversity, rarity, stewardship, finale, journey, jury } = details;
    const bonus = Number(details.bonus) || 0;
    const entries = [
      ["Stav", quality], ["Původ", provenance], ["Pestrost", diversity], ["Vzácnost", rarity],
      ["Umístění ve vitrínách", bonus], ["Férovost", stewardship + finale], ["Výprava", journey]
    ];
    const base = jury - entries.reduce((sum, [, score]) => sum + Math.round(score), 0);
    entries.push(["Účast", base]);
    const scale = Math.max(1, ...entries.map(([, score]) => score));
    const items = entries.map(([label, score]) => {
      const row = node("div");
      row.style.setProperty("--points", 100 * Math.max(0, score) / scale + "%");
      row.append(node("span", "", label), node("i"), node("strong", "", number(score)));
      return row;
    });
    const caption = "Férovost zahrnuje " + points(stewardship) + " za práci v terénu a " + points(finale) + " za finále.";
    stats.replaceChildren(...items, node("p", "museum-scoring", caption));
    screen.scrollTop = 0;
  }
  // Export locally, using the same atlas and individual finds as the in-game cases.
  async function savePrint(award, sheet) {
    await document.fonts.ready;
    if (sheet && !sheet.naturalWidth) await sheet.decode();
    const canvas = node("canvas");
    canvas.width = 1800;
    canvas.height = 1200;
    const c = canvas.getContext("2d");
    const ink = "#fcf4da", gold = "#dfc08a", mint = "#c7e9ae", soft = "#bdd1c6";
    const text = (value, x, y, font, color, max = 1560, spacing = 0) => {
      c.fillStyle = color;
      c.font = font;
      c.textAlign = "center";
      c.letterSpacing = spacing + "px";
      c.fillText(value, x, y, max);
    };
    const stroke = (path, color, width = 1) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke(path);
    };
    function diamond(x, y, radius) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      c.strokeStyle = gold;
      c.lineWidth = 2;
      c.strokeRect(-radius, -radius, 2 * radius, 2 * radius);
      c.fillStyle = gold;
      c.fillRect(-radius / 3, -radius / 3, 2 * radius / 3, 2 * radius / 3);
      c.restore();
    }
    const velvet = c.createRadialGradient(900, 410, 40, 900, 520, 1080);
    velvet.addColorStop(0, "#1c4133");
    velvet.addColorStop(0.65, "#0b2721");
    velvet.addColorStop(1, "#071914");
    c.fillStyle = velvet;
    c.fillRect(0, 0, 1800, 1200);
    // Contour lines at the edges recall the expedition maps.
    for (const flip of [false, true]) {
      c.save();
      if (flip) { c.translate(1800, 1200); c.rotate(Math.PI); }
      for (let k = 0; k < 32; k++) {
        const path = new Path2D();
        path.moveTo(-50, 810 - k * 15);
        path.bezierCurveTo(240 - k * 6, 480, -30 - k * 3, 300, 240 - k * 11, 210 - k * 4);
        path.bezierCurveTo(460 - k * 8, 133 - k * 3, 725 - k * 16, 55 - k * 6, 780 - k * 18, -80);
        stroke(path, "#a2c78f1a", k % 5 === 0 ? 2 : 1);
      }
      c.restore();
    }
    for (const edge of [36, 48]) {
      c.strokeStyle = edge === 36 ? gold : "#dfc08a80";
      c.lineWidth = edge === 36 ? 2 : 1;
      c.strokeRect(edge, edge, 1800 - edge * 2, 1200 - edge * 2);
    }
    for (const x of [70, 1730]) for (const y of [70, 1130]) diamond(x, y, 15);
    text("LOVEC VLTAVÍNŮ", 900, 130, "800 40px Condensed, sans-serif", mint, 1300, 9);
    text("PAMĚTNÍ LIST   /   " + (award.trial ? "NA ZKOUŠKU" : "JIŽNÍ ČECHY"), 900, 186, "700 22px Manrope, sans-serif", gold, 1400, 5);
    text(award.title, 900, 320, "italic 110px Georgia, serif", ink);
    const stones = award.stones.slice(0, 3);
    stones.forEach((stone, i) => {
      const x = 900 + (i - (stones.length - 1) / 2) * 510;
      const y = 538;
      const glow = c.createRadialGradient(x, y, 12, x, y, 203);
      glow.addColorStop(0, "#b4e17c58");
      glow.addColorStop(1, "#98d16500");
      c.fillStyle = glow;
      c.fillRect(x - 205, y - 205, 410, 410);
      const path = new Path2D();
      path.arc(x, y, 163, 0, Math.PI * 2);
      stroke(path, "#f7e3a456", 1.5);
      diamond(x, y - 163, 6);
      if (sheet?.naturalWidth) {
        const n = sprite(stone), unit = sheet.naturalWidth / 3;
        c.save();
        c.shadowBlur = 35;
        c.shadowOffsetY = 14;
        c.shadowColor = "#031909cc";
        c.drawImage(sheet, unit * (n % 3), unit * Math.floor(n / 3), unit, unit, x - 138, y - 138, 276, 276);
        c.restore();
      }
      text(stone.name, x, 764, "800 39px Condensed, sans-serif", ink, 465);
      text(stone.locality + "   ·   " + grams(stone.weight) + "   ·   " + stone.quality + " %", x, 808, "600 24px Manrope, sans-serif", soft, 455);
    });
    if (!stones.length) text("Výprava mimo soutěž", 900, 595, "italic 62px Georgia, serif", mint);
    for (const x of [165, 965]) {
      c.fillStyle = "#dec28c66";
      c.fillRect(x, 862, 670, 2);
    }
    diamond(900, 862, 10);
    text(awarded(award.score), 900, 978, "800 92px Condensed, sans-serif", mint);
    const date = new Date(award.date).toLocaleDateString("cs-CZ");
    text("V kolekci " + number(award.total) + "   /   Za umístění ve vitrínách +" + number(award.bonus) + "   /   " + date, 900, 1030, "600 26px Manrope, sans-serif", soft);
    text("NA ZELENÉ VLNĚ    ·    KD SLAVIE    ·    ČESKÉ BUDĚJOVICE", 900, 1112, "700 21px Manrope, sans-serif", gold, 1400, 4);
    const download = node("a");
    download.download = "Lovec-vltavinu-" + award.score + ".png";
    download.href = canvas.toDataURL("image/png");
    document.body.append(download);
    download.click();
    download.remove();
  }
  return { preview, result, savePrint };
})();
