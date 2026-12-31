# Lovec vltavínů: Na zelené vlně — Reborn 5.4.2

## Lidé v krajině · sestavení 45

Lovec při změně směru brzdí a přenáší váhu. Při běhu se mění délka kroku, pohyb paží i poloha batohu. Když sebere vltavín na poli, skloní se, poklekne a prohlédne si nález. Pohyb hráče tuto krátkou animaci kdykoli přeruší. V režimu omezeného pohybu se pokleknutí vynechá.

Václav a lesník se při setkání otočí a pozdraví. Hlídky se rozhlížejí, dávají prostor pro průchod a po ztrátě kontaktu se vracejí na trasu. Franta na Malši nese složku a při pronásledování uhýbá. Karel se po sprintu zastaví a opře o kolena. Hlasy ani dialogy se nepřehrávají. Zvuk došlapu se řídí povrchem, rychlostí, vzdáleností a stranou kroku.

Hra používá fotografické pózy v 2D pohledu shora, stín podle siluety a směrové osvětlení. Podoba postav vychází z původních herních archů. Podklady pro nové pózy a portréty jsou v [dokumentaci postav](docs/POSTAVY.md).

## Traktor a auto · sestavení 44

Traktor v Chlumu jezdí podél dvou brázd. Na souvrati zpomalí, plynule zatočí a při výjezdu znovu zrychlí. Při práci zůstávají v půdě stopy pneumatik. Auto u Malše projíždí mezi indiciemi a obrací se mimo viditelnou část nábřeží. Obě vozidla zohledňují polohu a směr pohybu chodce. Nechte jim prostor k zabrzdění. Po uvolnění cesty řidič krátce počká a rozjede se. Dotyk se stojícím vozidlem neodebere nález.

Rychlost řídí zrychlení, brzdná dráha a zakřivení trasy. Otáčení kol vychází z ujeté vzdálenosti. Natočení karoserie využívá dostupné fotografické pohledy na vozidlo. Sklon reaguje na rychlost, zatáčení a nerovnosti. Zvuk motoru reaguje na zatížení i vzdálenost od hráče. Přepínač **Zvuk hry** ho vypíná spolu s ostatními zvuky.

Při načtení starší výpravy se poloha vozidla přizpůsobí nové trase. Nová uložení zachovávají i rozjetou rychlost, polohu na křivce a otáčení kol. Herní souřadnice nálezů se nemění.

## Světlo a voda · sestavení 43

V **Nastavení** lze přepnout **Filmové efekty**. Přepínač se ukládá pro příští návštěvu. Pokud má zařízení zapnuté omezení pohybu, nová hra začíná s efekty vypnutými. Při ručním zapnutí v tomto režimu zůstávají voda i oblačnost v klidu a rychlý pohyb se nerozmazává.

- V Chlumu se v kalužích a mokrých brázdách odráží světlo. V Ločenicích zvýrazňuje nízké slunce písek a kamínky.
- Mezi stromy v Nesměni jsou vidět paprsky a poletující pyl. V Besednici se za tmy převaluje opar kolem bagru.
- Na Malši se vlní hladina podél nábřeží. Rychlost a směr vln mění odlesky. Na břehu zůstávají lampy a listy v klidu.

### Jak se vykresluje krajina

Hra používá původní 2D herní souřadnice. Polohy nálezů i průchodnost map zůstaly zachované. Stínování povrchu pracuje s jasem podkladu a výškovým polem z vrstev šumu, které modelují drobný odnos a usazování materiálu. Výška ovlivňuje osvětlení. Nezměnila fyziku pohybu. Odrazy kovu a nerovného terénu vycházejí z rozložení GGX s různou drsností. Model oblačnosti integruje hustotu ve vrstvách. Z pohledu shora je vidět stín mraků a rozptýlené světlo. Barevná křivka se aplikuje na terén a krátká směrová expozice při rychlém pohybu ponechává ovládací prvky ostré.

Malše využívá samostatný fragmentový shader WebGL 2 v pomocné paměti. Na zařízeních bez hardwarové podpory používá náhradní výpočet vln na procesoru. Hlavní obraz vykresluje Canvas 2D. Pro práci s pixely musí prohlížeč načítat herní podklady ze stejného původu. Pro místní spuštění ze složky použijte níže uvedený server.

## Fotorealistická výprava · sestavení 42

Spusťte hru na [GitHub Pages](https://rostakr.github.io/lovecvltavinu/). Pro místní spuštění použijte v kořeni projektu příkaz `node tools/serve-publish.mjs 4173 . /` a otevřete [localhost](http://127.0.0.1:4173/). Hra si po prvním úspěšném načtení uloží podklady pro offline hraní.

- Pohyb ovládají šipky, WASD, joystick nebo klepnutí do terénu. Shift zrychlí krok.
- Mezerník provede akci u cíle. R spustí radar. Klepnutí na odhalený kámen spojí příchod a sběr.
- B nebo batoh otevře sbírku. Esc slouží k návratu nebo pozastavení.
- V nabídce lze projít trasu, vypnout navigaci či efekty a zkontrolovat rozehranou sbírku.

[Podklady a grafika](docs/FOTOREALISTICKA_VYPRAVA.md)

## Předchozí vývoj

Pokračující vydání vycházející z opraveného balíčku 5.4.1. Na výslovné rozhodnutí vlastníka nahrazuje v repozitáři Staraverze větev vývoje 6.2.0.

## Opraveno
- všechny levely se znovu vykreslí;
- fungují traktory, hlídky, předměty a profily;
- upozornění o krádeži se správně zobrazí a zavře;
- honička v Besednici nezačne pod neprůhledným upozorněním.

## Dokončení ve verzi 5.4.2

- hlavní nabídka funguje jako herní pozvánka na akci Na zelené vlně 2026 a používá její mint/fialový vizuální systém;
- menu jasně vysvětluje cíl: nasbírat nejkrásnější vltavíny a dorazit s nimi do KD Slavie;
- noční Besednice už nevytváří černou vymazanou plochu na neprůhledném canvasu;
- hlavní nabídka je v mobilním landscape režimu celá viditelná a ovladatelná;
- pauza, dialog, minihra a ztráta fokusu bezpečně uvolní dotykový i klávesový pohyb;
- protisměrné klávesy se vyhodnocují správně a mezerník neopakuje akci při podržení;
- staré a poškozené uložené stavy se migrují, omezí na bezpečné hodnoty a neshodí hru;
- Nesměň vynucuje souhlas lesníka před otevřením průzkumného profilu a následné zahrabání řeší samostatnou hold/release minihrou;
- automatické kontroly spouštějí všech pět levelů na desktopu i v obou orientacích iPhonu;
- smoke matrix ověřuje desktop a obě orientace iPhonu v Chromiu i WebKitu jako CI aproximaci Chrome/Safari;
- samostatný offline smoke ověřuje spuštění PWA z cache bez sítě.
- ambientní zvuk lokalit doplňuje lehká procedurální hudební vrstva s odlišným motivem pro každou kapitolu; po návratu do menu pokračuje vlastní menu motiv bez obcházení autoplay omezení prohlížeče;
- save checkpointy chrání dopadení, radarové odhalení, souhlas lesníka, výsledky minihry, Karlův souboj, pending Expertizu/perky/porotu a rozpracovaný výběr kamenů k certifikaci před reload exploity a softlocky;
- kámen rozlišuje `documented` (doložený původ) a `certified` (konkrétní kus odborně certifikovaný); v Chlumu může hráč původ doložit rozhovorem s Václavem;
- po Besednici následuje Expertiza, v níž se vybere jeden až pět konkrétních kamenů, teprve potom perk a cesta do Malše; vitrína nabízí jen certifikované kusy;
- první vstup do Malše skutečně odehraje krátký střet s Frantou a ztrátu certifikační složky; složka nese ID přesně těch kamenů, které byly vybrány při Expertize, a registrace tuto vazbu ověřuje; pozdější honička se týká oddělené kontrolní složky s podklady k Frantovu vzorku;
- certifikované kameny a povinný Besednický ježek jsou chráněné před náhodnou ztrátou při dopadení;
- ze Slávie byli odstraněni cyklisté a policejní patrol; akce ZASTAVIT na Frantu má prioritní dotykově tolerantní dosah a je pokrytá browserovým testem;
- vizuální polish nahrazuje kruhové koruny deterministickými organickými siluetami, uzemňuje NPC/soupeře stínem nezávislým na bob animaci a rozbíjí pravidelnost dlažby Malše/Slávie bez změny kolizí;
- runtime cleanup rozděluje dispatch render fronty, kontextové akční popisky a obrazovkové efekty do menších helperů při zachování stávající Canvas 2D architektury a gameplay pravidel;
- save schema 2 bezpečně převádí starší stavy: flat save na začátku Malše projde Expertizou, zatímco už rozehraná stará Malše zůstane na místě a dostane deterministický certifikační backfill.

## Vývoj a ověření

```sh
npm install
npm test
npm run test:smoke
npm run test:offline
npm run test:visual
```

### Čistý GitHub Pages publish

```sh
npm run build:publish
npm run validate:publish
npm run test:publish
```

`npm run build:publish` vždy znovu vytvoří ignorovaný adresář `dist/` pouze z explicitního seznamu runtime souborů. GitHub Pages nahrává výhradně tento adresář; testy, nástroje a interní dokumentace zůstávají jen ve zdrojovém repozitáři.

Aktuální zjištění, skutečně provedené opravy a neuzavřené release podmínky:
[produkční audit](PRODUCTION_AUDIT.md).

Pro souběžnou práci lze testovacímu serveru zadat vlastní port, například
`PLAYWRIGHT_PORT=4186 npm run test:smoke`. Testy nepřebírají cizí již běžící server.
Při změně distribuovaných souborů je nutné zvýšit revizi `CACHE` v `sw.js`:
základní statické soubory se v rámci jedné revize obsluhují z cache.

Vizuální regression gate pokrývá menu, Expertizu, Chlum, radar, kopání a další referenční scény na desktopu, iPhone portrait a iPhone landscape. Screenshoty se ukládají jako CI artefakty pro kontrolu změn vzhledu.
