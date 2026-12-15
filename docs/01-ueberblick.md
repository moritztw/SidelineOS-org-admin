---
title: "Überblick"
description: "Zweck, Kernfunktionen, Abgrenzung und unterstützte Scopes des SidelineOS System-Plugins org-admin."
section: ueberblick
order: 10
pluginId: "org-admin"
category: "core"
audience:
  - user
  - admin
  - developer
---

# SidelineOS – Organisations- & Space-Verwaltung (`org-admin`)

`SidelineOS-org-admin` ist das offizielle System-Plugin für die Organisations-, Hierarchie-, Mitglieder-, Einladungs-, Modul-, Benutzer- und DSGVO-Statistikverwaltung in **SidelineOS Core v0.3.0** (`@sidelineos/plugin-sdk` v3.0).

## Kernfunktionen

- **Unified Space Model (Tiefe 0 bis 3):** Einheitliche Verwaltung von Vereinen, Abteilungen, Teams, Units, Camps, Gruppen und Projekten bis zu einer maximalen Hierarchietiefe von 4 Ebenen (`depth` `0`–`3`) inkl. zyklenfreiem Verschieben (`moveSpace`).
- **Space-Governance & Lebenszyklus:** Konfiguration von Sichtbarkeit (`private` / `org` / `public`), Beitrittsrichtlinie (`invite_only` / `approval` / `open`), Mitgliederlisten-Sichtbarkeit (`members` / `admins_only`), Admin-Vererbung (`inheritParentAdmins`) sowie Archivierung (`ACTIVE` ↔ `ARCHIVED`) und sicherem Umgang mit extern gesperrten Spaces (`423 SPACE_LOCKED`).
- **Mitglieder, Rollen & Tags:** Verwaltung der Space-Rollen `SPACE_ADMIN`, `STAFF`, `MEMBER` und `GUEST` (lesend), sportartneutrale Tags inkl. Vorlagen sowie direkte Zuordnung zu verwalteten Unter-Spaces — ohne autarke Benutzerkonten anzutasten.
- **Einladungslinks:** Zeitlich begrenzte Links für den aktuellen Space oder verwaltete Kind-Spaces inkl. Zielrolle, vorbelegter Tags, optionalem automatischen Wurzel-Space-Beitritt (`alsoJoinRoot`) und optionalem E-Mail-Versand via `channel-smtp`.
- **Modul-Freischaltungen:** Aktivieren und Deaktivieren global installierter Fachmodule (`surface: 'app'`) auf Space- und Kind-Space-Ebene.
- **System-Administration:** Mandanten-Onboarding neuer Wurzel-Spaces (strikt Metadaten-only ohne inhaltlichen Zugriff), globaler Registrierungsmodus (`invite_only`, `open`, `closed`), Benutzerverwaltung (Sperren/Reaktivieren, Sysadmin-Rechte, Einmal-Passwort-Reset-Tokens, DSGVO-Löschung) sowie k-anonymisierte Nutzungsstatistiken (`k >= 5`).

## Abgrenzung zu anderen Modulen

| Bereich | Zuständiges Modul |
|---|---|
| Neuen Wurzel-Space als Endnutzer erstellen (`/spaces/new`) | `SidelineOS-core` |
| Tiefe Space-Verwaltung, Unter-Spaces, Mitglieder, Einladungen, Module, Benutzer & Analytics | **`SidelineOS-org-admin`** |
| Speicher-Quotas, S3-/BYO-Nodes & Speicherzuweisungen | `SidelineOS-storage` / `SidelineOS-storage-s3` |
| Space-Locking & Camp-Mirroring (`423 SPACE_LOCKED` entsperren) | `SidelineOS-fedify` / `SidelineOS-core` |
| Plugin-Installation, Upgrades & Rollbacks | `SidelineOS-plugin-store` |

## Unterstützte Scopes & Voraussetzungen

- **Scopes:** `space` (`ui:space-panel`) und `global` (`ui:system-panel`).
- **Voraussetzungen:** `SidelineOS-core >= 0.3.0`, `@sidelineos/plugin-sdk ^3.0.0`, freigegebene Capabilities `core:org-manage`, `core:users-manage` und `core:analytics-read`.
