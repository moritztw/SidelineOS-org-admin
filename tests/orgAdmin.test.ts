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
  groupTemplates: Array<{
    id: string;
    club_id: string;
    name: string;
    groups_json: string;
    created_at: string;
  }>;
  sentNotifications: NotificationPayload[];
}

function erstelleTestStore(): InMemoryStore {
  return {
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
  }
): PluginBackendKontext {
  const user = store.users.find((u) => u.uuid === opts.userUuid)!;
  const club = opts.clubId ? store.clubs.find((c) => c.id === opts.clubId) ?? null : null;
  const approved = new Set<PrivilegiertePluginPermission>([
    'core:org-manage',
    'core:users-manage',
  ]);
  const perms = new Set<PluginPermission>(manifest.permissions);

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

  const coreAdmin: PluginCoreAdminScope = {
    org: {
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
    },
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
              Object.assign(u, patch);
              return u;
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
    params: scope === 'club' ? { pluginId: 'org-admin', clubId: 'club_1' } : { pluginId: 'org-admin' },
    query,
    body,
  };
}

describe('SidelineOS-org-admin Manifest & Migrationen', () => {
  it('erfüllt den SDK-v2.0-Manifest-Vertrag exakt nach Blueprint', async () => {
    assert.equal(manifest.id, 'org-admin');
    assert.equal(manifest.sdkVersion, '2.0');
    assert.equal(manifest.minCoreVersion, '0.2.0');
    assert.equal(manifest.navigation.surface, 'system');
    assert.deepEqual(manifest.navigation.scopes, ['club', 'global']);
    assert.equal(manifest.navigation.settingsPanels?.length, 5);
    assert.ok(manifest.permissions.includes('core:org-manage'));
    assert.ok(manifest.permissions.includes('core:users-manage'));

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

    // Darf eigenes Team (team_herren) aktualisieren
    const okPatch = await handleOrgAdminRequest(
      req('PATCH', '/teams/team_herren', 'club', { name: 'Herren Tackle I' }),
      teamAdminCtx
    );
    assert.equal(okPatch.status, 200);

    // Darf fremdes Team (team_u19) NICHT bearbeiten
    const forbiddenPatch = await handleOrgAdminRequest(
      req('PATCH', '/teams/team_u19', 'club', { name: 'Gehackt' }),
      teamAdminCtx
    );
    assert.equal(forbiddenPatch.status, 403);

    // Darf keine Teams anlegen oder archivieren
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

describe('Mitglieder, Lockout-Schutz & Gruppen (#26)', () => {
  it('verhindert Herabstufung des letzten aktiven CLUB_ADMIN (409 Conflict)', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    const blocked = await handleOrgAdminRequest(
      req('PUT', '/members/u_club_admin', 'club', { rolle: 'CLUB_MEMBER' }),
      ctx
    );
    assert.equal(blocked.status, 409);
    assert.equal((blocked.body as { code?: string }).code, 'LAST_CLUB_ADMIN_LOCKOUT');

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

    // Club-weite Einladung für TEAM_ADMIN gesperrt
    const clubWideBlocked = await handleOrgAdminRequest(
      req('POST', '/invitations', 'club', { clubRolle: 'CLUB_MEMBER' }),
      teamAdminCtx
    );
    assert.equal(clubWideBlocked.status, 403);

    // Fremdes Team (team_u19) für TEAM_ADMIN gesperrt
    const foreignTeamBlocked = await handleOrgAdminRequest(
      req('POST', '/invitations', 'club', { teamId: 'team_u19', teamRolle: 'MEMBER' }),
      teamAdminCtx
    );
    assert.equal(foreignTeamBlocked.status, 403);

    // Eigenes Team (team_herren) inkl. Gruppen & SMTP-Benachrichtigung erlaubt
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
    // Keine Vereinsinhalte / internen Metadaten exponieren
    assert.equal('metadata' in clubs[0], false);
    assert.equal('members' in clubs[0], false);

    // Neuen Verein inkl. neuem ersten CLUB_ADMIN anlegen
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
    const res = await handleOrgAdminRequest(req('GET', '/clubs', 'system'), clubAdminCtx);
    assert.equal(res.status, 403);
  });
});

describe('Vereins- & Teammodule (Issue #1)', () => {
  it('meldet coreSteuerungAktiv=false und 501, wenn Core noch keinen Scope-Modul-Adapter für CLUB_ADMIN liefert', async () => {
    const store = erstelleTestStore();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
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

  it('listet und schaltet Fachmodule pro Team, Verein und für alle Teams über coreAdmin.org / coreAdmin.plugins', async () => {
    const store = erstelleTestStore();
    const scopeMap = new Map<string, Set<string>>();
    const ctx = baueTestKontext(store, {
      userUuid: 'u_club_admin',
      clubId: 'club_1',
      clubRolle: 'CLUB_ADMIN',
      effektiveTeamRolle: 'TEAM_ADMIN',
    });

    // Core stellt mandantengebundene Modul-Methoden auf coreAdmin.org bereit
    ctx.coreAdmin!.org!.listAvailableModules = async () => [
      {
        pluginId: 'attendance',
        version: '2.0.0',
        enabledGlobally: true,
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
        enabledGlobally: true,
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
        version: '1.0.0',
        enabledGlobally: true,
        manifest,
      },
    ];
    ctx.coreAdmin!.org!.listScopeModules = async (scopeTyp, scopeId) =>
      Array.from(scopeMap.get(`${scopeTyp}:${scopeId}`) ?? []);
    ctx.coreAdmin!.org!.setScopeModuleEnabled = async (scopeTyp, scopeId, pluginId, enabled) => {
      const key = `${scopeTyp}:${scopeId}`;
      const set = scopeMap.get(key) ?? new Set<string>();
      if (enabled) set.add(pluginId);
      else set.delete(pluginId);
      scopeMap.set(key, set);
    };

    // Einzelnes Team aktivieren
    const enableOne = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'team',
        scopeId: 'team_herren',
        enabled: true,
      }),
      ctx
    );
    assert.equal(enableOne.status, 200);

    // Fremdes Team wird blockiert
    const foreignTeam = await handleOrgAdminRequest(
      req('PUT', '/modules/attendance', 'club', {
        scopeTyp: 'team',
        scopeId: 'team_fremd',
        enabled: true,
      }),
      ctx
    );
    assert.equal(foreignTeam.status, 404);

    // Alle aktiven Teams gleichzeitig aktivieren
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
    // Nur surface === 'app' (ohne org-admin system-plugin)
    assert.deepEqual(
      listBody.modules.map((m) => m.pluginId),
      ['attendance', 'video-analysis']
    );
    assert.equal(listBody.modules[0].teamAktivMap.team_herren, true);
    assert.equal(listBody.modules[0].teamAktivMap.team_u19, true);
  });
});

