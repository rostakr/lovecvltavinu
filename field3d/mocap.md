# Zachycení pohybu postav

Ve hře používáme pohybové záznamy jednoho člověka ze [souboru 02 laboratoře CMU Graphics Lab](https://mocap.cs.cmu.edu/search.php?subjectnumber=2). Jde o pohyb těla přenesený na stejnou kostru u všech rolí. Pohled směrem k hráči, pozdrav a přizpůsobení kroku terénu řídí hra. Prsty ani mimika obličeje nemají vlastní záznam.

| Klip | Záznam | Výřez při 120 sn./s | Snímky ve hře při 30 sn./s |
| --- | --- | --- | --- |
| Chůze | [02_01](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/002/02_01.bvh) | cyklus 132–264 | 33 |
| Běh | [02_03](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/002/02_03.bvh) | cyklus 48–140 | 23 |
| Postávání | [02_06](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/002/02_06.bvh) | uklidnění v závěru pokusu 2111–2235, plynule vpřed a zpět | 110 |
| Sehnutí a sebrání předmětu | 02_06 | 1–233, před zdvižením paže nad hlavu | 59 |

První snímek BVH má index 0. Slouží jako kalibrační T-póza. Převod využívá rotace kloubů ve světovém prostoru vzhledem k této póze, zkrácený řetězec páteře, přepočet na proporce postav a korekci sklonu hlavy. Převzorkování zahrnuje časové vyhlazení a prolnutí konců cyklů. Postup vpřed a průměrný směr chůze určuje ve hře postava. Záznam zachovává přenos váhy, svislý pohyb i letovou fázi běhu. Výšku pánve ovlivňuje nejnižší bod chodidla. U sebrání se pravá ruka nejvíce přiblíží k zemi ve snímku 35.

## Data

Klasický skript `mocap.js` poskytuje `window.FieldMotion`. Pole `names`, `parents` a `offsets` určují pořadí kloubů, indexy rodičů a lokální posuny v metrech. Kostra má 21 kloubů, osu Y vzhůru, směr pohledu +Z a levou paži v klidu T-pózy podél +X.

Každý klip v `clips` má `frames` snímků, vzorkovací frekvenci `fps`, dobu `duration` v sekundách, `speed` v metrech za sekundu a příznak `loop`. Pole `q` obsahuje lokální jednotkové kvaterniony XYZW od indexu `4 * (21 * snímek + kloub)`. Pole `root` obsahuje pozici pánve XYZ vzhledem k povrchu od indexu `3 * snímek`. Tato pozice nahrazuje výchozí posun pánve. Smyčka nezahrnuje opakovaný poslední snímek.

## Zdroj a podmínky užití

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

[CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) umožňuje užití dat ve hrách včetně komerčních projektů. Samotné záznamy ani jejich převody se nesmějí samostatně přeprodávat. [Převod do BVH, Bruce Hahne, cgspeed](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/READMEFIRST.txt) nepřidává další omezení. Herní soubor obsahuje pouze upravené pózy potřebné pro tyto čtyři pohyby.
