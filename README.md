# West-Canada · Routekaart

Dagplanning en kaart voor een camperreis. De openbare gegevens bevatten dagnummers en locaties. De kalender en reserveringen zijn alleen te zien na inloggen of na het kiezen van een eigen bestand.

## Openen

Gebruik GitHub Pages vanaf de hoofdmap van de goedgekeurde branch. Lokaal werkt `python -m http.server 8000 --bind 127.0.0.1` vanuit deze map. Open vervolgens http://127.0.0.1:8000. De browser laadt twee JSON-bestanden en JavaScript-modules via HTTP.

## Eén bron per gegeven

- Bewerk verblijven, betalingen, aankomst- en vertrektijden in één privéwerkmap op het blad Verblijven. De datum in B2 op het activiteitenblad bepaalt de reisdatums. Gebruik M op Routeplanning voor dagnotities en N op het activiteitenblad voor de activiteitstatus. Houd de ID in Q bij de activiteit.
- Kies via Privé het actuele Excel-bestand. De site leest een momentopname in het geheugen. Kies na wijzigingen opnieuw het bestand. De downloadbare privé-JSON is een reservekopie. Verwerken en downloaden gebeurt lokaal. Herlaad om terug te keren naar de openbare versie.
- De kaart gebruikt de locaties, wegen en volgorde in `data/route.json`. Contacten van campings, geografie en de voorbeeldroute staan in `data/kaart.json`. Bij nieuwe stops of gewijzigde verblijven hoort een gecontroleerde kaartwijziging. De werkmap wordt nooit automatisch gepubliceerd.
- De kaart vraagt voor de weergave kaarttegels en voor routeberekening coördinaten op bij externe diensten. Privévelden worden niet meegestuurd. Routeberekening en straten kun je in de legenda uitzetten. Google Maps ontvangt de gekozen route als je de link opent.

## Activiteiten en route

- Elke activiteit is Definitief, Concept of Idee. De filters lopen op: Definitief, daarna ook Concept, daarna alles. Tik op een activiteit om de status te wijzigen. Die keuze blijft op dit apparaat en gaat voor op het werkboek. In het werkboek tellen Bevestigd als Definitief, Optioneel als Concept en andere waarden als Idee. Afvaller blijft verborgen.
- Google Maps volgt het gekozen filter, met de plaatsnaam uit `query`. Zonder `query` gaan de coördinaten mee. Alternatieven met de status Idee tellen niet mee in de route of de link.
- Ligt een activiteit ver van de weg, geef de locatie dan `park` met de coördinaten van de parkeerplaats. De autoroute op de kaart gebruikt dat punt. De kaart toont `pos`.
- Op een dag met dezelfde camping lopen we naar activiteiten binnen de ingestelde afstand (standaard 2 km enkele reis). Is het verder, dan gaat de camper mee. Per activiteit kun je dit zelf kiezen. Die keuze blijft op dit apparaat.
- Vindt de routedienst geen weg naar een activiteit, dan slaat de berekende route alleen die stop over. De stop blijft in de lijst van Google Maps.
- Een alternatief dat op Concept of Definitief staat, komt op de plek met de minste omweg.
- Velden bij een locatie: `shuttle` (`true`, of het ID van de overstapplaats). Velden bij een stop: `from` (`night` of `start`: te voet vanaf die camping), `with` (te voet vanaf die stop), `foot` (km lopen, enkele reis), `detour` (minuten extra rijden) en `offroad` (km van de weg). Veld bij een dag: `mode` voor het vervoer van de hele dag.
- `python tools/meten.py` werkt `foot`, `detour` en `offroad` bij na een wijziging van kaartpunten of campings, bijvoorbeeld `python tools/meten.py 11` voor dag 11.
- Openbare campinginformatie staat in `gids.campinfo` in `data/kaart.json`, met de officiële pagina als bron. Zet er geen eigen boeking of reisdatum bij.
- De Uber-knop op dag 1 stuurt het ingevulde hoteladres pas naar Uber als je erop tikt.

## Gedeelde planning

- Na inloggen met Google via Privé delen leden statussen, vervoerskeuzes, reisdatums, tijden, dagnotities, alle boekingsgegevens van verblijven en het hotelpunt. De gegevens staan in Firestore, niet in Git. Zonder inloggen blijft de site werken met de openbare gegevens en de keuzes op het apparaat.
- Namen, woonadressen, geboortedatums en creditcardgegevens horen niet in de database. `js/database.js` houdt teksten tegen met een kaartnummer, IBAN, kaartcode of de naam of het e-mailadres van het ingelogde account. Andere namen en adressen herkent de site niet. `firestore.rules` weigert onbekende velden en lange cijferreeksen.
- Een gekozen Excel- of JSON-bestand blijft lokaal, tot je in het menu kiest voor "Deel deze gegevens".
- Toegang: voeg in Firebase in de verzameling `leden` een document toe met het Google-adres in kleine letters als document-ID. Zet die adressen nooit in Git.
- Na een wijziging van `firestore.rules` plak je de inhoud opnieuw in Firebase bij Firestore, tabblad Regels. Dit gebeurt niet automatisch.
- `js/firebase.js` is de gebundelde Firebase SDK (Apache-2.0). Wijzig dit bestand niet met de hand.

## Onderhoud

Voer `python tools/controleren.py` uit vóór commit of upload. Lees altijd de wijzigingen na. De controle herkent geen willekeurige persoonsgegevens in vrije tekst. Houd ook testbestanden buiten Git.

Ontwerp en kaartlogica staan los van de gegevens. De huidige geografische grenzen, specifieke veerverbindingen en enkele dagregels zijn afgestemd op West-Canada. Pas die bij een andere reis apart aan.
