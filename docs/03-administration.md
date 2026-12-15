---
title: "Administration"
description: "Installation, Capability-Freigaben, Mandanten-Onboarding, Benutzerverwaltung, DSGVO-Statistiken und Upgrade-Hinweise."
section: administration
order: 30
pluginId: "org-admin"
category: "core"
audience:
  - admin
---

# Administration

Dieses Dokument richtet sich an **System-Administratoren (`istSysadmin`)**, die `SidelineOS-org-admin` auf einer SidelineOS-Instanz installieren, freigeben und betreiben.

## Installation & Aktivierung

1. **Per Bootstrap-Umgebungsvariable (empfohlen für Neuinstallationen):**
   ```env
   CORE_BOOTSTRAP_PLUGINS=https://github.com/moritztw/SidelineOS-org-admin/releases/latest/download/org-admin.tar.gz
   ```
2. **Per Plugin-Store oder Notfall-Admin (`/admin/system/recovery`):**
   - Release-Archiv `org-admin.tar.gz` per URL oder Upload installieren.
   - Plugin global aktivieren.

## Erforderliche Berechtigungen & privilegierte Capabilities

### Standard-Berechtigungen (automatisch bei Installation)
- `db:plugin-schema` — isoliertes Schema `plugin_org_admin` für Tag-Vorlagen und Modul-Fallback.
- `ui:space-panel` — fünf Space-Einstellungs-Panels (`/spaces/:spaceId/settings/*`).
- `ui:system-panel` — drei System-Administration-Panels (`/admin/system/*`).
- `notifications:send` — optionaler Versand von Einladungsbenachrichtigungen über aktive Kanäle.

### Privilegierte Capabilities (explizite Sysadmin-Freigabe erforderlich)
| Capability | Zweck |
|---|---|
| `core:org-manage` | Vollständige Verwaltung von Spaces, Hierarchien, Mitgliedschaften, Einladungen und Space-Modulen über `ctx.coreAdmin.org`. |
| `core:users-manage` | Globaler Registrierungsmodus, Benutzerkonten sperren/reaktivieren, Sysadmin-Status, Einmal-Passwort-Resets und DSGVO-Löschung über `ctx.coreAdmin.users`. |
| `core:analytics-read` | Lesezugriff auf DSGVO-konforme, k-anonymisierte Nutzungs-Rollups (`k >= 5`) über `ctx.coreAdmin.analytics`. |

> **Prinzip der minimalen Rechte:** `org-admin` fordert bewusst **kein** `core:space-lock` an. Externe Sperren (`423 SPACE_LOCKED`) werden transparent angezeigt, aber ausschließlich über `SidelineOS-core` bzw. `SidelineOS-fedify` gelöst.

## System-Panels für Sysadmins

### 1. Spaces & Mandanten (`/admin/system/spaces`)
- **Strikte Mandantentrennung:** Zeigt ausschließlich Metadaten der Wurzel-Spaces (Name, Slug, Art, Anzahl aktiver/archivierter/gesperrter Unter-Spaces, Speicherpool-Auslastung, Status) — keinerlei Einsicht in Mitgliederlisten oder Vereinsinhalte.
- **Mandanten-Onboarding:** Anlegen neuer Wurzel-Spaces (Ebene `0`, `storageMode: 'own'`) inkl. optionaler Zuweisung eines bestehenden oder neu angelegten initialen `SPACE_ADMIN`.

### 2. Benutzer & Registrierung (`/admin/system/users`)
- **Registrierungsmodus:** Umschalten zwischen `invite_only` (Standard), `open` (`/api/v3/auth/register`) und `closed`.
- **Kontosteuerung:** Sperren/Reaktivieren (invalidiert Sessions sofort), Sysadmin-Rechte erteilen/entziehen, zeitlich begrenzte Einmal-Passwort-Reset-Tokens (1–168 h) erzeugen sowie DSGVO-konforme Komplettlöschung.
- **Lockout-Schutz (`HTTP 409`):** Selbstsperrung, Selbstlöschung sowie das Herabstufen/Sperren/Löschen des letzten aktiven Sysadmins werden serverseitig blockiert.

### 3. Nutzungsstatistiken (`/admin/system/analytics`)
- Zeigt k-anonymisierte Tages-Rollups nach Zeitraum (7 / 30 / 90 Tage), Bereich (`global` oder Wurzel-Space) und Plugin.
- **Art. 25 DSGVO (Privacy by Design):** Keine Speicherung von Benutzer-IDs, IP-Adressen oder Einzelprofilen. Der tägliche HMAC-Salt wird um 00:00 UTC unwiderruflich vernichtet (Crypto-Shredding). Zeilen mit `< 5` eindeutigen Akteuren werden stets unterdrückt (`suppressed: true`).

## Upgrade von v1.x (SDK v2.0) auf v0.3.0 (SDK v3.0)

1. Zuerst vollständiges Datenbank-Backup erstellen und `SidelineOS-core` auf `>= 0.3.0` aktualisieren (führt Core-Migration `004` aus, wobei alle bestehenden `club.id` und `team.id` unverändert als `space.id` erhalten bleiben).
2. Danach `SidelineOS-org-admin` `0.3.0` einspielen und die neue Capability `core:analytics-read` freigeben.
3. Beim Start läuft die Plugin-Migration `003_unified_spaces` automatisch im Schema `plugin_org_admin` und übernimmt bestehende Tag-Vorlagen und Modul-Präferenzen verlustfrei.
