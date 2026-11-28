# SidelineOS-org-admin

Offizielles SidelineOS System-Plugin (`org-admin`) für **@sidelineos/plugin-sdk v2.0** (`minCoreVersion: 0.2.0`).

Stellt die vollständige Verwaltung von **Vereinen (Clubs), Teams, Team-Archivierung (Lesemodus), zentraler Vereins-Mitgliederliste, Rollen, sportartagnostischen Gruppen/Tags, Einladungslinks und Vereinsmodulen** bereit (abgedeckte Core-Issues: `#23`, `#24`, `#25`, `#26`).

## Sicherheits- & Architekturprinzipien

- **Kein direkter SQL-Zugriff auf `core.*`:** Alle Mutationen erfolgen ausschließlich über die typisierten Core-Scopes `ctx.coreAdmin.org` und `ctx.coreAdmin.users`.
- **Isoliertes Plugin-Schema (`plugin_org_admin`):** Optionale Vereins-Gruppenvorlagen (`group_templates`) und Modul-Einstellungen (`club_module_settings`) liegen isoliert im eigenen Schema.
- **Strikte `TEAM_ADMIN`-Isolierung:** Ein `TEAM_ADMIN` darf ausschließlich Teams innerhalb seines eigenen Vereins bearbeiten oder einladen, für die er `effektiveTeamRolle === 'TEAM_ADMIN'` besitzt.
- **Lockout-Schutz:** Der letzte aktive `CLUB_ADMIN` eines Vereins kann niemals herabgestuft oder gesperrt werden (`HTTP 409`).
- **Strikte Mandantentrennung für Sysadmins (`#23`):** Das Panel `system-clubs` liefert ausschließlich Vereins-Metadaten (Name, Slug, Team-Anzahl, Speicherpool) — keinerlei Vereinsinhalte.

## Verzeichnisstruktur

```text
SidelineOS-org-admin/
├── package.json
├── plugin.json
├── scripts/
│   ├── build-plugin.mjs      # Erzeugt dist/client.js & dist/server.js
│   └── pack.mjs              # Erzeugt USTAR-konformes build-release/org-admin.tar.gz
├── src/
│   ├── manifest.ts
│   ├── sdk.d.ts
│   ├── shared/contracts.ts
│   ├── backend/
│   │   ├── index.ts          # definiereBackendPlugin(...)
│   │   ├── migrations.ts     # plugin_org_admin.group_templates & club_module_settings
│   │   └── handlers.ts       # Club- & System-Scope-Routen
│   └── frontend/
│       ├── index.ts / .tsx   # definierePlugin({ manifest, SettingsPanel })
│       ├── TeamsPanel.tsx    # Team CRUD, Akzentfarbe, Archivieren/Reaktivieren (#23, #25)
│       ├── MembersPanel.tsx  # Zentrale Mitgliederliste & Team-/Gruppen-Zuweisung (#26)
│       ├── InvitesPanel.tsx  # Club- & Team-Einladungslinks + SMTP-Benachrichtigung (#26)
│       ├── ModulesPanel.tsx  # Modul-Freigaben pro Verein & Team
│       └── SystemClubsPanel.tsx # Mandanten-Onboarding durch Sysadmin (#23)
└── tests/
    └── orgAdmin.test.ts
```

## Entwicklung, Tests & Release-Paket

```bash
# Interaktive lokale Vorschau (Workbench mit eingebettetem Core-Simulator auf Port 3000)
npm run dev

# Typprüfung & automatisierte Tests
npm run lint
npm test

# Plugin-Bundles bauen (dist/client.js + dist/server.js)
npm run build:plugin

# Release-Archiv für SidelineOS-Core erzeugen (build-release/org-admin.tar.gz + .sha256)
npm run pack:plugin
```

## Installation in SidelineOS-Core v0.2.0

Per Bootstrap-Umgebungsvariable:

```env
CORE_BOOTSTRAP_PLUGINS=https://github.com/moritztw/SidelineOS-org-admin/releases/latest/download/org-admin.tar.gz
```

Oder im **Notfall-Admin** (`/admin/system/recovery`) per `.tar.gz`-Upload bzw. `https://`-URL und anschließender Freigabe der Capabilities `core:org-manage` und `core:users-manage`.
