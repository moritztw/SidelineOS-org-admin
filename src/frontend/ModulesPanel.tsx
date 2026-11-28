import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Layers, X } from 'lucide-react';
import type { PluginSettingsPanelProps, ScopeTyp } from '@sidelineos/plugin-sdk';
import type { ClubModuleAntwortDTO } from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { tText } from './i18n.ts';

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
      setDaten(res);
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
    scopeTyp: ScopeTyp,
    scopeId: string,
    enabled: boolean
  ) {
    const key = `${pluginId}:${scopeTyp}:${scopeId}`;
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
              return (
                <div key={mod.pluginId} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-2">
                        <h2 className="font-display text-sm font-semibold text-sl-heading">
                          {mod.name}
                        </h2>
                        <span className="font-mono text-xs text-sl-muted">
                          {mod.pluginId} · v{mod.version}
                        </span>
                      </div>
                      <p className="text-xs text-sl-muted">{mod.kurzbeschreibung}</p>
                    </div>

                    {mod.scopes.includes('club') && (
                      <button
                        type="button"
                        disabled={busyKey === clubKey}
                        onClick={() =>
                          void handleToggle(mod.pluginId, 'club', daten.clubId, !mod.clubAktiv)
                        }
                        className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
                  </div>

                  {mod.scopes.includes('team') && aktiveTeams.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-sl-subtle mr-1">
                        {tText(locale, 'Teams:', 'Teams:')}
                      </span>
                      {aktiveTeams.map((team) => {
                        const aktiv = Boolean(mod.teamAktivMap[team.id]);
                        const tKey = `${mod.pluginId}:team:${team.id}`;
                        return (
                          <button
                            key={team.id}
                            type="button"
                            disabled={busyKey === tKey}
                            onClick={() =>
                              void handleToggle(mod.pluginId, 'team', team.id, !aktiv)
                            }
                            className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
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
                            <span className="font-mono text-[11px] text-sl-muted">
                              {aktiv ? tText(locale, 'Ein', 'On') : tText(locale, 'Aus', 'Off')}
                            </span>
                          </button>
                        );
                      })}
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
