import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Layers, X } from 'lucide-react';
import type { PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import type { SpaceModulEintragDTO, SpaceModuleAntwortDTO } from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { SpaceStatusBanner } from './SpaceStatusBanner.tsx';
import { catalogCategoryLabel, navigationSectionLabel, tText } from './i18n.ts';

export function SpaceModulesPanel({
  space: initialSpace,
  isReadOnly: initialReadOnly,
  lockInfo,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<SpaceModuleAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<SpaceModuleAntwortDTO>(apiFetch, '/modules');
      setDaten(res);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Module konnten nicht geladen werden.');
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

  async function handleToggle(
    modul: SpaceModulEintragDTO,
    targetSpaceId: string,
    neuerWert: boolean
  ) {
    const key = `${modul.pluginId}:${targetSpaceId}`;
    setBusyKey(key);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/modules/${encodeURIComponent(modul.pluginId)}`, {
        method: 'PUT',
        body: JSON.stringify({ spaceId: targetSpaceId, enabled: neuerWert }),
      });
      setErfolg(
        neuerWert
          ? tText(locale, `Modul "${modul.name}" aktiviert.`, `Module "${modul.name}" enabled.`)
          : tText(locale, `Modul "${modul.name}" deaktiviert.`, `Module "${modul.name}" disabled.`)
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Modulstatus konnte nicht geändert werden.');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Module', 'Modules')}
          </h1>
          <p className="text-sm text-sl-muted">
            <span className="font-mono tabular-nums text-sl-primary">
              {daten?.modules.length ?? 0}
            </span>{' '}
            {tText(locale, 'verfügbare Fachmodule', 'available app modules')}
            {daten && daten.kindSpaces.length > 0 && (
              <>
                <span className="mx-2 text-sl-subtle" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-sl-primary">
                  {daten.kindSpaces.length}
                </span>{' '}
                {tText(locale, 'direkte Unter-Spaces', 'direct child spaces')}
              </>
            )}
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

      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-64 rounded bg-sl-elevated" />
                <div className="h-5 w-16 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : !daten || daten.modules.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Layers className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm text-sl-muted">
              {tText(
                locale,
                'Es sind derzeit keine global aktivierten Fachmodule installiert.',
                'No globally enabled app modules are installed yet.'
              )}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Fachmodul', 'App Module')}</th>
                <th className="px-4 py-3 text-center whitespace-nowrap">
                  {aktuellerSpace?.name ?? 'Space'}
                </th>
                {daten.kindSpaces.map((kind) => (
                  <th key={kind.id} className="px-4 py-3 text-center whitespace-nowrap">
                    {kind.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {daten.modules.map((m) => {
                const spaceKey = `${m.pluginId}:${daten.space.id}`;
                return (
                  <tr key={m.pluginId} className="hover:bg-sl-elevated/40 transition-colors">
                    <td className="px-4 py-3 align-middle">
                      <div className="font-medium text-sl-heading">{m.name}</div>
                      <div className="mt-0.5 text-xs text-sl-muted">
                        <span>{catalogCategoryLabel(m.catalogCategory, locale)}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span>{navigationSectionLabel(m.navigationSection, locale)}</span>
                        <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono">v{m.version}</span>
                      </div>
                      <p className="mt-1 text-xs text-sl-subtle">{m.kurzbeschreibung}</p>
                    </td>

                    <td className="px-4 py-3 align-middle text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={m.spaceAktiv}
                        disabled={schreibgeschuetzt || busyKey === spaceKey}
                        onClick={() => void handleToggle(m, daten.space.id, !m.spaceAktiv)}
                        className={`inline-flex items-center rounded-md border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap ${
                          m.spaceAktiv
                            ? 'border-sl-success/50 bg-sl-success/15 text-sl-success-text'
                            : 'border-sl-border bg-sl-canvas text-sl-muted hover:text-sl-primary'
                        }`}
                      >
                        {m.spaceAktiv ? tText(locale, 'Aktiv', 'Active') : tText(locale, 'Aus', 'Off')}
                      </button>
                    </td>

                    {daten.kindSpaces.map((kind) => {
                      const aktiv = Boolean(m.kindAktivMap[kind.id]);
                      const key = `${m.pluginId}:${kind.id}`;
                      const gesperrt = schreibgeschuetzt || kind.status === 'LOCKED';
                      return (
                        <td key={kind.id} className="px-4 py-3 align-middle text-center">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={aktiv}
                            disabled={gesperrt || busyKey === key}
                            onClick={() => void handleToggle(m, kind.id, !aktiv)}
                            className={`inline-flex items-center rounded-md border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap ${
                              aktiv
                                ? 'border-sl-success/50 bg-sl-success/15 text-sl-success-text'
                                : 'border-sl-border bg-sl-canvas text-sl-muted hover:text-sl-primary'
                            }`}
                          >
                            {aktiv ? tText(locale, 'Aktiv', 'Active') : tText(locale, 'Aus', 'Off')}
                          </button>
                        </td>
                      );
                    })}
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
