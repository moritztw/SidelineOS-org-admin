import { useCallback, useMemo, useState } from 'react';
import {
  Building2,
  Layers,
  Link2,
  Menu,
  RotateCcw,
  Shield,
  UserCog,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import type {
  PluginSettingsPanelDef,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';
import frontendPlugin from './frontend/index.tsx';
import { tText } from './frontend/i18n.ts';
import {
  MockSidelineCoreRuntime,
  SANDBOX_PERSONAS,
  type SandboxPersonaId,
} from './sandbox/mockCoreRuntime.ts';

function holePanelIcon(panelId: string) {
  switch (panelId) {
    case 'club-teams':
      return Users;
    case 'club-members':
      return Shield;
    case 'club-team-members':
      return UsersRound;
    case 'club-invites':
      return Link2;
    case 'club-modules':
      return Layers;
    case 'system-clubs':
      return Building2;
    case 'system-users':
      return UserCog;
    default:
      return Users;
  }
}

export default function App() {
  const [runtime] = useState(() => new MockSidelineCoreRuntime());
  const [versionTick, setVersionTick] = useState(0);
  const [personaId, setPersonaId] = useState<SandboxPersonaId>('club-admin');
  const [locale, setLocale] = useState<UnterstuetzteSprache>('de');
  const [aktiverClubId, setAktiverClubId] = useState<string>('club_monarchs');
  const [aktivesPanelId, setAktivesPanelId] = useState<string>('club-teams');
  const [sidebarOffen, setSidebarOffen] = useState(false);

  const aktivePersona = useMemo(
    () => SANDBOX_PERSONAS.find((p) => p.id === personaId) ?? SANDBOX_PERSONAS[0],
    [personaId]
  );

  const aktiverUser = useMemo(
    () => runtime.getUser(aktivePersona.userUuid),
    [runtime, aktivePersona, versionTick]
  );

  const aktiverClub = useMemo(
    () => runtime.clubs.find((c) => c.id === aktiverClubId) ?? runtime.clubs[0] ?? null,
    [runtime, aktiverClubId, versionTick]
  );

  const clubRolle = useMemo(
    () => (aktiverClub ? runtime.getClubRolle(aktiverUser.uuid, aktiverClub.id) : null),
    [runtime, aktiverUser, aktiverClub, versionTick]
  );

  const effektiveTeamRolle = useMemo(
    () => (aktiverClub ? runtime.getEffektiveTeamRolle(aktiverUser.uuid, aktiverClub.id) : null),
    [runtime, aktiverUser, aktiverClub, versionTick]
  );

  const sichtbarePanels = useMemo<PluginSettingsPanelDef[]>(() => {
    const alle = frontendPlugin.manifest.navigation.settingsPanels ?? [];
    return alle.filter((panel) => {
      if (panel.target === 'system') {
        return aktiverUser.istSysadmin;
      }
      if (panel.target === 'club') {
        if (!aktiverClub || aktiverUser.istSysadmin) return false;
        if (panel.requiredClubRoles?.length) {
          return clubRolle !== null && panel.requiredClubRoles.includes(clubRolle);
        }
        if (panel.requiredTeamRoles?.length) {
          return (
            clubRolle === 'CLUB_ADMIN' ||
            (effektiveTeamRolle !== null && panel.requiredTeamRoles.includes(effektiveTeamRolle))
          );
        }
        return clubRolle !== null;
      }
      return false;
    });
  }, [aktiverUser, aktiverClub, clubRolle, effektiveTeamRolle]);

  const aktivesPanel = useMemo(
    () => sichtbarePanels.find((p) => p.id === aktivesPanelId) ?? sichtbarePanels[0] ?? null,
    [sichtbarePanels, aktivesPanelId]
  );

  const handlePersonaWechsel = (neu: SandboxPersonaId) => {
    setPersonaId(neu);
    if (neu === 'sysadmin') {
      setAktivesPanelId('system-users');
    } else if (neu === 'team-admin') {
      setAktiverClubId('club_monarchs');
      setAktivesPanelId('club-team-members');
    } else {
      setAktiverClubId('club_monarchs');
      setAktivesPanelId('club-teams');
    }
    setSidebarOffen(false);
  };

  const apiFetch = useMemo(() => {
    const scope = aktivesPanel?.target === 'system' ? 'system' : 'club';
    return runtime.erstelleApiFetch({
      userUuid: aktiverUser.uuid,
      scope,
      clubId: scope === 'club' ? aktiverClub?.id ?? null : null,
      locale,
    });
  }, [runtime, aktiverUser.uuid, aktivesPanel?.target, aktiverClub?.id, locale, versionTick]);

  const handleContextRefresh = useCallback(async () => {
    setVersionTick((v) => v + 1);
  }, []);

  const handleReset = () => {
    runtime.reset();
    setAktiverClubId('club_monarchs');
    setVersionTick((v) => v + 1);
  };

  const SettingsPanel = frontendPlugin.SettingsPanel;
  const aktuellesTeam =
    aktiverClub && !aktiverUser.istSysadmin
      ? runtime.teams.find((t) => t.clubId === aktiverClub.id && t.status === 'ACTIVE') ?? null
      : null;

  const gruppenMap = useMemo(() => {
    const map = new Map<string, PluginSettingsPanelDef[]>();
    for (const p of sichtbarePanels) {
      const liste = map.get(p.group) ?? [];
      liste.push(p);
      map.set(p.group, liste);
    }
    return Array.from(map.entries());
  }, [sichtbarePanels]);

  return (
    <div className="min-h-screen bg-sl-canvas text-sl-primary flex">
      {/* Mobile Overlay */}
      {sidebarOffen && (
        <div
          onClick={() => setSidebarOffen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Linke Kontext-Sidebar (Ebene 2, 260px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-sl-border bg-sl-topbar transition-transform duration-150 lg:static lg:translate-x-0 ${
          sidebarOffen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-sl-border px-5">
          <span className="font-display text-base font-bold tracking-tight text-sl-heading whitespace-nowrap shrink-0">
            SidelineOS
          </span>
          <button
            type="button"
            onClick={() => setSidebarOffen(false)}
            aria-label={tText(locale, 'Menü schließen', 'Close menu')}
            className="text-sl-muted hover:text-sl-primary lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Plugin-Panels aus plugin.json */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Plugin-Navigation">
          {gruppenMap.map(([gruppe, items]) => (
            <div key={gruppe} className="space-y-1">
              <div className="px-2.5 pb-1 text-xs font-medium text-sl-subtle">{gruppe}</div>
              {items.map((item) => {
                const Icon = holePanelIcon(item.id);
                const aktiv = aktivesPanel?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAktivesPanelId(item.id);
                      setSidebarOffen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                      aktiv
                        ? 'bg-sl-elevated text-sl-heading'
                        : 'text-sl-muted hover:bg-sl-surface hover:text-sl-primary'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${aktiv ? 'text-sl-accent' : 'text-sl-subtle'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Kontext-Steuerung (Persona, Verein, Sprache) */}
        <div className="border-t border-sl-border p-3.5 space-y-3 bg-sl-surface/40">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-sl-muted">
              {tText(locale, 'Aktive Rolle testen', 'Test Active Role')}
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-sl-border bg-sl-canvas p-1">
              {SANDBOX_PERSONAS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePersonaWechsel(p.id)}
                  className={`rounded-md px-1.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                    personaId === p.id
                      ? 'bg-sl-elevated text-sl-heading'
                      : 'text-sl-muted hover:text-sl-primary'
                  }`}
                >
                  {tText(locale, p.labelDe, p.labelEn)}
                </button>
              ))}
            </div>
          </div>

          {!aktiverUser.istSysadmin && runtime.clubs.length > 1 && personaId === 'club-admin' && (
            <label className="block space-y-1">
              <span className="text-xs text-sl-muted">
                {tText(locale, 'Aktiver Verein', 'Active Club')}
              </span>
              <select
                value={aktiverClub?.id ?? ''}
                onChange={(e) => setAktiverClubId(e.target.value)}
                className="w-full rounded-md border border-sl-border bg-sl-canvas px-2.5 py-1.5 text-xs text-sl-primary focus:border-sl-accent focus:outline-none"
              >
                {runtime.clubs
                  .filter((c) => runtime.getClubRolle(aktiverUser.uuid, c.id) !== null)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-sl-muted">{tText(locale, 'Sprache', 'Language')}</span>
            <div className="inline-flex rounded-md border border-sl-border bg-sl-canvas p-0.5">
              {(['de', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLocale(lang)}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                    locale === lang
                      ? 'bg-sl-elevated text-sl-heading'
                      : 'text-sl-muted hover:text-sl-primary'
                  }`}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* Hauptbereich */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Breadcrumbs + aktive Aktion) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-6 border-b border-sl-border bg-sl-topbar px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOffen(true)}
              aria-label={tText(locale, 'Menü öffnen', 'Open menu')}
              className="rounded-md p-1.5 text-sl-muted hover:bg-sl-elevated hover:text-sl-primary lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="text-sl-muted truncate">
                {aktivesPanel?.target === 'system'
                  ? tText(locale, 'System-Administration', 'System Administration')
                  : aktiverClub?.name ?? tText(locale, 'Vereins-Administration', 'Club Administration')}
              </span>
              {aktivesPanel && (
                <>
                  <span className="text-sl-subtle" aria-hidden="true">
                    /
                  </span>
                  <span className="font-medium text-sl-heading truncate">{aktivesPanel.label}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-sl-muted whitespace-nowrap">
              {aktiverUser.vollerName}
              <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-sl-primary">
                {aktiverUser.istSysadmin
                  ? 'SYSADMIN'
                  : clubRolle === 'CLUB_ADMIN'
                    ? 'CLUB_ADMIN'
                    : effektiveTeamRolle ?? 'MEMBER'}
              </span>
            </span>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sl-border bg-sl-surface px-3 py-1.5 text-xs font-medium text-sl-primary hover:border-sl-border-strong hover:bg-sl-elevated transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sl-muted" aria-hidden="true" />
              <span>{tText(locale, 'Zurücksetzen', 'Reset')}</span>
            </button>
          </div>
        </header>

        {/* Aktives org-admin SettingsPanel */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-5xl">
            {SettingsPanel && aktivesPanel ? (
              <SettingsPanel
                key={`${aktivesPanel.id}:${aktiverUser.uuid}:${aktiverClub?.id ?? 'sys'}:${versionTick}`}
                panelId={aktivesPanel.id}
                target={aktivesPanel.target}
                club={aktivesPanel.target === 'club' ? aktiverClub : null}
                team={aktivesPanel.target === 'club' ? aktuellesTeam : null}
                user={aktiverUser}
                locale={locale}
                apiFetch={apiFetch}
                onContextRefresh={handleContextRefresh}
              />
            ) : (
              <div className="rounded-lg border border-sl-border bg-sl-surface p-6 text-sm text-sl-muted">
                {tText(
                  locale,
                  'Für diese Rolle sind keine Panels im aktuellen Bereich freigegeben.',
                  'No panels are available for this role in the current scope.'
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
