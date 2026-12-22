# Werkafspraken voor iedereen die aan dit project werkt

Dit geldt voor mensen, ChatGPT, Codex, Claude en andere hulpmiddelen. Alle projectinformatie staat in Git, op één plek:

- [docs/PLAN.md](docs/PLAN.md): waar we staan, wat besloten is en waar we naartoe gaan
- [docs/OVERDRACHT.md](docs/OVERDRACHT.md): hoe de site en de back-end werken

## Beginnen

1. Haal de nieuwste `main` op. Ga nooit uit van een oudere kopie of een eerder gesprek.
2. Lees `docs/PLAN.md` en `docs/OVERDRACHT.md`.
3. Kijk of er een open pull request is die hetzelfde raakt. Werk daar niet doorheen.
4. Maak een eigen branch vanaf `main`, met één onderwerp per branch. Gebruik `claude/…` of `gpt/…`.

## Afronden

1. Voer `python tools/controleren.py` uit en lees de diff.
2. Werk `docs/PLAN.md` bij en, als de werking verandert, ook `docs/OVERDRACHT.md`. Dat hoort in dezelfde pull request.
3. Bied de wijziging aan via een pull request. Vermeld wat je hebt getest en wat niet.
4. Voeg pas samen na akkoord van de eigenaar. Push nooit rechtstreeks naar `main` en overschrijf geen werk van een ander met een force-push.

## Gegevens beschermen

- Deze repository is openbaar. Bewaar geen werkmappen, privé-JSON, reisdatums, reserveringen, persoonsgegevens, e-mailadressen of testexports in Git, ook niet tijdelijk. Gebruik fictieve gegevens voor tests.
- In Firestore mogen gegevens over route, campings en boekingen. Namen, woonadressen, geboortedatums en creditcardgegevens niet.
- Vraag nooit om een serviceaccountsleutel en zet die nooit in Git.
- Hernoem of verwijder geen verzamelingen, velden of stop-ID's in de database zonder een plan om bestaande gegevens over te zetten. Er is geen automatische back-up.
- Test nooit met de echte planning. Gebruik de Firebase-emulator.
- Wijzig je `firestore.rules`, meld dan duidelijk dat de eigenaar de regels zelf moet publiceren in Firebase.

## Ontwerp en route

- Behoud de stijl, mobiele weergave en filters. Schrijf teksten in eenvoudig Nederlands.
- Werk met stabiele stop-ID's.
- Een wijziging van de routevolgorde, overnachtingen of stop-ID's vraagt een nieuwe `revision` en dezelfde kaartversie in het privéwerkboek. Reisdatums en tijden in de database gelden pas weer nadat ze met die versie opnieuw zijn gedeeld.
- Controleer dan alle opeenvolgende vertrekpunten en de drie filters.
- Het inlezen van Excel gebeurt lokaal. Gegevens gaan alleen online nadat de gebruiker op "Deel deze gegevens" tikt.
