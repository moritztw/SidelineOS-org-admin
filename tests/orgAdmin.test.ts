import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import type {
  BenutzerKonto,
  ClubKontext,
  ClubMitgliedschaft,
  ClubRolle,
  EinladungEintrag,
  NotificationDispatchErgebnis,
  NotificationPayload,
  PluginBackendAnfrage,
  PluginBackendKontext,
  PluginCoreAdminScope,
  PluginDbScope,
  PluginPermission,
  PrivilegiertePluginPermission,
  RegistrierungsModus,
  TeamKontext,
  TeamMitgliedschaft,
  TeamRolle,
} from '@sidelineos/plugin-sdk';
import { handleOrgAdminRequest } from '../src/backend/handlers.ts';
import { migrations } from '../src/backend/migrations.ts';
import { manifest } from '../src/manifest.ts';

interface InMemoryStore {
  clubs: ClubKontext[];
  teams: TeamKontext[];
  users: BenutzerKonto[];
  clubMemberships: ClubMitgliedschaft[];
  teamMemberships: TeamMitgliedschaft[];
  invitations: EinladungEintrag[];
  registrationMode: RegistrierungsModus;
  groupTemplates: Array<{
    id: string;
    club_id: string;
    name: string;
    groups_json: string;
    created_at: string;
  }>;
  sentNotifications: NotificationPayload[];
}

function erstelleStatusFehler(status: number, message: string): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

function erstelleTestStore(): InMemoryStore {
  return {
    registrationMode: 'invite_only',
    clubs: [
      {
        id: 'club_1',
        slug: 'monarchs',
        name: 'Rhein-Main Monarchs',
        speicher: {
          nodeId: 's3-eu-1',
          quotaBytes: 50 * 1024 ** 3,
          usedBytes: 12 * 1024 ** 3,
          softLimitPercent: 90,
          auslastungProzent: 24,
          softLimitErreicht: false,
          hardLimitErreicht: false,
        },
        metadata: { internSecret: 'darf-sysadmin-nicht-sehen' },
        erstelltAm: '2026-01-10T10:00:00.000Z',
      },
    ],
    teams: [
      {
        id: 'team_herren',
        clubId: 'club_1',
        slug: 'herren-tackle',
        name: 'Herren Tackle',
        status: 'ACTIVE',
        akzentFarbe: '#f59e0b',
        metadata: { saison: '2026' },
        erstelltAm: '2026-01-12T10:00:00.000Z',
      },
      {
        id: 'team_u19',
        clubId: 'club_1',
        slug: 'u19-juniors',
        name: 'U19 Juniors',
        status: 'ACTIVE',
        akzentFarbe: '#2563eb',
        metadata: { saison: '2026' },
        erstelltAm: '2026-01-15T10:00:00.000Z',
      },
    ],
    users: [
      {
        uuid: 'u_sysadmin',
        benutzername: 'sysadmin',
        vollerName: 'System Admin',
        email: 'sys@sidelineos.local',
        istSysadmin: true,
        accountStatus: 'ACTIVE',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-01T00:00:00.000Z',
      },
      {
        uuid: 'u_club_admin',
        benutzername: 'tobias',
        vollerName: 'Tobias Weber',
        email: 'tobias@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-10T10:00:00.000Z',
      },
      {
        uuid: 'u_team_admin',
        benutzername: 'hannah',
        vollerName: 'Hannah Richter',
        email: 'hannah@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-11T10:00:00.000Z',
      },
      {
        uuid: 'u_player',
        benutzername: 'lukas',
        vollerName: 'Lukas Meyer',
        email: 'lukas@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'public',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-14T10:00:00.000Z',
      },
    ],
    clubMemberships: [
      {
        id: 'cm_1',
        userUuid: 'u_club_admin',
        clubId: 'club_1',
        rolle: 'CLUB_ADMIN',
        status: 'ACTIVE',
        beigetretenAm: '2026-01-10T10:00:00.000Z',
      },
      {
        id: 'cm_2',
        userUuid: 'u_team_admin',
        clubId: 'club_1',
        rolle: 'CLUB_MEMBER',
        status: 'ACTIVE',
        beigetretenAm: '2026-01-11T10:00:00.000Z',
      },
      {
        id: 'cm_3',
        userUuid: 'u_player',
        clubId: 'club_1',
        rolle: 'CLUB_MEMBER',
        status: 'ACTIVE',
        beigetretenAm: '2026-01-14T10:00:00.000Z',
      },
    ],
    teamMemberships: [
      {
        id: 'tm_1',
        userUuid: 'u_team_admin',
        teamId: 'team_herren',
        rolle: 'TEAM_ADMIN',
        groups: ['Coaches', 'Offense'],
        status: 'ACTIVE',
        beigetretenAm: '2026-01-12T10:00:00.000Z',
      },
      {
        id: 'tm_2',
        userUuid: 'u_player',
        teamId: 'team_u19',
        rolle: 'MEMBER',
        groups: ['Defense'],
        status: 'ACTIVE',
        beigetretenAm: '2026-01-15T10:00:00.000Z',
      },
      {
        id: 'tm_3',
        userUuid: 'u_player',
        teamId: 'team_herren',
        rolle: 'MEMBER',
        groups: ['Offense'],
        status: 'ACTIVE',
        beigetretenAm: '2026-01-16T10:00:00.000Z',
      },
    ],
    invitations: [],
    groupTemplates: [],
    sentNotifications: [],
  };
}

function baueTestKontext(
  store: InMemoryStore,
  opts: {
    userUuid: string;
    clubId?: string | null;
    clubRolle?: ClubRolle | null;
    effektiveTeamRolle?: TeamRolle | null;
    smtpAktiv?: boolean;
    mitDirekterEntfernung?: boolean;
    mitScopeModulen?: boolean;
  }
): PluginBackendKontext {
  const user = store.users.find((u) => u.uuid === opts.userUuid)!;
  const club = opts.clubId ? store.clubs.find((c) => c.id === opts.clubId) ?? null : null;
  const approved = new Set<PrivilegiertePluginPermission>([
    'core:org-manage',
    'core:users-manage',
  ]);
  const perms = new Set<PluginPermission>(manifest.permissions);
  const scopeMap = new Map<string, Set<string>>();

  const db: PluginDbScope = {
    schemaName: 'plugin_org_admin',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const s = sql.trim().toUpperCase();
      if (s.startsWith('SELECT') && sql.includes('group_templates')) {
        const rows = store.groupTemplates.filter((g) => g.club_id === params[0]);
        return { rows: rows as unknown as T[], rowCount: rows.length };
      }
      if (s.startsWith('INSERT INTO GROUP_TEMPLATES')) {
        store.groupTemplates.push({
          id: String(params[0]),
          club_id: String(params[1]),
          name: String(params[2]),
          groups_json: String(params[3]),
          created_at: String(params[4]),
        });
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith('DELETE FROM GROUP_TEMPLATES')) {
        const before = store.groupTemplates.length;
        store.groupTemplates = store.groupTemplates.filter(
          (g) => !(g.id === params[0] && g.club_id === params[1])
        );
        return { rows: [], rowCount: before - store.groupTemplates.length };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const orgScope: NonNullable<PluginCoreAdminScope['org']> = {
    async listClubs() {
      return [...store.clubs];
    },
    async createClub(input) {
      const c: ClubKontext = {
        id: `club_${store.clubs.length + 1}`,
        slug: input.slug,
        name: input.name,
        speicher: {
          nodeId: 'default',
          quotaBytes: null,
          usedBytes: 0,
          softLimitPercent: 90,
          auslastungProzent: null,
          softLimitErreicht: false,
          hardLimitErreicht: false,
        },
        metadata: input.metadata ?? {},
        erstelltAm: new Date().toISOString(),
      };
      store.clubs.push(c);
      return c;
    },
    async updateClub(clubId, patch) {
      const c = store.clubs.find((x) => x.id === clubId);
      if (!c) return null;
      if (patch.name) c.name = patch.name;
      if (patch.metadata) c.metadata = patch.metadata;
      return c;
    },
    async listTeams(clubId, opt) {
      return store.teams.filter(
        (t) => t.clubId === clubId && (opt?.includeArchived !== false || t.status === 'ACTIVE')
      );
    },
    async createTeam(input) {
      const t: TeamKontext = {
        id: `team_${store.teams.length + 1}`,
        clubId: input.clubId,
        slug: input.slug,
        name: input.name,
        status: 'ACTIVE',
        akzentFarbe: input.akzentFarbe ?? '#f59e0b',
        metadata: input.metadata ?? {},
        erstelltAm: new Date().toISOString(),
      };
      store.teams.push(t);
      return t;
    },
    async updateTeam(teamId, patch) {
      const t = store.teams.find((x) => x.id === teamId);
      if (!t) return null;
      if (patch.name) t.name = patch.name;
      if (patch.akzentFarbe) t.akzentFarbe = patch.akzentFarbe;
      if (patch.metadata) t.metadata = patch.metadata;
      return t;
    },
    async setTeamStatus(teamId, status) {
      const t = store.teams.find((x) => x.id === teamId);
      if (!t) return null;
      t.status = status;
      return t;
    },
    async listClubMembers(clubId) {
      return store.clubMemberships
        .filter((m) => m.clubId === clubId)
        .map((m) => ({
          ...m,
          user: store.users.find((u) => u.uuid === m.userUuid)!,
        }));
    },
    async upsertClubMembership(input) {
      const existing = store.clubMemberships.find(
        (m) => m.clubId === input.clubId && m.userUuid === input.userUuid
      );
      if (existing) {
        existing.rolle = input.rolle;
        if (input.status) existing.status = input.status;
        return existing;
      }
      const created: ClubMitgliedschaft = {
        id: `cm_${store.clubMemberships.length + 1}`,
        userUuid: input.userUuid,
        clubId: input.clubId,
        rolle: input.rolle,
        status: input.status ?? 'ACTIVE',
        beigetretenAm: new Date().toISOString(),
      };
      store.clubMemberships.push(created);
      return created;
    },
    ...(opts.mitDirekterEntfernung !== false
      ? {
          async removeClubMembership(clubId: string, userUuid: string) {
            const before = store.clubMemberships.length;
            store.clubMemberships = store.clubMemberships.filter(
              (m) => !(m.clubId === clubId && m.userUuid === userUuid)
            );
            const clubTeamIds = new Set(
              store.teams.filter((t) => t.clubId === clubId).map((t) => t.id)
            );
            store.teamMemberships = store.teamMemberships.filter(
              (tm) => !(tm.userUuid === userUuid && clubTeamIds.has(tm.teamId))
            );
            return store.clubMemberships.length < before;
          },
          async removeTeamMembership(teamId: string, userUuid: string) {
            const before = store.teamMemberships.length;
            store.teamMemberships = store.teamMemberships.filter(
              (m) => !(m.teamId === teamId && m.userUuid === userUuid)
            );
            return store.teamMemberships.length < before;
          },
        }
      : {}),
    async listTeamMembers(teamId) {
      return store.teamMemberships
        .filter((m) => m.teamId === teamId)
        .map((m) => ({
          ...m,
          user: store.users.find((u) => u.uuid === m.userUuid)!,
        }));
    },
    async upsertTeamMembership(input) {
      const existing = store.teamMemberships.find(
        (m) => m.teamId === input.teamId && m.userUuid === input.userUuid
      );
      if (existing) {
        existing.rolle = input.rolle;
        existing.groups = input.groups ?? [];
        if (input.status) existing.status = input.status;
        return existing;
      }
      const created: TeamMitgliedschaft = {
        id: `tm_${store.teamMemberships.length + 1}`,
        userUuid: input.userUuid,
        teamId: input.teamId,
        rolle: input.rolle,
        groups: input.groups ?? [],
        status: input.status ?? 'ACTIVE',
        beigetretenAm: new Date().toISOString(),
      };
      store.teamMemberships.push(created);
      return created;
    },
    async createInvitation(input) {
      const id = `inv_${store.invitations.length + 1}`;
      const token = `tok_${id}`;
      const einladung: EinladungEintrag = {
        id,
        clubId: input.clubId,
        teamId: input.teamId ?? null,
        clubRolle: input.clubRolle ?? 'CLUB_MEMBER',
        teamRolle: input.teamRolle ?? 'MEMBER',
        groups: input.groups ?? [],
        zielEmail: input.zielEmail,
        bestaetigungErforderlich: Boolean(input.bestaetigungErforderlich),
        gueltigBis: input.gueltigBis,
        aktiv: true,
        erstelltAm: new Date().toISOString(),
      };
      store.invitations.push(einladung);
      return { einladung, token, pfad: `/invite/${token}` };
    },
    async listInvitations(clubId) {
      return store.invitations.filter((i) => i.clubId === clubId);
    },
    async revokeInvitation(invitationId) {
      const inv = store.invitations.find((i) => i.id === invitationId);
      if (!inv) return false;
      inv.aktiv = false;
      return true;
    },
    async listAvailableModules() {
      return [];
    },
    async listScopeModules(scopeTyp, scopeId) {
      return Array.from(scopeMap.get(`${scopeTyp}:${scopeId}`) ?? []);
    },
    async setScopeModuleEnabled(scopeTyp, scopeId, pluginId, enabled) {
      const key = `${scopeTyp}:${scopeId}`;
      const set = scopeMap.get(key) ?? new Set<string>();
      if (enabled) set.add(pluginId);
      else set.delete(pluginId);
      scopeMap.set(key, set);
    },
  };

  if (opts.mitScopeModulen === false) {
    // Simuliert ältere Core-Version ohne Scope-Modul-Methoden auf org
    delete (orgScope as Partial<typeof orgScope>).listAvailableModules;
    delete (orgScope as Partial<typeof orgScope>).listScopeModules;
    delete (orgScope as Partial<typeof orgScope>).setScopeModuleEnabled;
  }

  const coreAdmin: PluginCoreAdminScope = {
    org: orgScope,
    ...(user.istSysadmin
      ? {
          users: {
            async listUsers() {
              return [...store.users];
            },
            async findUser(uuid) {
              return store.users.find((u) => u.uuid === uuid) ?? null;
            },
            async createUser(input) {
              const created: BenutzerKonto = {
                uuid: `u_${store.users.length + 1}`,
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
              store.users.push(created);
              return created;
            },
            async updateUser(uuid, patch) {
              const u = store.users.find((x) => x.uuid === uuid);
              if (!u) return null;
              const aktiveSysadmins = store.users.filter(
                (x) => x.istSysadmin && (x.accountStatus ?? 'ACTIVE') === 'ACTIVE'
              );
              const istAktivSys = u.istSysadmin && (u.accountStatus ?? 'ACTIVE') === 'ACTIVE';
              const bleibtAktivSys =
                (patch.istSysadmin ?? u.istSysadmin) &&
                (patch.accountStatus ?? u.accountStatus ?? 'ACTIVE') === 'ACTIVE';
              if (istAktivSys && !bleibtAktivSys && aktiveSysadmins.length <= 1) {
                throw erstelleStatusFehler(
                  409,
                  'Core-Guard: Letzter aktiver Sysadmin geschützt.'
                );
              }
              Object.assign(u, patch);
              return u;
            },
            async createPasswordResetToken(uuid, expiresInHours = 24) {
              const u = store.users.find((x) => x.uuid === uuid);
              if (!u) throw erstelleStatusFehler(404, 'Benutzer nicht gefunden.');
              return {
                token: `rst_${uuid}_${expiresInHours}h`,
                gueltigBis: new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString(),
              };
            },
            async deleteUser(uuid) {
              if (uuid === user.uuid) {
                throw erstelleStatusFehler(409, 'Core-Guard: Selbstlöschung blockiert.');
              }
              const target = store.users.find((x) => x.uuid === uuid);
              if (!target) return false;
              const aktiveSysadmins = store.users.filter(
                (x) => x.istSysadmin && (x.accountStatus ?? 'ACTIVE') === 'ACTIVE'
              );
              if (
                target.istSysadmin &&
                (target.accountStatus ?? 'ACTIVE') === 'ACTIVE' &&
                aktiveSysadmins.length <= 1
              ) {
                throw erstelleStatusFehler(409, 'Core-Guard: Letzter aktiver Sysadmin geschützt.');
              }
              store.users = store.users.filter((x) => x.uuid !== uuid);
              store.clubMemberships = store.clubMemberships.filter((m) => m.userUuid !== uuid);
              store.teamMemberships = store.teamMemberships.filter((m) => m.userUuid !== uuid);
              return true;
            },
            async getRegistrationMode() {
              return store.registrationMode;
            },
            async setRegistrationMode(mode) {
              store.registrationMode = mode;
              return store.registrationMode;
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
      async listChannels() {
        return [
          {
            id: 'smtp',
            label: 'SMTP E-Mail',
            providerPluginId: 'channel-smtp',
            aktiv: opts.smtpAktiv !== false,
          },
        ];
      },
      async send(payload): Promise<NotificationDispatchErgebnis> {
        store.sentNotifications.push(payload);
        return {
          notificationIds: ['notif_1'],
          recipientCount: 1,
          channelResults: [
            {
              channelId: 'smtp',
              providerPluginId: 'channel-smtp',
              status: 'sent',
              delivered: 1,
            },
          ],
        };
      },
    },
    user,
    locale: 'de',
    club,
    team: null,
    isReadOnly: false,
    clubRolle: opts.clubRolle ?? null,
    effektiveTeamRolle: opts.effektiveTeamRolle ?? null,
    userGroups: [],
    hasPermission: (p) => perms.has(p),
    hasApprovedCapability: (c) => perms.has(c) && approved.has(c),
  };
}

function req(
  method: string,
  pfad: string,
  scope: 'club' | 'system',
  body?: unknown,
  query: Record<string, unknown> = {}
): PluginBackendAnfrage {
  return {
    method,
    path: pfad,
    scope,
    params:
      scope === 'club' ? { pluginId: 'org-admin', clubId: 'club_1' } : { pluginId: 'org-admin' },
    query,
    body,
  };
}

describe('SidelineOS-org-admin Manifest & Migrationen', () => {
  it('erfüllt den SDK-v2.0-Manifest-Vertrag inkl. v1.1.0 Panels ohne core:plugins-manage', async () => {
    assert.equal(manifest.id, 'org-admin');
    assert.equal(manifest.sdkVersion, '2.0');
    assert.equal(manifest.minCoreVersion, '0.2.0');
    assert.equal(manifest.navigation.surface, 'system');
    assert.deepEqual(manifest.navigation.scopes, ['club', 'global']);
    assert.equal(manifest.navigation.settingsPanels?.length, 7);
    assert.ok(manifest.permissions.includes('core:org-manage'));
    assert.ok(manifest.permissions.includes('core:users-manage'));
    assert.equal(manifest.permissions.includes('core:plugins-manage'), false);

    const panelIds = manifest.navigation.settingsPanels?.map((p) => p.id);
    assert.ok(panelIds?.includes('system-users'));
    assert.ok(panelIds?.includes('club-team-members'));

    const rawJson = JSON.parse(
      await fs.readFile(path.resolve(import.meta.dirname, '../plugin.json'), 'utf8')
    );
    assert.equal(rawJson.id, manifest.id);
    assert.ok(migrations.some((m) => m.name === '001_group_templates'));
  });
});

describe('Teams & Archivierung (#23, #25)', () => {
  it('erlaubt CLUB_ADMIN Team-CRUD sowie Archivieren und Reaktivieren', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    const createRes = await handleOrgAdminRequest(
      req('POST', '/teams', 'club', {
        name: 'Flag Damen',
        akzentFarbe: '#16a34a',
        saison: '2026',
      }),
      ctx
    );
    assert.equal(createRes.status, 201);
    const createdTeam = (createRes.body as { team: TeamKontext }).team;
    assert.equal(createdTeam.slug, 'flag-damen');

    const archRes = await handleOrgAdminRequest(
      req('POST', `/teams/${createdTeam.id}/archive`, 'club'),
      ctx
    );
    assert.equal(archRes.status, 200);
    assert.equal((archRes.body as { team: TeamKontext }).team.status, 'ARCHIVED');

    const restoreRes = await handleOrgAdminRequest(
      req('POST', `/teams/${createdTeam.id}/restore`, 'club'),
      ctx
    );
    assert.equal(restoreRes.status, 200);
    assert.equal((restoreRes.body as { team: TeamKontext }).team.status, 'ACTIVE');
  });

  it('beschränkt TEAM_ADMIN strikt auf eigene Teams und verbietet Archivieren/Anlegen', async () => {
    const store = erstelleTestStore();
    const teamAdminCtx = baueTestKontext(store, {
      userUuid: 'u_team_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_MEMBER',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    const okPatch = await handleOrgAdminRequest(
      req('PATCH', '/teams/team_herren', 'club', { name: 'Herren Tackle I' }),
      teamAdminCtx
    );
    assert.equal(okPatch.status, 200);

    const forbiddenPatch = await handleOrgAdminRequest(
      req('PATCH', '/teams/team_u19', 'club', { name: 'Gehackt' }),
      teamAdminCtx
    );
    assert.equal(forbiddenPatch.status, 403);

    const forbiddenCreate = await handleOrgAdminRequest(
      req('POST', '/teams', 'club', { name: 'U15' }),
      teamAdminCtx
    );
    assert.equal(forbiddenCreate.status, 403);

    const forbiddenArchive = await handleOrgAdminRequest(
      req('POST', '/teams/team_herren/archive', 'club'),
      teamAdminCtx
    );
    assert.equal(forbiddenArchive.status, 403);
  });
});

describe('Mitglieder, Lockout-Schutz, Mitgliedschaftsentfernung & Team-Kader (#26, Issue #2)', () => {
  it('verhindert Herabstufung und Entfernung des letzten aktiven CLUB_ADMIN (409 Conflict)', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    const blockedDemote = await handleOrgAdminRequest(
      req('PUT', '/members/u_club_admin', 'club', { rolle: 'CLUB_MEMBER' }),
      ctx
    );
    assert.equal(blockedDemote.status, 409);
    assert.equal((blockedDemote.body as { code?: string }).code, 'LAST_CLUB_ADMIN_LOCKOUT');

    const blockedRemove = await handleOrgAdminRequest(
      req('DELETE', '/members/u_club_admin', 'club'),
      ctx
    );
    assert.equal(blockedRemove.status, 409);
    assert.equal((blockedRemove.body as { code?: string }).code, 'LAST_CLUB_ADMIN_LOCKOUT');

    // Zweiten CLUB_ADMIN ernennen -> danach darf erster herabgestuft werden
    const promote = await handleOrgAdminRequest(
      req('PUT', '/members/u_team_admin', 'club', { rolle: 'CLUB_ADMIN' }),
      ctx
    );
    assert.equal(promote.status, 200);

    const allowed = await handleOrgAdminRequest(
      req('PUT', '/members/u_club_admin', 'club', { rolle: 'MEMBER' }),
      ctx
    );
    assert.equal(allowed.status, 200);
    assert.equal(
      (allowed.body as { mitgliedschaft: ClubMitgliedschaft }).mitgliedschaft.rolle,
      'CLUB_MEMBER'
    );
  });

  it('entfernt Vereinsmitgliedschaft inkl. Vereinsteams ohne das autarke Benutzerkonto zu löschen (direkt & Fallback)', async () => {
    // 1. Mit direkter Core-Methode removeClubMembership
    const storeDirekt = erstelleTestStore();
    const ctxDirekt = baueTestKontext(storeDirekt, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
      mitDirekterEntfernung: true,
    });

    const delRes = await handleOrgAdminRequest(req('DELETE', '/members/u_player', 'club'), ctxDirekt);
    assert.equal(delRes.status, 200);
    assert.equal((delRes.body as { mode: string }).mode, 'removed');
    // Autarkes Benutzerkonto bleibt bestehen!
    assert.ok(storeDirekt.users.some((u) => u.uuid === 'u_player'));
    // Club- und Teammitgliedschaften wurden entfernt
    assert.equal(
      storeDirekt.clubMemberships.some((m) => m.userUuid === 'u_player'),
      false
    );
    assert.equal(
      storeDirekt.teamMemberships.some((m) => m.userUuid === 'u_player'),
      false
    );

    // 2. Fallback ohne removeClubMembership (Core 91eb8be) -> SUSPENDED & ausgeblendet in GET /members
    const storeFallback = erstelleTestStore();
    const ctxFallback = baueTestKontext(storeFallback, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
      mitDirekterEntfernung: false,
    });

    const delFallback = await handleOrgAdminRequest(
      req('DELETE', '/members/u_player', 'club'),
      ctxFallback
    );
    assert.equal(delFallback.status, 200);
    assert.equal((delFallback.body as { mode: string }).mode, 'suspended');
    assert.ok(storeFallback.users.some((u) => u.uuid === 'u_player'));

    const listAfter = await handleOrgAdminRequest(req('GET', '/members', 'club'), ctxFallback);
    assert.equal(listAfter.status, 200);
    const memberUuids = (
      listAfter.body as { members: Array<{ user: { uuid: string } }> }
    ).members.map((m) => m.user.uuid);
    assert.equal(memberUuids.includes('u_player'), false);
  });

  it('erlaubt TEAM_ADMIN Einsicht & Entfernung ausschließlich in eigenen Teams und schützt fremde Teams (403)', async () => {
    const store = erstelleTestStore();
    const teamAdminCtx = baueTestKontext(store, {
      userUuid: 'u_team_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_MEMBER',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    // GET /team-members liefert nur team_herren (nicht team_u19)
    const rosterRes = await handleOrgAdminRequest(req('GET', '/team-members', 'club'), teamAdminCtx);
    assert.equal(rosterRes.status, 200);
    const rosterBody = rosterRes.body as {
      teams: TeamKontext[];
      membersByTeam: Record<string, Array<{ userUuid: string }>>;
    };
    assert.deepEqual(
      rosterBody.teams.map((t) => t.id),
      ['team_herren']
    );
    assert.ok(rosterBody.membersByTeam.team_herren.some((m) => m.userUuid === 'u_player'));

    // Darf Mitglied aus fremdem Team (team_u19) NICHT entfernen
    const forbiddenRemove = await handleOrgAdminRequest(
      req('DELETE', '/teams/team_u19/members/u_player', 'club'),
      teamAdminCtx
    );
    assert.equal(forbiddenRemove.status, 403);

    // Darf Mitglied aus eigenem Team (team_herren) entfernen — Vereinsmitgliedschaft & anderes Team bleiben unberührt
    const okRemove = await handleOrgAdminRequest(
      req('DELETE', '/teams/team_herren/members/u_player', 'club'),
      teamAdminCtx
    );
    assert.equal(okRemove.status, 200);
    assert.equal(
      store.teamMemberships.some((m) => m.teamId === 'team_herren' && m.userUuid === 'u_player'),
      false
    );
    assert.equal(
      store.teamMemberships.some((m) => m.teamId === 'team_u19' && m.userUuid === 'u_player'),
      true
    );
    assert.equal(
      store.clubMemberships.some((m) => m.clubId === 'club_1' && m.userUuid === 'u_player'),
      true
    );
    assert.ok(store.users.some((u) => u.uuid === 'u_player'));
  });

  it('weist Vereinsmitglied direkt einem Team inkl. sportartagnostischer groups[] zu', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    const assignRes = await handleOrgAdminRequest(
      req('PUT', '/teams/team_herren/members/u_player', 'club', {
        rolle: 'MEMBER',
        groups: [' Offense ', 'Special Teams', 'offense'],
      }),
      ctx
    );
    assert.equal(assignRes.status, 200);
    const tm = (assignRes.body as { teamMitgliedschaft: TeamMitgliedschaft }).teamMitgliedschaft;
    assert.deepEqual(tm.groups, ['Offense', 'Special Teams']);
  });
});

describe('Einladungslinks & TEAM_ADMIN-Isolation (#26)', () => {
  it('erlaubt TEAM_ADMIN Einladungen ausschließlich für eigene Teams & unterstützt SMTP-Event', async () => {
    const store = erstelleTestStore();
    const teamAdminCtx = baueTestKontext(store, {
      userUuid: 'u_team_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_MEMBER',
      effektiveTeamRolle: 'TEAM_ADMIN',
      smtpAktiv: true,
    });

    const clubWideBlocked = await handleOrgAdminRequest(
      req('POST', '/invitations', 'club', { clubRolle: 'CLUB_MEMBER' }),
      teamAdminCtx
    );
    assert.equal(clubWideBlocked.status, 403);

    const foreignTeamBlocked = await handleOrgAdminRequest(
      req('POST', '/invitations', 'club', { teamId: 'team_u19', teamRolle: 'MEMBER' }),
      teamAdminCtx
    );
    assert.equal(foreignTeamBlocked.status, 403);

    const okInvite = await handleOrgAdminRequest(
      req('POST', '/invitations', 'club', {
        teamId: 'team_herren',
        teamRolle: 'STAFF',
        groups: ['Defense', 'Coaches'],
        zielEmail: 'coach@monarchs.de',
        sendNotification: true,
      }),
      teamAdminCtx
    );
    assert.equal(okInvite.status, 201);
    assert.equal(store.sentNotifications.length, 1);
    assert.equal(store.sentNotifications[0].eventType, 'org-admin.invitation.created');

    const invId = (okInvite.body as { einladung: EinladungEintrag }).einladung.id;
    const revokeRes = await handleOrgAdminRequest(
      req('DELETE', `/invitations/${invId}`, 'club'),
      teamAdminCtx
    );
    assert.equal(revokeRes.status, 200);
  });
});

describe('Sysadmin Mandanten-Onboarding (#23)', () => {
  it('zeigt Sysadmins ausschließlich Vereins-Metadaten (keine Vereinsinhalte) und legt Verein inkl. Erst-Admin an', async () => {
    const store = erstelleTestStore();
    const sysCtx = baueTestKontext(store, {
      userUuid: 'u_sysadmin',
      clubId: null,
    });

    const listRes = await handleOrgAdminRequest(req('GET', '/clubs', 'system'), sysCtx);
    assert.equal(listRes.status, 200);
    const clubs = (listRes.body as { clubs: Array<Record<string, unknown>> }).clubs;
    assert.equal(clubs.length, 1);
    assert.equal(clubs[0].name, 'Rhein-Main Monarchs');
    assert.equal(clubs[0].teamCount, 2);
    assert.equal('metadata' in clubs[0], false);
    assert.equal('members' in clubs[0], false);

    const createRes = await handleOrgAdminRequest(
      req('POST', '/clubs', 'system', {
        name: 'Frankfurt Eagles',
        initialAdmin: {
          mode: 'new',
          benutzername: 'laura.eagles',
          vollerName: 'Laura Bergmann',
          email: 'laura@eagles.de',
          passwort: 'SicheresPassword123!',
        },
      }),
      sysCtx
    );
    assert.equal(createRes.status, 201);
    const createdBody = createRes.body as {
      club: { id: string; slug: string };
      initialAdmin: { uuid: string; neuAngelegt: boolean };
    };
    assert.equal(createdBody.club.slug, 'frankfurt-eagles');
    assert.equal(createdBody.initialAdmin.neuAngelegt, true);

    const mitgliedschaft = store.clubMemberships.find(
      (m) => m.clubId === createdBody.club.id && m.userUuid === createdBody.initialAdmin.uuid
    );
    assert.equal(mitgliedschaft?.rolle, 'CLUB_ADMIN');
  });

  it('blockiert Nicht-Sysadmins im System-Scope (403)', async () => {
    const store = erstelleTestStore();
    const clubAdminCtx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
    });
    const resClubs = await handleOrgAdminRequest(req('GET', '/clubs', 'system'), clubAdminCtx);
    assert.equal(resClubs.status, 403);
    const resUsers = await handleOrgAdminRequest(req('GET', '/users', 'system'), clubAdminCtx);
    assert.equal(resUsers.status, 403);
    const resReg = await handleOrgAdminRequest(
      req('PUT', '/registration-mode', 'system', { mode: 'open' }),
      clubAdminCtx
    );
    assert.equal(resReg.status, 403);
  });
});

describe('Sysadmin Registrierungsmodus & Globale Benutzerverwaltung (#31)', () => {
  it('liest und schaltet den globalen Registrierungsmodus über ctx.coreAdmin.users', async () => {
    const store = erstelleTestStore();
    const sysCtx = baueTestKontext(store, { userUuid: 'u_sysadmin', clubId: null });

    const initial = await handleOrgAdminRequest(req('GET', '/registration-mode', 'system'), sysCtx);
    assert.equal(initial.status, 200);
    assert.equal((initial.body as { mode: string }).mode, 'invite_only');

    const invalid = await handleOrgAdminRequest(
      req('PUT', '/registration-mode', 'system', { mode: 'public_free' }),
      sysCtx
    );
    assert.equal(invalid.status, 400);

    const openRes = await handleOrgAdminRequest(
      req('PUT', '/registration-mode', 'system', { mode: 'open' }),
      sysCtx
    );
    assert.equal(openRes.status, 200);
    assert.equal((openRes.body as { mode: string }).mode, 'open');
    assert.equal(store.registrationMode, 'open');

    const closedRes = await handleOrgAdminRequest(
      req('PUT', '/registration-mode', 'system', { mode: 'closed' }),
      sysCtx
    );
    assert.equal(closedRes.status, 200);
    assert.equal(store.registrationMode, 'closed');
  });

  it('sperrt/reaktiviert Konten, vergibt Sysadmin-Status, erzeugt Einmal-Reset-Tokens und löscht DSGVO-konform', async () => {
    const store = erstelleTestStore();
    const sysCtx = baueTestKontext(store, { userUuid: 'u_sysadmin', clubId: null });

    // Benutzerliste enthält accountStatus, profileVisibility & Schutzflags
    const listRes = await handleOrgAdminRequest(req('GET', '/users', 'system'), sysCtx);
    assert.equal(listRes.status, 200);
    const listBody = listRes.body as {
      aktiverSysadminAnzahl: number;
      registrationMode: string;
      users: Array<{
        uuid: string;
        accountStatus: string;
        istEigenesKonto: boolean;
        istLetzterAktiverSysadmin: boolean;
      }>;
    };
    assert.equal(listBody.aktiverSysadminAnzahl, 1);
    assert.equal(listBody.registrationMode, 'invite_only');
    const selfRow = listBody.users.find((u) => u.uuid === 'u_sysadmin')!;
    assert.equal(selfRow.istEigenesKonto, true);
    assert.equal(selfRow.istLetzterAktiverSysadmin, true);

    // Konto sperren & reaktivieren
    const suspendRes = await handleOrgAdminRequest(
      req('PATCH', '/users/u_player', 'system', { accountStatus: 'SUSPENDED' }),
      sysCtx
    );
    assert.equal(suspendRes.status, 200);
    assert.equal(
      store.users.find((u) => u.uuid === 'u_player')?.accountStatus,
      'SUSPENDED'
    );

    const reactivateRes = await handleOrgAdminRequest(
      req('PATCH', '/users/u_player', 'system', { accountStatus: 'ACTIVE' }),
      sysCtx
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal(
      store.users.find((u) => u.uuid === 'u_player')?.accountStatus,
      'ACTIVE'
    );

    // Einmal-Passwort-Reset-Token erzeugen (Standard 24h & benutzerdefiniert 48h, ungültig -> 400)
    const badReset = await handleOrgAdminRequest(
      req('POST', '/users/u_player/password-reset', 'system', { expiresInHours: 500 }),
      sysCtx
    );
    assert.equal(badReset.status, 400);

    const okReset = await handleOrgAdminRequest(
      req('POST', '/users/u_player/password-reset', 'system', { expiresInHours: 48 }),
      sysCtx
    );
    assert.equal(okReset.status, 201);
    const resetBody = okReset.body as {
      userUuid: string;
      token: string;
      gueltigBis: string;
      resetEndpoint: string;
    };
    assert.equal(resetBody.userUuid, 'u_player');
    assert.equal(resetBody.token, 'rst_u_player_48h');
    assert.equal(resetBody.resetEndpoint, '/api/v2/auth/reset-password');

    // DSGVO-Löschung entfernt Benutzer + Mitgliedschaften
    const deleteRes = await handleOrgAdminRequest(
      req('DELETE', '/users/u_player', 'system'),
      sysCtx
    );
    assert.equal(deleteRes.status, 200);
    assert.equal(store.users.some((u) => u.uuid === 'u_player'), false);
    assert.equal(store.clubMemberships.some((m) => m.userUuid === 'u_player'), false);
    assert.equal(store.teamMemberships.some((m) => m.userUuid === 'u_player'), false);
  });

  it('blockiert Selbstlöschung sowie Sperren/Herabstufen des letzten Sysadmins mit 409 und propagiert Core-409-Fehler', async () => {
    const store = erstelleTestStore();
    const sysCtx = baueTestKontext(store, { userUuid: 'u_sysadmin', clubId: null });

    // Selbstsperre blockiert
    const selfSuspend = await handleOrgAdminRequest(
      req('PATCH', '/users/u_sysadmin', 'system', { accountStatus: 'SUSPENDED' }),
      sysCtx
    );
    assert.equal(selfSuspend.status, 409);

    // Herabstufen des letzten aktiven Sysadmins blockiert
    const lastDemote = await handleOrgAdminRequest(
      req('PATCH', '/users/u_sysadmin', 'system', { istSysadmin: false }),
      sysCtx
    );
    assert.equal(lastDemote.status, 409);

    // Selbstlöschung blockiert
    const selfDelete = await handleOrgAdminRequest(
      req('DELETE', '/users/u_sysadmin', 'system'),
      sysCtx
    );
    assert.equal(selfDelete.status, 409);

    // Zweiten Sysadmin befördern -> danach darf erster herabgestuft werden
    const promoteRes = await handleOrgAdminRequest(
      req('PATCH', '/users/u_club_admin', 'system', { istSysadmin: true }),
      sysCtx
    );
    assert.equal(promoteRes.status, 200);

    const demoteAllowed = await handleOrgAdminRequest(
      req('PATCH', '/users/u_sysadmin', 'system', { istSysadmin: false }),
      sysCtx
    );
    assert.equal(demoteAllowed.status, 200);

    // Core-seitiger 409-StatusError wird unverfälscht als HTTP 409 durchgereicht
    const secondSysCtx = baueTestKontext(store, { userUuid: 'u_club_admin', clubId: null });
    secondSysCtx.coreAdmin!.users!.updateUser = async () => {
      throw erstelleStatusFehler(409, 'Core-Konflikt: Aktion vom Core abgelehnt.');
    };
    const coreConflict = await handleOrgAdminRequest(
      req('PATCH', '/users/u_team_admin', 'system', { accountStatus: 'SUSPENDED' }),
      secondSysCtx
    );
    assert.equal(coreConflict.status, 409);
    assert.match((coreConflict.body as { fehler: string }).fehler, /Core-Konflikt/);
  });
});

describe('Vereins- & Teammodule (Issue #1 & Core 91eb8be)', () => {
  it('meldet coreSteuerungAktiv=false und 501, wenn Core noch keinen Scope-Modul-Adapter für CLUB_ADMIN liefert', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
      mitScopeModulen: false,
    });

    const listRes = await handleOrgAdminRequest(req('GET', '/modules', 'club'), ctx);
    assert.equal(listRes.status, 200);
    const body = listRes.body as {
      coreSteuerungAktiv: boolean;
      hinweisCode: string | null;
      modules: unknown[];
    };
    assert.equal(body.coreSteuerungAktiv, false);
    assert.equal(body.hinweisCode, 'CORE_SCOPE_MODULES_UNAVAILABLE');
    assert.equal(body.modules.length, 0);

    const putRes = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'team',
        scopeId: 'team_herren',
        enabled: true,
      }),
      ctx
    );
    assert.equal(putRes.status, 501);
  });

  it('listet VerfuegbaresFachModulInfo (ohne enabledGlobally) und schaltet Fachmodule pro Team, Verein und für alle Teams', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    // Core 91eb8be liefert VerfuegbaresFachModulInfo ohne enabledGlobally-Feld
    ctx.coreAdmin!.org!.listAvailableModules = async () => [
      {
        pluginId: 'attendance',
        version: '2.0.0',
        manifest: {
          id: 'attendance',
          name: 'Anwesenheit & Kalender',
          kurzbeschreibung: 'Teamkalender und Check-In',
          version: '2.0.0',
          sdkVersion: '2.0',
          minCoreVersion: '0.2.0',
          icon: 'clipboard-check',
          permissions: [],
          navigation: { surface: 'app', scopes: ['team'] },
        },
      },
      {
        pluginId: 'video-analysis',
        version: '2.0.0',
        manifest: {
          id: 'video-analysis',
          name: 'Videoanalyse',
          kurzbeschreibung: 'Film Room',
          version: '2.0.0',
          sdkVersion: '2.0',
          minCoreVersion: '0.2.0',
          icon: 'film',
          permissions: [],
          navigation: { surface: 'app', scopes: ['team', 'club'] },
        },
      },
      {
        pluginId: 'org-admin',
        version: '1.1.0',
        manifest,
      },
    ];

    const enableOne = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'team',
        scopeId: 'team_herren',
        enabled: true,
      }),
      ctx
    );
    assert.equal(enableOne.status, 200);

    const foreignTeam = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'team',
        scopeId: 'team_fremd',
        enabled: true,
      }),
      ctx
    );
    assert.equal(foreignTeam.status, 404);

    const enableAll = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'all-teams',
        enabled: true,
      }),
      ctx
    );
    assert.equal(enableAll.status, 200);

    const listRes = await handleOrgAdminRequest(req('GET', '/modules', 'club'), ctx);
    assert.equal(listRes.status, 200);
    const listBody = listRes.body as {
      coreSteuerungAktiv: boolean;
      modules: Array<{ pluginId: string; teamAktivMap: Record<string, boolean> }>;
    };
    assert.equal(listBody.coreSteuerungAktiv, true);
    assert.deepEqual(
      listBody.modules.map((m) => m.pluginId),
      ['attendance', 'video-analysis']
    );
    assert.equal(listBody.modules[0].teamAktivMap.team_herren, true);
    assert.equal(listBody.modules[0].teamAktivMap.team_u19, true);
  });
});
