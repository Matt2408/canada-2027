# West-Canada · Routekaart

Dagplanning en kaart voor een camperreis van 35 dagen. De site staat op https://matt2408.github.io/canada-2027/. De route is openbaar. Reisdatums, boekingen en notities zijn alleen te zien na inloggen of na het kiezen van een eigen bestand.

## Documentatie

| Document | Waarvoor |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Stand, besluiten en vervolgstappen |
| [docs/OVERDRACHT.md](docs/OVERDRACHT.md) | Werking van de site en de back-end |
| [AGENTS.md](AGENTS.md) | Werkafspraken voor mensen en AI. `CLAUDE.md` verwijst hiernaar. |

Begin een nieuw gesprek met ChatGPT of Claude met: "Lees AGENTS.md, docs/PLAN.md en docs/OVERDRACHT.md in de nieuwste main van deze repository."

## Lokaal openen

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Open daarna http://127.0.0.1:8000.
