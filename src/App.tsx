import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  ChevronRight,
  GitBranch,
  Layers,
  Link2,
  Lock,
  Menu,
  Moon,
  RotateCcw,
  Sliders,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type {
  PluginSettingsPanelDef,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';
import frontendPlugin from './frontend/index.tsx';
import { spaceStatusLabel, tText } from './frontend/i18n.ts';
import {
  MockSidelineCoreRuntime,
  SANDBOX_PERSONAS,
  type SandboxPersonaId,
} from './sandbox/mockCoreRuntime.ts';

function holePanelIcon(panelId: string) {
  switch (panelId) {
    case 'space-general':
      return Sliders;
    case 'space-children':
      return GitBranch;
    case 'space-members':
      return Users;
    case 'space-invites':
      return Link2;
    case 'space-modules':
      return Layers;
    case 'system-spaces':
      return Building2;
    case 'system-users':
      return UserCog;
    case 'system-analytics':
      return BarChart3;
    default:
      return Sliders;
  }
}

export default function App() {
  const [runtime] = useState(() => new MockSidelineCoreRuntime());
  const [versionTick, setVersionTick] = useState(0);
  const [personaId, setPersonaId] = useState<SandboxPersonaId>('root-admin');
  const [locale, setLocale] = useState<UnterstuetzteSprache>('de');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [aktiverSpaceId, setAktiverSpaceId] = useState<string>('space_monarchs');
  const [aktivesPanelId, setAktivesPanelId] = useState<string>('space-general');
  const [sidebarOffen, setSidebarOffen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const aktivePersona = useMemo(
    () => SANDBOX_PERSONAS.find((p) => p.id === personaId) ?? SANDBOX_PERSONAS[0],
    [personaId]
  );

  const aktiverUser = useMemo(
    () => runtime.getUser(aktivePersona.userUuid),
    [runtime, aktivePersona, versionTick]
  );

  const aktiverSpace = useMemo(
    () => runtime.getSpace(aktiverSpaceId) ?? runtime.spaces[0] ?? null,
    [runtime, aktiverSpaceId, versionTick]
  );

  const effectiveRole = useMemo(
    () => (aktiverSpace ? runtime.getEffectiveRole(aktiverUser.uuid, aktiverSpace.id) : null),
    [runtime, aktiverUser, aktiverSpace, versionTick]
  );

  const breadcrumbs = useMemo(
    () => (aktiverSpace ? runtime.getBreadcrumbs(aktiverSpace.id) : []),
    [runtime, aktiverSpace, versionTick]
  );

  const sichtbarePanels = useMemo<PluginSettingsPanelDef[]>(() => {
    const alle = frontendPlugin.manifest.navigation.settingsPanels ?? [];
    return alle.filter((panel) => {
      if (panel.target === 'system') {
        return aktiverUser.istSysadmin;
      }
      if (panel.target === 'space') {
        if (!aktiverSpace || aktiverUser.istSysadmin) return false;
        if (panel.requiredRoles?.length) {
          return effectiveRole !== null && panel.requiredRoles.includes(effectiveRole);
        }
        return effectiveRole !== null;
      }
      return false;
    });
  }, [aktiverUser, aktiverSpace, effectiveRole]);

  const aktivesPanel = useMemo(
    () => sichtbarePanels.find((p) => p.id === aktivesPanelId) ?? sichtbarePanels[0] ?? null,
    [sichtbarePanels, aktivesPanelId]
  );

  const handlePersonaWechsel = (neu: SandboxPersonaId) => {
    setPersonaId(neu);
    if (neu === 'sysadmin') {
      setAktivesPanelId('system-spaces');
    } else if (neu === 'team-admin') {
      setAktiverSpaceId('space_gfl');
      setAktivesPanelId('space-general');
    } else {
      setAktiverSpaceId('space_monarchs');
      setAktivesPanelId('space-general');
    }
    setSidebarOffen(false);
  };

  const handleContextRefresh = useCallback(async () => {
    setVersionTick((t) => t + 1);
  }, []);

  const apiFetch = useMemo(() => {
    const target = aktivesPanel?.target === 'system' ? 'system' : 'space';
    return runtime.createApiFetch({
      scope: target,
      userUuid: aktiverUser.uuid,
      spaceId: aktiverSpace?.id,
      locale,
    });
  }, [runtime, aktivesPanel, aktiverUser.uuid, aktiverSpace?.id, locale, versionTick]);

  const isReadOnly = Boolean(
    aktiverSpace &&
      (aktiverSpace.status === 'ARCHIVED' ||
        aktiverSpace.status === 'LOCKED' ||
        effectiveRole === 'GUEST')
  );

  const SettingsPanelComponent = frontendPlugin.SettingsPanel;

  return (
    <div className="min-h-screen bg-sl-canvas text-sl-primary flex flex-col">
      {/* Zone 1: Top-Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-sl-border bg-sl-topbar px-4 lg:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOffen((v) => !v)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-sl-border text-sl-muted hover:text-sl-primary lg:hidden"
            aria-label={tText(locale, 'Menü öffnen', 'Toggle menu')}
          >
            {sidebarOffen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <span className="font-display text-sm font-semibold tracking-tight text-sl-heading whitespace-nowrap shrink-0">
            SidelineOS org-admin
          </span>

          {!aktiverUser.istSysadmin && breadcrumbs.length > 0 && (
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1 overflow-hidden text-xs text-sl-muted md:flex"
            >
              {breadcrumbs.map((b, i) => (
                <span key={b.id} className="inline-flex items-center gap-1 truncate">
                  {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-sl-subtle" />}
                  <button
                    type="button"
                    onClick={() => setAktiverSpaceId(b.id)}
                    className={`truncate hover:text-sl-heading ${
                      i === breadcrumbs.length - 1 ? 'font-medium text-sl-primary' : ''
                    }`}
                  >
                    {b.name}
                  </button>
                </span>
              ))}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label={tText(locale, 'Rolle simulieren', 'Simulate persona')}
            value={personaId}
            onChange={(e) => handlePersonaWechsel(e.target.value as SandboxPersonaId)}
            className="rounded-md border border-sl-border bg-sl-surface px-2.5 py-1.5 text-xs text-sl-primary focus:border-sl-accent focus:outline-none"
          >
            {SANDBOX_PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {tText(locale, p.labelDe, p.labelEn)}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLocale((l) => (l === 'de' ? 'en' : 'de'))}
            className="rounded-md border border-sl-border bg-sl-surface px-2.5 py-1.5 font-mono text-xs text-sl-muted hover:text-sl-primary whitespace-nowrap"
          >
            {locale.toUpperCase()}
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={tText(locale, 'Theme umschalten', 'Toggle theme')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-sl-border bg-sl-surface text-sl-muted hover:text-sl-primary"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              runtime.reset();
              setVersionTick((t) => t + 1);
            }}
            aria-label={tText(locale, 'Sandbox zurücksetzen', 'Reset sandbox')}
            title={tText(locale, 'Beispieldaten zurücksetzen', 'Reset sample data')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-sl-border bg-sl-surface text-sl-muted hover:text-sl-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Zone 2: Sidebar */}
        <aside
          className={`${
            sidebarOffen ? 'block' : 'hidden'
          } w-64 shrink-0 border-r border-sl-border bg-sl-surface p-4 lg:block`}
        >
          {!aktiverUser.istSysadmin && (
            <div className="mb-5 space-y-2 border-b border-sl-border pb-4">
              <div className="text-xs font-medium text-sl-muted">
                {tText(locale, 'Space-Baum (Tiefe 0–3)', 'Space Tree (Depth 0–3)')}
              </div>
              <div className="space-y-0.5">
                {runtime.spaces.map((s) => {
                  const aktiv = s.id === aktiverSpace?.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setAktiverSpaceId(s.id);
                        setSidebarOffen(false);
                      }}
                      style={{ paddingLeft: `${8 + s.depth * 14}px` }}
                      className={`flex w-full items-center justify-between gap-2 rounded-md py-1.5 pr-2 text-left text-xs transition-colors ${
                        aktiv
                          ? 'bg-sl-elevated font-medium text-sl-heading'
                          : 'text-sl-muted hover:bg-sl-elevated/50 hover:text-sl-primary'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{ backgroundColor: s.accentColor }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{s.name}</span>
                      </span>
                      {s.status !== 'ACTIVE' && (
                        <span className="shrink-0 font-mono text-[10px] text-sl-subtle">
                          {spaceStatusLabel(s.status, locale).slice(0, 4)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {aktiverSpace && (
                <button
                  type="button"
                  onClick={() => {
                    runtime.toggleDemoLock(aktiverSpace.id);
                    setVersionTick((t) => t + 1);
                  }}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-sl-border px-2.5 py-1.5 text-[11px] text-sl-muted hover:text-sl-primary"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {aktiverSpace.status === 'LOCKED'
                      ? tText(locale, 'Demo-Lock (423) lösen', 'Release Demo Lock (423)')
                      : tText(locale, 'Demo-Lock (423) simulieren', 'Simulate Lock (423)')}
                  </span>
                </button>
              )}
            </div>
          )}

          <nav aria-label={tText(locale, 'Einstellungen', 'Settings')} className="space-y-1">
            <div className="px-2 pb-1 text-xs font-medium text-sl-muted">
              {aktiverUser.istSysadmin
                ? tText(locale, 'System-Administration', 'System Administration')
                : tText(locale, 'Space-Einstellungen', 'Space Settings')}
            </div>

            {sichtbarePanels.length === 0 ? (
              <p className="px-2 py-2 text-xs text-sl-subtle">
                {tText(
                  locale,
                  'Deine aktuelle Rolle hat keine Space-Admin-Rechte für diesen Space.',
                  'Your current role has no Space Admin permissions for this space.'
                )}
              </p>
            ) : (
              sichtbarePanels.map((panel) => {
                const Icon = holePanelIcon(panel.id);
                const aktiv = aktivesPanel?.id === panel.id;
                return (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => {
                      setAktivesPanelId(panel.id);
                      setSidebarOffen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      aktiv
                        ? 'bg-sl-elevated text-sl-heading'
                        : 'text-sl-muted hover:bg-sl-elevated/50 hover:text-sl-primary'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{panel.label}</span>
                  </button>
                );
              })
            )}
          </nav>
        </aside>

        {/* Zone 3: Hauptarbeitsbereich */}
        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-10 lg:py-8">
          <div className="mx-auto max-w-5xl">
            {aktivesPanel && SettingsPanelComponent ? (
              <SettingsPanelComponent
                panelId={aktivesPanel.id}
                target={aktivesPanel.target}
                space={aktivesPanel.target === 'space' ? aktiverSpace : null}
                spaceBreadcrumbs={aktivesPanel.target === 'space' ? breadcrumbs : []}
                effectiveRole={aktivesPanel.target === 'space' ? effectiveRole : null}
                isReadOnly={aktivesPanel.target === 'space' ? isReadOnly : false}
                lockInfo={
                  aktiverSpace?.status === 'LOCKED'
                    ? {
                        ownerNode: aktiverSpace.lockOwnerNode ?? 'camp-box-01.monarchs.local',
                        expiresAt: aktiverSpace.lockExpiresAt ?? null,
                      }
                    : null
                }
                user={aktiverUser}
                locale={locale}
                apiFetch={apiFetch}
                onContextRefresh={handleContextRefresh}
              />
            ) : (
              <div className="rounded-lg border border-sl-border bg-sl-surface p-8 text-center text-sm text-sl-muted">
                {tText(
                  locale,
                  'Für diese Rolle sind in diesem Space keine Admin-Panels freigeschaltet. Wähle einen anderen Space oder eine Admin-Rolle.',
                  'No admin panels are available for this role in the selected space. Choose another space or an admin persona.'
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
