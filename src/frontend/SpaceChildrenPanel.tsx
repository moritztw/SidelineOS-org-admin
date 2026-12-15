import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Check,
  FolderPlus,
  GitBranch,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps, SpaceKind } from '@sidelineos/plugin-sdk';
import {
  AKZENT_FARBEN_PALETTE,
  SPACE_KINDS,
  normalisiereSlug,
  type UnterSpaceEintragDTO,
  type UnterSpacesAntwortDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { SpaceStatusBanner } from './SpaceStatusBanner.tsx';
import { spaceKindLabel, spaceStatusLabel, tText } from './i18n.ts';

export function SpaceChildrenPanel({
  space: initialSpace,
  isReadOnly: initialReadOnly,
  lockInfo,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<UnterSpacesAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [zeigeArchiviert, setZeigeArchiviert] = useState(true);
  const [formOffen, setFormOffen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  // Neuanlage
  const [neuParentId, setNeuParentId] = useState<string>('');
  const [neuName, setNeuName] = useState('');
  const [neuSlug, setNeuSlug] = useState('');
  const [slugManuell, setSlugManuell] = useState(false);
  const [neuKind, setNeuKind] = useState<SpaceKind>('team');
  const [neuFarbe, setNeuFarbe] = useState('#2563eb');
  const [neuInherit, setNeuInherit] = useState(true);

  // Bearbeiten
  const [editZiel, setEditZiel] = useState<UnterSpaceEintragDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editKind, setEditKind] = useState<SpaceKind>('team');
  const [editFarbe, setEditFarbe] = useState('#f59e0b');
  const [editInherit, setEditInherit] = useState(true);

  // Verschieben (moveSpace)
  const [moveZiel, setMoveZiel] = useState<UnterSpaceEintragDTO | null>(null);
  const [moveParentId, setMoveParentId] = useState('');

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<UnterSpacesAntwortDTO>(
        apiFetch,
        `/children?includeArchived=${zeigeArchiviert ? 'true' : 'false'}`
      );
      setDaten(res);
      setNeuParentId((prev) => prev || res.space.id);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Unter-Spaces konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch, zeigeArchiviert]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, initialSpace?.id]);

  const aktuellerSpace = daten?.space ?? initialSpace;
  const schreibgeschuetzt =
    Boolean(daten?.isReadOnly ?? initialReadOnly) ||
    aktuellerSpace?.status === 'ARCHIVED' ||
    aktuellerSpace?.status === 'LOCKED';

  const byId = useMemo(() => {
    const map = new Map<string, { name: string; depth: number }>();
    if (aktuellerSpace) {
      map.set(aktuellerSpace.id, { name: aktuellerSpace.name, depth: aktuellerSpace.depth });
    }
    for (const c of daten?.children ?? []) {
      map.set(c.id, { name: c.name, depth: c.depth });
    }
    return map;
  }, [aktuellerSpace, daten]);

  const gueltigeMoveZieleFuerSpace = useMemo(() => {
    if (!moveZiel || !daten) return [];
    const kinderMap = new Map<string, string[]>();
    for (const c of daten.children) {
      if (!c.parentSpaceId) continue;
      const arr = kinderMap.get(c.parentSpaceId) ?? [];
      arr.push(c.id);
      kinderMap.set(c.parentSpaceId, arr);
    }
    const verboten = new Set<string>([moveZiel.id]);
    const stack = [moveZiel.id];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      for (const k of kinderMap.get(curr) ?? []) {
        if (!verboten.has(k)) {
          verboten.add(k);
          stack.push(k);
        }
      }
    }
    return daten.moeglicheVerschiebeZiele.filter(
      (z) =>
        !verboten.has(z.id) &&
        z.id !== moveZiel.parentSpaceId &&
        z.depth + 1 + moveZiel.teilbaumHoehe <= 3
    );
  }, [moveZiel, daten]);

  async function handleAnlegen(e: FormEvent) {
    e.preventDefault();
    if (!aktuellerSpace || schreibgeschuetzt) return;
    setBusyId('create');
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, '/children', {
        method: 'POST',
        body: JSON.stringify({
          parentSpaceId: neuParentId || aktuellerSpace.id,
          name: neuName,
          slug: neuSlug || normalisiereSlug(neuName),
          kind: neuKind,
          accentColor: neuFarbe,
          inheritParentAdmins: neuInherit,
        }),
      });
      setNeuName('');
      setNeuSlug('');
      setSlugManuell(false);
      setFormOffen(false);
      setErfolg(tText(locale, 'Unter-Space wurde angelegt.', 'Child space created.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Unter-Space konnte nicht angelegt werden.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEditSpeichern(e: FormEvent) {
    e.preventDefault();
    if (!editZiel) return;
    setBusyId(editZiel.id);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/children/${encodeURIComponent(editZiel.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          kind: editKind,
          accentColor: editFarbe,
          inheritParentAdmins: editInherit,
        }),
      });
      setEditZiel(null);
      setErfolg(tText(locale, 'Unter-Space aktualisiert.', 'Child space updated.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Aktualisierung fehlgeschlagen.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusWechsel(kind: UnterSpaceEintragDTO) {
    const zielStatus = kind.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    setBusyId(kind.id);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/children/${encodeURIComponent(kind.id)}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: zielStatus }),
      });
      setErfolg(
        zielStatus === 'ARCHIVED'
          ? tText(locale, `"${kind.name}" wurde archiviert.`, `"${kind.name}" archived.`)
          : tText(locale, `"${kind.name}" wurde reaktiviert.`, `"${kind.name}" reactivated.`)
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Statuswechsel fehlgeschlagen.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerschieben(e: FormEvent) {
    e.preventDefault();
    if (!moveZiel || !moveParentId) return;
    setBusyId(moveZiel.id);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/children/${encodeURIComponent(moveZiel.id)}/move`, {
        method: 'POST',
        body: JSON.stringify({ newParentSpaceId: moveParentId }),
      });
      setMoveZiel(null);
      setMoveParentId('');
      setErfolg(tText(locale, 'Unter-Space wurde verschoben.', 'Child space moved.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Verschieben fehlgeschlagen.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Unter-Spaces', 'Child Spaces')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.children.length ?? 0}
            </span>{' '}
            {tText(locale, 'Unter-Spaces', 'child spaces')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {tText(
                locale,
                `Aktuelle Ebene ${aktuellerSpace?.depth ?? 0} / 3`,
                `Current depth ${aktuellerSpace?.depth ?? 0} / 3`
              )}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-sl-muted">
            <input
              type="checkbox"
              checked={zeigeArchiviert}
              onChange={(e) => setZeigeArchiviert(e.target.checked)}
              className="h-3.5 w-3.5 accent-sl-accent"
            />
            <span>{tText(locale, 'Archivierte anzeigen', 'Show archived')}</span>
          </label>

          <button
            type="button"
            disabled={!daten?.kannUnterSpaceAnlegen || schreibgeschuetzt}
            onClick={() => {
              setFormOffen((v) => !v);
              setEditZiel(null);
              setMoveZiel(null);
            }}
            title={
              aktuellerSpace && aktuellerSpace.depth >= 3
                ? tText(
                    locale,
                    'Maximale Tiefe (Ebene 3) erreicht',
                    'Maximum hierarchy depth (3) reached'
                  )
                : undefined
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40 whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tText(locale, 'Unter-Space anlegen', 'New Child Space')}</span>
          </button>
        </div>
      </header>

      <SpaceStatusBanner
        space={aktuellerSpace ?? null}
        isReadOnly={daten?.isReadOnly ?? initialReadOnly}
        lockInfo={lockInfo}
        locale={locale}
      />

      {aktuellerSpace && aktuellerSpace.depth >= 3 && (
        <div className="rounded-lg border border-sl-border bg-sl-surface px-4 py-3 text-xs text-sl-muted">
          {tText(
            locale,
            'Dieser Space befindet sich auf der maximalen Hierarchie-Ebene 3 (Tiefe 0–3). Weitere Unter-Spaces können nicht angelegt werden.',
            'This space is at maximum hierarchy depth 3 (levels 0–3). No deeper child spaces can be created.'
          )}
        </div>
      )}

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

      {/* Neuanlage-Formular */}
      {formOffen && daten && (
        <form
          onSubmit={handleAnlegen}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Neuen Unter-Space anlegen', 'Create New Child Space')}
            </h2>
            <button
              type="button"
              onClick={() => setFormOffen(false)}
              className="text-sl-muted hover:text-sl-primary"
              aria-label={tText(locale, 'Schließen', 'Close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Eltern-Space', 'Parent Space')}
              </span>
              <select
                value={neuParentId}
                onChange={(e) => setNeuParentId(e.target.value)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                {daten.moeglicheVerschiebeZiele.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.pfadLabel} (Ebene {z.depth})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Art', 'Kind')}
              </span>
              <select
                value={neuKind}
                onChange={(e) => setNeuKind(e.target.value as SpaceKind)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                {SPACE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {spaceKindLabel(k, locale)}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Name', 'Name')}
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={neuName}
                onChange={(e) => {
                  setNeuName(e.target.value);
                  if (!slugManuell) setNeuSlug(normalisiereSlug(e.target.value));
                }}
                placeholder={tText(locale, 'z. B. U19 Offense', 'e.g. U19 Offense')}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">Slug</span>
              <input
                type="text"
                required
                value={neuSlug}
                onChange={(e) => {
                  setSlugManuell(true);
                  setNeuSlug(normalisiereSlug(e.target.value));
                }}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 font-mono text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {AKZENT_FARBEN_PALETTE.map((f) => (
                <button
                  key={f.hex}
                  type="button"
                  onClick={() => setNeuFarbe(f.hex)}
                  aria-label={f.label}
                  className={`h-6 w-6 rounded-md border-2 ${
                    neuFarbe === f.hex ? 'border-sl-heading' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: f.hex }}
                />
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-sl-muted">
              <input
                type="checkbox"
                checked={neuInherit}
                onChange={(e) => setNeuInherit(e.target.checked)}
                className="h-3.5 w-3.5 accent-sl-accent"
              />
              <span>
                {tText(locale, 'Eltern-Admins automatisch berechtigen', 'Inherit parent admins')}
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-sl-border pt-3">
            <button
              type="button"
              onClick={() => setFormOffen(false)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs font-medium text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busyId === 'create'}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              {tText(locale, 'Anlegen', 'Create')}
            </button>
          </div>
        </form>
      )}

      {/* Bearbeiten-Panel */}
      {editZiel && (
        <form
          onSubmit={handleEditSpeichern}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, `Unter-Space bearbeiten — ${editZiel.name}`, `Edit Child Space — ${editZiel.name}`)}
            </h2>
            <button
              type="button"
              onClick={() => setEditZiel(null)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">Name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Art', 'Kind')}
              </span>
              <select
                value={editKind}
                onChange={(e) => setEditKind(e.target.value as SpaceKind)}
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

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              {AKZENT_FARBEN_PALETTE.map((f) => (
                <button
                  key={f.hex}
                  type="button"
                  onClick={() => setEditFarbe(f.hex)}
                  aria-label={f.label}
                  className={`h-6 w-6 rounded-md border-2 ${
                    editFarbe === f.hex ? 'border-sl-heading' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: f.hex }}
                />
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-sl-muted">
              <input
                type="checkbox"
                checked={editInherit}
                onChange={(e) => setEditInherit(e.target.checked)}
                className="h-3.5 w-3.5 accent-sl-accent"
              />
              <span>{tText(locale, 'Eltern-Admins erben Rechte', 'Inherit parent admins')}</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-sl-border pt-3">
            <button
              type="button"
              onClick={() => setEditZiel(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busyId === editZiel.id}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              {tText(locale, 'Speichern', 'Save')}
            </button>
          </div>
        </form>
      )}

      {/* Verschieben-Panel (moveSpace) */}
      {moveZiel && (
        <form
          onSubmit={handleVerschieben}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(locale, `Space verschieben — ${moveZiel.name}`, `Move Space — ${moveZiel.name}`)}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {tText(
                  locale,
                  `Teilbaum-Höhe: ${moveZiel.teilbaumHoehe}. Es werden nur zyklenfreie Ziele angeboten, die Ebene 3 nicht überschreiten.`,
                  `Subtree height: ${moveZiel.teilbaumHoehe}. Only cycle-free targets keeping depth <= 3 are shown.`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMoveZiel(null)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {gueltigeMoveZieleFuerSpace.length === 0 ? (
            <p className="text-xs text-sl-muted">
              {tText(
                locale,
                'Keine alternativen Eltern-Spaces innerhalb der Tiefengrenze verfügbar.',
                'No alternative parent spaces available within the depth limit.'
              )}
            </p>
          ) : (
            <div className="flex flex-wrap items-end justify-between gap-4">
              <label className="min-w-64 flex-1 space-y-1.5">
                <span className="text-xs font-medium text-sl-muted">
                  {tText(locale, 'Neuer Eltern-Space', 'New Parent Space')}
                </span>
                <select
                  required
                  value={moveParentId}
                  onChange={(e) => setMoveParentId(e.target.value)}
                  className="w-full rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
                >
                  <option value="">{tText(locale, 'Ziel wählen…', 'Select target…')}</option>
                  {gueltigeMoveZieleFuerSpace.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.pfadLabel} (Ebene {z.depth})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMoveZiel(null)}
                  className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
                >
                  {tText(locale, 'Abbrechen', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={!moveParentId || busyId === moveZiel.id}
                  className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
                >
                  {tText(locale, 'Jetzt verschieben', 'Move Space')}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Baum-Tabelle */}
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
        ) : !daten || daten.children.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <GitBranch className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm text-sl-muted">
              {tText(
                locale,
                'Noch keine Unter-Spaces unterhalb dieses Spaces vorhanden.',
                'No child spaces created under this space yet.'
              )}
            </p>
            {daten?.kannUnterSpaceAnlegen && !schreibgeschuetzt && (
              <button
                type="button"
                onClick={() => setFormOffen(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-sl-accent px-3.5 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tText(locale, 'Ersten Unter-Space anlegen', 'Create First Child Space')}</span>
              </button>
            )}
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Space & Hierarchie', 'Space & Hierarchy')}</th>
                <th className="px-4 py-3">{tText(locale, 'Mitglieder', 'Members')}</th>
                <th className="px-4 py-3">{tText(locale, 'Status', 'Status')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {daten.children.map((kind) => {
                const relativeEinrueckung = Math.max(0, kind.depth - (aktuellerSpace?.depth ?? 0) - 1);
                const parentName = kind.parentSpaceId ? byId.get(kind.parentSpaceId)?.name : null;
                const istBusy = busyId === kind.id;
                const istLocked = kind.status === 'LOCKED';

                return (
                  <tr key={kind.id} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-middle">
                      <div
                        className="flex items-center gap-2.5"
                        style={{ paddingLeft: `${relativeEinrueckung * 20}px` }}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-sm"
                          style={{ backgroundColor: kind.accentColor }}
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-medium text-sl-heading">{kind.name}</div>
                          <div className="mt-0.5 text-xs text-sl-muted">
                            <span>{spaceKindLabel(kind.kind, locale)}</span>
                            <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono tabular-nums">
                              {tText(locale, `Ebene ${kind.depth}`, `Depth ${kind.depth}`)}
                            </span>
                            {parentName && (
                              <>
                                <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                                  ·
                                </span>
                                <span>
                                  {tText(locale, 'unter', 'under')} {parentName}
                                </span>
                              </>
                            )}
                            {!kind.inheritParentAdmins && (
                              <>
                                <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-sl-warning-text">
                                  {tText(locale, 'Vertraulich', 'Isolated admins')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle font-mono text-xs tabular-nums text-sl-primary">
                      {kind.mitgliederAnzahl}
                    </td>

                    <td className="px-4 py-3 align-middle text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          istLocked
                            ? 'text-sl-danger-text'
                            : kind.status === 'ARCHIVED'
                              ? 'text-sl-warning-text'
                              : 'text-sl-success-text'
                        }
                      >
                        {spaceStatusLabel(kind.status, locale)}
                      </span>
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={istBusy || !kind.kannBearbeiten || kind.status === 'ARCHIVED'}
                          onClick={() => {
                            setEditZiel(kind);
                            setEditName(kind.name);
                            setEditKind(kind.kind);
                            setEditFarbe(kind.accentColor);
                            setEditInherit(kind.inheritParentAdmins);
                            setMoveZiel(null);
                            setFormOffen(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>{tText(locale, 'Bearbeiten', 'Edit')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={istBusy || !kind.kannVerschieben || kind.status === 'ARCHIVED'}
                          onClick={() => {
                            setMoveZiel(kind);
                            setMoveParentId('');
                            setEditZiel(null);
                            setFormOffen(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>{tText(locale, 'Verschieben', 'Move')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={istBusy || istLocked || schreibgeschuetzt}
                          onClick={() => void handleStatusWechsel(kind)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                            kind.status === 'ARCHIVED'
                              ? 'border-sl-success/50 text-sl-success-text hover:bg-sl-success/10'
                              : 'border-sl-border text-sl-muted hover:text-sl-primary hover:bg-sl-elevated'
                          }`}
                        >
                          {kind.status === 'ARCHIVED' ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tText(locale, 'Reaktivieren', 'Reactivate')}</span>
                            </>
                          ) : (
                            <>
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tText(locale, 'Archivieren', 'Archive')}</span>
                            </>
                          )}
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
