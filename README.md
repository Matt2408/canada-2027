# West-Canada · Routekaart

Dagplanning en kaart voor een camperreis. De openbare gegevens bevatten dagnummers en locaties. De kalender en reserveringen zijn alleen te zien na het kiezen van een eigen bestand.

## Openen

Gebruik GitHub Pages vanaf de hoofdmap van de goedgekeurde branch. Lokaal werkt `python -m http.server 8000 --bind 127.0.0.1` vanuit deze map. Open vervolgens http://127.0.0.1:8000. De browser laadt twee JSON-bestanden en JavaScript-modules via HTTP.

## Eén bron per gegeven

- Bewerk verblijven, betalingen, aankomst- en vertrektijden in één privéwerkmap op het blad Verblijven. De datum in B2 op het activiteitenblad bepaalt de reisdatums. Gebruik M op Routeplanning voor dagnotities en N op het activiteitenblad voor de activiteitstatus. Houd de ID in Q bij de activiteit.
- Kies via Privé het actuele Excel-bestand. De site leest een momentopname in het geheugen. Kies na wijzigingen opnieuw het bestand. De downloadbare privé-JSON is een reservekopie. Verwerken en downloaden gebeurt lokaal. Herlaad om terug te keren naar de openbare versie.
- De kaart gebruikt de locaties, wegen en volgorde in `data/route.json`. Contacten van campings, geografie en de voorbeeldroute staan in `data/kaart.json`. Bij nieuwe stops of gewijzigde verblijven hoort een gecontroleerde kaartwijziging. De werkmap wordt nooit automatisch gepubliceerd.
- De kaart vraagt voor de weergave kaarttegels en voor routeberekening coördinaten op bij externe diensten. Privévelden worden niet meegestuurd. Routeberekening en straten kun je in de legenda uitzetten. Google Maps ontvangt de gekozen route als je de link opent.

## Onderhoud

Voer `python tools/controleren.py` uit vóór commit of upload. Lees altijd de wijzigingen na. De controle herkent geen willekeurige persoonsgegevens in vrije tekst. Houd ook testbestanden buiten Git.

Ontwerp en kaartlogica staan los van de gegevens. De huidige geografische grenzen, specifieke veerverbindingen en enkele dagregels zijn afgestemd op West-Canada. Pas die bij een andere reis apart aan.
