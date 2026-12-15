---
title: "Nutzer Dokumentation"
description: "Anleitung für Space-Admins im Alltag: Stammdaten, Unter-Spaces, Mitglieder, Tags, Einladungen und Module."
section: nutzer
order: 20
pluginId: "org-admin"
category: "core"
audience:
  - user
  - admin
---

# Nutzer Dokumentation

Als **Space-Admin** erreichst du alle Verwaltungsbereiche deines Spaces über **Space-Einstellungen** am unteren Ende der linken Seitenleiste. Je nach deiner Rolle siehst du die fünf Verwaltungs-Panels für deinen aktuellen Space.

## 1. Allgemein & Status

Hier pflegst du die Grundeinstellungen des geöffneten Spaces:

- **Name, Art, Beschreibung & Akzentfarbe:** Legt fest, wie der Space in der Navigation, in Breadcrumbs und im Kontext-Switcher erscheint.
- **Sichtbarkeit & Beitrittsrichtlinie:** Bestimmt, wer den Space sehen kann (`Privat`, `Organisation`, `Öffentlich`) und wie neue Personen beitreten (`Nur per Einladung`, `Anfrage & Freigabe`, `Offener Beitritt`).
- **Mitgliederliste sichtbar für:** Entscheide, ob alle Space-Mitglieder oder nur Space-Admins die vollständige Mitgliederliste sehen dürfen.
- **Eltern-Admins berechtigen (ab Ebene 1):** Standardmäßig erhalten Space-Admins des übergeordneten Spaces automatisch Admin-Rechte in Unter-Spaces. Für vertrauliche Bereiche (z. B. Vorstand oder Trainerstab) kannst du diese Option ausschalten.
- **Archivieren & Reaktivieren:** Archivierte Spaces bleiben im Lesemodus vollständig erhalten (z. B. abgeschlossene Saisons). Über **Space reaktivieren** kannst du den Space jederzeit wieder öffnen.

> **Hinweis zu gesperrten Spaces:** Zeigt ein rotes Sperr-Banner an, dass der Space durch einen externen Knoten ausgecheckt wurde (z. B. Offline-Camp), sind alle Schreibaktionen vorübergehend deaktiviert, bis der auscheckende Knoten die Sperre aufhebt.

## 2. Unter-Spaces

Strukturiere deinen Verein, dein Team oder dein Camp in bis zu **vier Ebenen** (Ebene `0` bis `3`, z. B. *Verein → Abteilung → Team → Unit*):

- **Unter-Space anlegen:** Wähle Eltern-Space, Art, Name und Akzentfarbe. Ab Ebene `3` sind keine weiteren Unterebenen möglich.
- **Verschieben:** Hänge einen Unter-Space per **Verschieben** unter einen anderen Eltern-Space um. Das System verhindert automatisch ungültige Zyklen und Überschreitungen der Tiefengrenze.

## 3. Mitglieder & Tags

- **Rollen vergeben:** Wechsle direkt in der Tabelle zwischen **Space-Admin**, **Trainer / Staff**, **Mitglied** und **Gast (Lesend)**. Der letzte aktive Space-Admin ist automatisch gegen versehentliches Herabstufen oder Entfernen geschützt.
- **Tags & Vorlagen:** Nutze leichte Positions- oder Funktions-Tags (z. B. `QB`, `Offense`, `Torwart`, `Vorstand`). Über **Tag-Vorlagen verwalten** legst du eigene Vorlagen für deinen Space an.
- **Aus Space entfernen:** Entfernt ausschließlich die Mitgliedschaft in diesem Space. Das persönliche Benutzerkonto und eigene Playbooks/Dokumente der Person bleiben vollständig unberührt.

## 4. Einladungen

- Erzeuge zeitlich begrenzte Einladungslinks für den aktuellen Space oder einen verwalteten Unter-Space.
- Wähle Zielrolle, optionale vorbelegte Tags und bei Unter-Spaces, ob eingeladene Personen automatisch auch im Wurzel-Space (z. B. Gesamtverein) aufgenommen werden sollen.
- Ist im System ein E-Mail-Kanal (SMTP) aktiv und eine Ziel-E-Mail angegeben, kannst du die Einladung direkt zustellen lassen.

## 5. Module

Aktiviere oder deaktiviere installierte Fachmodule (z. B. Videoanalyse, Playbook, Kalender, Anwesenheit, PDF-Vorlagen) gezielt für deinen Space sowie in derselben Übersicht für direkte Unter-Spaces.

## Häufige Fragen (FAQ)

- **Kann ich ein Benutzerkonto komplett löschen?** Nein — als Space-Admin entfernst du nur Mitgliedschaften aus deinen Spaces. Die DSGVO-Kontolöschung erfolgt zentral durch System-Administratoren.
- **Warum kann ich in einem archivierten oder gesperrten Space nichts speichern?** Beide Zustände schützen Daten vor unbeabsichtigten Änderungen. Archivierte Spaces kannst du selbst reaktivieren; gesperrte Spaces werden nach dem Camp-Sync automatisch oder über den Core freigegeben.
