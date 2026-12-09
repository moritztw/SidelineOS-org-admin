import type {
  BenutzerKonto,
  ClubKontext,
  ClubMitgliedschaft,
  ClubRolle,
  EinladungEintrag,
  NotificationDispatchErgebnis,
  PluginBackendAnfrage,
  PluginBackendKontext,
  PluginCoreAdminScope,
  PluginDbScope,
  PluginPermission,
  PrivilegiertePluginPermission,
  RegistrierungsModus,
  ScopeTyp,
  TeamKontext,
  TeamMitgliedschaft,
  TeamRolle,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';
import { backendPlugin } from '../backend/index.ts';
import { manifest } from '../manifest.ts';

export type SandboxPersonaId = 'club-admin' | 'team-admin' | 'sysadmin';

export interface SandboxPersona {
  id: SandboxPersonaId;
  userUuid: string;
  labelDe: string;
  labelEn: string;
  hinweisDe: string;
  hinweisEn: string;
}

export const SANDBOX_PERSONAS: readonly SandboxPersona[] = [
  {
    id: 'club-admin',
    userUuid: 'u_tobias',
    labelDe: 'Vereinsadmin',
    labelEn: 'Club Admin',
    hinweisDe:
      'Tobias Weber · CLUB_ADMIN (Vollzugriff auf Teams, Vereins- & Teammitglieder, Einladungen & Module)',
    hinweisEn:
      'Tobias Weber · CLUB_ADMIN (Full access to teams, club & team members, invites & modules)',
  },
  {
    id: 'team-admin',
    userUuid: 'u_hannah',
    labelDe: 'Team-Admin',
    labelEn: 'Team Admin',
    hinweisDe: 'Hannah Richter · TEAM_ADMIN nur für Herren Tackle (strikt isoliert)',
    hinweisEn: 'Hannah Richter · TEAM_ADMIN for Herren Tackle only (strictly isolated)',
  },
  {
    id: 'sysadmin',
    userUuid: 'u_moritz',
    labelDe: 'Sysadmin',
    labelEn: 'Sysadmin',
    hinweisDe:
      'Moritz Wagner · Sysadmin (Mandanten-Metadaten, Registrierungsmodus & globale Benutzerkonten)',
    hinweisEn:
      'Moritz Wagner · Sysadmin (Tenant metadata, registration mode & global user accounts)',
  },
];

interface InstalledAppPluginSeed {
  pluginId: string;
  name: string;
  kurzbeschreibung: string;
  version: string;
  scopes: Array<'user' | 'club' | 'team' | 'global'>;
}

const DEMO_APP_PLUGINS: readonly InstalledAppPluginSeed[] = [
  {
    pluginId: 'video-analysis',
    name: 'Videoanalyse',
    kurzbeschreibung:
      'Film Room, 25-fps-Telestration, Hudl-Breakdown, Sync-Editor und Smart Playlists.',
    version: '2.0.0',
    scopes: ['team', 'club'],
  },
  {
    pluginId: 'attendance',
    name: 'Anwesenheit & Kalender',
    kurzbeschreibung:
      'Teamkalender, zielgruppengenaue Einladungen über flexible Gruppen, Check-In und Statistiken.',
    version: '2.0.0',
    scopes: ['team'],
  },
  {
    pluginId: 'playbook',
    name: 'Playbook Studio',
    kurzbeschreibung: 'Spielzüge, Formationen, Installationspläne und interaktive Quizze.',
    version: '1.4.2',
    scopes: ['user', 'team'],
  },
];

function erstelleStatusFehler(status: number, message: string): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

export class MockSidelineCoreRuntime {
  clubs: ClubKontext[] = [];
  teams: TeamKontext[] = [];
  users: BenutzerKonto[] = [];
  clubMemberships: ClubMitgliedschaft[] = [];
  teamMemberships: TeamMitgliedschaft[] = [];
  invitations: EinladungEintrag[] = [];
  registrationMode: RegistrierungsModus = 'invite_only';
  groupTemplates: Array<{
    id: string;
    club_id: string;
    name: string;
    groups_json: string;
    created_at: string;
  }> = [];
  scopeModules = new Map<string, Set<string>>();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.registrationMode = 'invite_only';
    this.clubs = [
      {
        id: 'club_monarchs',
        slug: 'rhein-main-monarchs',
        name: 'Rhein-Main Monarchs e.V.',
        speicher: {
          nodeId: 'garage-eu-fra-01',
          quotaBytes: 250 * 1024 ** 3,
          usedBytes: 178 * 1024 ** 3,
          softLimitPercent: 90,
          auslastungProzent: 71.2,
          softLimitErreicht: false,
          hardLimitErreicht: false,
        },
        metadata: { sportart: 'American Football', region: 'Hessen' },
        erstelltAm: '2025-09-01T09:00:00.000Z',
      },
      {
        id: 'club_sparta',
        slug: 'tsv-sparta-nord',
        name: 'TSV Sparta Nord',
        speicher: {
          nodeId: 'garage-eu-fra-01',
          quotaBytes: 100 * 1024 ** 3,
          usedBytes: 93 * 1024 ** 3,
          softLimitPercent: 90,
          auslastungProzent: 93.0,
          softLimitErreicht: true,
          hardLimitErreicht: false,
        },
        metadata: { sportart: 'Mehrspartenverein', region: 'Niedersachsen' },
        erstelltAm: '2026-01-18T11:30:00.000Z',
      },
    ];

    this.teams = [
      {
        id: 'team_herren',
        clubId: 'club_monarchs',
        slug: 'herren-tackle',
        name: 'Herren Tackle',
        status: 'ACTIVE',
        akzentFarbe: '#f59e0b',
        metadata: { saison: '2026', altersklasse: 'Senioren' },
        erstelltAm: '2025-09-05T10:00:00.000Z',
      },
      {
        id: 'team_u19',
        clubId: 'club_monarchs',
        slug: 'u19-juniors',
        name: 'U19 Juniors',
        status: 'ACTIVE',
        akzentFarbe: '#2563eb',
        metadata: { saison: '2026', altersklasse: 'U19' },
        erstelltAm: '2025-09-08T10:00:00.000Z',
      },
      {
        id: 'team_flag_2025',
        clubId: 'club_monarchs',
        slug: 'flag-saison-2025',
        name: 'Flag Mixed 2025',
        status: 'ARCHIVED',
        akzentFarbe: '#16a34a',
        metadata: { saison: '2025', altersklasse: 'Mixed' },
        erstelltAm: '2025-03-14T10:00:00.000Z',
      },
      {
        id: 'team_sparta_1',
        clubId: 'club_sparta',
        slug: 'erste-mannschaft',
        name: '1. Herren Fußball',
        status: 'ACTIVE',
        akzentFarbe: '#dc2626',
        metadata: { saison: '2025/26', altersklasse: 'Senioren' },
        erstelltAm: '2026-01-20T14:00:00.000Z',
      },
    ];

    this.users = [
      {
        uuid: 'u_moritz',
        benutzername: 'moritz.sys',
        vollerName: 'Moritz Wagner',
        email: 'moritz@sidelineos.org',
        istSysadmin: true,
        accountStatus: 'ACTIVE',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2025-08-01T08:00:00.000Z',
      },
      {
        uuid: 'u_tobias',
        benutzername: 'tobias.weber',
        vollerName: 'Tobias Weber',
        email: 'tobias@monarchs-football.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2025-09-01T09:10:00.000Z',
      },
      {
        uuid: 'u_hannah',
        benutzername: 'hannah.richter',
        vollerName: 'Hannah Richter',
        email: 'hannah@monarchs-football.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2025-09-04T15:20:00.000Z',
      },
      {
        uuid: 'u_lukas',
        benutzername: 'lukas.meyer',
        vollerName: 'Lukas Meyer',
        email: 'lukas@monarchs-football.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'public',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2025-09-12T18:00:00.000Z',
      },
      {
        uuid: 'u_sara',
        benutzername: 'sara.klein',
        vollerName: 'Sara Klein',
        email: 'sara@monarchs-football.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-22T12:15:00.000Z',
      },
      {
        uuid: 'u_jan',
        benutzername: 'jan.hofmann',
        vollerName: 'Jan Hofmann',
        email: 'jan@sparta-nord.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-18T11:35:00.000Z',
      },
      {
        uuid: 'u_kai',
        benutzername: 'kai.neumann',
        vollerName: 'Kai Neumann',
        email: 'kai@example.org',
        istSysadmin: false,
        accountStatus: 'SUSPENDED',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-02-02T16:40:00.000Z',
      },
    ];

    this.clubMemberships = [
      {
        id: 'cm_1',
        userUuid: 'u_tobias',
        clubId: 'club_monarchs',
        rolle: 'CLUB_ADMIN',
        status: 'ACTIVE',
        beigetretenAm: '2025-09-01T09:10:00.000Z',
      },
      {
        id: 'cm_2',
        userUuid: 'u_hannah',
        clubId: 'club_monarchs',
        rolle: 'CLUB_MEMBER',
        status: 'ACTIVE',
        beigetretenAm: '2025-09-04T15:20:00.000Z',
      },
      {
        id: 'cm_3',
        userUuid: 'u_lukas',
        clubId: 'club_monarchs',
        rolle: 'CLUB_MEMBER',
        status: 'ACTIVE',
        beigetretenAm: '2025-09-12T18:00:00.000Z',
      },
      {
        id: 'cm_4',
        userUuid: 'u_sara',
        clubId: 'club_monarchs',
        rolle: 'CLUB_MEMBER',
        status: 'ACTIVE',
        beigetretenAm: '2026-01-22T12:15:00.000Z',
      },
      {
        id: 'cm_5',
        userUuid: 'u_jan',
        clubId: 'club_sparta',
        rolle: 'CLUB_ADMIN',
        status: 'ACTIVE',
        beigetretenAm: '2026-01-18T11:35:00.000Z',
      },
    ];

    this.teamMemberships = [
      {
        id: 'tm_1',
        userUuid: 'u_tobias',
        teamId: 'team_herren',
        rolle: 'TEAM_ADMIN',
        groups: ['Coaches', 'Vorstand'],
        status: 'ACTIVE',
        beigetretenAm: '2025-09-05T10:05:00.000Z',
      },
      {
        id: 'tm_2',
        userUuid: 'u_hannah',
        teamId: 'team_herren',
        rolle: 'TEAM_ADMIN',
        groups: ['Coaches', 'Offense'],
        status: 'ACTIVE',
        beigetretenAm: '2025-09-05T10:15:00.000Z',
      },
      {
        id: 'tm_3',
        userUuid: 'u_lukas',
        teamId: 'team_herren',
        rolle: 'MEMBER',
        groups: ['Defense', 'Special Teams'],
        status: 'ACTIVE',
        beigetretenAm: '2025-09-12T18:10:00.000Z',
      },
      {
        id: 'tm_4',
        userUuid: 'u_lukas',
        teamId: 'team_u19',
        rolle: 'STAFF',
        groups: ['Defense'],
        status: 'ACTIVE',
        beigetretenAm: '2025-10-01T14:00:00.000Z',
      },
      {
        id: 'tm_5',
        userUuid: 'u_jan',
        teamId: 'team_sparta_1',
        rolle: 'TEAM_ADMIN',
        groups: ['Trainerstab'],
        status: 'ACTIVE',
        beigetretenAm: '2026-01-20T14:05:00.000Z',
      },
    ];

    const plus7 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const plus14 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    this.invitations = [
      {
        id: 'inv_seed_1',
        clubId: 'club_monarchs',
        teamId: 'team_herren',
        clubRolle: 'CLUB_MEMBER',
        teamRolle: 'MEMBER',
        groups: ['Offense', 'Skill'],
        zielEmail: 'neuzugang@monarchs-football.de',
        bestaetigungErforderlich: false,
        gueltigBis: plus7,
        aktiv: true,
        erstelltAm: new Date(Date.now() - 86400 * 1000).toISOString(),
      },
      {
        id: 'inv_seed_2',
        clubId: 'club_monarchs',
        teamId: 'team_u19',
        clubRolle: 'CLUB_MEMBER',
        teamRolle: 'STAFF',
        groups: ['Coaches', 'Defense'],
        bestaetigungErforderlich: true,
        gueltigBis: plus14,
        aktiv: true,
        erstelltAm: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
      },
    ];

    this.groupTemplates = [
      {
        id: 'gtpl_monarchs_1',
        club_id: 'club_monarchs',
        name: 'Monarchs Tackle Units',
        groups_json: JSON.stringify(['Offense', 'Defense', 'Special Teams', 'Coaches', 'Physio']),
        created_at: '2025-09-10T10:00:00.000Z',
      },
    ];

    this.scopeModules = new Map<string, Set<string>>([
      ['club:club_monarchs', new Set(['video-analysis'])],
      ['team:team_herren', new Set(['video-analysis', 'playbook', 'attendance'])],
      ['team:team_u19', new Set(['playbook', 'attendance'])],
      ['team:team_sparta_1', new Set(['video-analysis', 'attendance'])],
    ]);
  }

  getUser(uuid: string): BenutzerKonto {
    return this.users.find((u) => u.uuid === uuid) ?? this.users[0];
  }

  getClubRolle(userUuid: string, clubId: string): ClubRolle | null {
    const cm = this.clubMemberships.find(
      (m) => m.userUuid === userUuid && m.clubId === clubId && m.status === 'ACTIVE'
    );
    return cm?.rolle ?? null;
  }

  getEffektiveTeamRolle(userUuid: string, clubId: string): TeamRolle | null {
    const cr = this.getClubRolle(userUuid, clubId);
    if (cr === 'CLUB_ADMIN') return 'TEAM_ADMIN';
    const clubTeamIds = new Set(this.teams.filter((t) => t.clubId === clubId).map((t) => t.id));
    const hatTeamAdmin = this.teamMemberships.some(
      (m) =>
        m.userUuid === userUuid &&
        clubTeamIds.has(m.teamId) &&
        m.status === 'ACTIVE' &&
        m.rolle === 'TEAM_ADMIN'
    );
    return hatTeamAdmin ? 'TEAM_ADMIN' : null;
  }

  erstelleApiFetch(params: {
    userUuid: string;
    scope: 'club' | 'system';
    clubId: string | null;
    locale: UnterstuetzteSprache;
  }): (subPfad: string, init?: RequestInit) => Promise<Response> {
    return async (subPfad: string, init: RequestInit = {}) => {
      const clean = subPfad.startsWith('/') ? subPfad : `/${subPfad}`;
      const url = new URL(`https://sandbox.local${clean}`);
      const query: Record<string, unknown> = {};
      url.searchParams.forEach((v, k) => {
        query[k] = v;
      });

      let parsedBody: unknown = undefined;
      if (typeof init.body === 'string' && init.body.trim()) {
        try {
          parsedBody = JSON.parse(init.body);
        } catch {
          parsedBody = init.body;
        }
      }

      const req: PluginBackendAnfrage = {
        method: (init.method || 'GET').toUpperCase(),
        path: url.pathname,
        scope: params.scope,
        params:
          params.scope === 'club' && params.clubId
            ? { pluginId: manifest.id, clubId: params.clubId }
            : { pluginId: manifest.id },
        query,
        body: parsedBody,
      };

      const ctx = this.erstelleKontext(params);
      const antwort = await backendPlugin.handleRequest!(req, ctx);

      return new Response(JSON.stringify(antwort.body), {
        status: antwort.status,
        headers: { 'Content-Type': 'application/json' },
      });
    };
  }

  private erstelleKontext(params: {
    userUuid: string;
    scope: 'club' | 'system';
    clubId: string | null;
    locale: UnterstuetzteSprache;
  }): PluginBackendKontext {
    const user = this.getUser(params.userUuid);
    const club =
      params.scope === 'club' && params.clubId
        ? this.clubs.find((c) => c.id === params.clubId) ?? null
        : null;
    const clubRolle = club ? this.getClubRolle(user.uuid, club.id) : null;
    const effektiveTeamRolle = club ? this.getEffektiveTeamRolle(user.uuid, club.id) : null;

    const perms = new Set<PluginPermission>(manifest.permissions);
    const approved = new Set<PrivilegiertePluginPermission>([
      'core:org-manage',
      'core:users-manage',
    ]);

    const db: PluginDbScope = {
      schemaName: 'plugin_org_admin',
      query: async <T = Record<string, unknown>>(sql: string, qParams: unknown[] = []) => {
        const s = sql.trim().toUpperCase();
        if (s.startsWith('SELECT') && sql.includes('group_templates')) {
          const rows = this.groupTemplates.filter((g) => g.club_id === qParams[0]);
          return { rows: rows as unknown as T[], rowCount: rows.length };
        }
        if (s.startsWith('INSERT INTO GROUP_TEMPLATES')) {
          this.groupTemplates.unshift({
            id: String(qParams[0]),
            club_id: String(qParams[1]),
            name: String(qParams[2]),
            groups_json: String(qParams[3]),
            created_at: String(qParams[4]),
          });
          return { rows: [], rowCount: 1 };
        }
        if (s.startsWith('DELETE FROM GROUP_TEMPLATES')) {
          const before = this.groupTemplates.length;
          this.groupTemplates = this.groupTemplates.filter(
            (g) => !(g.id === qParams[0] && g.club_id === qParams[1])
          );
          return { rows: [], rowCount: before - this.groupTemplates.length };
        }
        return { rows: [], rowCount: 0 };
      },
    };

    const coreAdmin: PluginCoreAdminScope = {
      org: {
        listClubs: async () => (user.istSysadmin ? [...this.clubs] : club ? [club] : []),
        createClub: async (input) => {
          const created: ClubKontext = {
            id: `club_${Date.now().toString(36)}`,
            slug: input.slug,
            name: input.name,
            speicher: {
              nodeId: 'garage-eu-fra-01',
              quotaBytes: 100 * 1024 ** 3,
              usedBytes: 0,
              softLimitPercent: 90,
              auslastungProzent: 0,
              softLimitErreicht: false,
              hardLimitErreicht: false,
            },
            metadata: input.metadata ?? {},
            erstelltAm: new Date().toISOString(),
          };
          this.clubs.push(created);
          return created;
        },
        updateClub: async (clubId, patch) => {
          const c = this.clubs.find((x) => x.id === clubId);
          if (!c) return null;
          if (patch.name) c.name = patch.name;
          if (patch.metadata) c.metadata = patch.metadata;
          return c;
        },
        listTeams: async (clubId, opt) =>
          this.teams.filter(
            (t) =>
              t.clubId === clubId && (opt?.includeArchived !== false || t.status === 'ACTIVE')
          ),
        createTeam: async (input) => {
          const created: TeamKontext = {
            id: `team_${Date.now().toString(36)}`,
            clubId: input.clubId,
            slug: input.slug,
            name: input.name,
            status: 'ACTIVE',
            akzentFarbe: input.akzentFarbe ?? '#f59e0b',
            metadata: input.metadata ?? {},
            erstelltAm: new Date().toISOString(),
          };
          this.teams.push(created);
          return created;
        },
        updateTeam: async (teamId, patch) => {
          const t = this.teams.find((x) => x.id === teamId);
          if (!t) return null;
          if (patch.name) t.name = patch.name;
          if (patch.akzentFarbe) t.akzentFarbe = patch.akzentFarbe;
          if (patch.metadata) t.metadata = patch.metadata;
          return t;
        },
        setTeamStatus: async (teamId, status) => {
          const t = this.teams.find((x) => x.id === teamId);
          if (!t) return null;
          t.status = status;
          return t;
        },
        listClubMembers: async (clubId) =>
          this.clubMemberships
            .filter((m) => m.clubId === clubId)
            .map((m) => ({
              ...m,
              user: this.getUser(m.userUuid),
            })),
        upsertClubMembership: async (input) => {
          const existing = this.clubMemberships.find(
            (m) => m.clubId === input.clubId && m.userUuid === input.userUuid
          );
          if (existing) {
            existing.rolle = input.rolle;
            if (input.status) existing.status = input.status;
            return existing;
          }
          const created: ClubMitgliedschaft = {
            id: `cm_${Date.now().toString(36)}`,
            userUuid: input.userUuid,
            clubId: input.clubId,
            rolle: input.rolle,
            status: input.status ?? 'ACTIVE',
            beigetretenAm: new Date().toISOString(),
          };
          this.clubMemberships.push(created);
          return created;
        },
        removeClubMembership: async (clubId, userUuid) => {
          const before = this.clubMemberships.length;
          this.clubMemberships = this.clubMemberships.filter(
            (m) => !(m.clubId === clubId && m.userUuid === userUuid)
          );
          const clubTeamIds = new Set(
            this.teams.filter((t) => t.clubId === clubId).map((t) => t.id)
          );
          this.teamMemberships = this.teamMemberships.filter(
            (tm) => !(tm.userUuid === userUuid && clubTeamIds.has(tm.teamId))
          );
          return this.clubMemberships.length < before;
        },
        listTeamMembers: async (teamId) =>
          this.teamMemberships
            .filter((m) => m.teamId === teamId)
            .map((m) => ({
              ...m,
              user: this.getUser(m.userUuid),
            })),
        upsertTeamMembership: async (input) => {
          const existing = this.teamMemberships.find(
            (m) => m.teamId === input.teamId && m.userUuid === input.userUuid
          );
          if (existing) {
            existing.rolle = input.rolle;
            existing.groups = [...(input.groups ?? [])];
            if (input.status) existing.status = input.status;
            return existing;
          }
          const created: TeamMitgliedschaft = {
            id: `tm_${Date.now().toString(36)}`,
            userUuid: input.userUuid,
            teamId: input.teamId,
            rolle: input.rolle,
            groups: [...(input.groups ?? [])],
            status: input.status ?? 'ACTIVE',
            beigetretenAm: new Date().toISOString(),
          };
          this.teamMemberships.push(created);
          return created;
        },
        removeTeamMembership: async (teamId, userUuid) => {
          const before = this.teamMemberships.length;
          this.teamMemberships = this.teamMemberships.filter(
            (m) => !(m.teamId === teamId && m.userUuid === userUuid)
          );
          return this.teamMemberships.length < before;
        },
        createInvitation: async (input) => {
          const id = `inv_${Date.now().toString(36)}`;
          const token = `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 8)}`;
          const einladung: EinladungEintrag = {
            id,
            clubId: input.clubId,
            teamId: input.teamId ?? null,
            clubRolle: input.clubRolle ?? 'CLUB_MEMBER',
            teamRolle: input.teamRolle ?? 'MEMBER',
            groups: [...(input.groups ?? [])],
            zielEmail: input.zielEmail,
            bestaetigungErforderlich: Boolean(input.bestaetigungErforderlich),
            gueltigBis: input.gueltigBis,
            aktiv: true,
            erstelltAm: new Date().toISOString(),
          };
          this.invitations.unshift(einladung);
          return { einladung, token, pfad: `/invite/${token}` };
        },
        listInvitations: async (clubId) => this.invitations.filter((i) => i.clubId === clubId),
        revokeInvitation: async (invitationId) => {
          const inv = this.invitations.find((i) => i.id === invitationId);
          if (!inv) return false;
          inv.aktiv = false;
          return true;
        },
        // Spiegelt SidelineOS-Core #28 (VerfuegbaresFachModulInfo ohne enabledGlobally)
        listAvailableModules: async () =>
          DEMO_APP_PLUGINS.map((p) => ({
            pluginId: p.pluginId,
            version: p.version,
            manifest: {
              id: p.pluginId,
              name: p.name,
              kurzbeschreibung: p.kurzbeschreibung,
              version: p.version,
              sdkVersion: '2.0',
              minCoreVersion: '0.2.0',
              icon: 'layers',
              permissions: [],
              navigation: {
                surface: 'app',
                scopes: p.scopes,
              },
            },
          })),
        listScopeModules: async (scopeTyp: ScopeTyp, scopeId: string) =>
          Array.from(this.scopeModules.get(`${scopeTyp}:${scopeId}`) ?? []),
        setScopeModuleEnabled: async (
          scopeTyp: ScopeTyp,
          scopeId: string,
          pluginId: string,
          enabled: boolean
        ) => {
          const key = `${scopeTyp}:${scopeId}`;
          const set = this.scopeModules.get(key) ?? new Set<string>();
          if (enabled) set.add(pluginId);
          else set.delete(pluginId);
          this.scopeModules.set(key, set);
        },
      },
      ...(user.istSysadmin
        ? {
            users: {
              listUsers: async () => [...this.users],
              findUser: async (uuid) => this.users.find((u) => u.uuid === uuid) ?? null,
              createUser: async (input) => {
                const created: BenutzerKonto = {
                  uuid: `u_${Date.now().toString(36)}`,
                  benutzername: input.benutzername,
                  vollerName: input.vollerName,
                  email: input.email,
                  istSysadmin: Boolean(input.istSysadmin),
                  accountStatus: 'ACTIVE',
                  profileVisibility: 'private',
                  preferredLocale: 'de',
                  metadata: input.metadata ?? {},
                  erstelltAm: new Date().toISOString(),
                };
                this.users.push(created);
                return created;
              },
              updateUser: async (uuid, patch) => {
                const u = this.users.find((x) => x.uuid === uuid);
                if (!u) return null;
                const aktiveSysadmins = this.users.filter(
                  (x) => x.istSysadmin && (x.accountStatus ?? 'ACTIVE') === 'ACTIVE'
                );
                const istAktivSys = u.istSysadmin && (u.accountStatus ?? 'ACTIVE') === 'ACTIVE';
                const bleibtAktivSys =
                  (patch.istSysadmin ?? u.istSysadmin) &&
                  (patch.accountStatus ?? u.accountStatus ?? 'ACTIVE') === 'ACTIVE';
                if (istAktivSys && !bleibtAktivSys && aktiveSysadmins.length <= 1) {
                  throw erstelleStatusFehler(
                    409,
                    'Der letzte aktive Sysadmin kann nicht gesperrt oder herabgestuft werden.'
                  );
                }
                Object.assign(u, patch);
                return u;
              },
              createPasswordResetToken: async (uuid, expiresInHours = 24) => {
                const u = this.users.find((x) => x.uuid === uuid);
                if (!u) {
                  throw erstelleStatusFehler(404, 'Benutzerkonto nicht gefunden.');
                }
                const stunden = Math.min(168, Math.max(1, Math.floor(expiresInHours)));
                const token = `sl_rst_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
                const gueltigBis = new Date(Date.now() + stunden * 3600 * 1000).toISOString();
                return { token, gueltigBis };
              },
              deleteUser: async (uuid) => {
                if (uuid === user.uuid) {
                  throw erstelleStatusFehler(
                    409,
                    'Das eigene aktive Konto kann nicht gelöscht werden.'
                  );
                }
                const target = this.users.find((x) => x.uuid === uuid);
                if (!target) return false;
                const aktiveSysadmins = this.users.filter(
                  (x) => x.istSysadmin && (x.accountStatus ?? 'ACTIVE') === 'ACTIVE'
                );
                if (
                  target.istSysadmin &&
                  (target.accountStatus ?? 'ACTIVE') === 'ACTIVE' &&
                  aktiveSysadmins.length <= 1
                ) {
                  throw erstelleStatusFehler(
                    409,
                    'Der letzte aktive Sysadmin kann nicht gelöscht werden.'
                  );
                }
                this.users = this.users.filter((x) => x.uuid !== uuid);
                this.clubMemberships = this.clubMemberships.filter((m) => m.userUuid !== uuid);
                this.teamMemberships = this.teamMemberships.filter((m) => m.userUuid !== uuid);
                return true;
              },
              getRegistrationMode: async () => this.registrationMode,
              setRegistrationMode: async (mode) => {
                this.registrationMode = mode;
                return this.registrationMode;
              },
            },
          }
        : {}),
    };

    return {
      pluginId: manifest.id,
      manifest,
      db,
      coreAdmin,
      notifications: {
        listChannels: async () => [
          {
            id: 'smtp',
            label: 'SMTP E-Mail (channel-smtp)',
            description: 'Versendet Einladungs-E-Mails über den konfigurierten SMTP-Server.',
            providerPluginId: 'channel-smtp',
            aktiv: true,
          },
        ],
        send: async (): Promise<NotificationDispatchErgebnis> => ({
          notificationIds: [`notif_${Date.now().toString(36)}`],
          recipientCount: 1,
          channelResults: [
            {
              channelId: 'smtp',
              providerPluginId: 'channel-smtp',
              status: 'sent',
              delivered: 1,
            },
          ],
        }),
      },
      user,
      locale: params.locale,
      club,
      team: null,
      isReadOnly: false,
      clubRolle,
      effektiveTeamRolle,
      userGroups: [],
      hasPermission: (p) => perms.has(p),
      hasApprovedCapability: (c) => perms.has(c) && approved.has(c),
    };
  }
}
