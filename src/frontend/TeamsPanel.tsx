import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Check,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import {
  AKZENT_FARBEN_PALETTE,
  formatiereBytes,
  normalisiereSlug,
  type GruppenVorlageDTO,
  type TeamUebersichtEintrag,
  type TeamsAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { formatDatum, tText } from './i18n.ts';

type StatusFilter = 'all' | 'ACTIVE' | 'ARCHIVED';

export function TeamsPanel({
  club,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<TeamsAntwortDTO | null>(null);
  const [vorlagen, setVorlagen] = useState<GruppenVorlageDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all');
  const [suche, setSuche] = useState('');

  // Neues Team anlegen
  const [neuOffen, setNeuOffen] = useState(false);
  const [neuName, setNeuName] = useState('');
  const [neuSlug, setNeuSlug] = useState('');
  const [neuSlugManuell, setNeuSlugManuell] = useState(false);
  const [neuFarbe, setNeuFarbe] = useState('#f59e0b');
  const [neuSaison, setNeuSaison] = useState('2026');
  const [neuAltersklasse, setNeuAltersklasse] = useState('');
  const [speichert, setSpeichert] = useState(false);

  // Team bearbeiten
  const [bearbeiteId, setBearbeiteId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFarbe, setEditFarbe] = useState('#f59e0b');
  const [editSaison, setEditSaison] = useState('');
  const [editAltersklasse, setEditAltersklasse] = useState('');

  // Gruppenvorlagen-Formular
  const [vorlagenOffen, setVorlagenOffen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplGruppenText, setTplGruppenText] = useState('');

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [teamsRes, tplRes] = await Promise.all([
        pluginApiJson<TeamsAntwortDTO>(apiFetch, '/teams?includeArchived=true'),
        pluginApiJson<{ templates: GruppenVorlageDTO[] }>(apiFetch, '/group-templates').catch(
          () => ({ templates: [] })
        ),
      ]);
      setDaten(teamsRes);
      setVorlagen(tplRes.templates);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Teams konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, club?.id]);

  const gefilterteTeams = useMemo(() => {
    const liste = daten?.teams ?? [];
    const q = suche.trim().toLowerCase();
    return liste.filter((team) => {
      if (filterStatus !== 'all' && team.status !== filterStatus) return false;
      if (!q) return true;
      return (
        team.name.toLowerCase().includes(q) ||
        team.slug.toLowerCase().includes(q) ||
        String(team.metadata?.saison ?? '').toLowerCase().includes(q) ||
        String(team.metadata?.altersklasse ?? '').toLowerCase().includes(q)
      );
    });
  }, [daten, filterStatus, suche]);

  const aktiveAnzahl = useMemo(
    () => (daten?.teams ?? []).filter((t) => t.status === 'ACTIVE').length,
    [daten]
  );
  const archivierteAnzahl = useMemo(
    () => (daten?.teams ?? []).filter((t) => t.status === 'ARCHIVED').length,
    [daten]
  );

  const aktClub = daten?.club ?? club;
  const speicher = aktClub?.speicher;
  const speicherProzent = speicher?.auslastungProzent ?? 0;

  async function handleTeamErstellen(e: FormEvent) {
    e.preventDefault();
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, '/teams', {
        method: 'POST',
        body: JSON.stringify({
          name: neuName.trim(),
          slug: neuSlug.trim() || normalisiereSlug(neuName),
          akzentFarbe: neuFarbe,
          saison: neuSaison.trim() || undefined,
          altersklasse: neuAltersklasse.trim() || undefined,
        }),
      });
      setNeuName('');
      setNeuSlug('');
      setNeuSlugManuell(false);
      setNeuFarbe('#f59e0b');
      setNeuAltersklasse('');
      setNeuOffen(false);
      setErfolg(tText(locale, 'Team wurde angelegt.', 'Team created.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Team konnte nicht angelegt werden.');
    } finally {
      setSpeichert(false);
    }
  }

  function starteBearbeitung(team: TeamUebersichtEintrag) {
    setBearbeiteId(team.id);
    setEditName(team.name);
    setEditFarbe(team.akzentFarbe || '#f59e0b');
    setEditSaison(typeof team.metadata?.saison === 'string' ? team.metadata.saison : '');
    setEditAltersklasse(
      typeof team.metadata?.altersklasse === 'string' ? team.metadata.altersklasse : ''
    );
    setFehler(null);
    setErfolg(null);
  }

  async function handleTeamSpeichern(teamId: string) {
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/teams/${encodeURIComponent(teamId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          akzentFarbe: editFarbe,
          metadata: {
            saison: editSaison.trim() || undefined,
            altersklasse: editAltersklasse.trim() || undefined,
          },
        }),
      });
      setBearbeiteId(null);
      setErfolg(tText(locale, 'Teamdaten aktualisiert.', 'Team updated.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Team konnte nicht aktualisiert werden.');
    } finally {
      setSpeichert(false);
    }
  }

  async function handleStatusWechsel(team: TeamUebersichtEintrag) {
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);
    const aktion = team.status === 'ACTIVE' ? 'archive' : 'restore';
    try {
      await pluginApiJson(apiFetch, `/teams/${encodeURIComponent(team.id)}/${aktion}`, {
        method: 'POST',
      });
      setErfolg(
        aktion === 'archive'
          ? tText(
              locale,
              `"${team.name}" wurde archiviert (Lesemodus aktiv).`,
              `"${team.name}" archived (read-only mode active).`
            )
          : tText(
              locale,
              `"${team.name}" wurde wieder aktiviert.`,
              `"${team.name}" restored to active status.`
            )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Statuswechsel fehlgeschlagen.');
    } finally {
      setSpeichert(false);
    }
  }

  async function handleVorlageErstellen(e: FormEvent) {
    e.preventDefault();
    const gruppen = tplGruppenText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSpeichert(true);
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, '/group-templates', {
        method: 'POST',
        body: JSON.stringify({ name: tplName.trim(), groups: gruppen }),
      });
      setTplName('');
      setTplGruppenText('');
      setErfolg(tText(locale, 'Gruppenvorlage gespeichert.', 'Group template saved.'));
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Vorlage konnte nicht gespeichert werden.');
    } finally {
      setSpeichert(false);
    }
  }

  async function handleVorlageLoeschen(id: string) {
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, `/group-templates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Vorlage konnte nicht gelöscht werden.');
    }
  }

  return (
    <section className="space-y-6">
      {/* Kopfzeile */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Teams & Archiv', 'Teams & Archive')}
          </h1>
          <p className="text-sm text-sl-muted">
            {aktClub?.name ?? '—'}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">{aktiveAnzahl}</span>{' '}
            {tText(locale, 'aktiv', 'active')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">{archivierteAnzahl}</span>{' '}
            {tText(locale, 'archiviert', 'archived')}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setVorlagenOffen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-sl-border bg-sl-surface px-3.5 py-2 text-xs font-medium text-sl-primary hover:border-sl-border-strong hover:bg-sl-elevated transition-colors whitespace-nowrap shrink-0"
          >
            <Tags className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
            <span>{tText(locale, 'Gruppenvorlagen', 'Group Templates')}</span>
          </button>

          {daten?.istClubAdmin && (
            <button
              type="button"
              onClick={() => {
                setNeuOffen((v) => !v);
                setFehler(null);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Neues Team', 'New Team')}</span>
            </button>
          )}
        </div>
      </header>

      {/* Meldungen */}
      {fehler && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-sl-danger/50 bg-sl-danger/10 px-4 py-3 text-sm text-sl-danger-text"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fehler}</span>
          </div>
          <button
            type="button"
            onClick={() => setFehler(null)}
            aria-label={tText(locale, 'Meldung schließen', 'Dismiss error')}
            className="text-sl-danger-text/80 hover:text-sl-danger-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {erfolg && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-sl-success/40 bg-sl-success/10 px-4 py-2.5 text-sm text-sl-success-text"
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{erfolg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErfolg(null)}
            aria-label={tText(locale, 'Hinweis schließen', 'Dismiss notice')}
            className="text-sl-success-text/80 hover:text-sl-success-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Gemeinsamer Vereins-Speicherpool (#24) */}
      {speicher && (
        <div className="rounded-lg border border-sl-border bg-sl-surface px-5 py-4 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-medium text-sl-heading">
              {tText(locale, 'Vereins-Speicherpool', 'Club Storage Pool')}
              <span className="mx-2 text-sl-subtle" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-sl-muted">Node {speicher.nodeId}</span>
            </div>
            <div className="font-mono text-xs tabular-nums text-sl-primary">
              {formatiereBytes(speicher.usedBytes)} /{' '}
              {speicher.quotaBytes !== null
                ? formatiereBytes(speicher.quotaBytes)
                : tText(locale, 'Unbegrenzt', 'Unlimited')}
              {speicher.auslastungProzent !== null ? ` (${speicher.auslastungProzent} %)` : ''}
            </div>
          </div>
          {speicher.quotaBytes !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-sl-canvas">
              <div
                className={`h-full transition-all ${
                  speicher.hardLimitErreicht
                    ? 'bg-sl-danger'
                    : speicher.softLimitErreicht
                      ? 'bg-sl-accent'
                      : 'bg-sl-success'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, speicherProzent))}%` }}
              />
            </div>
          )}
          <p className="text-xs text-sl-muted">
            {speicher.hardLimitErreicht
              ? tText(
                  locale,
                  'Speicherlimit (100 %) erreicht — neue Uploads sind pausiert, Downloads bleiben verfügbar.',
                  'Storage limit (100%) reached — uploads paused while downloads remain open.'
                )
              : speicher.softLimitErreicht
                ? tText(
                    locale,
                    `Warnschwelle ab ${speicher.softLimitPercent} % erreicht. Alle aktiven und archivierten Teams teilen sich diesen Pool.`,
                    `Warning threshold (${speicher.softLimitPercent}%) reached. All active and archived teams share this pool.`
                  )
                : tText(
                    locale,
                    `Gemeinsamer Pool aller Teams im Verein · Warnschwelle ab ${speicher.softLimitPercent} %.`,
                    `Shared pool across all teams in the club · Warning threshold at ${speicher.softLimitPercent}%.`
                  )}
          </p>
        </div>
      )}

      {/* Neues Team anlegen */}
      {neuOffen && daten?.istClubAdmin && (
        <form
          onSubmit={handleTeamErstellen}
          className="rounded-lg border border-sl-border-strong bg-sl-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Neues Team anlegen', 'Create New Team')}
            </h2>
            <button
              type="button"
              onClick={() => setNeuOffen(false)}
              className="text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Teamname', 'Team Name')}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={neuName}
                onChange={(e) => {
                  const val = e.target.value;
                  setNeuName(val);
                  if (!neuSlugManuell) setNeuSlug(normalisiereSlug(val));
                }}
                placeholder={tText(locale, 'z. B. U19 Tackle oder 1. Herren', 'e.g. U19 Tackle or Varsity')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'URL-Slug', 'URL Slug')}
              </span>
              <input
                type="text"
                required
                value={neuSlug}
                onChange={(e) => {
                  setNeuSlugManuell(true);
                  setNeuSlug(normalisiereSlug(e.target.value));
                }}
                placeholder="u19-tackle"
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Saison (optional)', 'Season (optional)')}
              </span>
              <input
                type="text"
                maxLength={40}
                value={neuSaison}
                onChange={(e) => setNeuSaison(e.target.value)}
                placeholder="2026"
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Altersklasse / Kategorie (optional)', 'Division / Category (optional)')}
              </span>
              <input
                type="text"
                maxLength={40}
                value={neuAltersklasse}
                onChange={(e) => setNeuAltersklasse(e.target.value)}
                placeholder={tText(locale, 'z. B. Senioren, U19, Flag', 'e.g. Senior, U19, Flag')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Team-Akzentfarbe', 'Team Accent Color')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {AKZENT_FARBEN_PALETTE.map((f) => (
                <button
                  key={f.hex}
                  type="button"
                  onClick={() => setNeuFarbe(f.hex)}
                  aria-label={`${f.label} (${f.hex})`}
                  className={`flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs transition-colors ${
                    neuFarbe.toLowerCase() === f.hex
                      ? 'border-sl-heading bg-sl-elevated text-sl-heading'
                      : 'border-sl-border bg-sl-canvas text-sl-muted hover:border-sl-border-strong'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-xs shrink-0"
                    style={{ backgroundColor: f.hex }}
                  />
                  <span>{f.label}</span>
                </button>
              ))}
              <input
                type="color"
                value={neuFarbe}
                onChange={(e) => setNeuFarbe(e.target.value)}
                aria-label={tText(locale, 'Eigene Hex-Farbe wählen', 'Pick custom hex color')}
                className="h-8 w-10 cursor-pointer rounded-md border border-sl-border bg-sl-canvas p-0.5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNeuOffen(false)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={speichert}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-50"
            >
              {speichert
                ? tText(locale, 'Wird angelegt…', 'Creating…')
                : tText(locale, 'Team anlegen', 'Create Team')}
            </button>
          </div>
        </form>
      )}

      {/* Sportartagnostische Gruppenvorlagen (`plugin_org_admin.group_templates`) */}
      {vorlagenOffen && (
        <div className="rounded-lg border border-sl-border bg-sl-surface p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(locale, 'Sportartagnostische Gruppen- & Tag-Vorlagen', 'Sport-Agnostic Group & Tag Templates')}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {tText(
                  locale,
                  'Vorlagen beschleunigen die Gruppen-Zuweisung bei Mitgliedern und Einladungen (gespeichert im Plugin-Schema plugin_org_admin).',
                  'Templates speed up group tagging for members and invites (stored in plugin_org_admin schema).'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVorlagenOffen(false)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="divide-y divide-sl-border border-y border-sl-border">
            {vorlagen.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sl-primary">
                    {tpl.name}
                    <span className="mx-2 text-sl-subtle" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-sl-muted">
                      {tpl.vordefiniert
                        ? tText(locale, 'Standard', 'Built-in')
                        : tText(locale, 'Vereinsvorlage', 'Club template')}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-sl-muted">
                    {tpl.groups.join(' · ')}
                  </div>
                </div>
                {!tpl.vordefiniert && daten?.istClubAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleVorlageLoeschen(tpl.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-sl-border px-2.5 py-1 text-xs text-sl-danger-text hover:border-sl-danger/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tText(locale, 'Entfernen', 'Delete')}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {daten?.istClubAdmin && (
            <form onSubmit={handleVorlageErstellen} className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder={tText(locale, 'Vorlagenname (z. B. Flag U15)', 'Template name (e.g. Flag U15)')}
                className="md:col-span-4 rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
              <input
                type="text"
                required
                value={tplGruppenText}
                onChange={(e) => setTplGruppenText(e.target.value)}
                placeholder={tText(
                  locale,
                  'Gruppen kommagetrennt: Offense, Defense, Coaches',
                  'Comma-separated groups: Offense, Defense, Coaches'
                )}
                className="md:col-span-6 rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={speichert}
                className="md:col-span-2 rounded-lg bg-sl-elevated border border-sl-border-strong px-3 py-2 text-xs font-medium text-sl-heading hover:bg-sl-border transition-colors whitespace-nowrap"
              >
                {tText(locale, 'Hinzufügen', 'Add Template')}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Filter & Suche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={tText(locale, 'Teamstatus filtern', 'Filter team status')}
          className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
        >
          {(
            [
              { id: 'all', label: tText(locale, `Alle (${daten?.teams.length ?? 0})`, `All (${daten?.teams.length ?? 0})`) },
              { id: 'ACTIVE', label: tText(locale, `Aktiv (${aktiveAnzahl})`, `Active (${aktiveAnzahl})`) },
              {
                id: 'ARCHIVED',
                label: tText(locale, `Archiviert (${archivierteAnzahl})`, `Archived (${archivierteAnzahl})`),
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterStatus === tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterStatus === tab.id
                  ? 'bg-sl-elevated text-sl-heading'
                  : 'text-sl-muted hover:text-sl-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sl-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder={tText(locale, 'Team, Slug oder Saison suchen…', 'Search team, slug, or season…')}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-48 rounded bg-sl-elevated" />
                <div className="h-4 w-28 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : gefilterteTeams.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-sl-heading">
              {tText(locale, 'Keine Teams für diesen Filter gefunden.', 'No teams match this filter.')}
            </p>
            <p className="text-xs text-sl-muted">
              {tText(
                locale,
                'Lege dein erstes Team an oder setze die Such- und Statusfilter zurück.',
                'Create your first team or reset your search and status filters.'
              )}
            </p>
            {daten?.istClubAdmin && !neuOffen && (
              <button
                type="button"
                onClick={() => setNeuOffen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tText(locale, 'Erstes Team anlegen', 'Create First Team')}</span>
              </button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Team', 'Team')}</th>
                <th className="px-4 py-3">{tText(locale, 'Metadaten', 'Metadata')}</th>
                <th className="px-4 py-3">{tText(locale, 'Status', 'Status')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Mitglieder', 'Members')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteTeams.map((team) => {
                const imEditModus = bearbeiteId === team.id;
                const saison = typeof team.metadata?.saison === 'string' ? team.metadata.saison : '';
                const altersklasse =
                  typeof team.metadata?.altersklasse === 'string' ? team.metadata.altersklasse : '';

                return (
                  <tr key={team.id} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-middle">
                      {imEditModus ? (
                        <div className="space-y-2 max-w-xs">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full rounded-md border border-sl-border-strong bg-sl-canvas px-2.5 py-1.5 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
                          />
                          <div className="flex items-center gap-1.5">
                            {AKZENT_FARBEN_PALETTE.slice(0, 6).map((f) => (
                              <button
                                key={f.hex}
                                type="button"
                                onClick={() => setEditFarbe(f.hex)}
                                aria-label={f.label}
                                className={`h-5 w-5 rounded-xs border ${
                                  editFarbe.toLowerCase() === f.hex
                                    ? 'border-sl-heading scale-110'
                                    : 'border-sl-border'
                                }`}
                                style={{ backgroundColor: f.hex }}
                              />
                            ))}
                            <input
                              type="color"
                              value={editFarbe}
                              onChange={(e) => setEditFarbe(e.target.value)}
                              className="h-5 w-7 cursor-pointer rounded-xs border border-sl-border bg-sl-canvas"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <span
                            className="h-3.5 w-3.5 rounded-xs shrink-0 border border-white/15"
                            style={{ backgroundColor: team.akzentFarbe || '#f59e0b' }}
                            title={team.akzentFarbe}
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-sl-heading truncate">{team.name}</div>
                            <div className="font-mono text-xs text-sl-muted">{team.slug}</div>
                          </div>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-middle text-xs text-sl-muted">
                      {imEditModus ? (
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={editSaison}
                            onChange={(e) => setEditSaison(e.target.value)}
                            placeholder={tText(locale, 'Saison', 'Season')}
                            className="w-24 rounded-md border border-sl-border-strong bg-sl-canvas px-2 py-1 text-xs text-sl-primary"
                          />
                          <input
                            type="text"
                            value={editAltersklasse}
                            onChange={(e) => setEditAltersklasse(e.target.value)}
                            placeholder={tText(locale, 'Kategorie', 'Division')}
                            className="w-28 rounded-md border border-sl-border-strong bg-sl-canvas px-2 py-1 text-xs text-sl-primary"
                          />
                        </div>
                      ) : (
                        <span>
                          {[saison, altersklasse, formatDatum(team.erstelltAm, locale)]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 align-middle text-xs font-medium">
                      {team.status === 'ACTIVE' ? (
                        <span className="text-sl-success-text">
                          {tText(locale, 'Aktiv', 'Active')}
                        </span>
                      ) : (
                        <span className="text-sl-warning-text">
                          {tText(locale, 'Archiviert · Lesemodus', 'Archived · Read-only')}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 align-middle text-right font-mono text-xs tabular-nums text-sl-primary">
                      {team.mitgliederAnzahl}
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {imEditModus ? (
                          <>
                            <button
                              type="button"
                              disabled={speichert}
                              onClick={() => void handleTeamSpeichern(team.id)}
                              className="rounded-md bg-sl-accent px-2.5 py-1.5 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover whitespace-nowrap"
                            >
                              {tText(locale, 'Speichern', 'Save')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setBearbeiteId(null)}
                              className="rounded-md border border-sl-border px-2.5 py-1.5 text-xs text-sl-muted hover:text-sl-primary whitespace-nowrap"
                            >
                              {tText(locale, 'Abbrechen', 'Cancel')}
                            </button>
                          </>
                        ) : (
                          <>
                            {team.kannBearbeiten && (
                              <button
                                type="button"
                                onClick={() => starteBearbeitung(team)}
                                className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated transition-colors whitespace-nowrap"
                              >
                                <Pencil className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                                <span>{tText(locale, 'Bearbeiten', 'Edit')}</span>
                              </button>
                            )}
                            {daten?.istClubAdmin && (
                              <button
                                type="button"
                                disabled={speichert}
                                onClick={() => void handleStatusWechsel(team)}
                                className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-muted hover:border-sl-border-strong hover:text-sl-primary transition-colors whitespace-nowrap"
                              >
                                {team.status === 'ACTIVE' ? (
                                  <>
                                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{tText(locale, 'Archivieren', 'Archive')}</span>
                                  </>
                                ) : (
                                  <>
                                    <ArchiveRestore className="h-3.5 w-3.5 text-sl-accent" aria-hidden="true" />
                                    <span>{tText(locale, 'Reaktivieren', 'Restore')}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
