import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Info, Layers, X } from 'lucide-react';
import type {
  PluginManifest,
  PluginSettingsPanelProps,
  ScopeTyp,
} from '@sidelineos/plugin-sdk';
import type { ClubModulEintragDTO, ClubModuleAntwortDTO } from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { tText } from './i18n.ts';

interface RuntimeManifestResponse {
  bundles?: Array<{
    pluginId: string;
    version: string;
    manifest: PluginManifest;
  }>;
}

interface AuthMeScopeModulesResponse {
  scopeModules?: {
    clubs?: Record<string, string[]>;
    teams?: Record<string, string[]>;
  };
}

/**
 * Fallback-Erkennung für ältere SidelineOS-Core-Instanzen, bei denen `ctx.coreAdmin.plugins`
 * noch nicht für CLUB_ADMIN freigegeben ist: liest installierte Fachmodule (`surface === 'app'`)
 * rein lesend aus dem authentifizierten Core-Runtime-Manifest und `/api/v2/auth/me`.
 */
async function erkenneInstallierteModuleAusCoreRuntime(
  clubId: string,
  teamIds: string[]
): Promise<ClubModulEintragDTO[]> {
  if (typeof fetch !== 'function') return [];
  try {
    const [manifestRes, meRes] = await Promise.all([
      fetch('/api/v2/plugins/runtime/manifest', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'SidelineOS-Core' },
      }),
      fetch('/api/v2/auth/me', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'SidelineOS-Core' },
      }),
    ]);
    if (!manifestRes.ok) return [];
    const manifestData = (await manifestRes.json()) as RuntimeManifestResponse;
    const meData: AuthMeScopeModulesResponse = meRes.ok
      ? ((await meRes.json()) as AuthMeScopeModulesResponse)
      : {};

    const clubSet = new Set(meData.scopeModules?.clubs?.[clubId] ?? []);
    const teamSets = new Map<string, Set<string>>();
    for (const tid of teamIds) {
      teamSets.set(tid, new Set(meData.scopeModules?.teams?.[tid] ?? []));
    }

    const bundles = manifestData.bundles ?? [];
    const ergebnis: ClubModulEintragDTO[] = [];
    for (const eintrag of bundles) {
      if (eintrag.manifest?.navigation?.surface !== 'app') continue;
      const teamAktivMap: Record<string, boolean> = {};
      for (const tid of teamIds) {
        teamAktivMap[tid] = teamSets.get(tid)?.has(eintrag.pluginId) ?? false;
      }
      ergebnis.push({
        pluginId: eintrag.pluginId,
        name: eintrag.manifest.name,
        kurzbeschreibung: eintrag.manifest.kurzbeschreibung,
        version: eintrag.version,
        scopes: eintrag.manifest.navigation.scopes,
        clubAktiv: clubSet.has(eintrag.pluginId),
        teamAktivMap,
        quelle: 'runtime-discovery',
      });
    }
    return ergebnis.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  } catch {
    return [];
  }
}

export function ModulesPanel({
  club,
  locale,
  apiFetch,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<ClubModuleAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const res = await pluginApiJson<ClubModuleAntwortDTO>(apiFetch, '/modules');
      if (!res.coreSteuerungAktiv && res.modules.length === 0) {
        const erkannte = await erkenneInstallierteModuleAusCoreRuntime(
          res.clubId,
          res.teams.map((t) => t.id)
        );
        setDaten({ ...res, modules: erkannte });
      } else {
        setDaten(res);
      }
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Module konnten nicht geladen werden.');
    } finally {
      setLaden(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten, club?.id]);

  async function handleToggle(
    pluginId: string,
    scopeTyp: ScopeTyp | 'all-teams',
    scopeId: string | undefined,
    enabled: boolean
  ) {
    const key = `${pluginId}:${scopeTyp}:${scopeId ?? 'all'}`;
    setBusyKey(key);
    setFehler(null);
    setErfolg(null);
    try {
      await pluginApiJson(apiFetch, `/modules/${encodeURIComponent(pluginId)}`, {
        method: 'PUT',
        body: JSON.stringify({ scopeTyp, scopeId, enabled }),
      });
      setErfolg(
        enabled
          ? tText(locale, `Modul "${pluginId}" aktiviert.`, `Enabled module "${pluginId}".`)
          : tText(locale, `Modul "${pluginId}" deaktiviert.`, `Disabled module "${pluginId}".`)
      );
      await ladeDaten();
      await onContextRefresh();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Modulstatus konnte nicht gespeichert werden.');
    } finally {
      setBusyKey(null);
    }
  }

  const aktiveTeams = (daten?.teams ?? []).filter((t) => t.status === 'ACTIVE');
  const schreibbar = Boolean(daten?.coreSteuerungAktiv);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Vereins- & Teammodule', 'Club & Team Modules')}
          </h1>
          <p className="text-sm text-sl-muted">
            {club?.name ?? '—'}
            <span className="mx-2 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            {tText(
              locale,
              'Steuert, welche Fach-Plugins im Start-Hub für Verein und Teams sichtbar sind.',
              'Controls which feature plugins are enabled in the hub for this club and its teams.'
            )}
          </p>
        </div>
      </header>

      {daten && !schreibbar && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg border border-sl-accent/40 bg-sl-surface px-4 py-3 text-xs leading-relaxed text-sl-muted"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sl-accent" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-sl-heading">
              {tText(
                locale,
                'Schreibzugriff auf Team-Module durch SidelineOS-Core noch nicht freigegeben',
                'Team module write access is not yet exposed by SidelineOS-Core'
              )}
            </p>
            <p>
              {tText(
                locale,
                'Die installierte Core-Version stellt die Scope-Modul-Steuerung (core.scope_modules) aktuell nur für Sysadmins bereit oder die Capability "core:plugins-manage" ist für org-admin im Notfall-Admin noch nicht freigegeben. Installierte Fachmodule werden hier im Lesemodus angezeigt.',
                'The running Core version currently limits scope-module management (core.scope_modules) to sysadmins, or the "core:plugins-manage" capability has not been approved for org-admin yet. Installed modules are shown in read-only mode.'
              )}
            </p>
          </div>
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

      <div className="rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between px-5 py-4 animate-pulse">
                <div className="h-4 w-56 rounded bg-sl-elevated" />
                <div className="h-6 w-20 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : !daten || daten.modules.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <Layers className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm font-medium text-sl-heading">
              {tText(locale, 'Keine Fachmodule installiert.', 'No feature modules installed.')}
            </p>
            <p className="text-xs text-sl-muted max-w-md mx-auto">
              {tText(
                locale,
                'Sobald Fach-Plugins (z. B. Videoanalyse, Playbook, Anwesenheit) durch den Sysadmin global freigegeben wurden, lassen sie sich hier pro Team zuschalten.',
                'Once app plugins (e.g. Video, Playbook, Attendance) are enabled globally by the sysadmin, you can toggle them per team here.'
              )}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-sl-border">
            {daten.modules.map((mod) => {
              const clubKey = `${mod.pluginId}:club:${daten.clubId}`;
              const allTeamsKey = `${mod.pluginId}:all-teams:all`;
              const alleTeamsAktiv =
                aktiveTeams.length > 0 && aktiveTeams.every((t) => Boolean(mod.teamAktivMap[t.id]));

              return (
                <div key={mod.pluginId} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h2 className="font-display text-sm font-semibold text-sl-heading">
                          {mod.name}
                        </h2>
                        <span className="font-mono text-xs text-sl-muted">
                          {mod.pluginId} · v{mod.version}
                        </span>
                        <span className="text-xs text-sl-subtle">
                          · {mod.scopes.join(', ')}
                        </span>
                      </div>
                      <p className="text-xs text-sl-muted">{mod.kurzbeschreibung}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {mod.scopes.includes('club') && (
                        <button
                          type="button"
                          disabled={!schreibbar || busyKey === clubKey}
                          onClick={() =>
                            void handleToggle(mod.pluginId, 'club', daten.clubId, !mod.clubAktiv)
                          }
                          className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                            mod.clubAktiv
                              ? 'border-sl-success/50 bg-sl-success/15 text-sl-success-text hover:bg-sl-success/25'
                              : 'border-sl-border bg-sl-canvas text-sl-muted hover:text-sl-primary'
                          }`}
                        >
                          {mod.clubAktiv
                            ? tText(locale, 'Vereinsweit aktiv', 'Enabled for Club')
                            : tText(locale, 'Für Verein aktivieren', 'Enable for Club')}
                        </button>
                      )}

                      {mod.scopes.includes('team') && aktiveTeams.length > 1 && schreibbar && (
                        <button
                          type="button"
                          disabled={busyKey === allTeamsKey}
                          onClick={() =>
                            void handleToggle(mod.pluginId, 'all-teams', undefined, !alleTeamsAktiv)
                          }
                          className="rounded-lg border border-sl-border bg-sl-canvas px-3 py-1.5 text-xs font-medium text-sl-muted hover:border-sl-border-strong hover:text-sl-primary transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {alleTeamsAktiv
                            ? tText(locale, 'Alle Teams aus', 'Disable all teams')
                            : tText(locale, 'Alle Teams ein', 'Enable all teams')}
                        </button>
                      )}
                    </div>
                  </div>

                  {mod.scopes.includes('team') && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-sl-subtle mr-1">
                        {tText(locale, 'Teams:', 'Teams:')}
                      </span>
                      {aktiveTeams.length === 0 ? (
                        <span className="text-xs text-sl-muted">
                          {tText(
                            locale,
                            'Noch keine aktiven Teams angelegt.',
                            'No active teams created yet.'
                          )}
                        </span>
                      ) : (
                        aktiveTeams.map((team) => {
                          const aktiv = Boolean(mod.teamAktivMap[team.id]);
                          const tKey = `${mod.pluginId}:team:${team.id}`;
                          return (
                            <button
                              key={team.id}
                              type="button"
                              disabled={!schreibbar || busyKey === tKey}
                              onClick={() =>
                                void handleToggle(mod.pluginId, 'team', team.id, !aktiv)
                              }
                              className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                                aktiv
                                  ? 'border-sl-accent/60 bg-sl-elevated text-sl-heading'
                                  : 'border-sl-border bg-sl-canvas text-sl-muted hover:border-sl-border-strong hover:text-sl-primary'
                              }`}
                            >
                              <span
                                className="h-2 w-2 rounded-xs shrink-0"
                                style={{ backgroundColor: team.akzentFarbe || '#f59e0b' }}
                              />
                              <span>{team.name}</span>
                              <span
                                className={`font-mono text-[11px] ${
                                  aktiv ? 'text-sl-success-text' : 'text-sl-subtle'
                                }`}
                              >
                                {aktiv ? tText(locale, 'Ein', 'On') : tText(locale, 'Aus', 'Off')}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
