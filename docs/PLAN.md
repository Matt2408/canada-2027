# Plan: stand, besluiten en vervolg

Werk dit bestand bij in elke pull request. Zo weet de volgende, mens of AI, waar we staan. Hoe de site werkt, staat in [OVERDRACHT.md](OVERDRACHT.md).

## Doel

Samen met z'n tweeën de reis voorbereiden en onderweg gebruiken, vanaf de telefoon. Gebruiksvriendelijk, modern en overzichtelijk, binnen de bestaande stijl.

## Werkwijze voor elk gesprek

Begin iedere projectchat op de nieuwste `main`. Lees eerst [AGENTS.md](../AGENTS.md), daarna dit plan en [OVERDRACHT.md](OVERDRACHT.md). Controleer open pull requests op overlap. Leg besluiten uit alle gesprekken hier vast en beschrijf de werking in de overdracht. Maak geen losse overdrachten. Controleer ook de diff en de tekst van de pull request op persoonsgegevens, adressen, reisdatums, reserveringsdetails en betaalgegevens. Een voorstel in een chat krijgt pas de status ‘Live’ na controle op `main`.

## Stand

| Fase | Inhoud | Status |
|---|---|---|
| 1 | Drie statussen, Uber op dag 1, campinginformatie, plaatsnamen in Google Maps | Live |
| 2 | Route breekt niet op één stop, logische volgorde, lopen of camper | Live |
| 3 | Gedeelde planning met Google-login | Live. Inloggen en delen werken volgens de eigenaar; het echte Excel-bestand is nog niet getest. |
| 4 | Voorbereiden op de site zelf | Gebouwd. Live na samenvoegen én publiceren van `firestore.rules`. |
| 5 | AllTrails zonder handwerk | Gepland |

## Wat je ingelogd al kunt

- De status en het vervoer van een bestaande activiteit wijzigen
- Een boeking bijwerken: status, tijden, prijs, plaats, boekingsnummer, betaalstatus, voorwaarden en details
- Het hotel en kaartpunten van verblijven invullen
- Een activiteit toevoegen, wijzigen, verplaatsen naar een andere dag of verwijderen
- Dagnotities, tijden en de startdatum bewerken
- Taken bijhouden, zien wat nog geboekt moet worden en de kosten optellen
- Een reservekopie downloaden en terugzetten

## Wat nog ontbreekt

- Overnachtingen of de volgorde van dagen wijzigen. Dit blijft een aanpassing in `data/route.json` met een nieuwe `revision`.
- Er is geen automatische back-up van Firestore. Download af en toe zelf een reservekopie via Voorbereiden.
- Bijhouden wie wat heeft gewijzigd

De route in `data/route.json` blijft de openbare basis. Eigen activiteiten staan als aanvulling in Firestore, zodat de site zonder inloggen blijft werken.

## Fase 5: AllTrails

De gebruiker plakt alleen de link van een wandeling. De wandellijn komt waar mogelijk uit OpenStreetMap. GPX toevoegen blijft mogelijk.

## Besluiten van de eigenaar

- Alles van route, campings en boekingen mag in de database. Naam, adres en creditcardgegevens niet.
- Google Maps gebruikt plaatsnamen, geen coördinaten, zodat stops onderweg herkenbaar en makkelijk te verwijderen zijn.
- De Google Maps-knop volgt het gekozen filter.
- Op dag 1 gaan we met Uber naar het hotel.
- Naar een activiteit rijden we met de camper, daar parkeren we en wandelen we. Alleen wat dichtbij is, lopen we vanaf de camping.
- De eigenaar controleert zelf en geeft akkoord voordat iets in `main` komt.

## Uitgangspunten voor route en campings

- De route en de verdeling van de nachten zijn vrijwel definitief. Bespreek wijzigingen eerst, inclusief het effect op de volgende dag en vaste aansluitingen. Een alternatief blijft een optie tot er een besluit is.
- Gebruik voor de openbare kaart dagnummers. Houd het ontwerp bruikbaar op telefoon en desktop en vermijd een tweede, handmatig bijgehouden dagplanning.
- Beoordeel activiteiten op uitzicht, natuur en haalbaarheid met een jong kind. Vermeld bij wandelingen of een buggy volstaat of een draagzak nodig is. Neem eerder afgewezen activiteiten niet stilzwijgend opnieuw op.
- Voor campings in nationale parken is een eerste selectie gemaakt. Bewaar per camping maximaal drie voorkeuren met onderbouwing in de privéplanning. Controleer per plek de toegangsweg, maximale voertuiglengte, ruimte voor de uitschuifbare zijkant, vlakke ondergrond, stroom en afstand tot verkeer en open water. Een kaart of review geeft geen uitsluitsel over de pasvorm.

### Controles voor de voorbereidingslijst

Houd drie vragen uit elkaar. Past de plek bij het voertuig en het gezin? Wanneer accepteert de beheerder aanvragen voor de gewenste verblijfsduur? Heeft de beheerder de keuze bevestigd? Een voorkeur, prijs of open loket is op zichzelf geen bevestiging.

Controleer bij de beheerder of een vaste openingsdag, een voortschrijdend venster, een loting of alleen aankomst ter plaatse geldt. Noteer bron, controlemoment en lokale tijdzone privé. Reken het tijdstip om naar Nederlandse tijd met de zomertijd van beide locaties. Vraag bij een minimumverblijf expliciet naar een uitzondering voor één nacht en houd een alternatief aan tot er antwoord is.

## Nog te controleren

- Herkent Google Maps elke plaatsnaam? Vooral dag 8, 12, 15, 23, 28 en 31.
- Kaartpunt van Okanagan Lake North (dag 31): bronnen spreken elkaar tegen.
- Parkeerplaats van Moul Falls (dag 15): afgeleid uit de kaart, niet bevestigd.
- Parkeren met de camper bij de Inner Harbour in Victoria (dag 4)
- Lengte van de camper. Honeymoon Lake past het best bij hooguit ongeveer 8,2 m.
- Safari op iPhone: inloggen en delen
- Controleer de openingsmomenten per park opnieuw bij de beheerder. De eerdere lijst was deels gebaseerd op zoekresultaten. Neem geen algemene termijn over zonder de parkregels te controleren.
- Lake O'Hara werkt met een loting. Toegangsregels voor Joffre Lakes in 2027 zijn nog niet bekend.

## Reisvoorbereiding voor deze en volgende reizen

De openbare inhoud uit drie eerdere HTML-bestanden staat nu in herbruikbare tabellen. De latere campinganalyse vult de eerdere gids aan. De huidige route bepaalt de verblijven. Bij de gewijzigde tussenstop blijft de bestaande stopcode `hat` behouden. De oude voorwaarden zijn vervallen.

| Bron | Overgedragen | Volgende stap op de site |
|---|---|---|
| [Boekingsplan](reizen/west-canada/BOEKINGSPLAN.md) | 19 verblijven met controles en alternatieven, 12 acties | Toon voorstellen bij Voorbereiden. Laat een lid zelf een taak aanmaken. |
| [Campingkeuzes](reizen/west-canada/CAMPINGKEUZES.md) | 30 kandidaten op 10 locaties met pluspunt en controle per plek | Toon de vergelijking bij het verblijf. Houd voorkeur en toewijzing apart. |
| [Reisgids](reizen/west-canada/REISGIDS.md) | 35 dagideeën en 209 gidsregels inclusief varianten en logistiek | Toon de toelichting bij de dag en koppel alleen gecontroleerde activiteiten aan de kaart. |

De tabellen en de [export](OVERDRACHT.md#reisbronnen) zijn klaar voor integratie. De site leest ze nog niet. Oude bevestigingen, tijden, bedragen, correspondentie en persoonsgegevens zijn weggelaten. Beschouw routes, geschiktheid en toegangsregels als aanwijzingen die opnieuw controle vragen.

### Volgorde van de integratie

1. Kies een vaste reiscode per reis. Maak eerst de scheiding tussen reizen in de site en de database aantoonbaar met twee fictieve reizen. Behoud de bestaande route, gedeelde keuzes en reservekopieën.
2. Koppel de openbare tabellen alleen-lezen. Controleer alle broncodes en toon verschillen vóór een import. Bij routeversie 2 hebben 65 van 209 gidsregels een overeenkomstige stop op dezelfde dag. Beoordeel de overige 144 afzonderlijk. Voorkom dubbele ritten, automatische herplaatsing van afvallers en ongewenste nieuwe kaartpunten.
3. Laat leden bewust voorstellen overnemen. Controleer dat herhalen geen taken verdubbelt of privékeuzes overschrijft. Test per reis de filters, kosten, rechten, export en het herstel van een reservekopie in de emulator.

## Eerdere versies

Losse reisgidsen, kaartprototypes en oude werkboeken zijn momentopnamen. Gebruik voor de huidige werking de code op `main` en voor gedeelde keuzes de ingelogde site. Controleer verschillen privé voordat je een bestand opnieuw deelt. Zie [Excel en privé-JSON](OVERDRACHT.md#excel-en-privé-json).
