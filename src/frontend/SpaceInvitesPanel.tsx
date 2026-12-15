import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Link2,
  Mail,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps, SpaceRolle } from '@sidelineos/plugin-sdk';
import {
  SPACE_ROLLEN,
  type EinladungErstellenAntwortDTO,
  type EinladungenAntwortDTO,
} from '../shared/contracts.ts';
import { kopiereText, pluginApiJson } from './apiHelpers.ts';
import { SpaceStatusBanner } from './SpaceStatusBanner.tsx';
import { formatDatum, formatDatumZeit, spaceRolleLabel, tText } from './i18n.ts';

export function SpaceInvitesPanel({
  space: initialSpace,
  isReadOnly: initialReadOnly,
  lockInfo,
  locale,
  apiFetch,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<EinladungenAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [erstelltBusy, setErstelltBusy] = useState(false);
  const [widerrufId, setWiderrufId] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [neuerLink, setNeuerLink] = useState<EinladungErstellenAntwortDTO | null>(null);
  const [kopiert, setKopiert] = useState(false);

  const [zielSpaceId, setZielSpaceId] = useState('');
  const [role, setRole] = useState<SpaceRolle>('MEMBER');
  const [tagsText, setTagsText] = useState('');
  const [alsoJoinRoot, setAlsoJoinRoot] = useState(true);
  const [zielEmail, setZielEmail] = useState('');
  const [gueltigTage, setGueltigTage] = useState(7);
  const [bestaetigung, setBestaetigung] = useState(false);
  const [perEmailSenden, setPerEmailSenden] = useState(false);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<EinladungenAntwortDTO>(apiFetch, '/invites');
      setDaten(res);
      setZielSpaceId((prev) => prev || res.space.id);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladungen konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, initialSpace?.id]);

  const aktuellerSpace = daten?.space ?? initialSpace;
  const schreibgeschuetzt =
    Boolean(daten?.isReadOnly ?? initialReadOnly) ||
    aktuellerSpace?.status === 'ARCHIVED' ||
    aktuellerSpace?.status === 'LOCKED';

  const gewaehlterZielSpace = useMemo(
    () => daten?.zielSpaces.find((s) => s.id === zielSpaceId) ?? aktuellerSpace,
    [daten, zielSpaceId, aktuellerSpace]
  );

  const spaceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of daten?.zielSpaces ?? []) {
      map.set(s.id, s.name);
    }
    return map;
  }, [daten]);

  async function handleErstellen(e: FormEvent) {
    e.preventDefault();
    if (schreibgeschuetzt || erstelltBusy) return;
    setErstelltBusy(true);
    setFehler(null);
    setKopiert(false);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await pluginApiJson<EinladungErstellenAntwortDTO>(apiFetch, '/invites', {
        method: 'POST',
        body: JSON.stringify({
          spaceId: zielSpaceId || aktuellerSpace?.id,
          role,
          tags,
          alsoJoinRoot: (gewaehlterZielSpace?.depth ?? 0) > 0 ? alsoJoinRoot : false,
          zielEmail: zielEmail.trim() || undefined,
          bestaetigungErforderlich: bestaetigung,
          gueltigTage,
          perEmailSenden: Boolean(daten?.smtpAktiv && zielEmail.trim() && perEmailSenden),
        }),
      });
      setNeuerLink(res);
      setTagsText('');
      setZielEmail('');
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladung konnte nicht erstellt werden.');
    } finally {
      setErstelltBusy(false);
    }
  }

  async function handleWiderrufen(id: string) {
    setWiderrufId(id);
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, `/invites/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladung konnte nicht widerrufen werden.');
    } finally {
      setWiderrufId(null);
    }
  }

  async function handleLinkKopieren(pfad: string) {
    const url =
      typeof window !== 'undefined' && window.location.origin
        ? `${window.location.origin}${pfad}`
        : pfad;
    const ok = await kopiereText(url);
    setKopiert(ok);
    if (ok) window.setTimeout(() => setKopiert(false), 2500);
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Einladungen', 'Invitations')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.invitations.filter((i) => i.aktiv).length ?? 0}
            </span>{' '}
            {tText(locale, 'aktive Links', 'active links')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span>
              {daten?.smtpAktiv
                ? tText(locale, 'E-Mail-Versand verfügbar', 'Email delivery available')
                : tText(locale, 'Link-Versand (kein SMTP-Kanal aktiv)', 'Link sharing (no SMTP channel)')}
            </span>
          </p>
        </div>
      </header>

      <SpaceStatusBanner
        space={aktuellerSpace ?? null}
        isReadOnly={daten?.isReadOnly ?? initialReadOnly}
        lockInfo={lockInfo}
        locale={locale}
      />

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

      {neuerLink && (
        <div className="space-y-3 rounded-lg border border-sl-accent/60 bg-sl-surface p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(locale, 'Einladungslink erstellt', 'Invitation Link Created')}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {tText(locale, 'Gültig bis', 'Valid until')}{' '}
                <span className="font-mono tabular-nums text-sl-primary">
                  {formatDatumZeit(neuerLink.einladung.gueltigBis, locale)}
                </span>
                {neuerLink.einladung.alsoJoinRoot && (
                  <>
                    <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {tText(locale, 'inkl. Beitritt im Wurzel-Space', 'includes root space membership')}
                    </span>
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNeuerLink(null)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-64 flex-1 overflow-x-auto rounded-md border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-xs text-sl-heading">
              {neuerLink.pfad}
            </code>
            <button
              type="button"
              onClick={() => void handleLinkKopieren(neuerLink.pfad)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover whitespace-nowrap"
            >
              {kopiert ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tText(locale, 'Kopiert', 'Copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tText(locale, 'Link kopieren', 'Copy Link')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Einladung erstellen */}
      <form
        onSubmit={handleErstellen}
        className="space-y-4 rounded-lg border border-sl-border bg-sl-surface p-5"
      >
        <h2 className="font-display text-sm font-semibold text-sl-heading">
          {tText(locale, 'Neuen Einladungslink erzeugen', 'Create New Invitation Link')}
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Ziel-Space', 'Target Space')}
            </span>
            <select
              disabled={schreibgeschuetzt}
              value={zielSpaceId}
              onChange={(e) => setZielSpaceId(e.target.value)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {(daten?.zielSpaces ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Ebene {s.depth})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Zielrolle', 'Target Role')}
            </span>
            <select
              disabled={schreibgeschuetzt}
              value={role}
              onChange={(e) => setRole(e.target.value as SpaceRolle)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {SPACE_ROLLEN.map((r) => (
                <option key={r} value={r}>
                  {spaceRolleLabel(r, locale)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Gültigkeit (Tage)', 'Validity (Days)')}
            </span>
            <input
              type="number"
              min={1}
              max={90}
              disabled={schreibgeschuetzt}
              value={gueltigTage}
              onChange={(e) => setGueltigTage(Number(e.target.value))}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm tabular-nums text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Vorbelegte Tags (optional)', 'Pre-assigned Tags (optional)')}
            </span>
            <input
              type="text"
              disabled={schreibgeschuetzt}
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder={tText(locale, 'z. B. Offense, QB', 'e.g. Offense, QB')}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none disabled:opacity-50"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Ziel-E-Mail (optional)', 'Target Email (optional)')}
            </span>
            <input
              type="email"
              disabled={schreibgeschuetzt}
              value={zielEmail}
              onChange={(e) => setZielEmail(e.target.value)}
              placeholder="name@verein.de"
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none disabled:opacity-50"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-sl-border pt-3 text-xs text-sl-muted">
          {(gewaehlterZielSpace?.depth ?? 0) > 0 && (
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={schreibgeschuetzt}
                checked={alsoJoinRoot}
                onChange={(e) => setAlsoJoinRoot(e.target.checked)}
                className="h-3.5 w-3.5 accent-sl-accent"
              />
              <span>
                {tText(
                  locale,
                  'Automatisch auch im Wurzel-Space als Mitglied aufnehmen',
                  'Also join root space automatically as member'
                )}
              </span>
            </label>
          )}

          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              disabled={schreibgeschuetzt}
              checked={bestaetigung}
              onChange={(e) => setBestaetigung(e.target.checked)}
              className="h-3.5 w-3.5 accent-sl-accent"
            />
            <span>{tText(locale, 'Admin-Freigabe nach Beitritt erforderlich', 'Require admin approval')}</span>
          </label>

          {daten?.smtpAktiv && (
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                disabled={schreibgeschuetzt || !zielEmail.trim()}
                checked={perEmailSenden}
                onChange={(e) => setPerEmailSenden(e.target.checked)}
                className="h-3.5 w-3.5 accent-sl-accent"
              />
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Per SMTP-Kanal zustellen', 'Send via SMTP channel')}</span>
            </label>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={schreibgeschuetzt || erstelltBusy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tText(locale, 'Einladungslink erstellen', 'Create Invite Link')}</span>
          </button>
        </div>
      </form>

      {/* Bestehende Einladungen */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="p-4 text-xs text-sl-muted">
            {tText(locale, 'Einladungen werden geladen…', 'Loading invitations…')}
          </div>
        ) : !daten || daten.invitations.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Link2 className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm text-sl-muted">
              {tText(locale, 'Noch keine Einladungslinks vorhanden.', 'No invitation links yet.')}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Ziel-Space & Rolle', 'Target Space & Role')}</th>
                <th className="px-4 py-3">{tText(locale, 'Details', 'Details')}</th>
                <th className="px-4 py-3">{tText(locale, 'Gültig bis', 'Expires')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktion', 'Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {daten.invitations.map((inv) => (
                <tr key={inv.id} className="hover:bg-sl-elevated/40 transition-colors">
                  <td className="px-4 py-3 align-middle">
                    <div className="font-medium text-sl-heading">
                      {spaceNameMap.get(inv.spaceId) ?? inv.spaceId}
                    </div>
                    <div className="mt-0.5 text-xs text-sl-muted">
                      <span>{spaceRolleLabel(inv.role, locale)}</span>
                      {inv.alsoJoinRoot && (
                        <>
                          <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                            ·
                          </span>
                          <span>{tText(locale, 'inkl. Wurzel-Space', 'incl. root space')}</span>
                        </>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3 align-middle text-xs text-sl-muted">
                    {inv.zielEmail && <div>{inv.zielEmail}</div>}
                    {inv.tags.length > 0 && <div>{inv.tags.join(' · ')}</div>}
                    {!inv.zielEmail && inv.tags.length === 0 && (
                      <span className="text-sl-subtle">{tText(locale, 'Allgemeiner Link', 'General link')}</span>
                    )}
                  </td>

                  <td className="px-4 py-3 align-middle font-mono text-xs tabular-nums text-sl-primary whitespace-nowrap">
                    {formatDatum(inv.gueltigBis, locale)}
                    <span className="ml-2 font-sans text-sl-muted">
                      {inv.aktiv
                        ? tText(locale, 'Aktiv', 'Active')
                        : tText(locale, 'Widerrufen', 'Revoked')}
                    </span>
                  </td>

                  <td className="px-4 py-3 align-middle text-right">
                    {inv.aktiv && (
                      <button
                        type="button"
                        disabled={schreibgeschuetzt || widerrufId === inv.id}
                        onClick={() => void handleWiderrufen(inv.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-danger-text hover:border-sl-danger/60 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tText(locale, 'Widerrufen', 'Revoke')}</span>
                      </button>
                    )}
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
