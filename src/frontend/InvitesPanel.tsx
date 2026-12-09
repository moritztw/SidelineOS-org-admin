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
import type {
  ClubRolle,
  PluginSettingsPanelProps,
  TeamRolle,
} from '@sidelineos/plugin-sdk';
import {
  bereinigeGruppen,
  type EinladungErstellenAntwortDTO,
  type EinladungenAntwortDTO,
  type GruppenVorlageDTO,
} from '../shared/contracts.ts';
import { kopiereText, pluginApiJson } from './apiHelpers.ts';
import { clubRolleLabel, formatDatum, teamRolleLabel, tText } from './i18n.ts';

type EinladungStatusFilter = 'active' | 'all' | 'inactive';

export function InvitesPanel({
  club,
  team: aktiverTeamKontext,
  locale,
  apiFetch,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<EinladungenAntwortDTO | null>(null);
  const [vorlagen, setVorlagen] = useState<GruppenVorlageDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [speichert, setSpeichert] = useState(false);

  const [statusFilter, setStatusFilter] = useState<EinladungStatusFilter>('active');
  const [erstellterLink, setErstellterLink] = useState<{
    pfad: string;
    zielLabel: string;
    benachrichtigt: boolean;
  } | null>(null);
  const [kopiert, setKopiert] = useState(false);

  // Formular
  const [zielTeamId, setZielTeamId] = useState<string>('');
  const [clubRolle, setClubRolle] = useState<ClubRolle>('CLUB_MEMBER');
  const [teamRolle, setTeamRolle] = useState<TeamRolle>('MEMBER');
  const [gruppenListe, setGruppenListe] = useState<string[]>([]);
  const [neueGruppe, setNeueGruppe] = useState('');
  const [zielEmail, setZielEmail] = useState('');
  const [gueltigTage, setGueltigTage] = useState(7);
  const [bestaetigungErforderlich, setBestaetigungErforderlich] = useState(false);
  const [sendNotification, setSendNotification] = useState(true);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [invRes, tplRes] = await Promise.all([
        pluginApiJson<EinladungenAntwortDTO>(apiFetch, '/invitations'),
        pluginApiJson<{ templates: GruppenVorlageDTO[] }>(apiFetch, '/group-templates').catch(
          () => ({ templates: [] })
        ),
      ]);
      setDaten(invRes);
      setVorlagen(tplRes.templates);

      const aktiveTeams = invRes.teams.filter((t) => t.status === 'ACTIVE');
      setZielTeamId((prev) => {
        if (!invRes.istClubAdmin) {
          if (prev && aktiveTeams.some((t) => t.id === prev)) return prev;
          if (aktiverTeamKontext && aktiveTeams.some((t) => t.id === aktiverTeamKontext.id)) {
            return aktiverTeamKontext.id;
          }
          return aktiveTeams[0]?.id ?? '';
        }
        return prev;
      });
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladungen konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch, aktiverTeamKontext]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, club?.id]);

  const aktiveTeams = useMemo(
    () => (daten?.teams ?? []).filter((t) => t.status === 'ACTIVE'),
    [daten]
  );

  const teamNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of daten?.teams ?? []) {
      map.set(t.id, t.name);
    }
    return map;
  }, [daten]);

  const gefilterteEinladungen = useMemo(() => {
    const liste = daten?.invitations ?? [];
    const jetzt = Date.now();
    return liste.filter((inv) => {
      const abgelaufen = Date.parse(inv.gueltigBis) < jetzt;
      const offen = inv.aktiv && !abgelaufen;
      if (statusFilter === 'active') return offen;
      if (statusFilter === 'inactive') return !offen;
      return true;
    });
  }, [daten, statusFilter]);

  function fuegeGruppeHinzu(raw: string) {
    const teile = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (teile.length === 0) return;
    setGruppenListe((prev) => bereinigeGruppen([...prev, ...teile]));
    setNeueGruppe('');
  }

  async function handleErstellen(e: FormEvent) {
    e.preventDefault();
    setSpeichert(true);
    setFehler(null);
    setKopiert(false);
    try {
      const finaleGruppen = neueGruppe.trim()
        ? bereinigeGruppen([
            ...gruppenListe,
            ...neueGruppe
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ])
        : gruppenListe;

      const istTeamEinladung = Boolean(zielTeamId);
      const res = await pluginApiJson<EinladungErstellenAntwortDTO>(apiFetch, '/invitations', {
        method: 'POST',
        body: JSON.stringify({
          teamId: istTeamEinladung ? zielTeamId : null,
          clubRolle: daten?.istClubAdmin ? clubRolle : 'CLUB_MEMBER',
          teamRolle,
          groups: istTeamEinladung ? finaleGruppen : [],
          zielEmail: zielEmail.trim() || undefined,
          gueltigTage,
          bestaetigungErforderlich,
          sendNotification: Boolean(sendNotification && daten?.smtpAktiv && zielEmail.trim()),
        }),
      });

      const vollUrl =
        typeof window !== 'undefined' && res.pfad.startsWith('/')
          ? `${window.location.origin}${res.pfad}`
          : res.pfad;
      const zielLabel = istTeamEinladung
        ? teamNameMap.get(zielTeamId) ?? zielTeamId
        : club?.name ?? tText(locale, 'Verein', 'Club');

      setErstellterLink({
        pfad: vollUrl,
        zielLabel,
        benachrichtigt: Boolean(res.notification && res.notification.channelResults.length > 0),
      });
      setZielEmail('');
      setGruppenListe([]);
      setNeueGruppe('');
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladung konnte nicht erstellt werden.');
    } finally {
      setSpeichert(false);
    }
  }

  async function handleWiderrufen(id: string) {
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, `/invitations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einladung konnte nicht widerrufen werden.');
    }
  }

  async function handleKopieren(text: string) {
    const ok = await kopiereText(text);
    setKopiert(ok);
    if (ok) {
      window.setTimeout(() => setKopiert(false), 2500);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Einladungen', 'Invitations')}
          </h1>
          <p className="text-sm text-sl-muted">
            {club?.name ?? '—'}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            {daten?.istClubAdmin
              ? tText(locale, 'Vereins- & Team-Einladungslinks', 'Club & Team Invite Links')
              : tText(
                  locale,
                  'Eingeschränkt auf deine verwalteten Teams (TEAM_ADMIN)',
                  'Scoped to teams where you hold TEAM_ADMIN'
                )}
          </p>
        </div>

        <div className="text-xs text-sl-muted">
          {daten?.smtpAktiv ? (
            <span className="inline-flex items-center gap-1.5 text-sl-success-text">
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'SMTP-Versand aktiv', 'SMTP delivery active')}</span>
            </span>
          ) : (
            <span>
              {tText(
                locale,
                'Link-Weitergabe manuell (kein SMTP-Kanal aktiv)',
                'Manual link sharing (no SMTP channel active)'
              )}
            </span>
          )}
        </div>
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

      {/* Neu erzeugter Einladungslink */}
      {erstellterLink && (
        <div className="rounded-lg border border-sl-success/40 bg-sl-surface p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-sl-success-text">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {tText(
                  locale,
                  `Einladungslink erstellt (${erstellterLink.zielLabel})`,
                  `Invite link created (${erstellterLink.zielLabel})`
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setErstellterLink(null)}
              aria-label={tText(locale, 'Schließen', 'Close')}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 min-w-60 overflow-x-auto rounded-md border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-xs text-sl-primary">
              {erstellterLink.pfad}
            </code>
            <button
              type="button"
              onClick={() => void handleKopieren(erstellterLink.pfad)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover whitespace-nowrap shrink-0"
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

          {erstellterLink.benachrichtigt && (
            <p className="text-xs text-sl-muted">
              {tText(
                locale,
                'Benachrichtigungs-Event wurde zusätzlich über den aktiven Benachrichtigungskanal versendet.',
                'Notification event was also dispatched through the active notification channel.'
              )}
            </p>
          )}
        </div>
      )}

      {/* Einladungsformular */}
      <form
        onSubmit={handleErstellen}
        className="rounded-lg border border-sl-border bg-sl-surface p-5 space-y-4"
      >
        <div className="space-y-1">
          <h2 className="font-display text-sm font-semibold text-sl-heading">
            {tText(locale, 'Neuen Einladungslink erzeugen', 'Create Invitation Link')}
          </h2>
          <p className="text-xs text-sl-muted">
            {tText(
              locale,
              'Bestehende SidelineOS-Konten werden beim Öffnen von /invite/<token> direkt dem Verein bzw. Team zugeordnet. Neue Nutzer erhalten automatisch ein eigenes Konto inkl. persönlichem Workspace.',
              'Existing SidelineOS accounts are linked directly when opening /invite/<token>. New users receive an autonomous account with their own personal workspace.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Zielbereich', 'Target Scope')}
            </span>
            <select
              value={zielTeamId}
              onChange={(e) => setZielTeamId(e.target.value)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
            >
              {daten?.istClubAdmin && (
                <option value="">
                  {tText(locale, 'Nur Verein (ohne Team)', 'Club-wide (no team)')}
                </option>
              )}
              {aktiveTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {tText(locale, `Team: ${t.name}`, `Team: ${t.name}`)}
                </option>
              ))}
            </select>
          </label>

          {daten?.istClubAdmin ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Vereinsrolle', 'Club Role')}
              </span>
              <select
                value={clubRolle}
                onChange={(e) => setClubRolle(e.target.value as ClubRolle)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                <option value="CLUB_MEMBER">{clubRolleLabel('CLUB_MEMBER', locale)}</option>
                <option value="CLUB_ADMIN">{clubRolleLabel('CLUB_ADMIN', locale)}</option>
              </select>
            </label>
          ) : (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Vereinsrolle', 'Club Role')}
              </span>
              <div className="rounded-lg border border-sl-border bg-sl-canvas/60 px-3 py-2 text-sm text-sl-muted">
                {clubRolleLabel('CLUB_MEMBER', locale)}
              </div>
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Teamrolle', 'Team Role')}
            </span>
            <select
              value={teamRolle}
              disabled={!zielTeamId}
              onChange={(e) => setTeamRolle(e.target.value as TeamRolle)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              <option value="MEMBER">{teamRolleLabel('MEMBER', locale)}</option>
              <option value="STAFF">{teamRolleLabel('STAFF', locale)}</option>
              <option value="TEAM_ADMIN">{teamRolleLabel('TEAM_ADMIN', locale)}</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block space-y-1.5 md:col-span-2">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Ziel-E-Mail (optional — bindet Link an Adresse)', 'Target Email (optional — locks link to email)')}
            </span>
            <input
              type="email"
              value={zielEmail}
              onChange={(e) => setZielEmail(e.target.value)}
              placeholder="name@verein.de"
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Gültigkeit', 'Expiration')}
            </span>
            <select
              value={gueltigTage}
              onChange={(e) => setGueltigTage(Number(e.target.value))}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
            >
              <option value={1}>{tText(locale, '24 Stunden', '24 hours')}</option>
              <option value={3}>{tText(locale, '3 Tage', '3 days')}</option>
              <option value={7}>{tText(locale, '7 Tage', '7 days')}</option>
              <option value={14}>{tText(locale, '14 Tage', '14 days')}</option>
              <option value={30}>{tText(locale, '30 Tage', '30 days')}</option>
            </select>
          </label>
        </div>

        {/* Gruppen / Tags nur bei Team-Einladung */}
        {zielTeamId && (
          <div className="space-y-2">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Gruppen / Tags beim Beitritt vergeben (optional)', 'Assign Groups / Tags on join (optional)')}
            </span>
            <div className="flex flex-wrap gap-2">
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
                placeholder={tText(locale, 'z. B. Offense, Torwart, U19', 'e.g. Offense, Goalkeeper, U19')}
                className="min-w-60 flex-1 rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => fuegeGruppeHinzu(neueGruppe)}
                className="inline-flex items-center gap-1 rounded-lg border border-sl-border-strong bg-sl-elevated px-3 py-2 text-xs font-medium text-sl-heading hover:bg-sl-border whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tText(locale, 'Hinzufügen', 'Add')}</span>
              </button>
            </div>

            {gruppenListe.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {gruppenListe.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGruppenListe((prev) => prev.filter((x) => x !== g))}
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
                      setGruppenListe((prev) => bereinigeGruppen([...prev, ...tpl.groups]))
                    }
                    className="rounded-md border border-sl-border bg-sl-canvas px-2 py-0.5 text-xs text-sl-muted hover:border-sl-accent hover:text-sl-primary"
                  >
                    + {tpl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sl-border pt-4">
          <div className="flex flex-wrap items-center gap-5 text-xs text-sl-muted">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bestaetigungErforderlich}
                onChange={(e) => setBestaetigungErforderlich(e.target.checked)}
                className="h-4 w-4 rounded border-sl-border-strong bg-sl-canvas accent-sl-accent"
              />
              <span>
                {tText(
                  locale,
                  'Beitritt erst nach Bestätigung freischalten',
                  'Require approval before activation'
                )}
              </span>
            </label>

            {daten?.smtpAktiv && (
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendNotification}
                  disabled={!zielEmail.trim()}
                  onChange={(e) => setSendNotification(e.target.checked)}
                  className="h-4 w-4 rounded border-sl-border-strong bg-sl-canvas accent-sl-accent disabled:opacity-40"
                />
                <span>
                  {tText(
                    locale,
                    'Einladungs-Benachrichtigung per SMTP senden',
                    'Send invitation notification via SMTP'
                  )}
                </span>
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={speichert || (!daten?.istClubAdmin && !zielTeamId)}
            className="inline-flex items-center gap-2 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {speichert
                ? tText(locale, 'Wird erzeugt…', 'Creating…')
                : tText(locale, 'Einladungslink erstellen', 'Generate Invite Link')}
            </span>
          </button>
        </div>
      </form>

      {/* Einladungsliste */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-sl-heading">
            {tText(locale, 'Ausgestellte Einladungen', 'Issued Invitations')}
          </h2>

          <div
            role="tablist"
            className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
          >
            {(
              [
                { id: 'active', label: tText(locale, 'Offen', 'Active') },
                { id: 'inactive', label: tText(locale, 'Widerrufen / Abgelaufen', 'Revoked / Expired') },
                { id: 'all', label: tText(locale, 'Alle', 'All') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === tab.id
                    ? 'bg-sl-elevated text-sl-heading'
                    : 'text-sl-muted hover:text-sl-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
          {laden ? (
            <div className="divide-y divide-sl-border">
              {[0, 1].map((i) => (
                <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                  <div className="h-4 w-52 rounded bg-sl-elevated" />
                  <div className="h-4 w-24 rounded bg-sl-elevated" />
                </div>
              ))}
            </div>
          ) : gefilterteEinladungen.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-sl-muted">
              {tText(
                locale,
                'Keine Einladungen in dieser Ansicht vorhanden.',
                'No invitations in this view.'
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                  <th className="px-4 py-3">{tText(locale, 'Ziel & Rollen', 'Scope & Roles')}</th>
                  <th className="px-4 py-3">{tText(locale, 'Empfänger / Gruppen', 'Recipient / Groups')}</th>
                  <th className="px-4 py-3">{tText(locale, 'Gültig bis', 'Valid Until')}</th>
                  <th className="px-4 py-3">{tText(locale, 'Status', 'Status')}</th>
                  <th className="px-4 py-3 text-right">{tText(locale, 'Aktion', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sl-border">
                {gefilterteEinladungen.map((inv) => {
                  const abgelaufen = Date.parse(inv.gueltigBis) < Date.now();
                  const offen = inv.aktiv && !abgelaufen;
                  const teamName = inv.teamId ? teamNameMap.get(inv.teamId) ?? inv.teamId : null;

                  return (
                    <tr key={inv.id} className="hover:bg-sl-elevated/40 transition-colors">
                      <td className="px-4 py-3 align-middle">
                        <div className="font-medium text-sl-heading">
                          {teamName ?? tText(locale, 'Gesamter Verein', 'Entire Club')}
                        </div>
                        <div className="mt-0.5 text-xs text-sl-muted">
                          {clubRolleLabel(inv.clubRolle, locale)}
                          {teamName && (
                            <>
                              <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                                ·
                              </span>
                              <span>{teamRolleLabel(inv.teamRolle, locale)}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-middle text-xs text-sl-muted">
                        <div>{inv.zielEmail || tText(locale, 'Offener Link', 'Open link')}</div>
                        {inv.groups.length > 0 && (
                          <div className="mt-0.5 text-sl-primary">{inv.groups.join(' · ')}</div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-middle font-mono text-xs tabular-nums text-sl-muted">
                        {formatDatum(inv.gueltigBis, locale)}
                      </td>

                      <td className="px-4 py-3 align-middle text-xs font-medium">
                        {offen ? (
                          <span className="text-sl-success-text">
                            {tText(locale, 'Aktiv', 'Active')}
                          </span>
                        ) : !inv.aktiv ? (
                          <span className="text-sl-muted">
                            {tText(locale, 'Widerrufen', 'Revoked')}
                          </span>
                        ) : (
                          <span className="text-sl-warning-text">
                            {tText(locale, 'Abgelaufen', 'Expired')}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-middle text-right">
                        {inv.aktiv ? (
                          <button
                            type="button"
                            onClick={() => void handleWiderrufen(inv.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-danger-text hover:border-sl-danger/60 transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tText(locale, 'Widerrufen', 'Revoke')}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-sl-subtle">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
