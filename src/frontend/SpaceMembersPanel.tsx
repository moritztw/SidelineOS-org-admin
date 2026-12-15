import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Plus,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import type {
  MitgliedschaftStatus,
  PluginSettingsPanelProps,
  SpaceRolle,
} from '@sidelineos/plugin-sdk';
import {
  SPACE_ROLLEN,
  type SpaceMitgliedEintragDTO,
  type SpaceMitgliederAntwortDTO,
  type TagVorlageDTO,
} from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { SpaceStatusBanner } from './SpaceStatusBanner.tsx';
import { formatDatum, spaceRolleLabel, tText } from './i18n.ts';

type RollenFilter = 'ALL' | SpaceRolle;

export function SpaceMembersPanel({
  space: initialSpace,
  isReadOnly: initialReadOnly,
  lockInfo,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<SpaceMitgliederAntwortDTO | null>(null);
  const [vorlagen, setVorlagen] = useState<TagVorlageDTO[]>([]);
  const [laden, setLaden] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [rollenFilter, setRollenFilter] = useState<RollenFilter>('ALL');
  const [suche, setSuche] = useState('');

  // Tag-Editor für ein Mitglied
  const [tagEditMitglied, setTagEditMitglied] = useState<SpaceMitgliedEintragDTO | null>(null);
  const [tagEntwurf, setTagEntwurf] = useState<string[]>([]);
  const [neuerTagText, setNeuerTagText] = useState('');

  // Neue Tag-Vorlage speichern
  const [vorlageFormOffen, setVorlageFormOffen] = useState(false);
  const [vorlageName, setVorlageName] = useState('');
  const [vorlageTagsText, setVorlageTagsText] = useState('');

  // Kind-Space-Zuweisung
  const [kindEditMitglied, setKindEditMitglied] = useState<SpaceMitgliedEintragDTO | null>(null);
  const [kindSpaceId, setKindSpaceId] = useState('');
  const [kindRolle, setKindRolle] = useState<SpaceRolle>('MEMBER');

  // Bestätigung für Mitgliedschaftsentfernung
  const [entfernZiel, setEntfernZiel] = useState<SpaceMitgliedEintragDTO | null>(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const [membersRes, tplRes] = await Promise.all([
        pluginApiJson<SpaceMitgliederAntwortDTO>(apiFetch, '/members'),
        pluginApiJson<{ templates: TagVorlageDTO[] }>(apiFetch, '/tag-templates'),
      ]);
      setDaten(membersRes);
      setVorlagen(tplRes.templates);
      if (membersRes.verwalteteKindSpaces.length > 0) {
        setKindSpaceId((prev) => prev || membersRes.verwalteteKindSpaces[0].id);
      }
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mitglieder konnten nicht geladen werden.');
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

  const gefilterteMitglieder = useMemo(() => {
    const q = suche.trim().toLowerCase();
    return (daten?.members ?? []).filter((m) => {
      if (rollenFilter !== 'ALL' && m.mitgliedschaft.role !== rollenFilter) return false;
      if (!q) return true;
      return (
        m.user.vollerName.toLowerCase().includes(q) ||
        m.user.benutzername.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q) ||
        m.mitgliedschaft.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [daten, rollenFilter, suche]);

  async function handleMitgliedschaftUpdate(
    m: SpaceMitgliedEintragDTO,
    patch: { role?: SpaceRolle; status?: MitgliedschaftStatus; tags?: string[] }
  ) {
    setBusyKey(m.user.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/members/${encodeURIComponent(m.user.uuid)}`, {
        method: 'PUT',
        body: JSON.stringify({
          role: patch.role ?? m.mitgliedschaft.role,
          status: patch.status ?? m.mitgliedschaft.status,
          tags: patch.tags ?? m.mitgliedschaft.tags,
        }),
      });
      setErfolg(
        tText(
          locale,
          `Mitgliedschaft von ${m.user.vollerName} wurde aktualisiert.`,
          `Membership for ${m.user.vollerName} updated.`
        )
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Mitgliedschaft konnte nicht aktualisiert werden.'
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleMitgliedEntfernen() {
    if (!entfernZiel) return;
    setBusyKey(entfernZiel.user.uuid);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/members/${encodeURIComponent(entfernZiel.user.uuid)}`, {
        method: 'DELETE',
      });
      setErfolg(
        tText(
          locale,
          `${entfernZiel.user.vollerName} wurde aus diesem Space entfernt. Das Benutzerkonto bleibt unverändert bestehen.`,
          `${entfernZiel.user.vollerName} was removed from this space. Their personal account remains intact.`
        )
      );
      setEntfernZiel(null);
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Mitglied konnte nicht entfernt werden.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleTagsSpeichern(e: FormEvent) {
    e.preventDefault();
    if (!tagEditMitglied) return;
    await handleMitgliedschaftUpdate(tagEditMitglied, { tags: tagEntwurf });
    setTagEditMitglied(null);
  }

  function fuegeTagHinzu(raw: string) {
    const sauber = raw.trim().replace(/\s+/g, ' ');
    if (!sauber) return;
    if (tagEntwurf.some((t) => t.toLowerCase() === sauber.toLowerCase())) return;
    setTagEntwurf((prev) => [...prev, sauber]);
    setNeuerTagText('');
  }

  async function handleVorlageAnlegen(e: FormEvent) {
    e.preventDefault();
    const tags = vorlageTagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setBusyKey('tpl-create');
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, '/tag-templates', {
        method: 'POST',
        body: JSON.stringify({ name: vorlageName, tags }),
      });
      setVorlageName('');
      setVorlageTagsText('');
      setVorlageFormOffen(false);
      setErfolg(tText(locale, 'Tag-Vorlage gespeichert.', 'Tag template saved.'));
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Vorlage konnte nicht gespeichert werden.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleVorlageLoeschen(id: string) {
    setBusyKey(`tpl-${id}`);
    setFehler(null);
    try {
      await pluginApiJson(apiFetch, `/tag-templates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Vorlage konnte nicht gelöscht werden.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleKindZuweisen(e: FormEvent) {
    e.preventDefault();
    if (!kindEditMitglied || !kindSpaceId) return;
    setBusyKey(`child-${kindEditMitglied.user.uuid}`);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(
        apiFetch,
        `/children/${encodeURIComponent(kindSpaceId)}/members/${encodeURIComponent(kindEditMitglied.user.uuid)}`,
        {
          method: 'PUT',
          body: JSON.stringify({ role: kindRolle, tags: [], status: 'ACTIVE' }),
        }
      );
      setKindEditMitglied(null);
      setErfolg(tText(locale, 'Kind-Space-Zuordnung gespeichert.', 'Child space assignment saved.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Zuordnung fehlgeschlagen.');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleKindEntfernen(userUuid: string, childId: string) {
    setBusyKey(`child-rm-${userUuid}-${childId}`);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(
        apiFetch,
        `/children/${encodeURIComponent(childId)}/members/${encodeURIComponent(userUuid)}`,
        { method: 'DELETE' }
      );
      setErfolg(tText(locale, 'Mitgliedschaft im Unter-Space entfernt.', 'Removed from child space.'));
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Entfernen fehlgeschlagen.');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Mitglieder & Tags', 'Members & Tags')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.members.length ?? 0}
            </span>{' '}
            {tText(locale, 'Mitglieder', 'members')}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.aktiverSpaceAdminAnzahl ?? 0}
            </span>{' '}
            {tText(locale, 'aktive Space-Admins', 'active space admins')}
          </p>
        </div>

        <button
          type="button"
          disabled={schreibgeschuetzt}
          onClick={() => setVorlageFormOffen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-sl-border bg-sl-surface px-3.5 py-2 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap"
        >
          <BookmarkPlus className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
          <span>{tText(locale, 'Tag-Vorlagen verwalten', 'Manage Tag Templates')}</span>
        </button>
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

      {/* Tag-Vorlagen-Verwaltung */}
      {vorlageFormOffen && (
        <div className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(locale, 'Sportartneutrale Tag-Vorlagen', 'Sport-Agnostic Tag Templates')}
            </h2>
            <button
              type="button"
              onClick={() => setVorlageFormOffen(false)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="divide-y divide-sl-border rounded-lg border border-sl-border bg-sl-canvas">
            {vorlagen.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <span className="font-medium text-sl-heading">{tpl.name}</span>
                  <span className="mx-2 text-sl-subtle" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sl-muted">{tpl.tags.join(', ')}</span>
                </div>
                {!tpl.vordefiniert && (
                  <button
                    type="button"
                    disabled={schreibgeschuetzt || busyKey === `tpl-${tpl.id}`}
                    onClick={() => void handleVorlageLoeschen(tpl.id)}
                    className="inline-flex items-center gap-1 text-sl-danger-text hover:underline disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tText(locale, 'Löschen', 'Delete')}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleVorlageAnlegen} className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              required
              minLength={2}
              value={vorlageName}
              onChange={(e) => setVorlageName(e.target.value)}
              placeholder={tText(locale, 'Vorlagenname (z. B. Jugend U19)', 'Template name')}
              className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
            />
            <input
              type="text"
              required
              value={vorlageTagsText}
              onChange={(e) => setVorlageTagsText(e.target.value)}
              placeholder={tText(locale, 'Tags kommagetrennt (QB, WR, Captain)', 'Tags comma-separated')}
              className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={schreibgeschuetzt || busyKey === 'tpl-create'}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Vorlage speichern', 'Save Template')}</span>
            </button>
          </form>
        </div>
      )}

      {/* Tag-Editor */}
      {tagEditMitglied && (
        <form
          onSubmit={handleTagsSpeichern}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-sl-heading">
                {tText(
                  locale,
                  `Tags bearbeiten — ${tagEditMitglied.user.vollerName}`,
                  `Edit Tags — ${tagEditMitglied.user.vollerName}`
                )}
              </h2>
              <p className="mt-0.5 text-xs text-sl-muted">
                {tText(
                  locale,
                  'Leichte Positions- oder Funktions-Tags innerhalb dieses Spaces.',
                  'Lightweight position or function tags within this space.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTagEditMitglied(null)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {tagEntwurf.length === 0 ? (
              <span className="text-xs text-sl-muted">
                {tText(locale, 'Noch keine Tags zugewiesen.', 'No tags assigned yet.')}
              </span>
            ) : (
              tagEntwurf.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagEntwurf((prev) => prev.filter((t) => t !== tag))}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sl-border-strong bg-sl-canvas px-2.5 py-1 text-xs text-sl-primary hover:border-sl-danger/60 hover:text-sl-danger-text"
                >
                  <span>{tag}</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={neuerTagText}
              onChange={(e) => setNeuerTagText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  fuegeTagHinzu(neuerTagText);
                }
              }}
              placeholder={tText(locale, 'Neuen Tag eingeben…', 'Add tag…')}
              className="min-w-48 flex-1 rounded-lg border border-sl-border bg-sl-canvas px-3 py-1.5 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
            />
            <button
              type="button"
              onClick={() => fuegeTagHinzu(neuerTagText)}
              className="rounded-lg border border-sl-border px-3 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated"
            >
              {tText(locale, 'Hinzufügen', 'Add')}
            </button>
          </div>

          <div className="space-y-1.5 border-t border-sl-border pt-3">
            <span className="text-xs font-medium text-sl-muted">
              {tText(locale, 'Schnellauswahl aus Vorlagen:', 'Quick apply from templates:')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {vorlagen.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setTagEntwurf((prev) => {
                      const merged = [...prev];
                      for (const t of tpl.tags) {
                        if (!merged.some((x) => x.toLowerCase() === t.toLowerCase())) {
                          merged.push(t);
                        }
                      }
                      return merged;
                    })
                  }
                  className="rounded-md border border-sl-border bg-sl-canvas px-2.5 py-1 text-xs text-sl-muted hover:border-sl-accent hover:text-sl-primary"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-sl-border pt-3">
            <button
              type="button"
              onClick={() => setTagEditMitglied(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busyKey === tagEditMitglied.user.uuid}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              {tText(locale, 'Tags speichern', 'Save Tags')}
            </button>
          </div>
        </form>
      )}

      {/* Kind-Space-Zuweisung */}
      {kindEditMitglied && daten && daten.verwalteteKindSpaces.length > 0 && (
        <form
          onSubmit={handleKindZuweisen}
          className="space-y-4 rounded-lg border border-sl-border-strong bg-sl-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-sl-heading">
              {tText(
                locale,
                `Unter-Space zuweisen — ${kindEditMitglied.user.vollerName}`,
                `Assign Child Space — ${kindEditMitglied.user.vollerName}`
              )}
            </h2>
            <button
              type="button"
              onClick={() => setKindEditMitglied(null)}
              className="text-sl-muted hover:text-sl-primary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <select
              value={kindSpaceId}
              onChange={(e) => setKindSpaceId(e.target.value)}
              className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
            >
              {daten.verwalteteKindSpaces.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>

            <select
              value={kindRolle}
              onChange={(e) => setKindRolle(e.target.value as SpaceRolle)}
              className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-2 text-sm text-sl-primary focus:border-sl-accent focus:outline-none"
            >
              {SPACE_ROLLEN.map((r) => (
                <option key={r} value={r}>
                  {spaceRolleLabel(r, locale)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setKindEditMitglied(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={busyKey === `child-${kindEditMitglied.user.uuid}`}
              className="rounded-lg bg-sl-accent px-4 py-2 text-xs font-semibold text-sl-accent-contrast hover:bg-sl-accent-hover disabled:opacity-40"
            >
              {tText(locale, 'Zuweisen', 'Assign')}
            </button>
          </div>
        </form>
      )}

      {/* Bestätigungsdialog Entfernen */}
      {entfernZiel && (
        <div
          role="dialog"
          aria-modal="false"
          className="space-y-4 rounded-lg border border-sl-danger/60 bg-sl-surface p-5"
        >
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-sl-danger-text">
              {tText(
                locale,
                `Mitgliedschaft entfernen — ${entfernZiel.user.vollerName}`,
                `Remove Membership — ${entfernZiel.user.vollerName}`
              )}
            </h2>
            <p className="text-xs leading-relaxed text-sl-muted">
              {tText(
                locale,
                `Entfernt ausschließlich die Mitgliedschaft von @${entfernZiel.user.benutzername} aus "${aktuellerSpace?.name ?? ''}". Das persönliche Benutzerkonto und persönliche Inhalte bleiben vollständig erhalten.`,
                `Removes only @${entfernZiel.user.benutzername}'s membership from "${aktuellerSpace?.name ?? ''}". Their personal account and workspace remain untouched.`
              )}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEntfernZiel(null)}
              className="rounded-lg border border-sl-border px-4 py-2 text-xs text-sl-muted hover:text-sl-primary"
            >
              {tText(locale, 'Abbrechen', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={busyKey === entfernZiel.user.uuid}
              onClick={() => void handleMitgliedEntfernen()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-danger bg-sl-danger/20 px-4 py-2 text-xs font-semibold text-sl-danger-text hover:bg-sl-danger/30 disabled:opacity-40"
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tText(locale, 'Aus Space entfernen', 'Remove from Space')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter & Suche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={tText(locale, 'Rollen filtern', 'Filter roles')}
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
        >
          {(['ALL', ...SPACE_ROLLEN] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={rollenFilter === r}
              onClick={() => setRollenFilter(r)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                rollenFilter === r
                  ? 'bg-sl-elevated text-sl-heading'
                  : 'text-sl-muted hover:text-sl-primary'
              }`}
            >
              {r === 'ALL' ? tText(locale, 'Alle', 'All') : spaceRolleLabel(r, locale)}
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
            placeholder={tText(locale, 'Name, @handle, E-Mail oder Tag…', 'Search name, handle, or tag…')}
            className="w-full rounded-lg border border-sl-border bg-sl-surface py-2 pl-9 pr-3 text-xs text-sl-primary placeholder:text-sl-subtle focus:border-sl-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Mitglieder-Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-56 rounded bg-sl-elevated" />
                <div className="h-4 w-40 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : gefilterteMitglieder.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-sl-muted">
            {tText(locale, 'Keine passenden Mitglieder gefunden.', 'No matching members found.')}
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Mitglied', 'Member')}</th>
                <th className="px-4 py-3">{tText(locale, 'Rolle', 'Role')}</th>
                <th className="px-4 py-3">{tText(locale, 'Tags & Unter-Spaces', 'Tags & Child Spaces')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Aktionen', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {gefilterteMitglieder.map((m) => {
                const istBusy = busyKey === m.user.uuid;
                const gesperrtFuerHerabstufung =
                  schreibgeschuetzt || istBusy || m.istLetzterAktiverSpaceAdmin;

                return (
                  <tr key={m.user.uuid} className="hover:bg-sl-elevated/40 transition-colors">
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
                          {formatDatum(m.mitgliedschaft.joinedAt, locale)}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle">
                      <div className="flex flex-col gap-1">
                        <select
                          aria-label={tText(locale, 'Rolle ändern', 'Change role')}
                          disabled={gesperrtFuerHerabstufung}
                          value={m.mitgliedschaft.role}
                          onChange={(e) =>
                            void handleMitgliedschaftUpdate(m, {
                              role: e.target.value as SpaceRolle,
                            })
                          }
                          className="rounded-md border border-sl-border bg-sl-canvas px-2.5 py-1 text-xs text-sl-primary focus:border-sl-accent focus:outline-none disabled:opacity-45"
                        >
                          {SPACE_ROLLEN.map((r) => (
                            <option key={r} value={r}>
                              {spaceRolleLabel(r, locale)}
                            </option>
                          ))}
                        </select>
                        {m.istLetzterAktiverSpaceAdmin && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-sl-warning-text">
                            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>
                              {tText(locale, 'Letzter Space-Admin', 'Last space admin')}
                            </span>
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-xs">
                      <div className="space-y-1">
                        <div className="text-sl-primary">
                          {m.mitgliedschaft.tags.length > 0 ? (
                            m.mitgliedschaft.tags.join(' · ')
                          ) : (
                            <span className="text-sl-subtle">
                              {tText(locale, 'Keine Tags', 'No tags')}
                            </span>
                          )}
                        </div>
                        {m.kindSpaces.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-sl-muted">
                            {m.kindSpaces.map((ks) => (
                              <span key={ks.spaceId} className="inline-flex items-center gap-1">
                                <span
                                  className="h-2 w-2 rounded-xs"
                                  style={{ backgroundColor: ks.accentColor }}
                                  aria-hidden="true"
                                />
                                <span>
                                  {ks.spaceName} ({spaceRolleLabel(ks.role, locale)})
                                </span>
                                {!schreibgeschuetzt && (
                                  <button
                                    type="button"
                                    onClick={() => void handleKindEntfernen(m.user.uuid, ks.spaceId)}
                                    aria-label={tText(
                                      locale,
                                      `Aus ${ks.spaceName} entfernen`,
                                      `Remove from ${ks.spaceName}`
                                    )}
                                    className="text-sl-subtle hover:text-sl-danger-text"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={schreibgeschuetzt || istBusy}
                          onClick={() => {
                            setTagEditMitglied(m);
                            setTagEntwurf([...m.mitgliedschaft.tags]);
                            setNeuerTagText('');
                            setKindEditMitglied(null);
                            setEntfernZiel(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap"
                        >
                          <Tag className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                          <span>Tags</span>
                        </button>

                        {daten && daten.verwalteteKindSpaces.length > 0 && (
                          <button
                            type="button"
                            disabled={schreibgeschuetzt || istBusy}
                            onClick={() => {
                              setKindEditMitglied(m);
                              setKindSpaceId(daten.verwalteteKindSpaces[0].id);
                              setKindRolle('MEMBER');
                              setTagEditMitglied(null);
                              setEntfernZiel(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-primary hover:bg-sl-elevated disabled:opacity-40 whitespace-nowrap"
                          >
                            <Plus className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
                            <span>{tText(locale, 'Unter-Space', 'Child Space')}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={gesperrtFuerHerabstufung}
                          onClick={() => {
                            setEntfernZiel(m);
                            setTagEditMitglied(null);
                            setKindEditMitglied(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-sl-border px-2.5 py-1.5 text-xs font-medium text-sl-danger-text hover:border-sl-danger/60 disabled:opacity-40 whitespace-nowrap"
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
