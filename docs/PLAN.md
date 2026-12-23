# Plan: stand, besluiten en vervolg

Werk dit bestand bij in elke pull request. Zo weet de volgende, mens of AI, waar we staan. Hoe de site werkt, staat in [OVERDRACHT.md](OVERDRACHT.md).

## Doel

Samen met z'n tweeën deze en volgende reizen voorbereiden en onderweg gebruiken, vanaf de telefoon, zonder Excel. Gebruiksvriendelijk, modern en overzichtelijk, binnen de bestaande stijl.

## Werkwijze voor elk gesprek

Begin iedere projectchat op de nieuwste `main`. Lees eerst [AGENTS.md](../AGENTS.md), daarna dit plan en [OVERDRACHT.md](OVERDRACHT.md). Controleer open pull requests op overlap. Leg besluiten uit alle gesprekken hier vast en beschrijf de werking in de overdracht. Maak geen losse overdrachten. Controleer ook de diff en de tekst van de pull request op persoonsgegevens, adressen, reisdatums, reserveringsdetails en betaalgegevens. Een voorstel in een chat krijgt pas de status ‘Live’ na controle op `main`.

## Stand

| Fase | Inhoud | Status |
|---|---|---|
| 1 | Drie statussen, Uber op dag 1, campinginformatie, plaatsnamen in Google Maps | Live |
| 2 | Route breekt niet op één stop, logische volgorde, lopen of camper | Live |
| 3 | Gedeelde planning met Google-login | Live. Inloggen en delen werken volgens de eigenaar; het echte Excel-bestand is nog niet getest. |
| 4 | Voorbereiden op de site zelf | Live. Vervangen door fase 5. |
| 5 | Eigen voorbereidingssite voor elke reis, ter vervanging van Excel | Live. Werkt volledig zodra de eigenaar `firestore.rules` heeft gepubliceerd. |
| 6 | AllTrails zonder handwerk | Vervallen. De eigenaar regelt wandelsporen buiten de site. |
| 7 | Kiezen op de routekaart, Snel kiezen per dag met foto's, nieuwe reis uit Excel, tekst plakken | Live |
| 8 | Foto's kiezen, taken per dag, elke stop op de kaart aanpasbaar, filters passend op elk scherm, 134 extra wandelingen en uitkijkpunten | Live |
| 9 | Google Maps-route met stops op de telefoon, dagpaneel met je vinger omhoog en omlaag vegen | Live. De Maps-app op de telefoon controleert de eigenaar nog. |
| 10 | Kaartje bij Snel kiezen toont alleen de definitieve route en de huidige activiteit, Idee heet Grabbelbak | Live |
| 11 | Snel kiezen: kleur per keuze en een kaartje waarop je kunt zoomen | Klaar voor controle door de eigenaar |

## Wat je ingelogd kunt

Alles staat op `voorbereiden.html`. Zonder inloggen is daar niets te zien. Wijzigingen worden direct bewaard en gedeeld.

- **Overzicht:** aftellen, voortgang en wat nu te doen is, op datum
- **Dagen:** naam van de dag, activiteiten met status en tijd, notitie en overnachting
- **Verblijven:** te boeken, aangevraagd of geboekt, alle boekingsgegevens, advies per camping en een eigen top drie van plekken
- **Snel kiezen:** per dag alle aanraders naast elkaar, met foto's, wat je ziet, waarom wel of niet, kosten, omweg en links. Bovenaan staat een strook met alle dagen, onderaan de routekaart van die dag. Dat kaartje toont alleen de definitieve route en de activiteit in beeld, en je kunt erop zoomen. Elke keuze heeft een doorschijnende kleur: Definitief lichtgroen, Concept oranje, Grabbelbak grijs en Nee zwart. Kies Nee, Grabbelbak, Concept of Definitief en je gaat door naar de volgende. Blader door de foto's met de pijlen, de kleine foto's of door te vegen, en tik voor groot beeld.
- **Grabbelbak:** alles bij elkaar wat jullie later kiezen. Maak die leeg vóór vertrek, zodat er alleen Definitief en Concept overblijft.
- **Activiteiten:** 483 ideeën uit de reisgids, met per idee een advies, waarom het bijzonder is en waar je op let. Filteren op advies, Wow, Hidden gem, Voor kinderen, Bij regen, Met de buggy en Tot 45 minuten. Met één tik in de planning zetten, wegleggen met "Niet voor ons", of zelf iets toevoegen
- **Tekst plakken:** plak een reisverslag van een website die kopiëren toestaat. De site herkent slaapplekken en activiteiten, zoekt ze op en laat je alles nakijken voordat er iets wordt bewaard.
- **Taken:** elke taak kan bij een dag horen en een uiterste datum hebben. Bekijk ze op datum, per dag of per lijst. Bij een dag zelf staan de taken en voorstellen van die dag. Bij een taak kies je met één tik 3 maanden, 1 maand of 1 week vooraf.
- **Kosten:** soorten, twee valuta, wisselkoers en budget
- **Instellingen:** naam, startdatum, valuta, lijsten, reservekopie, Excel eenmalig overzetten en nieuwe reizen
- **Nieuwe reis:** uit een Excel-bestand of leeg. Leeg vraagt alleen naam, bestemming en startdatum. Daarna voeg je overnachtingen toe en maakt de site zelf de dagen, de route en de kaart. Andere volgorde of meer nachten: activiteiten, tijden en notities schuiven mee.

Op de routekaart kun je ingelogd bijna hetzelfde:

- De vierde kolom **Voorstellen** toont alles waar nog geen keuze over is, met foto, uitleg en de afstand tot de route. Filteren kan op Must do, Aanrader, Wandeling, Uitzicht en meer.
- Status met één tik, met **Ongedaan maken**. Ook een dag eerder of later zetten, een tijd invullen of een plek toevoegen door lang op de kaart te drukken.
- Ook een ferry, tankstop of rit is aan te passen: tijd en notitie. Een pauze, rit of klus kun je overslaan. Is het hotel nog niet gekozen, dan staat er **Hotel nog te kiezen** met een knop om het in te vullen.
- Op de telefoon veeg je het dagpaneel omhoog of omlaag. Tikken op het streepje werkt ook nog.
- Onder de dag staat **Route per stuk openen**: elk stuk van de route als eigen Google Maps-link.
- De dagkiezer filtert op Nog kiezen, Must do open, In de grabbelbak, Nog leeg, Rijdagen en Op één plek.

## Wat nog ontbreekt

- Bij West-Canada zijn de volgorde van de dagen en het aantal nachten vast. Dat blijft een aanpassing in `data/route.json` met een nieuwe `revision`. Een andere camping op dezelfde nachten kiezen kan wel.
- Er is geen automatische back-up van Firestore. Download af en toe zelf een reservekopie bij Instellingen.
- Iedereen in de ledenlijst ziet alle reizen. Toegang per reis bestaat niet.
- Een nieuwe reis heeft geen reisgids met voorstellen, alleen eigen ideeën en wat je uit Excel of tekst haalt.
- Tekst plakken werkt met vaste herkenning, zonder AI-dienst. Losse namen zonder soortwoord, zoals alleen "Bryggen" midden in een zin, mist de site. Die voeg je op het nakijkscherm zelf toe.
- Bijhouden wie wat heeft gewijzigd

De route in `data/route.json` blijft de openbare basis van West-Canada, zodat de kaart zonder inloggen blijft werken. Andere reizen staan alleen in Firestore.

## Besluiten van de eigenaar

- Alles van route, campings en boekingen mag in de database. Naam, adres en creditcardgegevens niet.
- Google Maps gebruikt plaatsnamen, geen coördinaten, zodat stops onderweg herkenbaar en makkelijk te verwijderen zijn.
- De Google Maps-knop volgt het gekozen filter.
- De vier kolommen: Voorstellen (nog geen keuze), Grabbelbak (kiezen we later, heette eerst Idee), Concept (back-up, als het uitkomt) en Definitief (moeten we doen). Vóór vertrek gaat alles uit de grabbelbak naar een van de andere twee of weg.
- De routekaart is de plek om te kiezen of iets op de route past. Bij een voorstel staat genoeg om direct te kiezen, zonder zelf te zoeken.
- GPX en AllTrails zijn van de site gehaald.
- Op dag 1 gaan we met Uber naar het hotel.
- Naar een activiteit rijden we met de camper, daar parkeren we en wandelen we. Alleen wat dichtbij is, lopen we vanaf de camping.
- Voorbereiden kan alleen na inloggen en werkt voor elke reis op dezelfde manier. De site vervangt het Excel-bestand.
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

- Google Maps-route met stops op de telefoon van de eigenaar. De link is getest als iPhone en als computer in Chromium, niet in de Maps-app zelf.
- Herkent Google Maps elke plaatsnaam? Vooral dag 8, 12, 15, 23, 28 en 31.
- Kaartpunt van Okanagan Lake North (dag 31): bronnen spreken elkaar tegen.
- Parkeerplaats van Moul Falls (dag 15): afgeleid uit de kaart, niet bevestigd.
- Parkeren met de camper bij de Inner Harbour in Victoria (dag 4)
- Lengte van de camper. Honeymoon Lake past het best bij hooguit ongeveer 8,2 m.
- Safari op iPhone: inloggen en delen, ook op de voorbereidingssite
- Een nieuwe reis uit het eigen Excel-voorbeeld van de eigenaar. Getest met twee fictieve bestanden: het lege voorbeeld van de site en de kolommen van het bestaande werkboek. Andere kolommen meldt de site.
- Het echte Excel-bestand overzetten. De site toont vooraf de verschillen en wat niet te lezen is, en leest daarna de database terug. Getest met fictieve bestanden.
- Controleer de openingsmomenten per park opnieuw bij de beheerder. De eerdere lijst was deels gebaseerd op zoekresultaten. Neem geen algemene termijn over zonder de parkregels te controleren.
- Bow Valley Parkway (dag 23): in 2026 was het deel tussen Banff en Johnston Canyon van mei tot eind juni en in september dicht voor auto's. Rijd naar de camping via Castle Junction en controleer de regels voor 2027.
- Johnston Canyon (dag 23): het werk aan de rotswand krijgt een tweede periode. Controleer of de kloof tijdens de reis open is.
- Nairn Falls (dag 12, staat op de route): het uitkijkplatform is door een storm beschadigd.
- Maligne Canyon en de weg naar Mount Edith Cavell waren in december 2026 nog gesloten.
- De nieuwe activiteiten zijn in december 2026 opgezocht, vooral bij parkbeheerders, toeristenbureaus en reisblogs. Reddit en Instagram waren niet rechtstreeks te lezen. Controleer seizoen, prijs en regels voor een baby vóór je boekt.
- De adviezen Must do, Aanrader, Optioneel en Overslaan zijn een redactionele keuze op uitzicht, omweg, haalbaarheid met een jong kind en overlap. Pas ze aan als jullie anders kiezen.
- De kaartpunten bij de ideeën komen uit OpenStreetMap, de Canadese plaatsnamenlijst en wandelsites. Ze zijn alleen op afstand tot de route nagekeken. Een startpunt kan er dus een paar honderd meter naast liggen. Bij 37 ideeën ontbreekt het punt, onder andere bij Kalamalka Lake Viewpoint (dag 31).
- De controle op ontbrekende wandelingen en uitkijkpunten (december 2026) vergeleek de lijst met de wandelpagina's van Parks Canada voor alle zeven nationale parken, BC Parks, Vancouver Trails, 10Adventures (600 routes met beoordeling), Komoot, Wikivoyage en regionale toeristenbureaus. AllTrails en TripAdvisor staan automatisch uitlezen niet toe en zijn niet vergeleken. Compleet is zo'n lijst nooit. Grens: ongeveer 10 km of 4 uur. Bekende langere tochten staan erin als Overslaan, of met een omkeerpunt.
- Van de 410 wandelingen, uitkijkpunten en watervallen hebben er 342 een foto. Bij de rest was geen vrij te gebruiken foto van de plek zelf te vinden. Sommige foto's tonen de omgeving of het uitzicht, niet het pad.
- Trophy Meadows (dag 14) was in september 2026 dicht vanwege grizzly's.
- Knox Mountain Drive (dag 31) was in 2026 lang dicht voor auto's. De Trout Creek Trestle (dag 32) krijgt reparaties.
- Lake O'Hara werkt met een loting. Toegangsregels voor Joffre Lakes in 2027 zijn nog niet bekend.

## Reisvoorbereiding voor deze en volgende reizen

De openbare inhoud uit drie eerdere HTML-bestanden staat nu in herbruikbare tabellen. De latere campinganalyse vult de eerdere gids aan. De huidige route bepaalt de verblijven. Bij de gewijzigde tussenstop blijft de bestaande stopcode `hat` behouden. De oude voorwaarden zijn vervallen.

| Bron | Inhoud | Op de site |
|---|---|---|
| [Boekingsplan](reizen/west-canada/BOEKINGSPLAN.md) | 19 verblijven met controles en alternatieven, 12 acties | Advies bij het verblijf. Een actie wordt pas een taak na een tik. |
| [Campingkeuzes](reizen/west-canada/CAMPINGKEUZES.md) | 30 kandidaten op 10 locaties met pluspunt en controle per plek | "Plekken vergelijken" bij het verblijf. De voorkeur staat los van het geboekte plaatsnummer. |
| [Reisgids](reizen/west-canada/REISGIDS.md) | 35 dagideeën en 569 gidsregels inclusief varianten en logistiek | Dagidee bij de dag. Van de gidsregels staan er 483 als idee bij Activiteiten. De rest staat al op de route of is logistiek. |

De site leest deze tabellen rechtstreeks. Een gidsregel komt pas op de kaart nadat iemand hem kiest. De meeste ideeën hebben al een kaartpunt. Zonder kaartpunt vraagt de site om de plaats. Ritten, ferry's en rust staan onder de soort Praktisch en worden hooguit een taak. Oude bevestigingen, tijden, bedragen, correspondentie en persoonsgegevens zijn weggelaten. Beschouw routes, geschiktheid en toegangsregels als aanwijzingen die opnieuw controle vragen.

## Eerdere versies

Losse reisgidsen, kaartprototypes en oude werkboeken zijn momentopnamen. Gebruik voor de huidige werking de code op `main` en voor gedeelde keuzes de ingelogde site. Controleer verschillen privé voordat je een bestand opnieuw deelt. Zie [Excel en privé-JSON](OVERDRACHT.md#excel-en-privé-json).
