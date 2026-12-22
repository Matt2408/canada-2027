# Plan: stand, besluiten en vervolg

Werk dit bestand bij in elke pull request. Zo weet de volgende, mens of AI, waar we staan. Hoe de site werkt, staat in [OVERDRACHT.md](OVERDRACHT.md).

## Doel

Samen met z'n tweeën de reis voorbereiden en onderweg gebruiken, vanaf de telefoon. Gebruiksvriendelijk, modern en overzichtelijk, binnen de bestaande stijl.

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

## Nog te controleren

- Herkent Google Maps elke plaatsnaam? Vooral dag 8, 12, 15, 23, 28 en 31.
- Kaartpunt van Okanagan Lake North (dag 31): bronnen spreken elkaar tegen.
- Parkeerplaats van Moul Falls (dag 15): afgeleid uit de kaart, niet bevestigd.
- Parkeren met de camper bij de Inner Harbour in Victoria (dag 4)
- Lengte van de camper. Honeymoon Lake past het best bij hooguit ongeveer 8,2 m.
- Safari op iPhone: inloggen en delen
- Openingsdagen voor reserveringen, gevonden via zoekresultaten en niet op de officiële pagina nagekeken: Illecillewaet en Snowforest 13 januari, Green Point 15 januari, Kicking Horse 19 januari, Banff 22 januari, Whistlers 26 januari 2027. BC Parks opent ongeveer drie maanden vooraf.
- Lake O'Hara werkt met een loting. Toegangsregels voor Joffre Lakes in 2027 zijn nog niet bekend.

## Documenten uit eerdere gesprekken

Bij het samenvoegen stonden alleen `README.md` en `AGENTS.md` in Git. Overdrachten die alleen in ChatGPT of op een computer staan, zijn hier niet verwerkt. Voeg nieuwe informatie toe aan dit bestand of aan `OVERDRACHT.md` en maak geen losse overdrachten. Haal vooraf persoonsgegevens, reisdatums en boekingen eruit: deze repository is openbaar.
