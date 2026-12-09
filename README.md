# SidelineOS-org-admin

Offizielles SidelineOS System-Plugin (`org-admin`, v1.1.0) für **@sidelineos/plugin-sdk v2.0** (`minCoreVersion: 0.2.0`).

Stellt die vollständige Organisations- und Benutzerverwaltung für SidelineOS bereit: **Vereine (Clubs), Teams, Team-Archivierung (Lesemodus), zentrale Vereins- und Teammitgliederverwaltung inkl. Mitgliedschaftsentfernung, Rollen, sportartagnostische Gruppen/Tags, Einladungslinks, Vereins-/Teammodule sowie globale Benutzerkonten & Registrierungsmodus für Sysadmins** (abgedeckte Core-Issues: `#23`, `#24`, `#25`, `#26`, `#28`, `#31`, org-admin `#1`, `#2`).

## Sicherheits- & Architekturprinzipien

- **Kein direkter SQL-Zugriff auf `core.*` & keine entfernten Core-Notfallrouten:** Alle Mutationen erfolgen ausschließlich über die typisierten Core-SDK-Scopes `ctx.coreAdmin.org` (`core:org-manage`) und `ctx.coreAdmin.users` (`core:users-manage`).
- **Autarke Benutzerkonten (`Issue #2`):** Vereinsadmins entfernen ausschließlich Vereinsmitgliedschaften (`DELETE /members/:userUuid`), Team-Admins ausschließlich Teammitgliedschaften (`DELETE /teams/:teamId/members/:userUuid`) — persönliche Benutzerkonten und Workspaces bleiben unberührt. Kontosperrung, Passwort-Reset-Tokens und DSGVO-Löschung liegen ausschließlich im Sysadmin-Panel `system-users`.
- **Strikte `TEAM_ADMIN`-Isolierung:** Ein `TEAM_ADMIN` darf ausschließlich Teams innerhalb seines eigenen Vereins einsehen, bearbeiten, einladen oder Mitglieder entfernen, für die er `effektiveTeamRolle === 'TEAM_ADMIN'` besitzt.
- **Lockout-Schutz (`HTTP 409`):** Weder der letzte aktive `CLUB_ADMIN` eines Vereins noch der letzte aktive `Sysadmin` kann herabgestuft, gesperrt oder gelöscht werden; Selbstsperre und Selbstlöschung sind blockiert.
- **Strikte Mandantentrennung für Sysadmins (`#23`):** Das Panel `system-clubs` liefert ausschließlich Vereins-Metadaten (Name, Slug, Team-Anzahl, Speicherpool) — keinerlei Vereinsinhalte.
- **Isoliertes Plugin-Schema (`plugin_org_admin`):** Vereins-Gruppenvorlagen (`group_templates`) und Modul-Einstellungen (`club_module_settings`) liegen isoliert im eigenen Schema.

## Verzeichnisstruktur

```text
SidelineOS-org-admin/
├── package.json
├── plugin.json
├── scripts/
│   ├── build-plugin.mjs        # Erzeugt dist/client.js, dist/client.css (scoped) & dist/server.js
│   └── pack.mjs                # Erzeugt USTAR-konformes build-release/org-admin.tar.gz
├── src/
│   ├── manifest.ts
│   ├── sdk.d.ts
│   ├── shared/contracts.ts
│   ├── backend/
│   │   ├── index.ts            # definiereBackendPlugin(...)
│   │   ├── migrations.ts       # plugin_org_admin.group_templates & club_module_settings
│   │   └── handlers.ts         # Club- & System-Scope-Routen
│   └── frontend/
│       ├── index.ts / .tsx     # definierePlugin({ manifest, SettingsPanel })
│       ├── plugin.css          # Scoped Tailwind-v4-Plugin-Stylesheet ohne Preflight/:root-Overrides
│       ├── TeamsPanel.tsx      # Team CRUD, Akzentfarbe, Archivieren/Reaktivieren (#23, #25)
│       ├── MembersPanel.tsx    # Zentrale Vereinsmitglieder, Team-Zuweisung & Entfernung (#26, #2)
│       ├── TeamMembersPanel.tsx # Team-Kader-Verwaltung für TEAM_ADMIN & CLUB_ADMIN (#2)
│       ├── InvitesPanel.tsx    # Club- & Team-Einladungslinks + SMTP-Benachrichtigung (#26)
│       ├── ModulesPanel.tsx    # Modul-Freigaben pro Verein & Team (#28)
│       ├── SystemClubsPanel.tsx # Mandanten-Onboarding durch Sysadmin (#23)
│       └── SystemUsersPanel.tsx # Registrierungsmodus & globale Benutzerverwaltung (#31)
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

# Plugin-Bundles bauen (dist/client.js + dist/client.css + dist/server.js)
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
