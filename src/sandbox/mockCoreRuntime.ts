import type {
  AnalyticsRollupPunkt,
  BenutzerKonto,
  EinladungEintrag,
  MemberSpaceSummary,
  PluginBackendAnfrage,
  PluginBackendAntwort,
  PluginBackendKontext,
  PluginCoreAdminScope,
  PluginDbScope,
  PluginId,
  PluginNotificationChannelInfo,
  PluginPermission,
  PrivilegiertePluginPermission,
  RegistrierungsModus,
  SpaceBreadcrumbEintrag,
  SpaceKontext,
  SpaceMitgliedschaft,
  SpaceRolle,
  SpaceTiefe,
  UnterstuetzteSprache,
  VerfuegbaresFachModulInfo,
} from '@sidelineos/plugin-sdk';
import { handleOrgAdminRequest } from '../backend/handlers.ts';
import { manifest } from '../manifest.ts';

export type SandboxPersonaId =
  | 'root-admin'
  | 'team-admin'
  | 'staff'
  | 'guest'
  | 'sysadmin';

export interface SandboxPersona {
  id: SandboxPersonaId;
  labelDe: string;
  labelEn: string;
  userUuid: string;
}

export const SANDBOX_PERSONAS: readonly SandboxPersona[] = [
  {
    id: 'root-admin',
    labelDe: 'Space-Admin (Verein)',
    labelEn: 'Space Admin (Club)',
    userUuid: 'usr_anna',
  },
  {
    id: 'team-admin',
    labelDe: 'Space-Admin (GFL Team)',
    labelEn: 'Space Admin (GFL Team)',
    userUuid: 'usr_marco',
  },
  {
    id: 'staff',
    labelDe: 'Trainer / Staff',
    labelEn: 'Staff / Coach',
    userUuid: 'usr_jonas',
  },
  {
    id: 'guest',
    labelDe: 'Gast (Lesend)',
    labelEn: 'Guest (Read-only)',
    userUuid: 'usr_lena',
  },
  {
    id: 'sysadmin',
    labelDe: 'System-Administrator',
    labelEn: 'System Administrator',
    userUuid: 'usr_sysadmin',
  },
];

interface TagTemplateRow {
  id: string;
  club_id: string;
  space_id: string;
  name: string;
  groups_json: string;
  created_at: string;
}

interface SpaceModuleRow {
  space_id: string;
  plugin_id: string;
  enabled: boolean;
  updated_at: string;
}

export class MockPluginDb implements PluginDbScope {
  readonly schemaName = 'plugin_org_admin';
  readonly tagTemplates: TagTemplateRow[] = [
    {
      id: 'tpl_monarchs_custom',
      club_id: 'space_monarchs',
      space_id: 'space_monarchs',
      name: 'Monarchs Gameday',
      groups_json: JSON.stringify(['Captains', 'Sideline-Media', 'Physio']),
      created_at: '2026-03-01T10:00:00.000Z',
    },
  ];
  readonly moduleSettings: SpaceModuleRow[] = [];

  async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<{ rows: T[]; rowCount: number }> {
    const q = sql.trim().replace(/\s+/g, ' ');

    if (/^SELECT .* FROM group_templates/i.test(q)) {
      const spaceId = String(params[0] ?? '');
      const rows = this.tagTemplates
        .filter((r) => (r.space_id || r.club_id) === spaceId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { rows: rows as unknown as T[], rowCount: rows.length };
    }

    if (/^INSERT INTO group_templates/i.test(q)) {
      const [id, clubId, spaceId, name, groupsJson, createdAt] = params.map(String);
      this.tagTemplates.push({
        id,
        club_id: clubId,
        space_id: spaceId,
        name,
        groups_json: groupsJson,
        created_at: createdAt,
      });
      return { rows: [], rowCount: 1 };
    }

    if (/^DELETE FROM group_templates/i.test(q)) {
      const [id, spaceId] = params.map(String);
      const before = this.tagTemplates.length;
      const remaining = this.tagTemplates.filter(
        (r) => !(r.id === id && (r.space_id || r.club_id) === spaceId)
      );
      this.tagTemplates.length = 0;
      this.tagTemplates.push(...remaining);
      return { rows: [], rowCount: before - remaining.length };
    }

    if (/^SELECT .* FROM space_module_settings/i.test(q)) {
      return {
        rows: this.moduleSettings as unknown as T[],
        rowCount: this.moduleSettings.length,
      };
    }

    if (/^INSERT INTO space_module_settings/i.test(q)) {
      const spaceId = String(params[0]);
      const pluginId = String(params[1]);
      const enabled = Boolean(params[2]);
      const updatedAt = String(params[3]);
      const existing = this.moduleSettings.find(
        (r) => r.space_id === spaceId && r.plugin_id === pluginId
      );
      if (existing) {
        existing.enabled = enabled;
        existing.updated_at = updatedAt;
      } else {
        this.moduleSettings.push({
          space_id: spaceId,
          plugin_id: pluginId,
          enabled,
          updated_at: updatedAt,
        });
      }
      return { rows: [], rowCount: 1 };
    }

    return { rows: [], rowCount: 0 };
  }
}

export class MockSidelineCoreRuntime {
  users: BenutzerKonto[] = [];
  spaces: SpaceKontext[] = [];
  memberships: SpaceMitgliedschaft[] = [];
  invitations: EinladungEintrag[] = [];
  availableModules: VerfuegbaresFachModulInfo[] = [];
  scopeModules = new Map<string, Set<PluginId>>();
  channels: PluginNotificationChannelInfo[] = [];
  registrationMode: RegistrierungsModus = 'invite_only';
  analyticsEnabled = true;
  analyticsRollups: AnalyticsRollupPunkt[] = [];
  db = new MockPluginDb();

  constructor() {
    this.reset();
  }

  reset() {
    this.db = new MockPluginDb();
    this.registrationMode = 'invite_only';
    this.analyticsEnabled = true;

    this.users = [
      {
        uuid: 'usr_sysadmin',
        benutzername: 'sysadmin',
        vollerName: 'System-Administrator',
        email: 'sysadmin@sidelineos.de',
        istSysadmin: true,
        accountStatus: 'ACTIVE',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-10T08:00:00.000Z',
      },
      {
        uuid: 'usr_moritz',
        benutzername: 'moritz',
        vollerName: 'Moritz Stölting-Weimar',
        email: 'moritz@sidelineos.de',
        istSysadmin: true,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-01-15T09:00:00.000Z',
      },
      {
        uuid: 'usr_anna',
        benutzername: 'anna.koenig',
        vollerName: 'Anna König',
        email: 'anna@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-02-01T10:00:00.000Z',
      },
      {
        uuid: 'usr_marco',
        benutzername: 'marco.weber',
        vollerName: 'Marco Weber',
        email: 'marco@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'authenticated',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-02-04T11:30:00.000Z',
      },
      {
        uuid: 'usr_jonas',
        benutzername: 'jonas.richter',
        vollerName: 'Jonas Richter',
        email: 'jonas@monarchs.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'private',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-02-12T14:15:00.000Z',
      },
      {
        uuid: 'usr_lena',
        benutzername: 'lena.scout',
        vollerName: 'Lena Hartmann',
        email: 'lena@scout-network.de',
        istSysadmin: false,
        accountStatus: 'ACTIVE',
        profileVisibility: 'public',
        preferredLocale: 'de',
        metadata: {},
        erstelltAm: '2026-03-02T16:45:00.000Z',
      },
    ];

    this.spaces = [
      {
        id: 'space_monarchs',
        parentSpaceId: null,
        rootSpaceId: 'space_monarchs',
        depth: 0,
        slug: 'dresden-monarchs',
        name: 'Dresden Monarchs e.V.',
        kind: 'club',
        description: 'American Football Gesamtverein mit Jugend-, Herren- und Camp-Struktur.',
        accentColor: '#f59e0b',
        visibility: 'org',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ACTIVE',
        inheritParentAdmins: true,
        storageMode: 'own',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: 50 * 1024 * 1024 * 1024,
        storageUsedBytes: 18.4 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-01-20T09:00:00.000Z',
      },
      {
        id: 'space_football',
        parentSpaceId: 'space_monarchs',
        rootSpaceId: 'space_monarchs',
        depth: 1,
        slug: 'abteilung-football',
        name: 'Sparte Tackle Football',
        kind: 'department',
        description: 'Alle Herren- und Jugendmannschaften im Ligabetrieb.',
        accentColor: '#2563eb',
        visibility: 'org',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ACTIVE',
        inheritParentAdmins: true,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: null,
        storageUsedBytes: 12.1 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-01-22T10:00:00.000Z',
      },
      {
        id: 'space_gfl',
        parentSpaceId: 'space_football',
        rootSpaceId: 'space_monarchs',
        depth: 2,
        slug: 'gfl-herren',
        name: 'GFL Herren',
        kind: 'team',
        description: 'Erste Herrenmannschaft Saison 2026.',
        accentColor: '#16a34a',
        visibility: 'private',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ACTIVE',
        inheritParentAdmins: true,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: 25 * 1024 * 1024 * 1024,
        storageUsedBytes: 9.8 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-01-25T11:00:00.000Z',
      },
      {
        id: 'space_gfl_offense',
        parentSpaceId: 'space_gfl',
        rootSpaceId: 'space_monarchs',
        depth: 3,
        slug: 'gfl-offense',
        name: 'Offense Unit',
        kind: 'unit',
        description: 'QB, WR, RB und O-Line Playbook- und Film-Unit.',
        accentColor: '#0891b2',
        visibility: 'private',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ACTIVE',
        inheritParentAdmins: true,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: null,
        storageUsedBytes: 3.2 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-02-01T12:00:00.000Z',
      },
      {
        id: 'space_u19',
        parentSpaceId: 'space_football',
        rootSpaceId: 'space_monarchs',
        depth: 2,
        slug: 'u19-2025',
        name: 'U19 Saison 2025',
        kind: 'team',
        description: 'Archivierte Saison 2025 im Lesemodus.',
        accentColor: '#475569',
        visibility: 'private',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ARCHIVED',
        inheritParentAdmins: true,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: null,
        storageUsedBytes: 4.1 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2025-03-01T10:00:00.000Z',
      },
      {
        id: 'space_camp_2026',
        parentSpaceId: 'space_football',
        rootSpaceId: 'space_monarchs',
        depth: 2,
        slug: 'spring-camp-2026',
        name: 'Spring Camp 2026 (Offline-Sync)',
        kind: 'event',
        description: 'Ausgechecktes Trainingslager mit lokalem Camp-Server.',
        accentColor: '#dc2626',
        visibility: 'private',
        joinPolicy: 'invite_only',
        memberListVisibility: 'admins_only',
        status: 'LOCKED',
        lockOwnerNode: 'camp-box-01.monarchs.local',
        lockExpiresAt: '2026-12-20T18:00:00.000Z',
        inheritParentAdmins: true,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: null,
        storageUsedBytes: 1.5 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-03-10T09:00:00.000Z',
      },
      {
        id: 'space_board',
        parentSpaceId: 'space_monarchs',
        rootSpaceId: 'space_monarchs',
        depth: 1,
        slug: 'vorstand',
        name: 'Vorstand (Vertraulich)',
        kind: 'group',
        description: 'Geschützter Raum ohne automatische Admin-Vererbung.',
        accentColor: '#7c3aed',
        visibility: 'private',
        joinPolicy: 'invite_only',
        memberListVisibility: 'admins_only',
        status: 'ACTIVE',
        inheritParentAdmins: false,
        storageMode: 'inherit_parent',
        storageNodeId: 's3-r2-eu',
        storageQuotaBytes: null,
        storageUsedBytes: 240 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-01-23T10:00:00.000Z',
      },
      {
        id: 'space_lions',
        parentSpaceId: null,
        rootSpaceId: 'space_lions',
        depth: 0,
        slug: 'leipzig-lions',
        name: 'Leipzig Lions',
        kind: 'club',
        description: 'Zweiter Mandant auf derselben SidelineOS-Instanz.',
        accentColor: '#ea580c',
        visibility: 'org',
        joinPolicy: 'invite_only',
        memberListVisibility: 'members',
        status: 'ACTIVE',
        inheritParentAdmins: true,
        storageMode: 'own',
        storageNodeId: 'default',
        storageQuotaBytes: 20 * 1024 * 1024 * 1024,
        storageUsedBytes: 2.3 * 1024 * 1024 * 1024,
        storageSoftLimitPercent: 90,
        metadata: {},
        createdAt: '2026-02-18T12:00:00.000Z',
      },
    ];

    this.memberships = [
      {
        id: 'mem_1',
        userUuid: 'usr_anna',
        spaceId: 'space_monarchs',
        role: 'SPACE_ADMIN',
        tags: ['Vorstand', 'Sportliche Leitung'],
        status: 'ACTIVE',
        joinedAt: '2026-01-20T09:00:00.000Z',
      },
      {
        id: 'mem_2',
        userUuid: 'usr_marco',
        spaceId: 'space_monarchs',
        role: 'STAFF',
        tags: ['Coaches'],
        status: 'ACTIVE',
        joinedAt: '2026-02-04T11:30:00.000Z',
      },
      {
        id: 'mem_3',
        userUuid: 'usr_jonas',
        spaceId: 'space_monarchs',
        role: 'MEMBER',
        tags: ['Offense', 'QB'],
        status: 'ACTIVE',
        joinedAt: '2026-02-12T14:15:00.000Z',
      },
      {
        id: 'mem_4',
        userUuid: 'usr_lena',
        spaceId: 'space_monarchs',
        role: 'GUEST',
        tags: ['Gast-Scout'],
        status: 'ACTIVE',
        joinedAt: '2026-03-02T16:45:00.000Z',
      },
      {
        id: 'mem_5',
        userUuid: 'usr_marco',
        spaceId: 'space_gfl',
        role: 'SPACE_ADMIN',
        tags: ['Head Coach'],
        status: 'ACTIVE',
        joinedAt: '2026-02-04T11:35:00.000Z',
      },
      {
        id: 'mem_6',
        userUuid: 'usr_jonas',
        spaceId: 'space_gfl',
        role: 'STAFF',
        tags: ['Offense', 'QB'],
        status: 'ACTIVE',
        joinedAt: '2026-02-12T14:20:00.000Z',
      },
      {
        id: 'mem_7',
        userUuid: 'usr_lena',
        spaceId: 'space_gfl',
        role: 'GUEST',
        tags: ['Film-Review'],
        status: 'ACTIVE',
        joinedAt: '2026-03-03T10:00:00.000Z',
      },
      {
        id: 'mem_8',
        userUuid: 'usr_jonas',
        spaceId: 'space_gfl_offense',
        role: 'MEMBER',
        tags: ['QB', 'Captain'],
        status: 'ACTIVE',
        joinedAt: '2026-02-15T10:00:00.000Z',
      },
      {
        id: 'mem_9',
        userUuid: 'usr_anna',
        spaceId: 'space_board',
        role: 'SPACE_ADMIN',
        tags: ['Vorstand'],
        status: 'ACTIVE',
        joinedAt: '2026-01-23T10:00:00.000Z',
      },
    ];

    this.invitations = [
      {
        id: 'inv_demo_1',
        spaceId: 'space_gfl',
        role: 'MEMBER',
        tags: ['Offense'],
        alsoJoinRoot: true,
        zielEmail: 'neuzugang@monarchs.de',
        bestaetigungErforderlich: false,
        gueltigBis: '2026-12-30T23:59:00.000Z',
        aktiv: true,
        erstelltAm: '2026-12-10T10:00:00.000Z',
      },
    ];

    this.availableModules = [
      {
        pluginId: 'video',
        version: '1.2.0',
        manifest: {
          id: 'video',
          name: 'Videoanalyse',
          kurzbeschreibung: 'Spiel- und Trainingsfilm mit Zeitmarken, Cutups und Freigaben.',
          version: '1.2.0',
          sdkVersion: '3.0',
          minCoreVersion: '0.3.0',
          catalogCategory: 'tactics',
          icon: 'film',
          permissions: ['db:plugin-schema', 'storage:space-rw'],
          navigation: { surface: 'app', scopes: ['user', 'space'], section: 'tactics' },
        },
      },
      {
        pluginId: 'playbook',
        version: '1.1.0',
        manifest: {
          id: 'playbook',
          name: 'Playbook',
          kurzbeschreibung: 'Spielzüge zeichnen, strukturieren und über Grants teilen.',
          version: '1.1.0',
          sdkVersion: '3.0',
          minCoreVersion: '0.3.0',
          catalogCategory: 'creation',
          icon: 'book-open',
          permissions: ['db:plugin-schema', 'grants:manage'],
          navigation: { surface: 'app', scopes: ['user', 'space'], section: 'creation' },
        },
      },
      {
        pluginId: 'calendar',
        version: '0.3.0',
        manifest: {
          id: 'calendar',
          name: 'Kalender & Termine',
          kurzbeschreibung: 'Trainings-, Spiel- und Eventplanung mit Entity-Slots.',
          version: '0.3.0',
          sdkVersion: '3.0',
          minCoreVersion: '0.3.0',
          catalogCategory: 'organisation',
          icon: 'calendar',
          permissions: ['db:plugin-schema'],
          navigation: { surface: 'app', scopes: ['user', 'space'], section: 'organisation' },
        },
      },
      {
        pluginId: 'attendance',
        version: '1.1.0',
        manifest: {
          id: 'attendance',
          name: 'Anwesenheit',
          kurzbeschreibung: 'Zu- und Absagen für Trainings und Spiele.',
          version: '1.1.0',
          sdkVersion: '3.0',
          minCoreVersion: '0.3.0',
          catalogCategory: 'organisation',
          icon: 'clipboard-check',
          permissions: ['db:plugin-schema', 'ui:entity-slot'],
          navigation: { surface: 'app', scopes: ['user', 'space'], section: 'organisation' },
        },
      },
      {
        pluginId: 'pdfme',
        version: '1.0.0',
        manifest: {
          id: 'pdfme',
          name: 'PDF-Vorlagen',
          kurzbeschreibung: 'Spielbögen, Armbänder und Dokumente als PDF erzeugen.',
          version: '1.0.0',
          sdkVersion: '3.0',
          minCoreVersion: '0.3.0',
          catalogCategory: 'creation',
          icon: 'file-text',
          permissions: ['db:plugin-schema', 'grants:manage'],
          navigation: { surface: 'app', scopes: ['user', 'space'], section: 'creation' },
        },
      },
    ];

    this.scopeModules = new Map([
      ['space_monarchs', new Set(['calendar', 'attendance', 'playbook'])],
      ['space_football', new Set(['calendar', 'video', 'playbook'])],
      ['space_gfl', new Set(['video', 'playbook', 'calendar', 'attendance'])],
      ['space_gfl_offense', new Set(['playbook', 'video'])],
    ]);

    this.channels = [
      {
        id: 'smtp',
        label: 'SMTP E-Mail',
        description: 'Ausgehender Mailversand via channel-smtp',
        providerPluginId: 'channel-smtp',
        aktiv: true,
      },
    ];

    const heute = new Date();
    const tag = (offset: number) =>
      new Date(heute.getTime() - offset * 86_400_000).toISOString().slice(0, 10);

    this.analyticsRollups = [
      {
        bucketDate: tag(0),
        scopeKey: 'global',
        pluginId: 'core',
        metricKey: 'active_sessions',
        eventCount: 142,
        uniqueActors: 38,
        suppressed: false,
      },
      {
        bucketDate: tag(0),
        scopeKey: 'space:space_monarchs',
        pluginId: 'video',
        metricKey: 'clip_playback',
        eventCount: 94,
        uniqueActors: 19,
        suppressed: false,
      },
      {
        bucketDate: tag(1),
        scopeKey: 'space:space_monarchs',
        pluginId: 'playbook',
        metricKey: 'play_opened',
        eventCount: 68,
        uniqueActors: 14,
        suppressed: false,
      },
      {
        bucketDate: tag(1),
        scopeKey: 'space:space_lions',
        pluginId: 'attendance',
        metricKey: 'rsvp_submitted',
        eventCount: 9,
        uniqueActors: null,
        suppressed: true,
      },
      {
        bucketDate: tag(2),
        scopeKey: 'global',
        pluginId: 'calendar',
        metricKey: 'event_viewed',
        eventCount: 53,
        uniqueActors: 22,
        suppressed: false,
      },
      {
        bucketDate: tag(4),
        scopeKey: 'space:space_lions',
        pluginId: 'pdfme',
        metricKey: 'document_exported',
        eventCount: 4,
        uniqueActors: null,
        suppressed: true,
      },
    ];
  }

  getUser(uuid: string): BenutzerKonto {
    return this.users.find((u) => u.uuid === uuid) ?? this.users[0];
  }

  getSpace(spaceId: string): SpaceKontext | null {
    return this.spaces.find((s) => s.id === spaceId) ?? null;
  }

  getBreadcrumbs(spaceId: string): SpaceBreadcrumbEintrag[] {
    const byId = new Map(this.spaces.map((s) => [s.id, s]));
    const chain: SpaceBreadcrumbEintrag[] = [];
    let curr = byId.get(spaceId) ?? null;
    let guard = 0;
    while (curr && guard < 8) {
      chain.unshift({
        id: curr.id,
        name: curr.name,
        slug: curr.slug,
        kind: curr.kind,
        depth: curr.depth,
      });
      curr = curr.parentSpaceId ? byId.get(curr.parentSpaceId) ?? null : null;
      guard += 1;
    }
    return chain;
  }

  getEffectiveRole(userUuid: string, spaceId: string): SpaceRolle | null {
    const user = this.users.find((u) => u.uuid === userUuid);
    if (!user) return null;
    if (user.istSysadmin) return 'SPACE_ADMIN';

    const byId = new Map(this.spaces.map((s) => [s.id, s]));
    const direct = this.memberships.find(
      (m) => m.userUuid === userUuid && m.spaceId === spaceId && m.status === 'ACTIVE'
    );
    if (direct?.role === 'SPACE_ADMIN') return 'SPACE_ADMIN';

    // Prüfe Admin-Vererbung entlang der Eltern-Kette
    let curr = byId.get(spaceId) ?? null;
    let guard = 0;
    while (curr && curr.parentSpaceId && curr.inheritParentAdmins && guard < 6) {
      const parentMem = this.memberships.find(
        (m) => m.userUuid === userUuid && m.spaceId === curr!.parentSpaceId && m.status === 'ACTIVE'
      );
      if (parentMem?.role === 'SPACE_ADMIN') {
        return 'SPACE_ADMIN';
      }
      curr = byId.get(curr.parentSpaceId) ?? null;
      guard += 1;
    }

    return direct?.role ?? null;
  }

  getMemberSpaces(userUuid: string): MemberSpaceSummary[] {
    const result: MemberSpaceSummary[] = [];
    for (const s of this.spaces) {
      const role = this.getEffectiveRole(userUuid, s.id);
      if (!role) continue;
      const direct = this.memberships.find(
        (m) => m.userUuid === userUuid && m.spaceId === s.id
      );
      result.push({
        spaceId: s.id,
        parentSpaceId: s.parentSpaceId,
        rootSpaceId: s.rootSpaceId,
        depth: s.depth,
        slug: s.slug,
        name: s.name,
        kind: s.kind,
        accentColor: s.accentColor,
        status: s.status,
        effectiveRole: role,
        tags: direct ? [...direct.tags] : [],
      });
    }
    return result;
  }

  toggleDemoLock(spaceId: string) {
    const s = this.getSpace(spaceId);
    if (!s) return;
    if (s.status === 'LOCKED') {
      s.status = 'ACTIVE';
      s.lockOwnerNode = null;
      s.lockExpiresAt = null;
    } else {
      s.status = 'LOCKED';
      s.lockOwnerNode = 'camp-box-01.monarchs.local';
      s.lockExpiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    }
  }

  private buildCoreAdmin(actor: BenutzerKonto): PluginCoreAdminScope {
    const runtime = this;
    return {
      org: {
        async listSpaces(optionen) {
          return runtime.spaces.filter((s) => {
            if (optionen?.parentSpaceId !== undefined && s.parentSpaceId !== optionen.parentSpaceId) {
              return false;
            }
            if (optionen?.rootSpaceId && s.rootSpaceId !== optionen.rootSpaceId) {
              return false;
            }
            if (!optionen?.includeArchived && s.status === 'ARCHIVED') return false;
            if (optionen?.includeLocked === false && s.status === 'LOCKED') return false;
            return true;
          });
        },
        async getSpaceTree(rootOrSpaceId, optionen) {
          const target = runtime.getSpace(rootOrSpaceId);
          if (!target) return [];
          return runtime.spaces.filter(
            (s) =>
              s.rootSpaceId === target.rootSpaceId &&
              (optionen?.includeArchived !== false || s.status !== 'ARCHIVED')
          );
        },
        async findSpace(spaceId) {
          return runtime.getSpace(spaceId);
        },
        async createSpace(input) {
          const parent = input.parentSpaceId ? runtime.getSpace(input.parentSpaceId) : null;
          if (parent && parent.depth >= 3) {
            const err = new Error('Maximale Hierarchietiefe (3) erreicht.') as Error & {
              status: number;
              code: string;
            };
            err.status = 409;
            err.code = 'MAX_DEPTH_EXCEEDED';
            throw err;
          }
          const id = `space_${Math.random().toString(36).slice(2, 10)}`;
          const depth = (parent ? parent.depth + 1 : 0) as SpaceTiefe;
          const neu: SpaceKontext = {
            id,
            parentSpaceId: parent ? parent.id : null,
            rootSpaceId: parent ? parent.rootSpaceId : id,
            depth,
            slug: input.slug,
            name: input.name,
            kind: input.kind ?? 'group',
            description: input.description ?? '',
            accentColor: input.accentColor ?? '#f59e0b',
            visibility: input.visibility ?? 'private',
            joinPolicy: input.joinPolicy ?? 'invite_only',
            memberListVisibility: input.memberListVisibility ?? 'members',
            status: 'ACTIVE',
            inheritParentAdmins: input.inheritParentAdmins ?? true,
            storageMode: parent ? input.storageMode ?? 'inherit_parent' : 'own',
            storageNodeId: parent ? parent.storageNodeId : 'default',
            storageQuotaBytes: null,
            storageUsedBytes: 0,
            storageSoftLimitPercent: 90,
            metadata: input.metadata ?? {},
            createdAt: new Date().toISOString(),
          };
          runtime.spaces.push(neu);
          return neu;
        },
        async updateSpace(spaceId, patch) {
          const s = runtime.getSpace(spaceId);
          if (!s) return null;
          Object.assign(s, patch);
          return { ...s };
        },
        async moveSpace(spaceId, newParentSpaceId) {
          const s = runtime.getSpace(spaceId);
          const parent = newParentSpaceId ? runtime.getSpace(newParentSpaceId) : null;
          if (!s || !parent) return null;
          const delta = parent.depth + 1 - s.depth;
          const updateSubtree = (id: string) => {
            const node = runtime.getSpace(id);
            if (!node) return;
            node.depth = Math.min(3, Math.max(0, node.depth + delta)) as SpaceTiefe;
            node.rootSpaceId = parent.rootSpaceId;
            for (const c of runtime.spaces.filter((x) => x.parentSpaceId === id)) {
              updateSubtree(c.id);
            }
          };
          s.parentSpaceId = parent.id;
          updateSubtree(s.id);
          return { ...s };
        },
        async setSpaceStatus(spaceId, status) {
          const s = runtime.getSpace(spaceId);
          if (!s) return null;
          s.status = status;
          return { ...s };
        },
        async listSpaceMembers(spaceId) {
          return runtime.memberships
            .filter((m) => m.spaceId === spaceId)
            .map((m) => ({
              ...m,
              tags: [...m.tags],
              user: runtime.getUser(m.userUuid),
            }));
        },
        async upsertSpaceMembership(input) {
          const existing = runtime.memberships.find(
            (m) => m.spaceId === input.spaceId && m.userUuid === input.userUuid
          );
          if (existing) {
            existing.role = input.role;
            if (input.tags) existing.tags = [...input.tags];
            if (input.status) existing.status = input.status;
            return { ...existing, tags: [...existing.tags] };
          }
          const neu: SpaceMitgliedschaft = {
            id: `mem_${Math.random().toString(36).slice(2, 10)}`,
            userUuid: input.userUuid,
            spaceId: input.spaceId,
            role: input.role,
            tags: [...(input.tags ?? [])],
            status: input.status ?? 'ACTIVE',
            joinedAt: new Date().toISOString(),
          };
          runtime.memberships.push(neu);
          return neu;
        },
        async removeSpaceMembership(spaceId, userUuid) {
          const before = runtime.memberships.length;
          runtime.memberships = runtime.memberships.filter(
            (m) => !(m.spaceId === spaceId && m.userUuid === userUuid)
          );
          return runtime.memberships.length < before;
        },
        async createInvitation(input) {
          const token = `invtok_${Math.random().toString(36).slice(2, 14)}`;
          const einladung: EinladungEintrag = {
            id: `inv_${Math.random().toString(36).slice(2, 10)}`,
            spaceId: input.spaceId,
            role: input.role ?? 'MEMBER',
            tags: [...(input.tags ?? [])],
            alsoJoinRoot: Boolean(input.alsoJoinRoot),
            zielEmail: input.zielEmail,
            bestaetigungErforderlich: Boolean(input.bestaetigungErforderlich),
            gueltigBis: input.gueltigBis,
            aktiv: true,
            erstelltAm: new Date().toISOString(),
          };
          runtime.invitations.unshift(einladung);
          return {
            einladung,
            token,
            pfad: `/invite/${token}`,
          };
        },
        async listInvitations(spaceId) {
          return runtime.invitations.filter((i) => i.spaceId === spaceId);
        },
        async revokeInvitation(invitationId) {
          const inv = runtime.invitations.find((i) => i.id === invitationId);
          if (!inv) return false;
          inv.aktiv = false;
          return true;
        },
        async listAvailableModules() {
          return runtime.availableModules;
        },
        async listScopeModules(_scopeTyp, scopeId) {
          return Array.from(runtime.scopeModules.get(scopeId) ?? []);
        },
        async setScopeModuleEnabled(_scopeTyp, scopeId, pluginId, enabled) {
          const set = runtime.scopeModules.get(scopeId) ?? new Set<PluginId>();
          if (enabled) set.add(pluginId);
          else set.delete(pluginId);
          runtime.scopeModules.set(scopeId, set);
        },
      },
      users: actor.istSysadmin
        ? {
            async listUsers() {
              return runtime.users.map((u) => ({ ...u }));
            },
            async findUser(uuid) {
              return runtime.users.find((u) => u.uuid === uuid) ?? null;
            },
            async createUser(input) {
              const neu: BenutzerKonto = {
                uuid: `usr_${Math.random().toString(36).slice(2, 10)}`,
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
              runtime.users.push(neu);
              return neu;
            },
            async updateUser(uuid, patch) {
              const u = runtime.users.find((x) => x.uuid === uuid);
              if (!u) return null;
              Object.assign(u, patch);
              return { ...u };
            },
            async createPasswordResetToken(_uuid, expiresInHours = 24) {
              return {
                token: `sl_rst_${Math.random().toString(36).slice(2, 18)}`,
                gueltigBis: new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString(),
              };
            },
            async deleteUser(uuid) {
              const before = runtime.users.length;
              runtime.users = runtime.users.filter((u) => u.uuid !== uuid);
              runtime.memberships = runtime.memberships.filter((m) => m.userUuid !== uuid);
              return runtime.users.length < before;
            },
            async getRegistrationMode() {
              return runtime.registrationMode;
            },
            async setRegistrationMode(mode) {
              runtime.registrationMode = mode;
              return mode;
            },
          }
        : undefined,
      analytics: actor.istSysadmin
        ? {
            async queryRollups(params) {
              return runtime.analyticsRollups.filter((r) => {
                if (r.bucketDate < params.fromDate || r.bucketDate > params.toDate) return false;
                if (params.scopeKey && r.scopeKey !== params.scopeKey) return false;
                if (params.pluginId && r.pluginId !== params.pluginId) return false;
                return true;
              });
            },
            async getAnalyticsEnabled() {
              return runtime.analyticsEnabled;
            },
            async setAnalyticsEnabled(enabled) {
              runtime.analyticsEnabled = enabled;
              return enabled;
            },
          }
        : undefined,
    };
  }

  createApiFetch(params: {
    scope: 'space' | 'system';
    userUuid: string;
    spaceId?: string;
    locale: UnterstuetzteSprache;
  }) {
    return async (subPfad: string, init: RequestInit = {}): Promise<Response> => {
      const user = this.getUser(params.userUuid);
      const space = params.scope === 'space' && params.spaceId ? this.getSpace(params.spaceId) : null;
      const effectiveRole = space ? this.getEffectiveRole(user.uuid, space.id) : null;
      const [rawPath, rawQuery] = subPfad.split('?');
      const query: Record<string, string> = {};
      if (rawQuery) {
        const usp = new URLSearchParams(rawQuery);
        usp.forEach((v, k) => {
          query[k] = v;
        });
      }

      let body: unknown = undefined;
      if (typeof init.body === 'string' && init.body.trim()) {
        try {
          body = JSON.parse(init.body);
        } catch {
          body = {};
        }
      }

      const req: PluginBackendAnfrage = {
        method: (init.method ?? 'GET').toUpperCase(),
        path: rawPath || '/',
        scope: params.scope,
        params: {},
        query,
        body,
      };

      const isReadOnly =
        space !== null &&
        (space.status === 'ARCHIVED' || space.status === 'LOCKED' || effectiveRole === 'GUEST');

      const ctx: PluginBackendKontext = {
        pluginId: manifest.id,
        manifest,
        db: this.db,
        notifications: {
          async send(payload) {
            return {
              notificationIds: ['notif_sandbox_1'],
              recipientCount: payload.recipientUserUuids?.length ?? 1,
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
          listChannels: async () => this.channels,
        },
        coreAdmin: this.buildCoreAdmin(user),
        user,
        locale: params.locale,
        activeScope:
          params.scope === 'space' && space
            ? { type: 'space', spaceId: space.id }
            : { type: 'user' },
        space,
        spaceBreadcrumbs: space ? this.getBreadcrumbs(space.id) : [],
        effectiveRole,
        userTags: [],
        memberSpaces: this.getMemberSpaces(user.uuid),
        isReadOnly,
        lockInfo:
          space?.status === 'LOCKED'
            ? {
                ownerNode: space.lockOwnerNode ?? 'camp-box-01.monarchs.local',
                expiresAt: space.lockExpiresAt ?? null,
              }
            : null,
        hasPermission: (p: PluginPermission) => manifest.permissions.includes(p),
        hasApprovedCapability: (c: PrivilegiertePluginPermission) =>
          manifest.permissions.includes(c),
      };

      const antwort: PluginBackendAntwort = await handleOrgAdminRequest(req, ctx);

      return new Response(JSON.stringify(antwort.body), {
        status: antwort.status,
        headers: { 'Content-Type': 'application/json' },
      });
    };
  }
}
