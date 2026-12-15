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
import type { PluginSettingsPanelProps, SpaceKind } from '@sidelineos/plugin-sdk';
import {
  AKZENT_FARBEN_PALETTE,
  SPACE_KINDS,
  formatiereBytes,
  normalisiereSlug,
  type SystemBenutzerAuswahlDTO,
  type SystemSpaceErstellenAntwortDTO,
  type SystemSpaceMetadatenDTO,
  type SystemSpacesAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { formatDatum, spaceKindLabel, spaceStatusLabel, tText } from './i18n.ts';

export function SystemSpacesPanel({
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [spaces, setSpaces] = useState<SystemSpaceMetadatenDTO[]>([]);
  const [benutzerAuswahl, setBenutzerAuswahl] = useState<SystemBenutzerAuswahlDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [formOffen, setFormOffen] = useState(false);
  const [speichert, setSpeichert] = useState(false);
  const [suche, setSuche] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuell, setSlugManuell] = useState(false);
  const [kind, setKind] = useState<SpaceKind>('club');
  const [accentColor, setAccentColor] = useState('#f59e0b');
  const [adminMode, setAdminMode] = useState<'none' | 'existing' | 'create'>('none');
  const [existingAdminUuid, setExistingAdminUuid] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [spacesRes, usersRes] = await Promise.all([
        pluginApiJson<SystemSpacesAntwortDTO>(apiFetch, '/spaces'),
        pluginApiJson<{ users: SystemBenutzerAuswahlDTO[] }>(apiFetch, '/users/select'),
      ]);
      setSpaces(spacesRes.spaces);
      setBenutzerAuswahl(usersRes.users);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Wurzel-Spaces konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten]);

  const gefilterteSpaces = useMemo(() => {
    const q = suche.trim().toLowerCase();
    if (!q) return spaces;
    return spaces.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.kind.toLowerCase().includes(q)
    );
  }, [spaces, suche]);

  async function handleAnlegen(e: FormEvent) {
    e.preventDefault();
    if (speichert) return;
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);
    try {
      const res = await pluginApiJson<SystemSpaceErstellenAntwortDTO>(apiFetch, '/spaces', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug: slug || normalisiereSlug(name),
          kind,
          accentColor,
          initialAdminMode: adminMode,
          initialAdminUserUuid: adminMode === 'existing' ? existingAdminUuid : undefined,
          newAdmin:
            adminMode === 'create'
              ? {
                  benutzername: newAdminUsername,
                  vollerName: newAdminName,
                  email: newAdminEmail,
                  passwort: newAdminPassword,
                }
              : undefined,
        }),
      });
      setName('');
      setSlug('');
      setSlugManuell(false);
      setAdminMode('none');
      setExistingAdminUuid('');
      setNewAdminUsername('');
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      setFormOffen(false);
      setErfolg(
        res.initialAdmin
          ? tText(
              locale,
              `Wurzel-Space "${res.space.name}" inkl. Space-Admin @${res.initialAdmin.benutzername} angelegt.`,
              `Root space "${res.space.name}" created with Space Admin @${res.initialAdmin.benutzername}.`
            )
          : tText(
              locale,
              `Wurzel-Space "${res.space.name}" angelegt.`,
              `Root space "${res.space.name}" created.`
            )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Space konnte nicht angelegt werden.');
    } finally {
      setSpeichert(false);
    }
  }

  const gesamtKinder = useMemo(
    () => spaces.reduce((acc, s) => acc + s.childSpaceCount, 0),
    [spaces]
  );

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Spaces & Mandanten', 'Spaces & Tenants')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">{spaces.length}</span>{' '}
            {tText(locale, 'Wurzel-Spaces', 'root spaces')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">{gesamtKinder}</span>{' '}
            {tText(locale, 'Unter-Spaces', 'child spaces')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span>
              {tText(
                locale,
                'Metadaten-Ansicht ohne Inhaltszugriff',
                'Metadata-only view without content access'
              )}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormOffen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tText(locale, 'Wurzel-Space anlegen', 'Create Root Space')}</span>
        </button>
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
          <button type="button" onClick={() => setFehler(null)}>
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
          <button type="button" onClick={() => setErfolg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {formOffen && (
        <form
          onSubmit={handleAnlegen}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Neuen Wurzel-Space anlegen (Ebene 0)', 'Create New Root Space (Depth 0)')}
            </h2>
            <button
              type="button"
              onClick={() => setFormOffen(false)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugManuell) setSlug(normalisiereSlug(e.target.value));
                }}
                placeholder={tText(locale, 'z. B. Dresden Monarchs', 'e.g. Dresden Monarchs')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">Slug</span>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugManuell(true);
                  setSlug(normalisiereSlug(e.target.value));
                }}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Art', 'Kind')}
              </span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as SpaceKind)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                {SPACE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {spaceKindLabel(k, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {AKZENT_FARBEN_PALETTE.map((f) => (
              <button
                key={f.hex}
                type="button"
                onClick={() => setAccentColor(f.hex)}
                aria-label={f.label}
                className={`h-6 w-6 rounded-md border-2 ${
                  accentColor === f.hex ? 'border-sl-heading' : 'border-transparent'
                }`}
                style={{ backgroundColor: f.hex }}
              />
            ))}
          </div>

          <div className="space-y-3 border-t border-sl-border pt-4">
            <span className="block text-xs font-medium text-sl-muted">
              {tText(locale, 'Initialer Space-Admin (optional)', 'Initial Space Admin (optional)')}
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'none', label: tText(locale, 'Ohne Zuweisung', 'None') },
                  { id: 'existing', label: tText(locale, 'Bestehenden Nutzer wählen', 'Select existing user') },
                  { id: 'create', label: tText(locale, 'Neuen Admin anlegen', 'Create new admin') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAdminMode(opt.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    adminMode === opt.id
                      ? 'border-sl-accent bg-sl-elevated text-sl-heading'
                      : 'border-sl-border bg-sl-canvas text-sl-muted hover:text-sl-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {adminMode === 'existing' && (
              <select
                required
                value={existingAdminUuid}
                onChange={(e) => setExistingAdminUuid(e.target.value)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none md:w-96"
              >
                <option value="">{tText(locale, 'Benutzer wählen…', 'Select user…')}</option>
                {benutzerAuswahl.map((u) => (
                  <option key={u.uuid} value={u.uuid}>
                    {u.vollerName} (@{u.benutzername})
                  </option>
                ))}
              </select>
            )}

            {adminMode === 'create' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value)}
                  placeholder={tText(locale, 'Benutzername', 'Username')}
                  className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder={tText(locale, 'Vollständiger Name', 'Full Name')}
                  className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="admin@verein.de"
                  className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder={tText(locale, 'Initialpasswort (min. 8 Zeichen)', 'Initial password (min 8 chars)')}
                  className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-sl-border pt-3">
            <button
              type="button"
              onClick={() => setFormOffen(false)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={speichert}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              {tText(locale, 'Anlegen', 'Create')}
            </button>
          </div>
        </form>
      )}

      {/* Suche */}
      <div className="relative w-full sm:w-80">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sl-subtle"
          aria-hidden="true"
        />
        <input
          type="search"
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          placeholder={tText(locale, 'Wurzel-Space suchen…', 'Search root spaces…')}
          className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
        />
      </div>

      {/* Tabelle */}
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
        ) : gefilterteSpaces.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Building2 className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm text-sl-muted">
              {tText(locale, 'Keine Wurzel-Spaces gefunden.', 'No root spaces found.')}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Wurzel-Space', 'Root Space')}</th>
                <th className="px-4 py-3">{tText(locale, 'Unter-Spaces', 'Child Spaces')}</th>
                <th className="px-4 py-3">{tText(locale, 'Speicherpool', 'Storage Pool')}</th>
                <th className="px-4 py-3">{tText(locale, 'Status', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteSpaces.map((s) => (
                <tr key={s.id} className="hover:bg-sl-elevated/40 transition-colors">
                  <td className="px-4 py-3 align-middle">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 shrink-0 rounded-sm"
                        style={{ backgroundColor: s.accentColor }}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="font-medium text-sl-heading">{s.name}</div>
                        <div className="mt-0.5 text-xs text-sl-muted">
                          <span className="font-mono">/{s.slug}</span>
                          <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                            ·
                          </span>
                          <span>{spaceKindLabel(s.kind, locale)}</span>
                          <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatDatum(s.createdAt, locale)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-3 align-middle text-xs text-sl-muted">
                    <span className="font-mono tabular-nums text-sl-primary">
                      {s.activeChildCount}
                    </span>{' '}
                    {tText(locale, 'aktiv', 'active')}
                    {s.archivedChildCount > 0 && (
                      <>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-sl-warning-text">
                          {s.archivedChildCount}
                        </span>{' '}
                        {tText(locale, 'archiviert', 'archived')}
                      </>
                    )}
                    {s.lockedChildCount > 0 && (
                      <>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-sl-danger-text">
                          {s.lockedChildCount}
                        </span>{' '}
                        {tText(locale, 'gesperrt', 'locked')}
                      </>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle font-mono text-xs tabular-nums text-sl-primary whitespace-nowrap">
                    {formatiereBytes(s.storageUsedBytes)}
                    {s.storageQuotaBytes !== null
                      ? ` / ${formatiereBytes(s.storageQuotaBytes)}`
                      : ` (${tText(locale, 'unbegrenzt', 'unlimited')})`}
                  </td>

                  <td className="px-4 py-3 align-middle text-xs whitespace-nowrap">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={
                          s.status === 'LOCKED'
                            ? 'inline-flex items-center gap-1 font-medium text-sl-danger-text'
                            : s.status === 'ARCHIVED'
                              ? 'font-medium text-sl-warning-text'
                              : 'font-medium text-sl-success-text'
                        }
                      >
                        {s.status === 'LOCKED' && <Lock className="h-3 w-3" aria-hidden="true" />}
                        <span>{spaceStatusLabel(s.status, locale)}</span>
                      </span>
                      {s.status === 'LOCKED' && s.lockOwnerNode && (
                        <span className="font-mono text-[11px] text-sl-muted">
                          {s.lockOwnerNode}
                        </span>
                      )}
                    </div>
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
