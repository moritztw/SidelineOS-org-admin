import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Plus,
  Search,
  ShieldCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  ClubRolle,
  PluginSettingsPanelProps,
  TeamRolle,
} from '@sidelineos/plugin-sdk';
import {
  bereinigeGruppen,
  type ClubMitgliedMitTeamsDTO,
  type ClubMitgliederAntwortDTO,
  type GruppenVorlageDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { clubRolleLabel, formatDatum, teamRolleLabel, tText } from './i18n.ts';

type RollenFilter = 'all' | ClubRolle;

export function MembersPanel({
  club,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<ClubMitgliederAntwortDTO | null>(null);
  const [vorlagen, setVorlagen] = useState<GruppenVorlageDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [speichertId, setSpeichertId] = useState<string | null>(null);

  const [suche, setSuche] = useState('');
  const [rollenFilter, setRollenFilter] = useState<RollenFilter>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');

  // Team- & Gruppen-Zuweisung für ausgewähltes Vereinsmitglied (#26)
  const [zuweisungMitglied, setZuweisungMitglied] = useState<ClubMitgliedMitTeamsDTO | null>(null);
  const [zielTeamId, setZielTeamId] = useState('');
  const [zielTeamRolle, setZielTeamRolle] = useState<TeamRolle>('MEMBER');
  const [gruppenListe, setGruppenListe] = useState<string[]>([]);
  const [neueGruppeInput, setNeueGruppeInput] = useState('');

  // Entfernen-Bestätigung (#2 — kein window.confirm)
  const [entfernenZiel, setEntfernenZiel] = useState<
    | { kind: 'club'; mitglied: ClubMitgliedMitTeamsDTO }
    | { kind: 'team'; mitglied: ClubMitgliedMitTeamsDTO; teamId: string; teamName: string }
    | null
  >(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [mitgliederRes, tplRes] = await Promise.all([
        pluginApiJson<ClubMitgliederAntwortDTO>(apiFetch, '/members'),
        pluginApiJson<{ templates: GruppenVorlageDTO[] }>(apiFetch, '/group-templates').catch(
          () => ({ templates: [] })
        ),
      ]);
      setDaten(mitgliederRes);
      setVorlagen(tplRes.templates);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mitgliederliste konnte nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, club?.id]);

  const aktiveTeams = useMemo(
    () => (daten?.teams ?? []).filter((t) => t.status === 'ACTIVE'),
    [daten]
  );

  const gefilterteMitglieder = useMemo(() => {
    const liste = daten?.members ?? [];
    const q = suche.trim().toLowerCase();
    return liste.filter((m) => {
      if (rollenFilter !== 'all' && m.mitgliedschaft.rolle !== rollenFilter) return false;
      if (teamFilter === 'unassigned' && m.teams.length > 0) return false;
      if (
        teamFilter !== 'all' &&
        teamFilter !== 'unassigned' &&
        !m.teams.some((t) => t.teamId === teamFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.user.vollerName.toLowerCase().includes(q) ||
        m.user.benutzername.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.teams.some(
          (t) =>
            t.teamName.toLowerCase().includes(q) ||
            t.groups.some((g) => g.toLowerCase().includes(q))
        )
      );
    });
  }, [daten, rollenFilter, teamFilter, suche]);

  async function handleClubRolleAendern(mitglied: ClubMitgliedMitTeamsDTO, neueRolle: ClubRolle) {
    setSpeichertId(mitglied.user.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/members/${encodeURIComponent(mitglied.user.uuid)}`, {
        method: 'PUT',
        body: JSON.stringify({
          rolle: neueRolle,
          status: mitglied.mitgliedschaft.status,
        }),
      });
      setErfolg(
        tText(
          locale,
          `Vereinsrolle von ${mitglied.user.vollerName} auf ${clubRolleLabel(neueRolle, locale)} geändert.`,
          `Updated ${mitglied.user.vollerName}'s club role to ${clubRolleLabel(neueRolle, locale)}.`
        )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Vereinsrolle konnte nicht geändert werden.');
    } finally {
      setSpeichertId(null);
    }
  }

  function oeffneTeamZuweisung(mitglied: ClubMitgliedMitTeamsDTO, initialTeamId?: string) {
    setZuweisungMitglied(mitglied);
    const gewaehltId = initialTeamId || aktiveTeams[0]?.id || '';
    setZielTeamId(gewaehltId);
    const bestehend = mitglied.teams.find((t) => t.teamId === gewaehltId);
    setZielTeamRolle(bestehend?.rolle ?? 'MEMBER');
    setGruppenListe(bestehend ? [...bestehend.groups] : []);
    setNeueGruppeInput('');
    setFehler(null);
    setErfolg(null);
  }

  function handleZielTeamWechsel(teamId: string) {
    setZielTeamId(teamId);
    if (!zuweisungMitglied) return;
    const bestehend = zuweisungMitglied.teams.find((t) => t.teamId === teamId);
    setZielTeamRolle(bestehend?.rolle ?? 'MEMBER');
    setGruppenListe(bestehend ? [...bestehend.groups] : []);
  }

  function fuegeGruppeHinzu(raw: string) {
    const teile = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (teile.length === 0) return;
    setGruppenListe((prev) => bereinigeGruppen([...prev, ...teile]));
    setNeueGruppeInput('');
  }

  async function handleTeamZuweisungSpeichern(e: FormEvent) {
    e.preventDefault();
    if (!zuweisungMitglied || !zielTeamId) return;
    setSpeichertId(zuweisungMitglied.user.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      const finaleGruppen = neueGruppeInput.trim()
        ? bereinigeGruppen([
            ...gruppenListe,
            ...neueGruppeInput
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ])
        : gruppenListe;

      await pluginApiJson(
        apiFetch,
        `/teams/${encodeURIComponent(zielTeamId)}/members/${encodeURIComponent(zuweisungMitglied.user.uuid)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            rolle: zielTeamRolle,
            groups: finaleGruppen,
            status: 'ACTIVE',
          }),
        }
      );
      const teamName = aktiveTeams.find((t) => t.id === zielTeamId)?.name ?? zielTeamId;
      setErfolg(
        tText(
          locale,
          `${zuweisungMitglied.user.vollerName} wurde "${teamName}" zugewiesen.`,
          `Assigned ${zuweisungMitglied.user.vollerName} to "${teamName}".`
        )
      );
      setZuweisungMitglied(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Team-Zuweisung fehlgeschlagen.');
    } finally {
      setSpeichertId(null);
    }
  }

  async function handleEntfernenBestaetigen() {
    if (!entfernenZiel) return;
    const { mitglied } = entfernenZiel;
    setSpeichertId(mitglied.user.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      if (entfernenZiel.kind === 'club') {
        await pluginApiJson(apiFetch, `/members/${encodeURIComponent(mitglied.user.uuid)}`, {
          method: 'DELETE',
        });
        setErfolg(
          tText(
            locale,
            `${mitglied.user.vollerName} wurde aus dem Verein entfernt. Das Benutzerkonto und der persönliche Workspace bleiben erhalten.`,
            `Removed ${mitglied.user.vollerName} from the club. Their user account and personal workspace remain intact.`
          )
        );
      } else {
        await pluginApiJson(
          apiFetch,
          `/teams/${encodeURIComponent(entfernenZiel.teamId)}/members/${encodeURIComponent(mitglied.user.uuid)}`,
          { method: 'DELETE' }
        );
        setErfolg(
          tText(
            locale,
            `${mitglied.user.vollerName} wurde aus "${entfernenZiel.teamName}" entfernt.`,
            `Removed ${mitglied.user.vollerName} from "${entfernenZiel.teamName}".`
          )
        );
      }
      setEntfernenZiel(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mitgliedschaft konnte nicht entfernt werden.');
    } finally {
      setSpeichertId(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Vereinsmitglieder', 'Club Members')}
          </h1>
          <p className="text-sm text-sl-muted">
            {club?.name ?? '—'}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.members.length ?? 0}
            </span>{' '}
            {tText(locale, 'Mitglieder', 'members')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.aktiverClubAdminAnzahl ?? 0}
            </span>{' '}
            {tText(locale, 'aktive Vereinsadmins', 'active club admins')}
          </p>
        </div>

        <p className="text-xs text-sl-muted max-w-md">
          {tText(
            locale,
            'Rollenkaskade: Jeder aktive Vereinsadmin besitzt automatisch TEAM_ADMIN-Rechte in allen Teams.',
            'Role cascade: Every active Club Admin automatically holds TEAM_ADMIN rights across all teams.'
          )}
        </p>
      </header>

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
            aria-label={tText(locale, 'Schließen', 'Close')}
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
            aria-label={tText(locale, 'Schließen', 'Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Entfernen-Bestätigung (#2) */}
      {entfernenZiel && (
        <div
          role="dialog"
          aria-modal="false"
          className="rounded-lg border border-sl-danger/50 bg-sl-surface p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold text-sl-danger-text">
                {entfernenZiel.kind === 'club'
                  ? tText(
                      locale,
                      `${entfernenZiel.mitglied.user.vollerName} aus dem Verein entfernen?`,
                      `Remove ${entfernenZiel.mitglied.user.vollerName} from the club?`
                    )
                  : tText(
                      locale,
                      `${entfernenZiel.mitglied.user.vollerName} aus "${entfernenZiel.teamName}" entfernen?`,
                      `Remove ${entfernenZiel.mitglied.user.vollerName} from "${entfernenZiel.teamName}"?`
                    )}
              </h2>
              <p className="text-xs leading-relaxed text-sl-muted">
                {entfernenZiel.kind === 'club'
                  ? tText(
                      locale,
                      'Die Vereinsmitgliedschaft sowie alle Team-Zuordnungen innerhalb dieses Vereins werden entfernt. Das autarke SidelineOS-Benutzerkonto und der persönliche Workspace bleiben unverändert erhalten.',
                      'The club membership and all team assignments within this club will be removed. The user keeps their autonomous SidelineOS account and personal workspace.'
                    )
                  : tText(
                      locale,
                      'Es wird ausschließlich die Mitgliedschaft in diesem Team entfernt. Vereinsmitgliedschaft und persönliches Konto bleiben bestehen.',
                      'Only this team assignment will be removed. Club membership and personal account remain untouched.'
                    )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEntfernenZiel(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEntfernenZiel(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={speichertId === entfernenZiel.mitglied.user.uuid}
              onClick={() => void handleEntfernenBestaetigen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-danger bg-sl-danger/20 px-4 py-2 text-xs font-semibold text-sl-danger-text hover:bg-sl-danger/30 disabled:opacity-50 whitespace-nowrap"
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {entfernenZiel.kind === 'club'
                  ? tText(locale, 'Aus Verein entfernen', 'Remove from Club')
                  : tText(locale, 'Aus Team entfernen', 'Remove from Team')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Direkte Team- & Gruppen-Zuweisung (#26) */}
      {zuweisungMitglied && (
        <form
          onSubmit={handleTeamZuweisungSpeichern}
          className="rounded-lg border border-sl-border-strong bg-sl-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(
                  locale,
                  `Team & Gruppen zuweisen — ${zuweisungMitglied.user.vollerName}`,
                  `Assign Team & Groups — ${zuweisungMitglied.user.vollerName}`
                )}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {zuweisungMitglied.user.email} · @{zuweisungMitglied.user.benutzername}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setZuweisungMitglied(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {aktiveTeams.length === 0 ? (
            <p className="text-xs text-sl-warning-text">
              {tText(
                locale,
                'Es existiert noch kein aktives Team. Bitte zuerst unter "Teams & Archiv" ein Team anlegen.',
                'No active team exists yet. Create a team under "Teams & Archive" first.'
              )}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-sl-muted">
                    {tText(locale, 'Ziel-Team (nur aktive Teams)', 'Target Team (active only)')}
                  </span>
                  <select
                    value={zielTeamId}
                    onChange={(e) => handleZielTeamWechsel(e.target.value)}
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
                  >
                    {aktiveTeams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-sl-muted">
                    {tText(locale, 'Teamrolle', 'Team Role')}
                  </span>
                  <select
                    value={zielTeamRolle}
                    onChange={(e) => setZielTeamRolle(e.target.value as TeamRolle)}
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
                  >
                    <option value="MEMBER">{teamRolleLabel('MEMBER', locale)}</option>
                    <option value="STAFF">{teamRolleLabel('STAFF', locale)}</option>
                    <option value="TEAM_ADMIN">{teamRolleLabel('TEAM_ADMIN', locale)}</option>
                  </select>
                </label>
              </div>

              <div className="space-y-2.5">
                <span className="text-xs font-medium text-sl-muted">
                  {tText(locale, 'Gruppen / Tags (sportartagnostisch)', 'Groups / Tags (sport-agnostic)')}
                </span>

                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={neueGruppeInput}
                    onChange={(e) => setNeueGruppeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        fuegeGruppeHinzu(neueGruppeInput);
                      }
                    }}
                    placeholder={tText(
                      locale,
                      'z. B. Offense, U19, Torwart (Enter oder Komma)',
                      'e.g. Offense, U19, Goalkeeper (Enter or comma)'
                    )}
                    className="min-w-60 flex-1 rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => fuegeGruppeHinzu(neueGruppeInput)}
                    className="inline-flex items-center gap-1 rounded-lg border border-sl-border-strong bg-sl-elevated px-3 py-2 text-xs font-medium text-sl-heading hover:bg-sl-border whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tText(locale, 'Tag hinzufügen', 'Add Tag')}</span>
                  </button>
                </div>

                {/* Aktive interaktive Tag-Buttons (klickbar zum Entfernen) */}
                {gruppenListe.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {gruppenListe.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGruppenListe((prev) => prev.filter((x) => x !== g))}
                        className="inline-flex items-center gap-1.5 rounded-md border border-sl-border-strong bg-sl-elevated px-2.5 py-1 text-xs text-sl-primary hover:border-sl-danger/60 hover:text-sl-danger-text transition-colors"
                      >
                        <span>{g}</span>
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}

                {/* Schnellauswahl aus Vereins- & Standardvorlagen */}
                {vorlagen.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-xs text-sl-subtle">
                      {tText(locale, 'Vorlagen-Vorschläge:', 'Template quick-add:')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {vorlagen.slice(0, 4).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() =>
                            setGruppenListe((prev) => bereinigeGruppen([...prev, ...tpl.groups]))
                          }
                          className="rounded-md border border-sl-border bg-sl-canvas px-2.5 py-1 text-xs text-sl-muted hover:border-sl-accent hover:text-sl-primary transition-colors"
                        >
                          + {tpl.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setZuweisungMitglied(null)}
                  className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
                >
                  {tText(locale, 'Abbrechen', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={speichertId === zuweisungMitglied.user.uuid}
                  className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-50"
                >
                  {tText(locale, 'Zuweisung speichern', 'Save Assignment')}
                </button>
              </div>
            </>
          )}
        </form>
      )}

      {/* Filterleiste */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label={tText(locale, 'Nach Vereinsrolle filtern', 'Filter by club role')}
            className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
          >
            {(
              [
                { id: 'all', label: tText(locale, 'Alle Rollen', 'All Roles') },
                { id: 'CLUB_ADMIN', label: clubRolleLabel('CLUB_ADMIN', locale) },
                { id: 'CLUB_MEMBER', label: clubRolleLabel('CLUB_MEMBER', locale) },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={rollenFilter === tab.id}
                onClick={() => setRollenFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  rollenFilter === tab.id
                    ? 'bg-sl-elevated text-sl-heading'
                    : 'text-sl-muted hover:text-sl-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label={tText(locale, 'Nach Team filtern', 'Filter by team')}
            className="rounded-lg border border-sl-border bg-sl-surface px-3 py-2 text-xs text-sl-primary focus:border-sl-accent focus:outline-none"
          >
            <option value="all">{tText(locale, 'Alle Teams', 'All Teams')}</option>
            <option value="unassigned">{tText(locale, 'Ohne Team-Zuordnung', 'No Team Assigned')}</option>
            {(daten?.teams ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.status === 'ARCHIVED' ? ` (${tText(locale, 'Archiv', 'Archived')})` : ''}
              </option>
            ))}
          </select>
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
            placeholder={tText(locale, 'Name, E-Mail, Team oder Gruppe…', 'Search name, email, team, or group…')}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Zentrale Mitglieder-Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-56 rounded bg-sl-elevated" />
                <div className="h-4 w-36 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : gefilterteMitglieder.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-sl-heading">
              {tText(locale, 'Keine Vereinsmitglieder gefunden.', 'No club members found.')}
            </p>
            <p className="text-xs text-sl-muted">
              {tText(
                locale,
                'Erstelle im Bereich "Einladungen" einen Vereins- oder Team-Einladungslink, um neue Mitglieder aufzunehmen.',
                'Create a club or team invite link under "Invitations" to onboard new members.'
              )}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Mitglied', 'Member')}</th>
                <th className="px-4 py-3">{tText(locale, 'Vereinsrolle', 'Club Role')}</th>
                <th className="px-4 py-3">{tText(locale, 'Teams & Gruppen', 'Teams & Groups')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteMitglieder.map((m) => {
                const istBusy = speichertId === m.user.uuid;
                return (
                  <tr key={m.user.uuid} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-sl-heading">{m.user.vollerName}</div>
                      <div className="mt-0.5 text-xs text-sl-muted">
                        <span className="font-mono">@{m.user.benutzername}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span>{m.user.email}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDatum(m.mitgliedschaft.beigetretenAm, locale)}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-col gap-1.5 items-start">
                        <select
                          value={m.mitgliedschaft.rolle}
                          disabled={istBusy}
                          onChange={(e) =>
                            void handleClubRolleAendern(m, e.target.value as ClubRolle)
                          }
                          aria-label={tText(
                            locale,
                            `Vereinsrolle für ${m.user.vollerName}`,
                            `Club role for ${m.user.vollerName}`
                          )}
                          className="rounded-md border border-sl-border bg-sl-canvas px-2.5 py-1.5 text-xs font-medium text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-60"
                        >
                          <option value="CLUB_ADMIN">{clubRolleLabel('CLUB_ADMIN', locale)}</option>
                          <option
                            value="CLUB_MEMBER"
                            disabled={m.istLetzterAktiverClubAdmin}
                          >
                            {clubRolleLabel('CLUB_MEMBER', locale)}
                          </option>
                        </select>
                        {m.istLetzterAktiverClubAdmin && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-sl-warning-text">
                            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {tText(
                                locale,
                                'Letzter aktiver Admin (geschützt)',
                                'Last active admin (protected)'
                              )}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      {m.teams.length === 0 ? (
                        <span className="text-xs text-sl-subtle">
                          {tText(locale, 'Noch keinem Team zugewiesen', 'No team assigned yet')}
                        </span>
                      ) : (
                        <div className="space-y-1.5">
                          {m.teams.map((tm) => (
                            <div key={tm.teamId} className="flex flex-wrap items-center gap-1 text-xs">
                              <button
                                type="button"
                                onClick={() => oeffneTeamZuweisung(m, tm.teamId)}
                                className="inline-flex items-center gap-1.5 font-medium text-sl-primary hover:text-sl-accent transition-colors text-left"
                              >
                                <span
                                  className="h-2.5 w-2.5 rounded-xs shrink-0"
                                  style={{ backgroundColor: tm.akzentFarbe || '#f59e0b' }}
                                />
                                <span>{tm.teamName}</span>
                              </button>
                              <span className="mx-1 text-sl-subtle" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-sl-muted">
                                {teamRolleLabel(tm.rolle, locale)}
                              </span>
                              {tm.groups.length > 0 && (
                                <>
                                  <span className="mx-1 text-sl-subtle" aria-hidden="true">
                                    /
                                  </span>
                                  <span className="text-sl-muted">{tm.groups.join(', ')}</span>
                                </>
                              )}
                              {tm.teamStatus !== 'ARCHIVED' && (
                                <button
                                  type="button"
                                  disabled={istBusy}
                                  onClick={() => {
                                    setEntfernenZiel({
                                      kind: 'team',
                                      mitglied: m,
                                      teamId: tm.teamId,
                                      teamName: tm.teamName,
                                    });
                                    setZuweisungMitglied(null);
                                  }}
                                  title={tText(
                                    locale,
                                    `Aus Team "${tm.teamName}" entfernen`,
                                    `Remove from "${tm.teamName}"`
                                  )}
                                  aria-label={tText(
                                    locale,
                                    `${m.user.vollerName} aus Team ${tm.teamName} entfernen`,
                                    `Remove ${m.user.vollerName} from ${tm.teamName}`
                                  )}
                                  className="ml-1 rounded p-0.5 text-sl-subtle hover:text-sl-danger-text transition-colors disabled:opacity-40"
                                >
                                  <X className="h-3 w-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 align-top text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEntfernenZiel(null);
                            oeffneTeamZuweisung(m);
                          }}
                          disabled={aktiveTeams.length === 0 || istBusy}
                          className="inline-flex items-center gap-1.5 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>{tText(locale, 'Team zuweisen', 'Assign Team')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={m.istLetzterAktiverClubAdmin || istBusy}
                          onClick={() => {
                            setZuweisungMitglied(null);
                            setEntfernenZiel({ kind: 'club', mitglied: m });
                          }}
                          title={
                            m.istLetzterAktiverClubAdmin
                              ? tText(
                                  locale,
                                  'Letzter aktiver Vereinsadmin kann nicht entfernt werden',
                                  'Last active club admin cannot be removed'
                                )
                              : tText(
                                  locale,
                                  'Mitgliedschaft aus Verein entfernen (Benutzerkonto bleibt erhalten)',
                                  'Remove from club (user account stays intact)'
                                )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-danger-text hover:border-sl-danger/60 disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tText(locale, 'Entfernen', 'Remove')}</span>
                        </button>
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
