<p align="center">
  <img src="docs/assets/sidelineos-logo.svg" alt="SidelineOS Logo" width="140" />
</p>

# SidelineOS – Organisations- & Space-Verwaltung (`org-admin`)

> Teil des **[SidelineOS-Ökosystems](https://github.com/moritztw/SidelineOS)** · Kategorie: **`core`** · SDK: **`v3.0`**

Offizielles System-Plugin für die gesamte Organisations-, Hierarchie-, Mitglieder-, Einladungs-, Modul-, Benutzer- und DSGVO-Statistikverwaltung in **SidelineOS Core v0.3.0**. Es setzt das Unified Space Model mit bis zu vier Ebenen, vererbbarer Admin-Kette, `GUEST`-Rolle sowie sicherem Schreibschutz bei archivierten und gesperrten Spaces um.

---

## Zielgruppen

- **Trainer & Spieler:** Klare Rollen, Positions-Tags und einfache Einladungslinks für Teams, Units und Camps ohne Verlust persönlicher Konten oder Inhalte bei Vereinswechsel.
- **Space- & Vereins-Admins:** Zentrale Steuerung von Stammdaten, Unter-Spaces (Tiefe 0–3 inkl. Verschieben), Mitgliedern, Einladungen und Fachmodulen direkt im jeweiligen Space.
- **System-Admins / Entwickler:** Strikte Mandantentrennung beim Onboarding neuer Wurzel-Spaces, globale Benutzer- und Registrierungsverwaltung sowie DSGVO-konforme, k-anonymisierte Nutzungsstatistiken (`k >= 5`).

## Abhängigkeiten & Schnittstellen

### Abhängigkeiten
| Abhängigkeit | Version / Typ | Pflicht | Beschreibung |
|---|---|---|---|
| `SidelineOS-core` | `>= 0.3.0` | Ja | Basis-Laufzeit, Unified Space Model & API-Gateway v3 |
| `@sidelineos/plugin-sdk` | `^3.0.0` | Ja | SDK-Vertrag v3.0 |
| `SidelineOS-channel-smtp` | `>= 0.3.0` | Nein | Optionaler E-Mail-Versand von Space-Einladungen |

### Bereitgestellte Endpunkte & Erweiterungspunkte (Ausgehend)
| Typ | Pfad / Slot / URI | Beschreibung |
|---|---|---|
| API (`space`) | `/api/v3/plugins/org-admin/spaces/:spaceId/*` | Space-Verwaltung (Allgemein, Unter-Spaces, Mitglieder, Tags, Einladungen, Module) |
| API (`system`) | `/api/v3/plugins/org-admin/system/*` | Mandanten-Wurzel-Spaces, globale Benutzer, Registrierungsmodus & DSGVO-Analytics |
| Settings-Panels (`space`) | `space-general`, `space-children`, `space-members`, `space-invites`, `space-modules` | Eingebettet unter `/spaces/:spaceId/settings/*` |
| Settings-Panels (`system`) | `system-spaces`, `system-users`, `system-analytics` | Eingebettet unter `/admin/system/*` |

### Genutzte Core- & Plugin-Schnittstellen (Eingehend)
| Capability / Hook | Pflicht | Zweck |
|---|---|---|
| `db:plugin-schema` | Ja | Eigenes Schema `plugin_org_admin` für Tag-Vorlagen und Modul-Fallback |
| `ui:space-panel` | Ja | Registrierung der 5 Space-Einstellungs-Panels |
| `ui:system-panel` | Ja | Registrierung der 3 System-Admin-Panels |
| `notifications:send` | Optional | Optionaler Versand von Einladungen über aktive Benachrichtigungskanäle |
| `core:org-manage` | Ja (privilegiert) | Verwaltung von Spaces, Hierarchien, Mitgliedschaften, Einladungen & Modulen |
| `core:users-manage` | Ja (privilegiert) | Registrierungsmodus, Kontosteuerung, Reset-Tokens & DSGVO-Löschung |
| `core:analytics-read` | Ja (privilegiert) | Lesezugriff auf k-anonymisierte Tages-Rollups (`k >= 5`) |

## Schnellstart

```bash
npm install
npm run lint
npm test
npm run build
npm run pack:plugin
```

## Dokumentation

Die vollständige Dokumentation liegt direkt in diesem Repository unter [`docs/`](docs/):

1. [01 – Überblick](docs/01-ueberblick.md)
2. [02 – Nutzer Dokumentation](docs/02-nutzer-dokumentation.md)
3. [03 – Administration](docs/03-administration.md)
4. [04 – Entwicklung](docs/04-entwicklung.md)

## Transparenzhinweis zur Entwicklung

Dieses Repository wurde maßgeblich mit Unterstützung von KI-Werkzeugen entworfen und entwickelt. Der Quellcode wurde bisher nicht vollständig manuell Zeile für Zeile durch Menschen auditiert. Bitte prüfe sicherheitskritische Konfigurationen vor dem produktiven Einsatz und melde Fehler oder Sicherheitslücken gerne als GitHub Issue.

## Lizenz

Veröffentlicht unter der **GNU Affero General Public License v3.0 (AGPL-3.0)** – siehe [`LICENSE`](LICENSE).
