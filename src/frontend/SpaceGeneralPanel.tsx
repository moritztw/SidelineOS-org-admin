import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Archive, Check, RotateCcw, Save, X } from 'lucide-react';
import type {
  PluginSettingsPanelProps,
  SpaceJoinPolicy,
  SpaceKind,
  SpaceMemberListVisibility,
  SpaceVisibility,
} from '@sidelineos/plugin-sdk';
import {
  AKZENT_FARBEN_PALETTE,
  SPACE_KINDS,
  formatiereBytes,
  type SpaceAllgemeinAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { SpaceStatusBanner } from './SpaceStatusBanner.tsx';
import {
  formatDatum,
  joinPolicyLabel,
  memberListVisibilityLabel,
  spaceKindLabel,
  spaceStatusLabel,
  spaceVisibilityLabel,
  tText,
} from './i18n.ts';

export function SpaceGeneralPanel({
  space: initialSpace,
  isReadOnly: initialReadOnly,
  lockInfo,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<SpaceAllgemeinAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [speichert, setSpeichert] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [archivConfirm, setArchivConfirm] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [kind, setKind] = useState<SpaceKind>('team');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#f59e0b');
  const [visibility, setVisibility] = useState<SpaceVisibility>('private');
  const [joinPolicy, setJoinPolicy] = useState<SpaceJoinPolicy>('invite_only');
  const [memberListVisibility, setMemberListVisibility] =
    useState<SpaceMemberListVisibility>('members');
  const [inheritParentAdmins, setInheritParentAdmins] = useState(true);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<SpaceAllgemeinAntwortDTO>(apiFetch, '/general');
      setDaten(res);
      setName(res.space.name);
      setKind(res.space.kind);
      setDescription(res.space.description);
      setAccentColor(res.space.accentColor);
      setVisibility(res.space.visibility);
      setJoinPolicy(res.space.joinPolicy);
      setMemberListVisibility(res.space.memberListVisibility);
      setInheritParentAdmins(res.space.inheritParentAdmins);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Space-Daten konnten nicht geladen werden.');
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

  async function handleSpeichern(e: FormEvent) {
    e.preventDefault();
    if (schreibgeschuetzt || speichert) return;
    setSpeichert(true);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, '/general', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          kind,
          description,
          accentColor,
          visibility,
          joinPolicy,
          memberListVisibility,
          ...(aktuellerSpace && aktuellerSpace.depth > 0 ? { inheritParentAdmins } : {}),
        }),
      });
      setErfolg(
        tText(locale, 'Space-Einstellungen gespeichert.', 'Space settings saved.')
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Änderungen konnten nicht gespeichert werden.');
    } finally {
      setSpeichert(false);
    }
  }

  async function handleStatusWechsel(neuerStatus: 'ACTIVE' | 'ARCHIVED') {
    setStatusBusy(true);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, '/status', {
        method: 'PUT',
        body: JSON.stringify({ status: neuerStatus }),
      });
      setArchivConfirm(false);
      setErfolg(
        neuerStatus === 'ARCHIVED'
          ? tText(
              locale,
              'Space wurde archiviert und in den Lesemodus versetzt.',
              'Space has been archived and set to read-only mode.'
            )
          : tText(locale, 'Space wurde reaktiviert.', 'Space has been reactivated.')
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Statuswechsel fehlgeschlagen.');
    } finally {
      setStatusBusy(false);
    }
  }

  if (laden && !aktuellerSpace) {
    return (
      <section className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-sl-elevated" />
        <div className="h-64 animate-pulse rounded-lg border border-sl-border bg-sl-surface" />
      </section>
    );
  }

  if (!aktuellerSpace) {
    return (
      <section className="rounded-lg border border-sl-border bg-sl-surface p-6 text-sm text-sl-muted">
        {tText(locale, 'Kein Space ausgewählt.', 'No space selected.')}
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-sm border border-sl-border-strong"
              style={{ backgroundColor: aktuellerSpace.accentColor }}
              aria-hidden="true"
            />
            <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
              {tText(locale, 'Allgemein & Status', 'General & Status')}
            </h1>
          </div>
          <p className="text-sm text-sl-muted">
            <span className="font-medium text-sl-primary">{aktuellerSpace.name}</span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span>{spaceKindLabel(aktuellerSpace.kind, locale)}</span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {tText(locale, `Ebene ${aktuellerSpace.depth}`, `Depth ${aktuellerSpace.depth}`)}
            </span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span
              className={
                aktuellerSpace.status === 'LOCKED'
                  ? 'font-medium text-sl-danger-text'
                  : aktuellerSpace.status === 'ARCHIVED'
                    ? 'font-medium text-sl-warning-text'
                    : 'font-medium text-sl-success-text'
              }
            >
              {spaceStatusLabel(aktuellerSpace.status, locale)}
            </span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">{formatDatum(aktuellerSpace.createdAt, locale)}</span>
          </p>
        </div>

        <p className="font-mono text-xs text-sl-subtle">
          /{aktuellerSpace.slug}
        </p>
      </header>

      <SpaceStatusBanner
        space={aktuellerSpace}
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

      {/* Stammdaten & Governance */}
      <form
        onSubmit={handleSpeichern}
        className="space-y-5 rounded-lg border border-sl-border bg-sl-surface p-5"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Name des Spaces', 'Space Name')}
            </span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              disabled={schreibgeschuetzt || speichert}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Space-Art', 'Space Kind')}
            </span>
            <select
              disabled={schreibgeschuetzt || speichert}
              value={kind}
              onChange={(e) => setKind(e.target.value as SpaceKind)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {SPACE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {spaceKindLabel(k, locale)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-sl-muted">
            {tText(locale, 'Beschreibung', 'Description')}
          </span>
          <textarea
            rows={2}
            maxLength={400}
            disabled={schreibgeschuetzt || speichert}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={tText(
              locale,
              'Kurzbeschreibung für Mitglieder und Übersicht…',
              'Short description for members and overview…'
            )}
            className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none disabled:opacity-50"
          />
        </label>

        {/* Akzentfarbe */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-sl-muted">
            {tText(locale, 'Akzentfarbe', 'Accent Color')}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {AKZENT_FARBEN_PALETTE.map((farbe) => {
              const gewaehlt = accentColor.toLowerCase() === farbe.hex.toLowerCase();
              return (
                <button
                  key={farbe.hex}
                  type="button"
                  disabled={schreibgeschuetzt || speichert}
                  onClick={() => setAccentColor(farbe.hex)}
                  aria-pressed={gewaehlt}
                  className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors disabled:opacity-50 ${
                    gewaehlt
                      ? 'border-sl-accent bg-sl-elevated font-medium text-sl-heading'
                      : 'border-sl-border bg-sl-canvas text-sl-muted hover:border-sl-border-strong'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-sm"
                    style={{ backgroundColor: farbe.hex }}
                    aria-hidden="true"
                  />
                  <span>{farbe.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sichtbarkeit, Beitritt, Mitgliederliste */}
        <div className="grid grid-cols-1 gap-4 border-t border-sl-border pt-4 md:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Sichtbarkeit', 'Visibility')}
            </span>
            <select
              disabled={schreibgeschuetzt || speichert}
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as SpaceVisibility)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {(['private', 'org', 'public'] as const).map((v) => (
                <option key={v} value={v}>
                  {spaceVisibilityLabel(v, locale)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Beitrittsrichtlinie', 'Join Policy')}
            </span>
            <select
              disabled={schreibgeschuetzt || speichert}
              value={joinPolicy}
              onChange={(e) => setJoinPolicy(e.target.value as SpaceJoinPolicy)}
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {(['invite_only', 'approval', 'open'] as const).map((p) => (
                <option key={p} value={p}>
                  {joinPolicyLabel(p, locale)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Mitgliederliste sichtbar für', 'Member List Visible To')}
            </span>
            <select
              disabled={schreibgeschuetzt || speichert}
              value={memberListVisibility}
              onChange={(e) =>
                setMemberListVisibility(e.target.value as SpaceMemberListVisibility)
              }
              className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-50"
            >
              {(['members', 'admins_only'] as const).map((m) => (
                <option key={m} value={m}>
                  {memberListVisibilityLabel(m, locale)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Admin-Vererbung bei Unter-Spaces */}
        {aktuellerSpace.depth > 0 && (
          <div className="border-t border-sl-border pt-4">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                disabled={schreibgeschuetzt || speichert}
                checked={inheritParentAdmins}
                onChange={(e) => setInheritParentAdmins(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-sl-border-strong accent-sl-accent"
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-sl-heading">
                  {tText(
                    locale,
                    'Space-Admins des übergeordneten Spaces erben Rechte',
                    'Inherit Space Admins from parent space'
                  )}
                </span>
                <span className="block text-xs text-sl-muted">
                  {tText(
                    locale,
                    daten?.parentSpaceName
                      ? `Deaktivieren für vertrauliche Räume (z. B. Trainerstab/Vorstand), auf die Admins aus "${daten.parentSpaceName}" keinen automatischen Zugriff haben sollen.`
                      : 'Deaktivieren für vertrauliche Unter-Spaces ohne automatischen Eltern-Admin-Zugriff.',
                    'Disable for confidential spaces (e.g. coaching staff or board) where parent space admins should not inherit access.'
                  )}
                </span>
              </span>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sl-border pt-4">
          <p className="text-xs text-sl-muted">
            {tText(locale, 'Speicher-Modus:', 'Storage Mode:')}{' '}
            <span className="font-medium text-sl-primary">
              {aktuellerSpace.storageMode === 'own'
                ? tText(locale, 'Eigener Pool', 'Own Pool')
                : tText(
                    locale,
                    `Vererbt (${daten?.storagePoolSourceName ?? 'Eltern-Space'})`,
                    `Inherited (${daten?.storagePoolSourceName ?? 'Parent Space'})`
                  )}
            </span>
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">
              {formatiereBytes(aktuellerSpace.storageUsedBytes)}
              {aktuellerSpace.storageQuotaBytes !== null
                ? ` / ${formatiereBytes(aktuellerSpace.storageQuotaBytes)}`
                : ''}
            </span>
          </p>

          <button
            type="submit"
            disabled={schreibgeschuetzt || speichert}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {speichert
                ? tText(locale, 'Speichert…', 'Saving…')
                : tText(locale, 'Änderungen speichern', 'Save Changes')}
            </span>
          </button>
        </div>
      </form>

      {/* Lebenszyklus / Archivierung */}
      <div className="rounded-lg border border-sl-border bg-sl-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Lebenszyklus & Archivierung', 'Lifecycle & Archiving')}
            </h2>
            <p className="text-xs leading-relaxed text-sl-muted">
              {aktuellerSpace.status === 'ARCHIVED'
                ? tText(
                    locale,
                    'Dieser Space befindet sich im schreibgeschützten Archivmodus. Reaktiviere ihn, um wieder Änderungen vorzunehmen.',
                    'This space is in read-only archived mode. Reactivate it to allow changes again.'
                  )
                : tText(
                    locale,
                    'Beim Archivieren bleiben alle Inhalte und Mitgliedschaften lesbar erhalten, Schreibvorgänge werden jedoch mit HTTP 409 blockiert.',
                    'Archiving preserves all content and memberships in read-only mode while blocking writes with HTTP 409.'
                  )}
            </p>
          </div>

          {aktuellerSpace.status === 'ARCHIVED' ? (
            <button
              type="button"
              disabled={statusBusy}
              onClick={() => void handleStatusWechsel('ACTIVE')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-success/50 bg-sl-success/10 px-4 py-2 text-xs font-semibold text-sl-success-text hover:bg-sl-success/20 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Space reaktivieren', 'Reactivate Space')}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={statusBusy || aktuellerSpace.status === 'LOCKED' || Boolean(daten?.isReadOnly)}
              onClick={() => setArchivConfirm(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-border-strong px-4 py-2 text-xs font-medium text-sl-warning-text hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Space archivieren', 'Archive Space')}</span>
            </button>
          )}
        </div>

        {archivConfirm && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sl-border pt-3">
            <p className="text-xs text-sl-warning-text">
              {tText(
                locale,
                `Soll "${aktuellerSpace.name}" wirklich in den schreibgeschützten Archivmodus versetzt werden?`,
                `Are you sure you want to archive "${aktuellerSpace.name}" into read-only mode?`
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setArchivConfirm(false)}
                className="rounded-md border border-sl-border px-3 py-1.5 text-xs text-sl-muted hover:text-sl-primary"
              >
                {tText(locale, 'Abbrechen', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={statusBusy}
                onClick={() => void handleStatusWechsel('ARCHIVED')}
                className="rounded-md bg-sl-accent px-3 py-1.5 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
              >
                {tText(locale, 'Jetzt archivieren', 'Confirm Archive')}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
