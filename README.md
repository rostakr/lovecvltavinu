# Lovec vltavínů: Na zelené vlně — Reborn 5.4.2

## Dokončení výpravy · sestavení 51

[Celá hra](https://rostakr.github.io/lovecvltavinu/) · [Ukázková výstava](https://rostakr.github.io/lovecvltavinu/?slavie=1)

Šestá kapitola pokračuje po registraci u Malše. Ze spodní lišty nabídky ji můžeš otevřít přes **Slavie → Vyzkoušet výstavu**. Pět ukázkových kamenů slouží jen k vyzkoušení sálu. V tomto režimu se neukládá postup, výsledek, poslední vystavená sbírka ani rekord.

### Co se změnilo

V pauze najdeš cíl kapitoly a radu podle toho, jak daleko už jsi. V Nesměni si vybereš tři ze čtyř profilů. Po třetím výkopu zbývá zahrnout zeminu. V Besednici se ježek započte jednou. Před Malší se nabízí vybavení pro závěr hry včetně katalogu výstavy. S katalogem má každá různá zastoupená lokalita hodnotu 850 místo 700 bodů.

Ve Slavii můžeš před odevzdáním porotě zvolit **Upravit vitríny**. Rozmístění zůstane zachované, odměnu za dokončení sálu dostaneš jen jednou. Bodová položka Výprava roste s klesajícími přírůstky. Za 25 000 bodů z cesty dostaneš přibližně 890 bodů u poroty, za 90 000 získáš 1 540, nejvýš lze získat 2 400. Starší pozice přímo u poroty před přidáním sálu i výstava na zkoušku si zachovávají původní stupnici.

Po vyhlášení si stáhni **Pamětní list** ve formátu PNG. Poslední dokončenou výpravu najdeš také v **Rekordech** ve stejném prohlížeči. Ukázka výstavy vlastní pamětní list umožňuje, do rekordů se nezapíše. Při chybě zápisu se objeví upozornění. Pokud se při odchodu z pauzy nepodaří uložit postup, musíš odchod bez uložení potvrdit.

### Od nálezu k porotě

1. V Chlumu může Václav doložit původ kamenů, i když je už máš v batohu. Po Besednici dáš k posouzení až pět kusů. Certifikát potvrzuje pravost. Původ se hodnotí zvlášť.
2. U Malše hledej složku radarem a přihlas sbírku u vstupu. Lupu, fotoarchiv a knihu nálezů můžeš projít v libovolném pořadí. Při kontrole se rozhodni, jestli Frantu ohlásíš rovnou, nebo nejdřív zajistíš kopii ve fotoarchivu.
3. Ve Velkém sále vyber vitrínu přímo ve scéně nebo dojdi k podstavci a použij mezerník. Klepnutí na šipku kompasu navede postavu k dalšímu cíli ve všech kapitolách. V sále funguje také tlačítko **Dojít**.
4. První vitrína zvýrazňuje doložený původ, druhá stav od 75 % a třetí vzácný vltavín nebo ježka. Každá tematická shoda přináší 300 bodů. Stejný kámen může být jen v jedné vitríně. Při výběru už vystaveného kusu jej přesuneš nebo prohodíš s jiným. S jedním či dvěma certifikáty stačí obsadit stejný počet vitrín.
5. U poroty klepni na jednotlivé kameny a prohlédni si jejich hodnocení. Výsledek zohledňuje i práci v terénu a vyřešení případu na nábřeží. Starší výpravy uložené přímo před porotou lze dokončit původním výběrem. Výpravu bez certifikovaných kamenů lze uzavřít mimo soutěž.

### Podklady pro scénu

Dřevěné obložení, parkety, pódium, balkon a světelné rampy vycházejí z [fotografií Velkého sálu KD Slavie](https://www.kdslavie.cz/prostor/velky-sal/). Uspořádání stánků, zelený koberec, porota, postavy a rozmístění exponátů jsou autorským herním návrhem inspirovaným [programem Na zelené vlně 19. září 2026](https://www.kdslavie.cz/akce/na-zelene-vlne/). Fotografie sálu sloužily jako reference. Náhled v nabídce je záběr z herního enginu.

### Provoz

Vlastní scéna `field3d/hall.js` používá stejné souřadnice jako plán pro zařízení bez WebGL 2. Zvuk sálu má samostatné kroky na parketách, odrazy a interiérové ruchy. Zůstává formát uložení 2, verze aplikace 5.4.2 a nový obsah offline mezipaměti `runtime-51`. Rozestavěná expozice se při načtení kontroluje proti certifikovaným ID. Vstup do sálu ani umístění předmětů nevyžadují připojení po dokončení první instalace.


## Světlo po dešti · sestavení 49

Výprava začíná po dešti v Chlumu. V brázdách se odráží ranní světlo, při chůzi v hlíně zůstávají otisky bot a vlna radaru kopíruje povrch pole. V Nesměni pronikají mezi stromy paprsky, v Besednici svítí stožáry nad výkopem. Na nábřeží Malše si můžeš prohlédnout výlohy, plakáty a odrazy domů na vodě.

Kamera míří přes pravé rameno. V horní části obrazovky ukazuje zlatá šipka směr k dalšímu cíli. Na široké obrazovce je nad ní kompas. Směrovou nápovědu lze vypnout v nastavení. Každá z šesti postav má upravený oděv, vybavení a model hlavy. Hra dál používá čtyři pohybové klipy ze sestavení 46.

### Grafické režimy

V nabídce **Nastavení** zapni **3D prostředí** a **Filmové efekty**. Na podporované grafice používá `field3d/optics.js` mezivýsledek s vysokým dynamickým rozsahem, hloubkovou mapu a stínovou mapu slunce. Viditelnost světla se vyhodnocuje ve vzduchu podél paprsku z kamery, jasné plochy vrhají měkkou záři. Pak následuje lokální ztmavení prohlubní, zaostření okolí lovce, převod ACES a barevná korekce pro běžný displej.

Bez rozšíření WebGL 2 `EXT_color_buffer_float` nebo s vypnutými filmovými efekty se scéna kreslí přímo na obrazovku. Softwarové vykreslování má omezené rozlišení a vypnuté stíny. Při systémové volbě omezení pohybu je výchozí nastavení efektů vypnuté. Na telefonu se používá menší stínová mapa a méně vzorků na paprsek. Na pomalejším zařízení lze vypnout filmové efekty a pokračovat ve stejné hře.

Ranní panorama je lokální převod [Kloppenheim 06 (Pure Sky)](https://polyhaven.com/a/kloppenheim_06_puresky) od Grega Zaala a Jaroda Guesta z Poly Haven pod [licencí CC0](https://polyhaven.com/license). Všechny soubory včetně panoramatu jsou zahrnuté v offline revizi 49. Změny nevyžadují nový formát uložené hry.

## Prostorová výprava · sestavení 46

V Chlumu, Ločenicích, Nesměni, Besednici a na Malši se pohybuješ v trojrozměrné krajině. Směr chůze je vztažený ke kameře. Tažením po scéně se rozhlédneš, klepnutím na povrch nebo na odhalený předmět se k němu vydáš. Směrovka ukazuje další cíl i tehdy, když je za zády.

| Ovládání | Akce |
| --- | --- |
| WASD, šipky, levý joystick | Pohyb podle natočení kamery |
| Tažení myší nebo prstem | Otočení a náklon kamery |
| Q a E, kolečko, C | Otočení, vzdálenost, návrat za postavu |
| Shift | Sprint. V honičce se lovec rozběhne automaticky. |
| Mezerník nebo akční tlačítko | Interakce u cíle, jinde radar |
| R, pravé tlačítko myši | Radar |
| B, Esc | Sbírka, pauza |

Nastavení **3D prostředí** se ukládá mezi návštěvami. Na zařízení bez WebGL 2 se spustí klasické zobrazení. Přepnout lze také parametrem `?view=2d` či `?view=3d`. Oba pohledy sdílejí postup, sbírku, úkoly i rekordy. První návštěva potřebuje připojení k síti, aby se uložily soubory pro další hraní offline. Vykreslování běží lokálně. Nabídky, deník, rozhovory a minihry zůstávají v českém rozhraní nad scénou.

### Postavy a prostředí

- Každá postava má vlastní geometrii oblečení, vybavení a 21 kloubů. [Původ pohybových dat a úprava klipů](field3d/mocap.md) popisují záznamy chůze, běhu, předklonu a postávání. Došlap, pozdravy a rozhlížení doplňuje program. Hra nepoužívá záznam mimiky ani individuální snímání každého herce.
- Převod souřadnic je 42 původních jednotek na metr. Hráč i vozidla používají shodnou výškovou síť. Plánování cesty obchází pevné překážky. Řidiči používají vlastní brzdnou dráhu a oblouky. Modely měst i přírody jsou výtvarnou interpretací jižních Čech.
- Povrchy používají barevné a normálové mapy. Při zapnutých filmových efektech slunce vrhá stíny, tráva se hýbe, hladina se vlní a při rychlém otáčení kamery se obraz mírně rozmaže. Na mobilu se v řece odráží obloha, na výkonnějších zařízeních i okolní stavby. Adaptivní rozlišení snižuje zatížení grafiky.

### Soubory a licence

[Three.js r169](https://github.com/mrdoob/three.js/tree/r169) je zabalený lokálně s funkcí `mergeGeometries` pod [licencí MIT](field3d/three-license.txt). Vstupem sestavení byl export `three` jako `window.T3` a funkce z `three/examples/jsm/utils/BufferGeometryUtils.js` jako `window.join3D`. Použitý balíčkovač byl esbuild 0.25.0 s přepínači `--bundle --format=iife --minify --target=es2020`.

Pro terén a světlo byly do WebP převedeny [materiály Poly Haven s licencí CC0](https://polyhaven.com/license). Jde o [půdu](https://polyhaven.com/a/brown_mud_leaves_01), [lesní podrost](https://polyhaven.com/a/forest_floor), [štěrk](https://polyhaven.com/a/gravelly_sand), [louku](https://polyhaven.com/a/aerial_grass_rock), [dlažbu](https://polyhaven.com/a/cobblestone_floor_08), [kůru](https://polyhaven.com/a/bark_willow_02), [kámen](https://polyhaven.com/a/rock_face_03) a [oblohu](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky). Atlas větví, trávy a kapradí byl vytvořen pro hru pomocí generátoru obrázků. Obličeje používají vlastní arch ze sestavení 45.

### Kontroly

`npm run test:3d` ověřuje pět venkovních scén i šestou kapitolu ve Slavii, pohyb strojů, kostru, ovládání kamery, sběr, návrat do hry, chování kompasu, otisky bot, vykreslení radaru a dostupnost klasického pohledu bez WebGL 2. `npm run test:smoke`, `npm run test:visual` a původní zkoušky pohybu explicitně vybírají klasický pohled kvůli porovnávání obrazových souřadnic a referenčních snímků. `npm run test:offline` a `npm run test:publish` používají běžné nastavení hry.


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
