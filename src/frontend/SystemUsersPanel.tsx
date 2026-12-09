import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  KeyRound,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps, RegistrierungsModus } from '@sidelineos/plugin-sdk';
import type {
  SystemBenutzerAntwortDTO,
  SystemBenutzerEintragDTO,
  SystemPasswordResetAntwortDTO,
  SystemRegistrierungsModusAntwortDTO,
} from '../shared/contracts.ts';
import { kopiereText, pluginApiJson } from './apiHelpers.ts';
import {
  accountStatusLabel,
  formatDatum,
  formatDatumZeit,
  profilSichtbarkeitLabel,
  registrierungsModusLabel,
  tText,
} from './i18n.ts';

type BenutzerFilter = 'all' | 'active' | 'suspended' | 'sysadmin';

interface AktiverResetToken {
  user: SystemBenutzerEintragDTO;
  token: string;
  gueltigBis: string;
  resetEndpoint: string;
}

const REGISTRIERUNGS_MODI: ReadonlyArray<{
  id: RegistrierungsModus;
  deTitel: string;
  enTitel: string;
  deBeschreibung: string;
  enBeschreibung: string;
}> = [
  {
    id: 'invite_only',
    deTitel: 'Nur per Einladung',
    enTitel: 'Invite Only',
    deBeschreibung: 'Standard. Neue Konten entstehen über gültige Vereins- oder Team-Einladungslinks.',
    enBeschreibung: 'Default. New accounts can only be created via valid club or team invite links.',
  },
  {
    id: 'open',
    deTitel: 'Offene Registrierung',
    enTitel: 'Open Registration',
    deBeschreibung: 'Selbstregistrierung über /api/v2/auth/register inkl. autarkem Nutzer-Workspace.',
    enBeschreibung: 'Self-registration via /api/v2/auth/register with a personal user workspace.',
  },
  {
    id: 'closed',
    deTitel: 'Geschlossen',
    enTitel: 'Closed',
    deBeschreibung: 'Keine Selbstregistrierung. Neue Konten können nur durch Sysadmins angelegt werden.',
    enBeschreibung: 'Registration disabled. Only sysadmins can create new accounts.',
  },
];

export function SystemUsersPanel({
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [benutzer, setBenutzer] = useState<SystemBenutzerEintragDTO[]>([]);
  const [registrierungsModus, setRegistrierungsModus] = useState<RegistrierungsModus>('invite_only');
  const [aktiverSysadminAnzahl, setAktiverSysadminAnzahl] = useState(0);
  const [laden, setLaden] = useState(true);
  const [modusSpeichert, setModusSpeichert] = useState(false);
  const [busyUuid, setBusyUuid] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [filter, setFilter] = useState<BenutzerFilter>('all');
  const [suche, setSuche] = useState('');

  // Einmal-Passwort-Reset-Dialog & Anzeige
  const [resetZiel, setResetZiel] = useState<SystemBenutzerEintragDTO | null>(null);
  const [resetStunden, setResetStunden] = useState<number>(24);
  const [erzeugterToken, setErzeugterToken] = useState<AktiverResetToken | null>(null);
  const [tokenKopiert, setTokenKopiert] = useState(false);

  // DSGVO-Löschbestätigung (kein window.confirm)
  const [loeschZiel, setLoeschZiel] = useState<SystemBenutzerEintragDTO | null>(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<SystemBenutzerAntwortDTO>(apiFetch, '/users');
      setBenutzer(res.users);
      setAktiverSysadminAnzahl(res.aktiverSysadminAnzahl);
      setRegistrierungsModus(res.registrationMode);
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Benutzerkonten konnten nicht geladen werden.'
      );
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten]);

  const anzahlAktiv = useMemo(
    () => benutzer.filter((u) => u.accountStatus === 'ACTIVE').length,
    [benutzer]
  );
  const anzahlGesperrt = useMemo(
    () => benutzer.filter((u) => u.accountStatus === 'SUSPENDED').length,
    [benutzer]
  );

  const gefilterteBenutzer = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return benutzer.filter((u) => {
      if (filter === 'active' && u.accountStatus !== 'ACTIVE') return false;
      if (filter === 'suspended' && u.accountStatus !== 'SUSPENDED') return false;
      if (filter === 'sysadmin' && !u.istSysadmin) return false;
      if (!q) return true;
      return (
        u.vollerName.toLowerCase().includes(q) ||
        u.benutzername.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [benutzer, filter, suche]);

  async function handleModusWechsel(neuerModus: RegistrierungsModus) {
    if (neuerModus === registrierungsModus || modusSpeichert) return;
    setModusSpeichert(true);
    setFehler(null);
    setErfolg(null);
    try {
      const res = await pluginApiJson<SystemRegistrierungsModusAntwortDTO>(
        apiFetch,
        '/registration-mode',
        {
          method: 'PUT',
          body: JSON.stringify({ mode: neuerModus }),
        }
      );
      setRegistrierungsModus(res.mode);
      setErfolg(
        tText(
          locale,
          `Registrierungsmodus auf "${registrierungsModusLabel(res.mode, locale)}" umgestellt.`,
          `Registration mode updated to "${registrierungsModusLabel(res.mode, locale)}".`
        )
      );
      await onContextRefresh();
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Registrierungsmodus konnte nicht geändert werden.'
      );
    } finally {
      setModusSpeichert(false);
    }
  }

  async function handleAccountStatusToggle(u: SystemBenutzerEintragDTO) {
    const neuerStatus = u.accountStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setBusyUuid(u.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/users/${encodeURIComponent(u.uuid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ accountStatus: neuerStatus }),
      });
      setErfolg(
        neuerStatus === 'SUSPENDED'
          ? tText(
              locale,
              `Konto "${u.vollerName}" wurde gesperrt (aktive Sessions wurden invalidiert).`,
              `Account "${u.vollerName}" has been suspended (active sessions invalidated).`
            )
          : tText(
              locale,
              `Konto "${u.vollerName}" wurde reaktiviert.`,
              `Account "${u.vollerName}" has been reactivated.`
            )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Kontostatus konnte nicht geändert werden.');
    } finally {
      setBusyUuid(null);
    }
  }

  async function handleSysadminToggle(u: SystemBenutzerEintragDTO) {
    const neuerWert = !u.istSysadmin;
    setBusyUuid(u.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/users/${encodeURIComponent(u.uuid)}`, {
        method: 'PATCH',
        body: JSON.stringify({ istSysadmin: neuerWert }),
      });
      setErfolg(
        neuerWert
          ? tText(
              locale,
              `${u.vollerName} hat nun Sysadmin-Rechte.`,
              `Granted Sysadmin privileges to ${u.vollerName}.`
            )
          : tText(
              locale,
              `Sysadmin-Rechte von ${u.vollerName} wurden entzogen.`,
              `Revoked Sysadmin privileges from ${u.vollerName}.`
            )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Sysadmin-Status konnte nicht geändert werden.'
      );
    } finally {
      setBusyUuid(null);
    }
  }

  async function handleResetTokenErzeugen() {
    if (!resetZiel) return;
    setBusyUuid(resetZiel.uuid);
    setFehler(null);
    setErfolg(null);
    setTokenKopiert(false);
    try {
      const res = await pluginApiJson<SystemPasswordResetAntwortDTO>(
        apiFetch,
        `/users/${encodeURIComponent(resetZiel.uuid)}/password-reset`,
        {
          method: 'POST',
          body: JSON.stringify({ expiresInHours: resetStunden }),
        }
      );
      setErzeugterToken({
        user: resetZiel,
        token: res.token,
        gueltigBis: res.gueltigBis,
        resetEndpoint: res.resetEndpoint,
      });
      setResetZiel(null);
    } catch (err) {
      setFehler(
        err instanceof Error
          ? err.message
          : 'Passwort-Reset-Token konnte nicht erzeugt werden.'
      );
    } finally {
      setBusyUuid(null);
    }
  }

  async function handleBenutzerLoeschen() {
    if (!loeschZiel) return;
    setBusyUuid(loeschZiel.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/users/${encodeURIComponent(loeschZiel.uuid)}`, {
        method: 'DELETE',
      });
      setErfolg(
        tText(
          locale,
          `Benutzerkonto "${loeschZiel.vollerName}" (@${loeschZiel.benutzername}) wurde DSGVO-konform gelöscht.`,
          `User account "${loeschZiel.vollerName}" (@${loeschZiel.benutzername}) was permanently deleted.`
        )
      );
      setLoeschZiel(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Benutzerkonto konnte nicht gelöscht werden.');
    } finally {
      setBusyUuid(null);
    }
  }

  async function handleTokenKopieren(token: string) {
    const ok = await kopiereText(token);
    setTokenKopiert(ok);
    if (ok) {
      window.setTimeout(() => setTokenKopiert(false), 2500);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Benutzer & Registrierung', 'Users & Registration')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">{benutzer.length}</span>{' '}
            {tText(locale, 'Konten', 'accounts')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-success-text">{anzahlAktiv}</span>{' '}
            {tText(locale, 'aktiv', 'active')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-danger-text">{anzahlGesperrt}</span>{' '}
            {tText(locale, 'gesperrt', 'suspended')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">
              {aktiverSysadminAnzahl}
            </span>{' '}
            {tText(locale, 'aktive Sysadmins', 'active sysadmins')}
          </p>
        </div>

        <p className="max-w-md text-xs text-sl-muted">
          {tText(
            locale,
            'Globale Kontensteuerung über Core-SDK (core:users-manage). Selbstlöschung und Sperren des letzten Sysadmins werden serverseitig blockiert.',
            'Global account administration via Core SDK (core:users-manage). Self-deletion and locking the last active sysadmin are blocked server-side.'
          )}
        </p>
      </header>

      {/* Globaler Registrierungsmodus */}
      <div className="rounded-lg border border-sl-border bg-sl-surface p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Globaler Registrierungsmodus', 'Global Registration Mode')}
            </h2>
            <p className="mt-0.5 text-xs text-sl-muted">
              {tText(
                locale,
                'Steuert das Verhalten von /api/v2/auth/register für neue Benutzerkonten.',
                'Controls /api/v2/auth/register behavior for new user accounts.'
              )}
            </p>
          </div>
          <span className="font-mono text-xs text-sl-accent">
            {registrierungsModus}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {REGISTRIERUNGS_MODI.map((opt) => {
            const aktiv = registrierungsModus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={modusSpeichert || laden}
                aria-pressed={aktiv}
                onClick={() => void handleModusWechsel(opt.id)}
                className={`rounded-lg border p-3.5 text-left transition-colors disabled:opacity-60 ${
                  aktiv
                    ? 'border-sl-accent bg-sl-elevated'
                    : 'border-sl-border bg-sl-canvas hover:border-sl-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sl-heading">
                    {tText(locale, opt.deTitel, opt.enTitel)}
                  </span>
                  {aktiv && <Check className="h-3.5 w-3.5 text-sl-accent shrink-0" aria-hidden="true" />}
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-sl-muted">
                  {tText(locale, opt.deBeschreibung, opt.enBeschreibung)}
                </p>
              </button>
            );
          })}
        </div>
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

      {/* Einmalige Anzeige des erzeugten Passwort-Reset-Tokens */}
      {erzeugterToken && (
        <div className="rounded-lg border border-sl-accent/60 bg-sl-surface p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(
                  locale,
                  `Einmal-Passwort-Reset-Token für ${erzeugterToken.user.vollerName}`,
                  `One-Time Password Reset Token for ${erzeugterToken.user.vollerName}`
                )}
              </h2>
              <p className="mt-0.5 text-xs text-sl-warning-text">
                {tText(
                  locale,
                  'Dieses Klartext-Token wird aus Sicherheitsgründen nur einmal angezeigt. Bitte jetzt kopieren und sicher weitergeben.',
                  'For security, this plaintext token is displayed only once. Copy and share it securely now.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setErzeugterToken(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-64 flex-1 overflow-x-auto rounded-md border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-xs text-sl-heading">
              {erzeugterToken.token}
            </code>
            <button
              type="button"
              onClick={() => void handleTokenKopieren(erzeugterToken.token)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover whitespace-nowrap shrink-0"
            >
              {tokenKopiert ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tText(locale, 'Kopiert', 'Copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tText(locale, 'Token kopieren', 'Copy Token')}</span>
                </>
              )}
            </button>
          </div>

          <p className="text-xs text-sl-muted">
            {tText(locale, 'Gültig bis:', 'Expires at:')}{' '}
            <span className="font-mono tabular-nums text-sl-primary">
              {formatDatumZeit(erzeugterToken.gueltigBis, locale)}
            </span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            {tText(locale, 'Einlösbar (einmalig) über', 'Redeemable once via')}{' '}
            <code className="font-mono text-sl-primary">{erzeugterToken.resetEndpoint}</code>
          </p>
        </div>
      )}

      {/* Passwort-Reset-Konfiguration */}
      {resetZiel && (
        <div className="rounded-lg border border-sl-border-strong bg-sl-surface p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(
                  locale,
                  `Passwort-Reset-Token erzeugen — ${resetZiel.vollerName}`,
                  `Generate Password Reset Token — ${resetZiel.vollerName}`
                )}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                @{resetZiel.benutzername} · {resetZiel.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setResetZiel(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Gültigkeitsdauer (1–168 Stunden)', 'Validity (1–168 hours)')}
              </span>
              <select
                value={resetStunden}
                onChange={(e) => setResetStunden(Number(e.target.value))}
                className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                <option value={1}>{tText(locale, '1 Stunde', '1 hour')}</option>
                <option value={6}>{tText(locale, '6 Stunden', '6 hours')}</option>
                <option value={24}>{tText(locale, '24 Stunden (Standard)', '24 hours (Default)')}</option>
                <option value={48}>{tText(locale, '48 Stunden', '48 hours')}</option>
                <option value={72}>{tText(locale, '72 Stunden (3 Tage)', '72 hours (3 days)')}</option>
                <option value={168}>{tText(locale, '168 Stunden (7 Tage)', '168 hours (7 days)')}</option>
              </select>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setResetZiel(null)}
                className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
              >
                {tText(locale, 'Abbrechen', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={busyUuid === resetZiel.uuid}
                onClick={() => void handleResetTokenErzeugen()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-50 whitespace-nowrap"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tText(locale, 'Einmal-Token erzeugen', 'Generate One-Time Token')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DSGVO-Löschdialog */}
      {loeschZiel && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="gdpr-delete-heading"
          className="rounded-lg border border-sl-danger/60 bg-sl-surface p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2
                id="gdpr-delete-heading"
                className="font-display text-sm font-semibold text-sl-danger-text"
              >
                {tText(
                  locale,
                  `Benutzerkonto endgültig löschen (DSGVO) — ${loeschZiel.vollerName}`,
                  `Permanently Delete Account (GDPR) — ${loeschZiel.vollerName}`
                )}
              </h2>
              <p className="text-xs leading-relaxed text-sl-muted">
                {tText(
                  locale,
                  `Das Benutzerkonto @${loeschZiel.benutzername} (${loeschZiel.email}) wird unwiderruflich entfernt. Alle aktiven Sitzungen sowie Vereins- und Teammitgliedschaften dieses Kontos werden mitgelöscht.`,
                  `Account @${loeschZiel.benutzername} (${loeschZiel.email}) will be permanently removed along with all active sessions and club/team memberships.`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLoeschZiel(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLoeschZiel(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={busyUuid === loeschZiel.uuid}
              onClick={() => void handleBenutzerLoeschen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-danger bg-sl-danger/20 px-4 py-2 text-xs font-semibold text-sl-danger-text hover:bg-sl-danger/30 disabled:opacity-50 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Endgültig löschen', 'Delete Permanently')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter & Suche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={tText(locale, 'Benutzer filtern', 'Filter users')}
          className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
        >
          {(
            [
              { id: 'all', label: tText(locale, 'Alle', 'All') },
              { id: 'active', label: tText(locale, 'Aktiv', 'Active') },
              { id: 'suspended', label: tText(locale, 'Gesperrt', 'Suspended') },
              { id: 'sysadmin', label: 'Sysadmins' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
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
            placeholder={tText(
              locale,
              'Name, Benutzername oder E-Mail…',
              'Search name, username, or email…'
            )}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Benutzer-Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-56 rounded bg-sl-elevated" />
                <div className="h-4 w-40 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : gefilterteBenutzer.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-sl-muted">
            {tText(locale, 'Keine Benutzerkonten gefunden.', 'No user accounts found.')}
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Benutzer', 'User')}</th>
                <th className="px-4 py-3">{tText(locale, 'Status', 'Status')}</th>
                <th className="px-4 py-3">{tText(locale, 'Systemrolle', 'System Role')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteBenutzer.map((u) => {
                const istBusy = busyUuid === u.uuid;
                const istGesperrt = u.accountStatus === 'SUSPENDED';
                const sperrenGesperrt =
                  istBusy ||
                  (!istGesperrt && (u.istEigenesKonto || u.istLetzterAktiverSysadmin));
                const sysadminGesperrt = istBusy || (u.istSysadmin && u.istLetzterAktiverSysadmin);
                const loeschenGesperrt =
                  istBusy || u.istEigenesKonto || u.istLetzterAktiverSysadmin;

                return (
                  <tr key={u.uuid} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-middle">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sl-heading">{u.vollerName}</span>
                        {u.istEigenesKonto && (
                          <span className="font-mono text-[11px] text-sl-accent">
                            ({tText(locale, 'Du', 'You')})
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-sl-muted">
                        <span className="font-mono">@{u.benutzername}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span>{u.email}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span>
                          {tText(locale, 'Profil:', 'Profile:')}{' '}
                          {profilSichtbarkeitLabel(u.profileVisibility, locale)}
                        </span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatDatum(u.erstelltAm, locale)}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          istGesperrt ? 'text-sl-danger-text' : 'text-sl-success-text'
                        }
                      >
                        {accountStatusLabel(u.accountStatus, locale)}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-middle text-xs">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={
                            u.istSysadmin
                              ? 'inline-flex items-center gap-1 font-medium text-sl-accent'
                              : 'text-sl-muted'
                          }
                        >
                          {u.istSysadmin && (
                            <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {u.istSysadmin
                              ? 'Sysadmin'
                              : tText(locale, 'Benutzer', 'User')}
                          </span>
                        </span>
                        {u.istLetzterAktiverSysadmin && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-sl-warning-text">
                            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {tText(
                                locale,
                                'Letzter aktiver Sysadmin',
                                'Last active sysadmin'
                              )}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={sperrenGesperrt}
                          onClick={() => void handleAccountStatusToggle(u)}
                          title={
                            sperrenGesperrt && !istBusy
                              ? tText(
                                  locale,
                                  'Eigenes Konto oder letzter aktiver Sysadmin geschützt',
                                  'Own account or last active sysadmin is protected'
                                )
                              : undefined
                          }
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                            istGesperrt
                              ? 'border-sl-success/50 text-sl-success-text hover:bg-sl-success/10'
                              : 'border-sl-border text-sl-primary hover:bg-sl-elevated'
                          }`}
                        >
                          {istGesperrt ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tText(locale, 'Reaktivieren', 'Reactivate')}</span>
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                              <span>{tText(locale, 'Sperren', 'Suspend')}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={sysadminGesperrt}
                          onClick={() => void handleSysadminToggle(u)}
                          title={
                            sysadminGesperrt && !istBusy
                              ? tText(
                                  locale,
                                  'Letzter aktiver Sysadmin kann nicht herabgestuft werden',
                                  'Last active sysadmin cannot be demoted'
                                )
                              : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          {u.istSysadmin ? (
                            <>
                              <ShieldOff className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                              <span>{tText(locale, 'Sysadmin entziehen', 'Revoke Sysadmin')}</span>
                            </>
                          ) : (
                            <>
                              <Shield className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                              <span>{tText(locale, 'Zum Sysadmin', 'Make Sysadmin')}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={istBusy}
                          onClick={() => {
                            setResetZiel(u);
                            setResetStunden(24);
                            setLoeschZiel(null);
                            setFehler(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>{tText(locale, 'Reset-Token', 'Reset Token')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={loeschenGesperrt}
                          onClick={() => {
                            setLoeschZiel(u);
                            setResetZiel(null);
                            setFehler(null);
                          }}
                          title={
                            loeschenGesperrt && !istBusy
                              ? tText(
                                  locale,
                                  'Selbstlöschung und Löschen des letzten Sysadmins sind blockiert',
                                  'Self-deletion and removing the last sysadmin are blocked'
                                )
                              : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-danger-text hover:border-sl-danger/60 disabled:opacity-40 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tText(locale, 'Löschen', 'Delete')}</span>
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
