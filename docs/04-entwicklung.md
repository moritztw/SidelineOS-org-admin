---
title: "Entwicklung"
description: "Lokales Setup, Plugin-Architektur, Schema-Migrationen, API-Vertrag, CSS-Scoping sowie Build- und Release-Prozess."
section: entwicklung
order: 40
pluginId: "org-admin"
category: "core"
audience:
  - developer
---

# Entwicklung

## Lokales Setup

```bash
npm install
npm run dev      # Startet die interaktive v3-Sandbox-Workbench auf Port 3000
npm run lint     # TypeScript-Typprüfung (tsc --noEmit)
npm test         # Automatisierte Backend- & Integrations-Tests
```

Die lokale Workbench (`src/App.tsx` + `src/sandbox/mockCoreRuntime.ts`) simuliert eine vollständige Core-v0.3.0-Laufzeit inkl. 4-stufigem Space-Baum (`depth` `0`–`3`), Light-/Dark-Theme-Umschalter, Persona-Wechsel (`SPACE_ADMIN`, `STAFF`, `GUEST`, `Sysadmin`), `ARCHIVED`- und `423 LOCKED`-Simulation sowie k-anonymisierten Analytics-Rollups.

## Architektur & Isoliertes Datenbank-Schema (`plugin_org_admin`)

`org-admin` greift niemals direkt per SQL auf `core.*`-Tabellen zu. Alle Core-Mutationen laufen strikt über `ctx.coreAdmin.org`, `ctx.coreAdmin.users` und `ctx.coreAdmin.analytics`.

Im eigenen Schema `plugin_org_admin` werden über `src/backend/migrations.ts` drei Migrationen geführt:
- `001_group_templates`: Ursprüngliche Vorlagentabelle (`group_templates`).
- `002_club_module_settings`: Ursprüngliche Fallback-Modultabelle (`club_module_settings`).
- `003_unified_spaces`: Verlustfreie Erweiterung um `group_templates.space_id` (1:1 rückbefüllt aus `club_id`) sowie `space_module_settings (space_id, plugin_id, enabled, updated_at)`.

## API-Endpunkte

### Space-Scope (`/api/v3/plugins/org-admin/spaces/:spaceId/*`)
| Methode & Pfad | Beschreibung |
|---|---|
| `GET /general`, `PATCH /general` | Stammdaten, Governance (`visibility`, `joinPolicy`, `memberListVisibility`, `inheritParentAdmins`) |
| `PUT /status` | Archivieren & Reaktivieren (`ACTIVE` ↔ `ARCHIVED`, blockiert bei `LOCKED` mit `423`) |
| `GET /children`, `POST /children` | Unter-Spaces im Teilbaum laden und anlegen (blockiert ab Tiefe `3` mit `409 MAX_DEPTH_EXCEEDED`) |
| `PATCH /children/:id`, `PUT /children/:id/status`, `POST /children/:id/move` | Unter-Space bearbeiten, archivieren oder zyklenfrei verschieben (`409 CYCLE_DETECTED` / `MAX_DEPTH_EXCEEDED`) |
| `GET /members`, `PUT /members/:userUuid`, `DELETE /members/:userUuid` | Space-Mitglieder, Rollen (`SPACE_ADMIN`, `STAFF`, `MEMBER`, `GUEST`), `tags` und Entfernung inkl. Lockout-Schutz |
| `PUT /children/:childId/members/:userUuid`, `DELETE /children/:childId/members/:userUuid` | Mitgliedschaft in verwalteten Kind-Spaces zuweisen/entfernen |
| `GET /tag-templates`, `POST /tag-templates`, `DELETE /tag-templates/:id` | Sportartneutrale Tag-Vorlagen im Schema `plugin_org_admin` |
| `GET /invites`, `POST /invites`, `DELETE /invites/:id` | Einladungslinks inkl. `alsoJoinRoot` und optionalem SMTP-Versand |
| `GET /modules`, `PUT /modules/:pluginId` | Fachmodule (`surface: 'app'`) auf Space- und Kind-Space-Ebene schalten |

### System-Scope (`/api/v3/plugins/org-admin/system/*`)
| Methode & Pfad | Beschreibung |
|---|---|
| `GET /spaces`, `POST /spaces` | Metadaten-only-Übersicht der Wurzel-Spaces und Mandanten-Onboarding |
| `GET /registration-mode`, `PUT /registration-mode` | Globaler Registrierungsmodus (`invite_only` \| `open` \| `closed`) |
| `GET /users`, `GET /users/select`, `PATCH /users/:uuid`, `POST /users/:uuid/password-reset`, `DELETE /users/:uuid` | Globale Benutzerverwaltung mit Lockout- und Selbstlösch-Schutz (`409`) |
| `GET /analytics`, `PUT /analytics/enabled` | k-anonymisierte Tages-Rollups (`core:analytics-read`) und optionaler Telemetrie-Schalter |

## Scoped Stylesheet (`dist/client.css`) & Build

`scripts/build-plugin.mjs` erzeugt drei Artefakte:
- `dist/client.js` (ESM-Frontend-Bundle gegen Core-ImportMap-Externals)
- `dist/client.css` (Tailwind v4 kompiliert aus `src/frontend/plugin.css`, ohne Preflight/`@layer base`, ohne `:root --sl-*`-Overrides und vollständig gescopet auf `[data-sl-plugin="org-admin"]`)
- `dist/server.js` (Node-22-ESM-Backend-Bundle ohne externe `node_modules`)

```bash
npm run build:plugin   # Baut dist/client.js, dist/client.css und dist/server.js
npm run pack:plugin    # Erzeugt USTAR-Archiv build-release/org-admin.tar.gz + .sha256
```
