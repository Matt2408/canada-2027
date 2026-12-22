# Overdracht: hoe de site werkt

Dit document beschrijft de site zoals die nu in `main` staat. Waar we naartoe gaan, staat in [PLAN.md](PLAN.md). De werkafspraken staan in [AGENTS.md](../AGENTS.md).

## In het kort

Een persoonlijke reisplanner. De eerste reis is 35 dagen met de camper door West-Canada, met een baby. Volgende reizen werken op dezelfde manier. De kaart staat op `index.html`, de voorbereiding op `voorbereiden.html` (alleen na inloggen). Achter beide adressen kiest `?reis=<code>` een andere reis; zonder code is het West-Canada. De site draait op GitHub Pages: https://matt2408.github.io/canada-2027/. Er is geen eigen server en geen bouwstap. Pages publiceert `main` automatisch.

De gegevens staan op drie plekken:

| Plek | Wat | Wie ziet het |
|---|---|---|
| Git (`data/`) | Route, stops, kaartpunten, algemene campinginformatie | Iedereen |
| Firestore | Alle voorbereiding: statussen, vervoer, reisdatums, tijden, notities, boekingen, activiteiten, taken, kosten, instellingen en andere reizen | Alleen leden, na inloggen |
| Het apparaat | Filter, instellingen, GPX-sporen, kopie van de keuzes | Alleen die browser |

Zonder inloggen toont de kaart van West-Canada de openbare gegevens en de keuzes op het apparaat. Voorbereiden en andere reizen vragen altijd een login.

## Een dag op de kaart controleren

Kies een dag en volg de route vanaf de vorige overnachting tot het eindpunt. Bij meerdere nachten op dezelfde plek kunnen begin en einde samenvallen. Controleer dan ook de tussenstops. Vergelijk per filter de stopvolgorde, de ritten en de wandelstukken met de dagweergave. Een parkeerpunt kan afwijken van de bestemming van de wandeling.

De kaart berekent de route met kaartpunten. Google Maps zoekt de plaatsnamen zelf op. Controleer bij een afwijking eerst de geselecteerde dag en het filter, dan `pos`, `park` en `query`. Kijk ook of een kaartpunt van een verblijf is aangepast. Een juiste lijn op de site garandeert geen juiste bestemming in de externe app.

## Bestanden

| Bestand | Rol |
|---|---|
| `index.html` | Opbouw van de pagina en het beveiligingsbeleid (CSP). Een nieuwe externe dienst moet hierin staan. |
| `js/kaart.js` | Kaart, dagplanning, routes, statussen, menu's en verblijven |
| `js/database.js` | Inloggen, synchroniseren, veldregels en het tegenhouden van persoonlijke gegevens |
| `voorbereiden.html`, `js/planner.js`, `css/planner.css` | De voorbereidingssite met alle schermen, vensters en opslag per veld |
| `js/voorbereiden.js` | Gedeeld door kaart en voorbereiding: activiteit en dagnotitie bewerken, plaats zoeken |
| `js/reis.js` | Gedeelde rekenregels: reiscode, reis opbouwen uit overnachtingen, dagen verschuiven, gidstabellen lezen |
| `js/iconen.js` | Alle iconen |
| `js/firebase.js` | Gebundelde Firebase SDK. Niet met de hand wijzigen. |
| `js/excel.js` | Leest het werkboek in de browser |
| `css/site.css` | Alle vormgeving |
| `data/route.json` | Dagen, stops, locaties en verbindingen |
| `data/kaart.json` | Voorbeelddag, geografie, correcties op kaartpunten (`kaartpunten`) en `gids`: campings, activiteiten, contacten en campinginformatie |
| `data/wereld.json` | Landgrenzen voor reizen buiten West-Canada (Natural Earth, publiek domein) |
| `.nojekyll` | Zorgt dat Pages de tabellen in `docs/reizen/` als tekst aanbiedt. Niet verwijderen. |
| `firestore.rules` | Toegangsregels van de database |
| `tools/controleren.py` | Controle vóór elke commit |
| `tools/meten.py` | Meet loopafstanden en extra rijtijd |

`.gitignore` is een toelatingslijst: Git negeert elk bestand dat er niet in staat. Voeg een nieuw bestand daar bewust toe.

## Route en stops (`data/route.json`)

- `revision` is de kaartversie. Reisdatums en tijden uit de database gelden alleen als `planning.version` gelijk is.
- `locations`: naam, type, `pos` (breedte, lengte) en `query` (de plaatsnaam voor Google Maps). Verder `park` (parkeerpunt voor de autoroute) en `shuttle` (`true`, of het ID van de overstapplaats).
- `days[].stops` is de route van de dag. `days[].other` zijn alternatieven.
- Een stop kan hebben: `from` (`night` of `start`: te voet vanaf die camping), `with` (te voet vanaf die stop), `foot` (km lopen, enkele reis), `detour` (minuten extra rijden) en `offroad` (km van de weg; de controle keurt dit af).
- `days[].mode` geldt voor het vervoer van de hele dag, zoals `uber` op dag 1.
- Stop-ID's zijn vaste sleutels. De database gebruikt ze ook. Hernoem of hergebruik ze nooit.

## Gedrag van de planning

- **Status:** elke activiteit is Definitief, Concept of Idee. De filters lopen op: Definitief, daarna ook Concept, daarna alles. In het werkboek tellen Bevestigd als Definitief en Optioneel als Concept. Afvaller blijft verborgen tenzij een eigen status voor die dag en stop voorrang krijgt.
- **Alternatieven:** met de status Idee staan ze buiten de route. Op Concept of Definitief komen ze op de plek met de minste omweg.
- **Lopen of camper:** op een dag met dezelfde camping lopen we binnen de ingestelde afstand (1, 2 of 3 km enkele reis, standaard 2). Daarboven gaat de camper mee. Per activiteit is dit zelf te kiezen.
- **Onbereikbare stop:** de berekende route slaat alleen die stop over en toont een melding. De stop blijft in de Google Maps-link.
- **Google Maps:** de knop volgt het gekozen filter en gebruikt plaatsnamen, geen coördinaten. De limiet is 9 tussenstops.
- **Uber:** de knop op dag 1 stuurt het hoteladres pas naar Uber als je erop tikt.

De belangrijkste functies in `js/kaart.js`: `statusItem` (status bepalen), `displayDay` (selectie per filter), `dayPlan` (volgorde en vervoer), `insertStop` (minste omweg), `skipUnreachable` (stop overslaan), `mapActions` (Google Maps-link), `databaseData` (gedeelde gegevens verwerken), `composeVault` (reisdatums samenstellen) en `openStay` (verblijf tonen en bewerken).

## Back-end: Firebase

Het project heet `canada-2027-8635c`. We gebruiken Firestore en inloggen met Google. De instellingen in `js/database.js` zijn openbaar. De beveiliging zit in de regels en de ledenlijst.

| Verzameling | Document-ID | Inhoud |
|---|---|---|
| `leden` | Google-adres in kleine letters | Bepaalt wie toegang heeft, tot alle reizen. Alleen te beheren in Firebase. |
| `reizen` | Reiscode | Instellingen: `naam`, `plaats`, `pos`, `valuta`, `koers` (1 euro in de reisvaluta), `budget` (euro), `soorten`, `groepen`, `vervoer` (`camper` of `auto`), `archief` |
| `keuzes` | `<dag>_<stop-ID>` | `status` (0 Definitief, 1 Concept, 2 Idee), `vervoer` (`walk` of `camper`) |
| `keuzes` | `<dag>_gids-<bron>` | Idee uit de reisgids op Misschien: `status` 2. Een keuze mag leeg worden, maar bij West-Canada niet verdwijnen. |
| `verblijven` | West-Canada: eerste dag. Andere reis: ID van de plek | `id`, `status`, `checkIn`, `checkOut`, `fee`, `site`, `ref`, `paid`, `deadline`, `cancel`, `info`, `opent` (reserveren vanaf) |
| `punten` | `stay-<stop-ID>` | `name`, `pos`, `zoek`: hotel, andere camping of aangepast kaartpunt |
| `planning` | `reis` | `start`, `version`, `times`, `statuses`, `notes` |
| `activiteiten` | `eigen-…`, uit Snel kiezen `eigen-gids<bron>` | Eigen activiteit: `dag`, `naam`, `type`, `pos`, `zoek` (naam voor Google Maps), `notitie`, `link`, `minuten`, `bron` (code uit de reisgids) |
| `activiteiten` | `<oorspronkelijke dag>_<stop-ID>` | Aanpassing op de vaste route: `dag` (verplaatst), `weg` (verborgen), `notitie` |
| `activiteiten` | `<dag>_gids-<bron>` | Idee uit de reisgids met "Niet voor ons" weggelegd: `weg`. Terugzetten verwijdert het document. |
| `taken` | Willekeurige code, `advies-<id>` of `gids-<bron>` | `tekst`, `gereed`, `datum`, `bedrag`, `groep`, `info` |
| `opties` | `<stop-ID>_<plek>` of `eigen-…` | Plekken vergelijken: `verblijf`, `naam`, `plus`, `let`, `keus` (1 tot 3), `link` |
| `kosten` | Willekeurige code | `naam`, `soort`, `bedrag`, `valuta`, `betaald`, `datum` |
| `dagen` | Dagnummer | `titel`: eigen naam van de dag |
| `plekken` | Willekeurige code | Alleen bij andere reizen. Overnachting: `naam`, `type` (`camp` of `bed`), `pos`, `zoek`, `nachten`, `volgorde`, `link`, `notitie` |

**Meerdere reizen.** West-Canada staat in de hoofdverzamelingen, zodat bestaande gegevens op hun plek blijven. Elke andere reis heeft dezelfde verzamelingen onder `reizen/<code>/`. Gelijke dag- en stopcodes in twee reizen raken elkaar daardoor niet. Ook de opslag op het apparaat is per reis gescheiden.

**Een reis zonder vaste route.** `buildTrip` in `js/reis.js` maakt de dagen uit `plekken`: de volgorde en het aantal nachten bepalen alles. Bij een wijziging berekent `dayMap` waar elke dag naartoe gaat en verplaatst `moveDays` activiteiten, statussen, tijden, notities en dagnamen mee, in één opdracht aan de database.

**Voorbereiden.** `mergeActivities` legt de eigen activiteiten en aanpassingen over de dagen. De bron verandert niet. Een eigen of verplaatste activiteit komt op de plek met de minste omweg. Openingsdagen van reserveringen staan in `gids.reserveren` in `data/kaart.json` (`opent`: vaste dag, `vooraf`: maanden vóór aankomst). Het scherm toont ze als "nog nakijken" tot iemand bij het verblijf zelf een datum invult. Alleen de status Geboekt of Bevestigd telt als geboekt; Gekozen niet. Velden bewaren zodra je ze verlaat. Komen er intussen gegevens binnen, dan wacht het scherm tot je klaar bent met typen.

**Snel kiezen.** Het scherm `#kiezen`, of `#kiezen/<dag>` voor één dag, toont alles waar nog een keuze nodig is (`undecided`): ideeën uit de gids en stops op de vaste route die nog Idee zijn. Bij een idee maakt Ja een activiteit met een vaste code, zodat twee telefoons samen één activiteit maken. Zonder `pos` opent het formulier. Bij een routestop zet Ja de status op Concept en verbergt Nee de stop. Ongedaan maken werkt tot je het scherm verlaat. De volgorde is het `advies` en daarna de dag.

**Plaats zoeken.** De site zoekt eerst rond de route van de gekozen dag en de dag ervoor (`dayBox`). Veel namen, zoals Beaver Lake, komen in Canada vaker voor. Zonder treffer in de buurt zoekt ze vanzelf verder. Met **Zoek verder weg** kan dat ook zelf.

**Reservekopie.** Bij Instellingen is de hele planning van één reis als bestand te downloaden en terug te zetten (`reisplanner/2`, met de reiscode). Een kopie van een andere reis wordt geweigerd. Oude kopieën (`canada-reservekopie/1`) werken nog bij West-Canada. Terugzetten overschrijft documenten uit het bestand en verwijdert niets. De ledenlijst zit er niet in.

**Synchroniseren.** Wijzigingen verschijnen direct op het andere apparaat. Bij de eerste koppeling van een apparaat gelden de gedeelde waarden; alleen wat daar ontbreekt, wordt vanaf het apparaat toegevoegd. Is de site al geopend, dan worden wijzigingen zonder verbinding bewaard en later gedeeld. De site zelf openen vraagt verbinding.

**Persoonlijke gegevens.** Namen, woonadressen, geboortedatums en creditcardgegevens horen niet in de database. De site houdt teksten tegen met een reeks van 13 of meer cijfers, een IBAN, een kaartcode, of de naam of het e-mailadres van het ingelogde account. Andere namen en adressen herkent de site niet. De regels weigeren onbekende velden en lange cijferreeksen.

**Regels wijzigen.** Pas `firestore.rules` aan en laat de eigenaar de tekst plakken in Firebase bij Firestore, tabblad Rules, en op Publish klikken. Git publiceert de regels niet. Publiceer regels voor een nieuw veld vóórdat de site dat veld gaat schrijven.

**Een veld toevoegen** raakt het scherm in `js/planner.js`, `firestore.rules` en de tabel hierboven. Bij een verblijf ook `stayRules` in `js/database.js` en het formulier `stayForm` en `shareStay` in `js/kaart.js`. Zijn de regels nog niet gepubliceerd, dan toont Voorbereiden de melding "Nieuwe regels nodig" en blijven de bestaande onderdelen werken.

**De SDK opnieuw bundelen** (nu versie 13.5.1). Installeer `firebase` en `esbuild` buiten de repository en maak `entry.js`:

```js
export {initializeApp} from 'firebase/app';
export {getAuth,onAuthStateChanged,signInWithPopup,signOut,GoogleAuthProvider} from 'firebase/auth';
export {initializeFirestore,getFirestore,persistentLocalCache,persistentMultipleTabManager,collection,doc,onSnapshot,setDoc,writeBatch,deleteField,deleteDoc,terminate,clearIndexedDbPersistence} from 'firebase/firestore';
```

```bash
npx esbuild entry.js --bundle --minify --format=esm --target=es2022,safari16 --legal-comments=none --outfile=firebase.js
```

## Excel en privé-JSON

Het werkboek dient om gegevens één keer over te zetten en als reservekopie. De site leest het in de browser. Er gaat pas iets online na een klik op "Deel deze gegevens". Dat vervangt de gedeelde waarden. Zolang een bestand geladen is, gaan de waarden uit dat bestand op dat scherm voor.

Het bestand moet bij de route passen: dezelfde `revision`, dagen en verblijven. De indeling die `js/excel.js` verwacht:

- **Activiteiten…**: startdatum in B2, status in N, activiteit-ID in Q
- **Routeplanning**: dagnotities in M
- **Verblijven**: kaartversie in N1 en per verblijf de kolommen A tot en met N

### Van werkboek naar gedeelde planning

1. Controleer de kaartversie, de opeenvolgende dagnummers en de grenzen van elk verblijf. Controleer ook de datumnotatie bij een maandwissel. De import leest Excel-datums en ook tekst zoals `15 mei 2030` of `15-05-2030` (dag eerst). Bedragen mogen CAD of een punt voor duizendtallen bevatten.
2. Controleer vanaf rij 4 de activiteit-ID’s in Q. Rijen zonder ID worden overgeslagen en dubbele ID’s stoppen de import. De lijst met verblijven eindigt bij de eerste lege cel in N. De tijden staan in een apart blok onder `Stop-ID` met dag, stop-ID en tijd in A, B en C.
3. Kies het bestand bij **Voorbereiden, Instellingen, Excel overzetten**. De site toont per verblijf wat er verandert, wat niet te lezen is en welke kolommen of tabbladen ze niet kent. Er wordt pas iets bewaard na **Zet over**. Daarna leest de site de database terug en meldt ze of alles gelijk is. Alleen bekijken zonder te delen kan op de kaart onder **Reisgegevens**. Sluit een verouderd bestand met **Bestand sluiten**. Bij Voorbereiden gaat Excel voor en blijven tijden, notities en velden staan die alleen op de site zijn ingevuld. Delen via de kaart vervangt de hele planning.
4. Controleer na het delen zonder geladen bestand wat een tweede ingelogd apparaat ziet. Bij een afwijkende activiteit kan een eigen keuze voor de combinatie van dag en stop de geïmporteerde status overschrijven.

**Privé-JSON downloaden** exporteert het geladen bestand uit dit tabblad. Latere wijzigingen in Firestore komen niet automatisch terug in Excel of die download. Gebruik deze export dus niet als volledige reservekopie van de gedeelde planning.

## Reisbronnen

Elke map onder `docs/reizen/` bevat één openbare reis. De mapnaam is de stabiele reiscode. Gebruik kleine letters, cijfers en verbindingsstreepjes. Kies een unieke code, ook bij een volgend bezoek aan dezelfde bestemming. De titels en controles horen bij de reis. Het formaat bevat geen vaste bestemming, aantal dagen, vervoermiddel of type verblijf.

Maak voor een nieuwe reis drie lege tabellenbestanden met één voorbeelddag. Het commando weigert een bestaande map te overschrijven.

```bash
python tools/reisbronnen.py docs/reizen/voorbeeld --nieuw
```

Vervang de voorbeelddag en vul de tabellen in. Laat bij een reis zonder campings de kop en scheidingsregel van Kandidaten staan. Gebruik één rij per regel en geen verticale streep in een cel. Houd de kolomnamen gelijk. Controleer en bekijk de export vanuit de hoofdmap van het project.

```bash
python tools/reisbronnen.py docs/reizen/west-canada
python tools/reisbronnen.py docs/reizen/west-canada --json
```

De tweede opdracht schrijft `reisbronnen/1` met `reis` en vijf lijsten naar standaarduitvoer. Alleen tabelrijen gaan mee. Inleidingen zijn leeswijzers. Bewaar geen tweede export in Git. Deze uitvoer is geen Firestore-reservekopie.

| Lijst | Sleutel binnen de reis | Koppeling |
|---|---|---|
| `dagen` | `dag` vanaf 1 | Koppel aan de dagweergave en laat eigen notities intact. |
| `activiteiten` | `bron` als tekst | Vergelijk met `gids.acts[][0]` als tekst. Zoek binnen de dag in `stops` en `other` via `locations[id].sourceId` of anders het stop-ID. Neem bij geen of meerdere treffers niets automatisch over. |
| `verblijven` | `stop` en `dag` | Controleer de stop op de eerste dag van het verblijf. Haal de einddag uit de actuele route. |
| `kandidaten` | `stop` en `plek` | Locatiegebonden opties. Bewaar letters en voorloopnullen. Vul het privéveld `site` nooit vanuit de kandidatenlijst. |
| `acties` | `id` | Suggestie voor een taak. De dag geeft het verband met de route aan en is geen vervaldag. |

Bij een activiteit is `kenmerk` optioneel, met komma's ertussen: `Wow`, `Hidden gem`, `Voor kinderen` of `Regen`. Andere woorden keurt de controle af. `advies` is `Must do`, `Aanrader`, `Optioneel` of `Overslaan` en bepaalt de ronde in Snel kiezen. Bij Overslaan begint `aandachtspunt` met de reden. `pos` is het kaartpunt als `breedte,lengte` en `zoek` de naam voor Google Maps. Vul ze samen in. Neem bij een boottocht of gondel het vertrekpunt. `waarom` zegt in één of twee zinnen wat er bijzonder is, `aandachtspunt` waar je op let. Begin een titel met een plaatsnaam die op de kaart te vinden is en zet de rest achter ` - `. De site zoekt op het eerste deel. Kies voor `bron` een nieuwe code en hergebruik geen oude.

Afstanden in km en duur in minuten zijn optioneel. Ontbrekende getallen worden `null`. De controle zoekt naar dubbele sleutels, ontbrekende dagen, onbekende locaties en enkele patronen van privégegevens. Lees ook vrije tekst, titels en de diff handmatig. Kopieer geen originele HTML, scripts, bijlagen of voorbeeldmails naar de openbare site. Geef tabelinhoud als tekst weer.

### Hoe de site de tabellen gebruikt

`js/planner.js` haalt de drie bestanden van West-Canada op en `readTables` leest de rijen. Vaste taak-ID's (`advies-…`, `gids-…`) en het veld `bron` voorkomen dubbele voorstellen. De filterknoppen (`traits`) lezen `kenmerk`, `hulpmiddel` en `minuten`. Meer knoppen tegelijk maken de lijst korter. Bij stops van de vaste route hoort de gidsregel met dezelfde `sourceId`. Een weggelegd idee telt nergens meer mee en is te vinden onder Weggelegd, ook voor de ander. Een volgende reis kan ook zonder tabellen. Wil je er wel een gids bij, breid dan het laden in `js/planner.js` uit met de map van die reiscode.

## Opslag op het apparaat

Alle sleutels in `localStorage` beginnen met `roadbook:<pad>:`. Bij een andere reis dan West-Canada komt daar de reiscode achter. Daarna volgt `statuses`, `travel`, `addresses` (hotel en kaartpunten), `filter`, `roadopts`, `tracks.1` (GPX), `geo-4-…` (berekende routes), `db` (welke verzamelingen gekoppeld zijn) en `dbwacht` (wachtende wijzigingen). **GPX-sporen, filter en route-instellingen worden niet gedeeld.**

## Bij een routewijziging

Houd de stop-ID’s stabiel. Bij een andere volgorde, overnachting of stop-ID moeten `revision` en de kaartversie in het privéwerkboek samen omhoog. Controleer ook de sleutels die afhangen van de dag of de eerste nacht. Een nieuwe versie verplaatst bestaande keuzes en verblijven niet vanzelf. Maak vooraf een migratieplan als sleutels veranderen. Deel de bijgewerkte planning pas na controle van de aansluitende dagen en alle filters.

## Externe diensten

| Dienst | Waarvoor | Wat gaat erheen |
|---|---|---|
| `routing.openstreetmap.de` | Routes en afstanden, hooguit één aanvraag per seconde | Kaartpunten, ook van een ingevuld hotel |
| `tiles.openfreemap.org` | Kaarttegels | Het kaartgebied in beeld |
| `nominatim.openstreetmap.org` | Plaats zoeken, alleen na een tik op Zoek | De ingetypte plaatsnaam, het gebied rond de dag en het adres van de site. Zonder dat adres weigert de dienst de aanvraag (`referrerPolicy`). |
| Google Firebase | Inloggen en gedeelde planning | Zie de tabel hierboven |
| Google Maps en Uber | Pas na een tik op de link | De route of het hoteladres |

## Lokaal openen en testen

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000. Voer vóór elke commit uit:

```bash
python tools/controleren.py
```

Test een wijziging in de voorbereiding met twee ingelogde apparaten en met twee reizen. Loop na een wijziging van route of planning alle 35 dagen met de drie filters door. Het eindpunt van een dag is het beginpunt van de volgende. Test wijzigingen aan de database met de Firebase-emulator en fictieve gegevens, nooit met de echte planning.
