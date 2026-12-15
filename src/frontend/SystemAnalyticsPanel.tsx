import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import type { SystemAnalyticsAntwortDTO } from '../shared/contracts.ts';
import { pluginApiJson } from './apiHelpers.ts';
import { formatDatum, tText } from './i18n.ts';

type ZeitraumTage = 7 | 30 | 90;

function berechneBereich(tage: ZeitraumTage): { fromDate: string; toDate: string } {
  const heute = new Date();
  const von = new Date(heute.getTime() - (tage - 1) * 24 * 60 * 60 * 1000);
  return {
    fromDate: von.toISOString().slice(0, 10),
    toDate: heute.toISOString().slice(0, 10),
  };
}

export function SystemAnalyticsPanel({
  locale,
  apiFetch,
}: PluginSettingsPanelProps) {
  const [daten, setDaten] = useState<SystemAnalyticsAntwortDTO | null>(null);
  const [laden, setLaden] = useState(true);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<string | null>(null);

  const [zeitraum, setZeitraum] = useState<ZeitraumTage>(30);
  const [scopeKey, setScopeKey] = useState('all');
  const [pluginId, setPluginId] = useState('all');

  const ladeDaten = useCallback(async () => {
    setLaden(true);
    setFehler(null);
    try {
      const { fromDate, toDate } = berechneBereich(zeitraum);
      const query = new URLSearchParams({
        fromDate,
        toDate,
        scopeKey,
        pluginId,
      });
      const res = await pluginApiJson<SystemAnalyticsAntwortDTO>(
        apiFetch,
        `/analytics?${query.toString()}`
      );
      setDaten(res);
    } catch (err) {
      setFehler(
        err instanceof Error ? err.message : 'Nutzungsstatistiken konnten nicht geladen werden.'
      );
    } finally {
      setLaden(false);
    }
  }, [apiFetch, zeitraum, scopeKey, pluginId]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten]);

  const maxEvents = useMemo(() => {
    let max = 0;
    for (const r of daten?.rollups ?? []) {
      if (r.eventCount > max) max = r.eventCount;
    }
    return max;
  }, [daten]);

  const scopeLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of daten?.verfuegbareScopes ?? []) {
      map.set(opt.scopeKey, opt.label);
    }
    return map;
  }, [daten]);

  async function handleAnalyticsToggle() {
    if (!daten || !daten.kannToggleSteuern || toggleBusy) return;
    const ziel = !(daten.analyticsEnabled ?? true);
    setToggleBusy(true);
    setFehler(null);
    setErfolg(null);
    try {
      const res = await pluginApiJson<{ enabled: boolean }>(apiFetch, '/analytics/enabled', {
        method: 'PUT',
        body: JSON.stringify({ enabled: ziel }),
      });
      setErfolg(
        res.enabled
          ? tText(locale, 'Anonymisierte Tages-Rollups wurden aktiviert.', 'Anonymized daily rollups enabled.')
          : tText(locale, 'Nutzungsstatistiken wurden deaktiviert.', 'Usage analytics disabled.')
      );
      await ladeDaten();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Einstellung konnte nicht geändert werden.');
    } finally {
      setToggleBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-sl-border pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-semibold tracking-tight text-sl-heading">
            {tText(locale, 'Nutzungsstatistiken (DSGVO)', 'Usage Analytics (GDPR)')}
          </h1>
          <p className="text-sm text-sl-muted">
            {tText(
              locale,
              'Tages-Rollups über Core-SDK (core:analytics-read) mit Crypto-Shredding und k-Anonymität (k >= 5).',
              'Daily rollups via Core SDK (core:analytics-read) with crypto-shredding and k-anonymity (k >= 5).'
            )}
          </p>
        </div>

        {daten && (
          <div className="flex items-center gap-3">
            {daten.kannToggleSteuern ? (
              <button
                type="button"
                role="switch"
                aria-checked={daten.analyticsEnabled ?? true}
                disabled={toggleBusy}
                onClick={() => void handleAnalyticsToggle()}
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-40 whitespace-nowrap ${
                  (daten.analyticsEnabled ?? true)
                    ? 'border-sl-success/50 bg-sl-success/10 text-sl-success-text'
                    : 'border-sl-border bg-sl-surface text-sl-muted hover:text-sl-primary'
                }`}
              >
                <span>
                  {(daten.analyticsEnabled ?? true)
                    ? tText(locale, 'Rollups: Aktiv', 'Rollups: Active')
                    : tText(locale, 'Rollups: Deaktiviert', 'Rollups: Disabled')}
                </span>
              </button>
            ) : (
              <span className="text-xs text-sl-muted">
                {tText(
                  locale,
                  'Steuerung (Ein/Aus) erfolgt über Core-Systemeinstellungen',
                  'Enable/disable toggle managed in Core system settings'
                )}
              </span>
            )}
          </div>
        )}
      </header>

      {/* Datenschutz-Garantie */}
      <div className="flex items-start gap-3 rounded-lg border border-sl-border bg-sl-surface px-4 py-3 text-xs text-sl-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sl-success-text" aria-hidden="true" />
        <p className="leading-relaxed">
          {tText(
            locale,
            'Privacy by Design (Art. 25 DSGVO): Keine Benutzer-IDs, IP-Adressen oder Einzelprofile. Eindeutige Tages-Zähler nutzen einen täglichen HMAC-Salt, der um 00:00 UTC unwiderruflich gelöscht wird. Gruppen unter 5 eindeutigen Akteuren (k < 5) werden automatisch unterdrückt.',
            'Privacy by Design (Art. 25 GDPR): No user IDs, IP addresses, or individual profiles. Daily unique actor counts use a daily HMAC salt irreversibly shredded at 00:00 UTC. Buckets below 5 unique actors (k < 5) are suppressed automatically.'
          )}
        </p>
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

      {/* Kennzahlen-Leiste */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-sl-border bg-sl-surface p-4">
          <div className="text-xs text-sl-muted">
            {tText(locale, 'Aggregierte Ereignisse', 'Aggregated Events')}
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sl-heading">
            {(daten?.gesamtEreignisse ?? 0).toLocaleString(locale === 'en' ? 'en-GB' : 'de-DE')}
          </div>
        </div>

        <div className="rounded-lg border border-sl-border bg-sl-surface p-4">
          <div className="text-xs text-sl-muted">
            {tText(locale, 'Erfasste Module', 'Active Modules')}
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sl-heading">
            {daten?.verfuegbarePlugins.length ?? 0}
          </div>
        </div>

        <div className="rounded-lg border border-sl-border bg-sl-surface p-4">
          <div className="text-xs text-sl-muted">
            {tText(locale, 'Unterdrückte Zeilen (k < 5)', 'Suppressed Rows (k < 5)')}
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sl-heading">
            {daten?.unterdrueckteZeilen ?? 0}
          </div>
        </div>
      </div>

      {/* Filter-Leiste */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={tText(locale, 'Zeitraum wählen', 'Select time range')}
          className="inline-flex items-center gap-1 rounded-lg border border-sl-border bg-sl-surface p-1"
        >
          {([7, 30, 90] as const).map((tage) => (
            <button
              key={tage}
              type="button"
              role="tab"
              aria-selected={zeitraum === tage}
              onClick={() => setZeitraum(tage)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                zeitraum === tage
                  ? 'bg-sl-elevated text-sl-heading'
                  : 'text-sl-muted hover:text-sl-primary'
              }`}
            >
              {tText(locale, `${tage} Tage`, `${tage} Days`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={tText(locale, 'Bereich filtern', 'Filter scope')}
            value={scopeKey}
            onChange={(e) => setScopeKey(e.target.value)}
            className="rounded-lg border border-sl-border bg-sl-surface px-3 py-2 text-xs text-sl-primary focus:border-sl-accent focus:outline-none"
          >
            {(daten?.verfuegbareScopes ?? [{ scopeKey: 'all', label: 'Alle Bereiche' }]).map((s) => (
              <option key={s.scopeKey} value={s.scopeKey}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label={tText(locale, 'Modul filtern', 'Filter plugin')}
            value={pluginId}
            onChange={(e) => setPluginId(e.target.value)}
            className="rounded-lg border border-sl-border bg-sl-surface px-3 py-2 text-xs text-sl-primary focus:border-sl-accent focus:outline-none"
          >
            <option value="all">{tText(locale, 'Alle Module', 'All Modules')}</option>
            {(daten?.verfuegbarePlugins ?? []).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Rollup-Tabelle */}
      <div className="overflow-x-auto rounded-lg border border-sl-border bg-sl-surface">
        {laden ? (
          <div className="divide-y divide-sl-border">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between px-4 py-3.5 animate-pulse">
                <div className="h-4 w-48 rounded bg-sl-elevated" />
                <div className="h-4 w-28 rounded bg-sl-elevated" />
              </div>
            ))}
          </div>
        ) : !daten || daten.rollups.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <BarChart3 className="mx-auto h-6 w-6 text-sl-subtle" aria-hidden="true" />
            <p className="text-sm text-sl-muted">
              {tText(
                locale,
                'Für den gewählten Zeitraum und Filter liegen noch keine Rollup-Daten vor.',
                'No rollup data available for the selected range and filters.'
              )}
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-sl-border text-xs font-medium text-sl-muted">
                <th className="px-4 py-3">{tText(locale, 'Datum', 'Date')}</th>
                <th className="px-4 py-3">{tText(locale, 'Bereich & Modul', 'Scope & Module')}</th>
                <th className="px-4 py-3">{tText(locale, 'Metrik', 'Metric')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Ereignisse', 'Events')}</th>
                <th className="px-4 py-3 text-right">{tText(locale, 'Eindeutige Akteure', 'Unique Actors')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sl-border">
              {daten.rollups.map((r, idx) => {
                const prozent = maxEvents > 0 ? Math.max(4, Math.round((r.eventCount / maxEvents) * 100)) : 0;
                return (
                  <tr
                    key={`${r.bucketDate}-${r.scopeKey}-${r.pluginId}-${r.metricKey}-${idx}`}
                    className="hover:bg-sl-elevated/40 transition-colors"
                  >
                    <td className="px-4 py-3 align-middle font-mono text-xs tabular-nums text-sl-primary whitespace-nowrap">
                      {formatDatum(r.bucketDate, locale)}
                    </td>

                    <td className="px-4 py-3 align-middle text-xs">
                      <span className="font-medium text-sl-heading">
                        {scopeLabelMap.get(r.scopeKey) ?? r.scopeKey}
                      </span>
                      <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-sl-muted">{r.pluginId}</span>
                    </td>

                    <td className="px-4 py-3 align-middle font-mono text-xs text-sl-primary">
                      {r.metricKey}
                    </td>

                    <td className="px-4 py-3 align-middle text-right">
                      <div className="inline-flex items-center justify-end gap-3">
                        <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-sl-canvas sm:block">
                          <div
                            className="h-full bg-sl-accent"
                            style={{ width: `${prozent}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-sl-heading">
                          {r.eventCount.toLocaleString(locale === 'en' ? 'en-GB' : 'de-DE')}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-middle text-right text-xs whitespace-nowrap">
                      {r.suppressed || r.uniqueActors === null ? (
                        <span className="text-sl-subtle">
                          {tText(locale, 'Unter Schwelle (< 5)', 'Suppressed (< 5)')}
                        </span>
                      ) : (
                        <span className="font-mono tabular-nums text-sl-primary">
                          {r.uniqueActors.toLocaleString(locale === 'en' ? 'en-GB' : 'de-DE')}
                        </span>
                      )}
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
