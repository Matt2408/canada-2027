# Overdracht: hoe de site werkt

Dit document beschrijft de site zoals die nu in `main` staat. Waar we naartoe gaan, staat in [PLAN.md](PLAN.md). De werkafspraken staan in [AGENTS.md](../AGENTS.md).

## In het kort

Een persoonlijke reisplanner voor 35 dagen met de camper door West-Canada, met een baby. De site draait op GitHub Pages: https://matt2408.github.io/canada-2027/. Er is geen eigen server en geen bouwstap. Pages publiceert `main` automatisch.

De gegevens staan op drie plekken:

| Plek | Wat | Wie ziet het |
|---|---|---|
| Git (`data/`) | Route, stops, kaartpunten, algemene campinginformatie | Iedereen |
| Firestore | Statussen, vervoer, reisdatums, tijden, dagnotities, boekingen, hotelpunt, eigen activiteiten, taken | Alleen leden, na inloggen |
| Het apparaat | Filter, instellingen, GPX-sporen, kopie van de keuzes | Alleen die browser |

Niet inloggen mag. Dan toont de site de openbare gegevens en de keuzes op het apparaat.

## Een dag op de kaart controleren

Kies een dag en volg de route vanaf de vorige overnachting tot het eindpunt. Bij meerdere nachten op dezelfde plek kunnen begin en einde samenvallen. Controleer dan ook de tussenstops. Vergelijk per filter de stopvolgorde, de ritten en de wandelstukken met de dagweergave. Een parkeerpunt kan afwijken van de bestemming van de wandeling.

De kaart berekent de route met kaartpunten. Google Maps zoekt de plaatsnamen zelf op. Controleer bij een afwijking eerst de geselecteerde dag en het filter, dan `pos`, `park` en `query`. Kijk ook of een kaartpunt van een verblijf is aangepast. Een juiste lijn op de site garandeert geen juiste bestemming in de externe app.

## Bestanden

| Bestand | Rol |
|---|---|
| `index.html` | Opbouw van de pagina en het beveiligingsbeleid (CSP). Een nieuwe externe dienst moet hierin staan. |
| `js/kaart.js` | Kaart, dagplanning, routes, statussen, menu's en verblijven |
| `js/database.js` | Inloggen, synchroniseren, veldregels en het tegenhouden van persoonlijke gegevens |
| `js/voorbereiden.js` | Voorbereiden: activiteiten, dagnotities, taken, boekingslijst, kosten en reservekopie |
| `js/firebase.js` | Gebundelde Firebase SDK. Niet met de hand wijzigen. |
| `js/excel.js` | Leest het werkboek in de browser |
| `css/site.css` | Alle vormgeving |
| `data/route.json` | Dagen, stops, locaties en verbindingen |
| `data/kaart.json` | Voorbeelddag, geografie, correcties op kaartpunten (`kaartpunten`) en `gids`: campings, activiteiten, contacten en campinginformatie |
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
| `leden` | Google-adres in kleine letters | Bepaalt wie toegang heeft. Alleen te beheren in Firebase. |
| `keuzes` | `<dag>_<stop-ID>` | `status` (0 Definitief, 1 Concept, 2 Idee), `vervoer` (`walk` of `camper`) |
| `verblijven` | Eerste dag van het verblijf | `id`, `status`, `checkIn`, `checkOut`, `fee`, `site`, `ref`, `paid`, `deadline`, `cancel`, `info`, `opent` (reserveren vanaf) |
| `punten` | `stay-<stop-ID>` | `name`, `pos`: hotel of aangepast kaartpunt van een verblijf |
| `planning` | `reis` | `start`, `version`, `times`, `statuses`, `notes` |
| `activiteiten` | `eigen-…` | Eigen activiteit: `dag`, `naam`, `type`, `pos`, `zoek` (naam voor Google Maps), `notitie`, `link`, `minuten` |
| `activiteiten` | `<oorspronkelijke dag>_<stop-ID>` | Aanpassing op de vaste route: `dag` (verplaatst), `weg` (verborgen), `notitie` |
| `taken` | Willekeurige code | `tekst`, `gereed`, `datum`, `bedrag` |

**Voorbereiden.** `mergeActivities` legt de eigen activiteiten en aanpassingen over de dagen uit `route.json`. De bron verandert niet. Een eigen of verplaatste activiteit komt op de plek met de minste omweg. Openingsdagen van reserveringen staan in `gids.reserveren` in `data/kaart.json` (`opent`: vaste dag, `vooraf`: maanden vóór aankomst). Het scherm toont ze als "nog nakijken" tot iemand bij het verblijf zelf een datum invult. Alleen de status Geboekt of Bevestigd telt als geboekt; Gekozen niet.

**Reservekopie.** Via Voorbereiden is de hele gedeelde planning als bestand te downloaden en terug te zetten. Terugzetten overschrijft documenten uit het bestand en verwijdert niets. De ledenlijst zit er niet in.

**Synchroniseren.** Wijzigingen verschijnen direct op het andere apparaat. Bij de eerste koppeling van een apparaat gelden de gedeelde waarden; alleen wat daar ontbreekt, wordt vanaf het apparaat toegevoegd. Is de site al geopend, dan worden wijzigingen zonder verbinding bewaard en later gedeeld. De site zelf openen vraagt verbinding.

**Persoonlijke gegevens.** Namen, woonadressen, geboortedatums en creditcardgegevens horen niet in de database. De site houdt teksten tegen met een reeks van 13 of meer cijfers, een IBAN, een kaartcode, of de naam of het e-mailadres van het ingelogde account. Andere namen en adressen herkent de site niet. De regels weigeren onbekende velden en lange cijferreeksen.

**Regels wijzigen.** Pas `firestore.rules` aan en laat de eigenaar de tekst plakken in Firebase bij Firestore, tabblad Rules, en op Publish klikken. Git publiceert de regels niet. Publiceer regels voor een nieuw veld vóórdat de site dat veld gaat schrijven.

**Een veld toevoegen** raakt vier plekken: `stayRules` of `shareable` in `js/database.js`, het formulier `stayForm` en `shareStay` in `js/kaart.js`, `firestore.rules` en de tabel hierboven.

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

1. Controleer de kaartversie, de opeenvolgende dagnummers en de grenzen van elk verblijf. Controleer ook de datumnotatie bij een maandwissel. De import zet numerieke Excel-datums om en laat tekstwaarden staan.
2. Controleer vanaf rij 4 de activiteit-ID’s in Q. Rijen zonder ID worden overgeslagen en dubbele ID’s stoppen de import. De lijst met verblijven eindigt bij de eerste lege cel in N. De tijden staan in een apart blok onder `Stop-ID` met dag, stop-ID en tijd in A, B en C.
3. Bekijk het bestand lokaal onder **Reisgegevens**. Vergelijk de aantallen in het deelvenster met wat je verwacht. Sluit een verouderd bestand met **Bestand sluiten**. Opnieuw delen kan recentere gedeelde waarden vervangen.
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

Afstanden in km en duur in minuten zijn optioneel. Ontbrekende getallen worden `null`. De controle zoekt naar dubbele sleutels, ontbrekende dagen, onbekende locaties en enkele patronen van privégegevens. Lees ook vrije tekst, titels en de diff handmatig. Kopieer geen originele HTML, scripts, bijlagen of voorbeeldmails naar de openbare site. Geef tabelinhoud als tekst weer.

### Grenzen van de huidige back-end

De reiscode zit nu alleen in de bronexport. De huidige site gebruikt onder meer `planning/reis`, keuzes per dag en stop, lokale sleutels per pad en een eigen formaat voor reservekopieën. Twee reizen kunnen daardoor dezelfde sleutels gebruiken. Importeer de tabellen niet rechtstreeks als gedeelde documenten.

Ontwerp vóór de koppeling een migratie met terugweg voor de bestaande reis. Controleer per reis het lidmaatschap, de kaartversie, lokale opslag, wachtende wijzigingen en de bestemming van herstelbestanden. Houd bestaande ID’s herkenbaar. Test met gelijke dag- en stopcodes in twee reizen dat lezen, wijzigen en herstellen beperkt blijven tot de juiste reis. Pas regels, client en herstelcontrole samen aan. De huidige regels en verzamelingen zijn in deze overdracht ongewijzigd.

## Opslag op het apparaat

Alle sleutels in `localStorage` beginnen met `roadbook:<pad>:`. Daarna volgt `statuses`, `travel`, `addresses` (hotel en kaartpunten), `filter`, `roadopts`, `tracks.1` (GPX), `geo-4-…` (berekende routes), `db` (welke verzamelingen gekoppeld zijn) en `dbwacht` (wachtende wijzigingen). **GPX-sporen, filter en route-instellingen worden niet gedeeld.**

## Bij een routewijziging

Houd de stop-ID’s stabiel. Bij een andere volgorde, overnachting of stop-ID moeten `revision` en de kaartversie in het privéwerkboek samen omhoog. Controleer ook de sleutels die afhangen van de dag of de eerste nacht. Een nieuwe versie verplaatst bestaande keuzes en verblijven niet vanzelf. Maak vooraf een migratieplan als sleutels veranderen. Deel de bijgewerkte planning pas na controle van de aansluitende dagen en alle filters.

## Externe diensten

| Dienst | Waarvoor | Wat gaat erheen |
|---|---|---|
| `routing.openstreetmap.de` | Routes en afstanden, hooguit één aanvraag per seconde | Kaartpunten, ook van een ingevuld hotel |
| `tiles.openfreemap.org` | Kaarttegels | Het kaartgebied in beeld |
| `nominatim.openstreetmap.org` | Plaats zoeken, alleen na een tik op "Zoek plaats" | De ingetypte plaatsnaam |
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

Loop na een wijziging van route of planning alle 35 dagen met de drie filters door. Het eindpunt van een dag is het beginpunt van de volgende. Test wijzigingen aan de database met de Firebase-emulator en fictieve gegevens, nooit met de echte planning.
