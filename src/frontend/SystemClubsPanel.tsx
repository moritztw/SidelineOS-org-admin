import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  Lock,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import {
  formatiereBytes,
  normalisiereSlug,
  type SystemBenutzerAuswahlDTO,
  type SystemClubErstellenAntwortDTO,
  type SystemClubsAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { formatDatum, tText } from './i18n.ts';

type AdminModus = 'new' | 'existing' | 'none';

export function SystemClubsPanel({
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<SystemClubsAntwortDTO | null>(null);
  const [benutzer, setBenutzer] = useState<SystemBenutzerAuswahlDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [speichert, setSpeichert] = useState(false);

  const [suche, setSuche] = useState('');
  const [formOffen, setFormOffen] = useState(false);

  // Formularfelder
  const [clubName, setClubName] = useState('');
  const [clubSlug, setClubSlug] = useState('');
  const [slugManuell, setSlugManuell] = useState(false);
  const [sportart, setSportart] = useState('');
  const [region, setRegion] = useState('');

  const [adminModus, setAdminModus] = useState<AdminModus>('new');
  const [existingUserUuid, setExistingUserUuid] = useState('');
  const [adminBenutzername, setAdminBenutzername] = useState('');
  const [adminVollerName, setAdminVollerName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPasswort, setAdminPasswort] = useState('');

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [clubsRes, usersRes] = await Promise.all([
        pluginApiJson<SystemClubsAntwortDTO>(apiFetch, '/clubs'),
        pluginApiJson<{ users: SystemBenutzerAuswahlDTO[] }>(apiFetch, '/users').catch(() => ({
          users: [],
        })),
      ]);
      setDaten(clubsRes);
      setBenutzer(usersRes.users);
      if (usersRes.users.length > 0 && !existingUserUuid) {
        const nonSys = usersRes.users.find((u) => !u.istSysadmin) ?? usersRes.users[0];
        setExistingUserUuid(nonSys.uuid);
      }
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mandanten konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch, existingUserUuid]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten]);

  const gefilterteClubs = useMemo(() => {
    const liste = daten?.clubs ?? [];
    const q = suche.trim().toLowerCase();
    if (!q) return liste;
    return liste.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.speicher.nodeId.toLowerCase().includes(q)
    );
  }, [daten, suche]);

  const gesamtTeams = useMemo(
    () => (daten?.clubs ?? []).reduce((sum, c) => sum + c.teamCount, 0),
    [daten]
  );

  async function handleClubErstellen(e: FormEvent) {
    e.preventDefault();
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);

    try {
      const initialAdmin =
        adminModus === 'existing'
          ? { mode: 'existing', userUuid: existingUserUuid }
          : adminModus === 'new'
            ? {
                mode: 'new',
                benutzername: adminBenutzername.trim(),
                vollerName: adminVollerName.trim(),
                email: adminEmail.trim(),
                passwort: adminPasswort,
              }
            : { mode: 'none' };

      const res = await pluginApiJson<SystemClubErstellenAntwortDTO>(apiFetch, '/clubs', {
        method: 'POST',
        body: JSON.stringify({
          name: clubName.trim(),
          slug: clubSlug.trim() || normalisiereSlug(clubName),
          sportart: sportart.trim() || undefined,
          region: region.trim() || undefined,
          initialAdmin,
        }),
      });

      setClubName('');
      setClubSlug('');
      setSlugManuell(false);
      setSportart('');
      setRegion('');
      setAdminBenutzername('');
      setAdminVollerName('');
      setAdminEmail('');
      setAdminPasswort('');
      setFormOffen(false);

      setErfolg(
        res.initialAdmin
          ? tText(
              locale,
              `Verein "${res.club.name}" angelegt und ${res.initialAdmin.vollerName} (@${res.initialAdmin.benutzername}) als ersten CLUB_ADMIN zugeordnet.`,
              `Created club "${res.club.name}" and assigned ${res.initialAdmin.vollerName} (@${res.initialAdmin.benutzername}) as initial CLUB_ADMIN.`
            )
          : tText(
              locale,
              `Verein "${res.club.name}" wurde angelegt.`,
              `Created club "${res.club.name}".`
            )
      );

      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Verein konnte nicht angelegt werden.');
    } finally {
      setSpeichert(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Mandanten & Vereine anlegen', 'Tenants & Club Onboarding')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.clubs.length ?? 0}
            </span>{' '}
            {tText(locale, 'Vereine', 'clubs')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">{gesamtTeams}</span>{' '}
            {tText(locale, 'Teams gesamt', 'teams total')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOffen((v) => !v);
            setFehler(null);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tText(locale, 'Neuen Verein anlegen', 'Onboard New Club')}</span>
        </button>
      </header>

      {/* Strikte Admin-Trennung (#23) */}
      <div className="flex items-start gap-3 rounded-lg border border-sl-border bg-sl-surface px-4 py-3 text-xs text-sl-muted">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sl-accent" aria-hidden="true" />
        <p className="leading-relaxed">
          {tText(
            locale,
            'Strikte Mandantentrennung: Sysadmins sehen hier ausschließlich Vereins-Metadaten (Name, Slug, Team-Anzahl, Speicherpool) — keinerlei Vereinsmitglieder, Playbooks, Videos oder Einladungslinks.',
            'Strict tenant isolation: Sysadmins only view club metadata (name, slug, team counts, storage pool) — never club members, playbooks, videos, or invitations.'
          )}
        </p>
      </div>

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

      {/* Onboarding-Formular */}
      {formOffen && (
        <form
          onSubmit={handleClubErstellen}
          className="rounded-lg border border-sl-border-strong bg-sl-surface p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Neuen Verein registrieren', 'Register New Club')}
            </h2>
            <button
              type="button"
              onClick={() => setFormOffen(false)}
              className="text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Vereinsname', 'Club Name')}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={90}
                value={clubName}
                onChange={(e) => {
                  const val = e.target.value;
                  setClubName(val);
                  if (!slugManuell) setClubSlug(normalisiereSlug(val));
                }}
                placeholder={tText(locale, 'z. B. Frankfurt Universe e.V.', 'e.g. Frankfurt Universe')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Mandanten-Slug', 'Tenant Slug')}
              </span>
              <input
                type="text"
                required
                value={clubSlug}
                onChange={(e) => {
                  setSlugManuell(true);
                  setClubSlug(normalisiereSlug(e.target.value));
                }}
                placeholder="frankfurt-universe"
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Hauptsportart (optional)', 'Primary Sport (optional)')}
              </span>
              <input
                type="text"
                maxLength={60}
                value={sportart}
                onChange={(e) => setSportart(e.target.value)}
                placeholder={tText(locale, 'z. B. American Football, Fußball', 'e.g. American Football, Soccer')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Region / Stadt (optional)', 'Region / City (optional)')}
              </span>
              <input
                type="text"
                maxLength={60}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder={tText(locale, 'z. B. Hessen', 'e.g. Hesse')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>
          </div>

          {/* Ersten CLUB_ADMIN zuordnen */}
          <div className="space-y-3 border-t border-sl-border pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sl-heading">
                {tText(locale, 'Ersten Vereinsadmin (CLUB_ADMIN) zuordnen', 'Assign Initial Club Admin (CLUB_ADMIN)')}
              </span>

              <div
                role="tablist"
                className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-canvas p-1"
              >
                {(
                  [
                    { id: 'new', label: tText(locale, 'Neu anlegen', 'Create New') },
                    { id: 'existing', label: tText(locale, 'Bestehender Benutzer', 'Existing User') },
                    { id: 'none', label: tText(locale, 'Später zuweisen', 'Assign Later') },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={adminModus === tab.id}
                    onClick={() => setAdminModus(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      adminModus === tab.id
                        ? 'bg-sl-elevated text-sl-heading'
                        : 'text-sl-muted hover:text-sl-primary'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {adminModus === 'new' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs text-sl-muted">
                    {tText(locale, 'Voller Name', 'Full Name')}
                  </span>
                  <input
                    type="text"
                    required
                    value={adminVollerName}
                    onChange={(e) => setAdminVollerName(e.target.value)}
                    placeholder="Laura Bergmann"
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-sl-muted">
                    {tText(locale, 'Benutzername', 'Username')}
                  </span>
                  <input
                    type="text"
                    required
                    value={adminBenutzername}
                    onChange={(e) => setAdminBenutzername(e.target.value.toLowerCase())}
                    placeholder="laura.bergmann"
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-sl-muted">E-Mail</span>
                  <input
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="laura@verein.de"
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-sl-muted">
                    {tText(locale, 'Initialpasswort (mind. 8 Zeichen)', 'Initial Password (min. 8 chars)')}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={adminPasswort}
                    onChange={(e) => setAdminPasswort(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                  />
                </label>
              </div>
            )}

            {adminModus === 'existing' && (
              <label className="block space-y-1.5">
                <span className="text-xs text-sl-muted">
                  {tText(locale, 'Benutzerkonto auswählen', 'Select Existing Account')}
                </span>
                <select
                  value={existingUserUuid}
                  onChange={(e) => setExistingUserUuid(e.target.value)}
                  className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
                >
                  {benutzer.map((u) => (
                    <option key={u.uuid} value={u.uuid}>
                      {u.vollerName} (@{u.benutzername}) — {u.email}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOffen(false)}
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
                : tText(locale, 'Verein anlegen', 'Create Club')}
            </button>
          </div>
        </form>
      )}

      {/* Suche */}
      <div className="flex items-center justify-end">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sl-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder={tText(locale, 'Verein, Slug oder Node suchen…', 'Search club, slug, or node…')}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Mandanten-Tabelle (strikt Metadaten-only) */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-48 rounded bg-sl-elevated" />
                <div className="h-4 w-32 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : gefilterteClubs.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Building2 className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm font-medium text-sl-heading">
              {tText(locale, 'Keine Vereine gefunden.', 'No clubs found.')}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Verein', 'Club')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Teams', 'Teams')}</th>
                <th className="px-4 py-3">{tText(locale, 'Speicherpool', 'Storage Pool')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Angelegt am', 'Created')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteClubs.map((c) => (
                <tr key={c.id} className="hover:bg-sl-elevated/40 transition-colors">
                  <td className="px-4 py-3 align-middle">
                    <div className="font-medium text-sl-heading">{c.name}</div>
                    <div className="font-mono text-xs text-sl-muted">{c.slug}</div>
                  </td>

                  <td className="px-4 py-3 align-middle text-right font-mono text-xs tabular-nums">
                    <span className="text-sl-primary">{c.activeTeamCount}</span>
                    <span className="text-sl-subtle"> / {c.teamCount}</span>
                    {c.archivedTeamCount > 0 && (
                      <div className="text-[11px] text-sl-muted">
                        {c.archivedTeamCount} {tText(locale, 'archiviert', 'archived')}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle">
                    <div className="font-mono text-xs tabular-nums text-sl-primary">
                      {formatiereBytes(c.speicher.usedBytes)} /{' '}
                      {c.speicher.quotaBytes !== null
                        ? formatiereBytes(c.speicher.quotaBytes)
                        : tText(locale, 'Unbegrenzt', 'Unlimited')}
                    </div>
                    <div className="text-[11px] text-sl-muted">
                      Node <span className="font-mono">{c.speicher.nodeId}</span>
                      {c.speicher.auslastungProzent !== null && (
                        <>
                          <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`font-mono tabular-nums ${
                              c.speicher.hardLimitErreicht
                                ? 'text-sl-danger-text'
                                : c.speicher.softLimitErreicht
                                  ? 'text-sl-warning-text'
                                  : 'text-sl-muted'
                            }`}
                          >
                            {c.speicher.auslastungProzent} %
                          </span>
                        </>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3 align-middle text-right font-mono text-xs tabular-nums text-sl-muted">
                    {formatDatum(c.erstelltAm, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
