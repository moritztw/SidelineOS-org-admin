import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Pencil,
  Plus,
  Search,
  UserMinus,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps, TeamRolle } from '@sidelineos/plugin-sdk';
import {
  bereinigeGruppen,
  type GruppenVorlageDTO,
  type TeamMitgliedEintragDTO,
  type TeamMitgliederAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { formatDatum, teamRolleLabel, tText } from './i18n.ts';

export function TeamMembersPanel({
  club,
  team: aktiverTeamKontext,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<TeamMitgliederAntwortDTO | null>(null);
  const [vorlagen, setVorlagen] = useState<GruppenVorlageDTO[]>([]);
  const [gewaehltesTeamId, setGewaehltesTeamId] = useState<string>('');
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);
  const [suche, setSuche] = useState('');

  // Mitglied bearbeiten (Rolle + Gruppen)
  const [editMitglied, setEditMitglied] = useState<TeamMitgliedEintragDTO | null>(null);
  const [editRolle, setEditRolle] = useState<TeamRolle>('MEMBER');
  const [editGruppen, setEditGruppen] = useState<string[]>([]);
  const [neueGruppe, setNeueGruppe] = useState('');

  // Entfernen-Bestätigung (kein window.confirm)
  const [entfernenZiel, setEntfernenZiel] = useState<TeamMitgliedEintragDTO | null>(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [tmRes, tplRes] = await Promise.all([
        pluginApiJson<TeamMitgliederAntwortDTO>(apiFetch, '/team-members'),
        pluginApiJson<{ templates: GruppenVorlageDTO[] }>(apiFetch, '/group-templates').catch(
          () => ({ templates: [] })
        ),
      ]);
      setDaten(tmRes);
      setVorlagen(tplRes.templates);

      setGewaehltesTeamId((prev) => {
        if (prev && tmRes.teams.some((t) => t.id === prev)) return prev;
        if (aktiverTeamKontext && tmRes.teams.some((t) => t.id === aktiverTeamKontext.id)) {
          return aktiverTeamKontext.id;
        }
        const erstesAktiv = tmRes.teams.find((t) => t.status === 'ACTIVE');
        return erstesAktiv?.id ?? tmRes.teams[0]?.id ?? '';
      });
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Teammitglieder konnten nicht geladen werden.'
      );
    } finally {
      setLaden(false);
    }
  }, [apiFetch, aktiverTeamKontext]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, club?.id]);

  const aktivesTeam = useMemo(
    () => daten?.teams.find((t) => t.id === gewaehltesTeamId) ?? null,
    [daten, gewaehltesTeamId]
  );

  const istArchiviert = aktivesTeam?.status === 'ARCHIVED';

  const teamMitglieder = useMemo(() => {
    const liste = gewaehltesTeamId ? daten?.membersByTeam[gewaehltesTeamId] ?? [] : [];
    const q = suche.trim().toLowerCase();
    if (!q) return liste;
    return liste.filter(
      (m) =>
        m.user.vollerName.toLowerCase().includes(q) ||
        m.user.benutzername.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.groups.some((g) => g.toLowerCase().includes(q))
    );
  }, [daten, gewaehltesTeamId, suche]);

  function oeffneBearbeiten(m: TeamMitgliedEintragDTO) {
    setEditMitglied(m);
    setEditRolle(m.rolle);
    setEditGruppen([...m.groups]);
    setNeueGruppe('');
    setEntfernenZiel(null);
    setFehler(null);
    setErfolg(null);
  }

  function fuegeGruppeHinzu(raw: string) {
    const teile = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (teile.length === 0) return;
    setEditGruppen((prev) => bereinigeGruppen([...prev, ...teile]));
    setNeueGruppe('');
  }

  async function handleSpeichern(e: FormEvent) {
    e.preventDefault();
    if (!editMitglied || !aktivesTeam) return;
    setBusyUuid(editMitglied.userUuid);
    setFehler(null);
    setErfolg(null);
    try {
      const finaleGruppen = neueGruppe.trim()
        ? bereinigeGruppen([
            ...editGruppen,
            ...neueGruppe
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ])
        : editGruppen;

      await pluginApiJson(
        apiFetch,
        `/teams/${encodeURIComponent(aktivesTeam.id)}/members/${encodeURIComponent(editMitglied.userUuid)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            rolle: editRolle,
            groups: finaleGruppen,
            status: 'ACTIVE',
          }),
        }
      );
      setErfolg(
        tText(
          locale,
          `Rolle und Gruppen für ${editMitglied.user.vollerName} gespeichert.`,
          `Saved role and groups for ${editMitglied.user.vollerName}.`
        )
      );
      setEditMitglied(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Änderungen konnten nicht gespeichert werden.');
    } finally {
      setBusyUuid(null);
    }
  }

  async function handleAusTeamEntfernen() {
    if (!entfernenZiel || !aktivesTeam) return;
    setBusyUuid(entfernenZiel.userUuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(
        apiFetch,
        `/teams/${encodeURIComponent(aktivesTeam.id)}/members/${encodeURIComponent(entfernenZiel.userUuid)}`,
        { method: 'DELETE' }
      );
      setErfolg(
        tText(
          locale,
          `${entfernenZiel.user.vollerName} wurde aus "${aktivesTeam.name}" entfernt. Vereinsmitgliedschaft und Benutzerkonto bleiben erhalten.`,
          `Removed ${entfernenZiel.user.vollerName} from "${aktivesTeam.name}". Club membership and user account remain intact.`
        )
      );
      setEntfernenZiel(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mitglied konnte nicht entfernt werden.');
    } finally {
      setBusyUuid(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Teammitglieder', 'Team Members')}
          </h1>
          <p className="text-sm text-sl-muted">
            {club?.name ?? '—'}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            {daten?.istClubAdmin
              ? tText(locale, 'Alle Teams im Verein', 'All club teams')
              : tText(
                  locale,
                  'Eingeschränkt auf deine verwalteten Teams (TEAM_ADMIN)',
                  'Scoped to teams where you hold TEAM_ADMIN'
                )}
          </p>
        </div>

        <p className="max-w-md text-xs text-sl-muted">
          {tText(
            locale,
            'Das Entfernen aus einem Team berührt weder die Vereinsmitgliedschaft noch das autarke SidelineOS-Konto.',
            'Removing a member from a team leaves their club membership and personal SidelineOS account untouched.'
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

      {/* Team-Auswahl + Suche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={gewaehltesTeamId}
            onChange={(e) => {
              setGewaehltesTeamId(e.target.value);
              setEditMitglied(null);
              setEntfernenZiel(null);
            }}
            aria-label={tText(locale, 'Team auswählen', 'Select team')}
            className="rounded-lg border border-sl-border bg-sl-surface px-3 py-2 text-xs font-medium text-sl-heading focus:border-sl-accent focus:outline-none"
          >
            {(daten?.teams ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.status === 'ARCHIVED' ? ` (${tText(locale, 'Archiv', 'Archived')})` : ''}
              </option>
            ))}
          </select>

          {aktivesTeam && (
            <span className="inline-flex items-center gap-2 text-xs text-sl-muted">
              <span
                className="h-2.5 w-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: aktivesTeam.akzentFarbe || '#f59e0b' }}
              />
              <span className="font-mono tabular-nums text-sl-primary">
                {teamMitglieder.length}
              </span>{' '}
              {tText(locale, 'Mitglieder', 'members')}
            </span>
          )}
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
            placeholder={tText(locale, 'Name, E-Mail oder Gruppe…', 'Search name, email, or group…')}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {istArchiviert && (
        <div
          role="note"
          className="flex items-center gap-2.5 rounded-lg border border-sl-border-strong bg-sl-surface px-4 py-3 text-xs text-sl-muted"
        >
          <Archive className="h-4 w-4 shrink-0 text-sl-warning-text" aria-hidden="true" />
          <span>
            {tText(
              locale,
              'Dieses Team ist archiviert und befindet sich im Lesemodus. Änderungen an Mitgliedschaften sind erst nach Reaktivierung möglich.',
              'This team is archived (read-only). Re-activate it before editing or removing memberships.'
            )}
          </span>
        </div>
      )}

      {/* Bearbeiten-Formular */}
      {editMitglied && aktivesTeam && !istArchiviert && (
        <form
          onSubmit={handleSpeichern}
          className="rounded-lg border border-sl-border-strong bg-sl-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(
                  locale,
                  `Teammitglied bearbeiten — ${editMitglied.user.vollerName}`,
                  `Edit Team Member — ${editMitglied.user.vollerName}`
                )}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {aktivesTeam.name} · @{editMitglied.user.benutzername}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditMitglied(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Teamrolle', 'Team Role')}
              </span>
              <select
                value={editRolle}
                onChange={(e) => setEditRolle(e.target.value as TeamRolle)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                <option value="MEMBER">{teamRolleLabel('MEMBER', locale)}</option>
                <option value="STAFF">{teamRolleLabel('STAFF', locale)}</option>
                <option value="TEAM_ADMIN">{teamRolleLabel('TEAM_ADMIN', locale)}</option>
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Gruppen / Tags hinzufügen', 'Add Groups / Tags')}
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={neueGruppe}
                  onChange={(e) => setNeueGruppe(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      fuegeGruppeHinzu(neueGruppe);
                    }
                  }}
                  placeholder={tText(locale, 'z. B. Offense, Torwart', 'e.g. Offense, Goalkeeper')}
                  className="flex-1 rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => fuegeGruppeHinzu(neueGruppe)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sl-border-strong bg-sl-elevated px-3 py-2 text-xs font-medium text-sl-heading hover:bg-sl-border whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tText(locale, 'Tag', 'Tag')}</span>
                </button>
              </div>
            </div>
          </div>

          {editGruppen.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {editGruppen.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setEditGruppen((prev) => prev.filter((x) => x !== g))}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sl-border-strong bg-sl-elevated px-2.5 py-1 text-xs text-sl-primary hover:border-sl-danger/60 hover:text-sl-danger-text"
                >
                  <span>{g}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {vorlagen.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-sl-subtle">
                {tText(locale, 'Vorlagen:', 'Templates:')}
              </span>
              {vorlagen.slice(0, 4).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setEditGruppen((prev) => bereinigeGruppen([...prev, ...tpl.groups]))
                  }
                  className="rounded-md border border-sl-border bg-sl-canvas px-2 py-0.5 text-xs text-sl-muted hover:border-sl-accent hover:text-sl-primary"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditMitglied(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busyUuid === editMitglied.userUuid}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-50"
            >
              {tText(locale, 'Speichern', 'Save')}
            </button>
          </div>
        </form>
      )}

      {/* Entfernen-Bestätigung */}
      {entfernenZiel && aktivesTeam && (
        <div
          role="dialog"
          aria-modal="false"
          className="rounded-lg border border-sl-danger/50 bg-sl-surface p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-sm font-semibold text-sl-danger-text">
                {tText(
                  locale,
                  `${entfernenZiel.user.vollerName} aus "${aktivesTeam.name}" entfernen?`,
                  `Remove ${entfernenZiel.user.vollerName} from "${aktivesTeam.name}"?`
                )}
              </h2>
              <p className="text-xs leading-relaxed text-sl-muted">
                {tText(
                  locale,
                  'Es wird ausschließlich die Mitgliedschaft in diesem Team entfernt. Die Vereinsmitgliedschaft sowie das persönliche Benutzerkonto und der eigene Workspace bleiben vollständig erhalten.',
                  'Only the membership in this team will be removed. The user keeps their club membership, personal account, and workspace.'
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
              disabled={busyUuid === entfernenZiel.userUuid}
              onClick={() => void handleAusTeamEntfernen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-danger bg-sl-danger/20 px-4 py-2 text-xs font-semibold text-sl-danger-text hover:bg-sl-danger/30 disabled:opacity-50 whitespace-nowrap"
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Aus Team entfernen', 'Remove from Team')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Team-Kader-Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-52 rounded bg-sl-elevated" />
                <div className="h-4 w-32 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : !aktivesTeam ? (
          <div className="px-6 py-12 text-center text-sm text-sl-muted">
            {tText(
              locale,
              'Keine verwalteten Teams verfügbar.',
              'No managed teams available.'
            )}
          </div>
        ) : teamMitglieder.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-sl-muted">
            {tText(
              locale,
              'Keine Mitglieder in diesem Team gefunden.',
              'No members found in this team.'
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Mitglied', 'Member')}</th>
                <th className="px-4 py-3">{tText(locale, 'Teamrolle', 'Team Role')}</th>
                <th className="px-4 py-3">{tText(locale, 'Gruppen / Tags', 'Groups / Tags')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {teamMitglieder.map((m) => {
                const istBusy = busyUuid === m.userUuid;
                return (
                  <tr key={m.userUuid} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-middle">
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
                          {formatDatum(m.beigetretenAm, locale)}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-xs font-mono text-sl-primary whitespace-nowrap">
                      {teamRolleLabel(m.rolle, locale)}
                    </td>

                    <td className="px-4 py-3 align-middle text-xs text-sl-muted">
                      {m.groups.length > 0
                        ? m.groups.join(' · ')
                        : tText(locale, '—', '—')}
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={istArchiviert || istBusy}
                          onClick={() => oeffneBearbeiten(m)}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>{tText(locale, 'Bearbeiten', 'Edit')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={istArchiviert || istBusy}
                          onClick={() => {
                            setEntfernenZiel(m);
                            setEditMitglied(null);
                            setFehler(null);
                          }}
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
