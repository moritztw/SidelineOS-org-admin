declare module '@sidelineos/plugin-sdk' {
  import type { ComponentType } from 'react';

  export type UnterstuetzteSprache = 'de' | 'en';
  export type PluginId = string;

  export const SIDELINE_SDK_VERSION: '3.0';
  export type PluginSdkVersion = typeof SIDELINE_SDK_VERSION;

  export type SpaceKind =
    | 'club'
    | 'department'
    | 'team'
    | 'unit'
    | 'event'
    | 'group'
    | 'project';

  export type SpaceRolle = 'SPACE_ADMIN' | 'STAFF' | 'MEMBER' | 'GUEST';
  export type SpaceStatus = 'ACTIVE' | 'ARCHIVED' | 'LOCKED';
  export type SpaceVisibility = 'private' | 'org' | 'public';
  export type SpaceJoinPolicy = 'invite_only' | 'approval' | 'open';
  export type SpaceMemberListVisibility = 'members' | 'admins_only';
  export type SpaceStorageMode = 'own' | 'inherit_parent';
  export type SpaceTiefe = 0 | 1 | 2 | 3;

  export type MitgliedschaftStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED';

  export type PrincipalRef =
    | `user:${string}`
    | `space:${string}`
    | `space-role:${string}:${SpaceRolle}`;

  export type GrantPermission = 'read' | 'comment' | 'write';

  export type ScopeTyp = 'user' | 'space';
  export type PluginScopeEbene = 'user' | 'space' | 'global';
  export type SettingsPanelZiel = 'account' | 'space' | 'system';

  export type BenutzerAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  export type ProfilSichtbarkeit = 'private' | 'authenticated' | 'public';
  export type RegistrierungsModus = 'open' | 'invite_only' | 'closed';

  export type NotificationPrioritaet = 'info' | 'warning' | 'urgent';

  export type PluginCatalogCategory =
    | 'core'
    | 'dev'
    | 'tactics'
    | 'creation'
    | 'organisation'
    | 'community'
    | 'data';

  export type PluginNavigationSection =
    | 'overview'
    | 'organisation'
    | 'tactics'
    | 'creation'
    | 'members'
    | 'community'
    | 'tools';

  export type PluginIconName =
    | 'film'
    | 'book-open'
    | 'clipboard-check'
    | 'layers'
    | 'puzzle'
    | 'users'
    | 'hard-drive'
    | 'mail'
    | 'store'
    | 'git-branch'
    | 'shield'
    | 'calendar'
    | 'bar-chart-3'
    | 'activity'
    | 'share-2'
    | 'clock'
    | 'file-text'
    | 'globe';

  export type StandardPluginPermission =
    | 'db:plugin-schema'
    | 'storage:user-rw'
    | 'storage:space-rw'
    | 'notifications:send'
    | 'notifications:channel'
    | 'share:public-links'
    | 'grants:manage'
    | 'metrics:emit'
    | 'theme:presets'
    | 'ui:home-widget'
    | 'ui:profile-tab'
    | 'ui:entity-slot'
    | 'ui:account-panel'
    | 'ui:space-panel'
    | 'ui:system-panel';

  export type PrivilegiertePluginPermission =
    | 'storage:provider'
    | 'storage:driver'
    | 'core:org-manage'
    | 'core:users-manage'
    | 'core:plugins-manage'
    | 'core:storage-quota-manage'
    | 'core:storage-nodes-manage'
    | 'core:analytics-read'
    | 'core:space-lock'
    | 'public:routes'
    | 'dev:git-install';

  export type PluginPermission = StandardPluginPermission | PrivilegiertePluginPermission;

  export const PRIVILEGIERTE_CAPABILITIES: readonly PrivilegiertePluginPermission[];

  export function istPrivilegierteCapability(
    permission: PluginPermission
  ): permission is PrivilegiertePluginPermission;

  export interface SpeicherStatus {
    nodeId: string;
    quotaBytes: number | null;
    usedBytes: number;
    softLimitPercent: number;
    auslastungProzent: number | null;
    softLimitErreicht: boolean;
    hardLimitErreicht: boolean;
  }

  export interface BenutzerKonto {
    uuid: string;
    benutzername: string;
    vollerName: string;
    email: string;
    istSysadmin: boolean;
    accountStatus?: BenutzerAccountStatus;
    profileVisibility?: ProfilSichtbarkeit;
    speicher?: SpeicherStatus;
    preferredLocale: UnterstuetzteSprache;
    preferredTheme?: string;
    actorUri?: string | null;
    homeInstance?: string | null;
    metadata: Record<string, unknown>;
    erstelltAm: string;
  }

  export interface SpaceKontext {
    id: string;
    parentSpaceId: string | null;
    rootSpaceId: string;
    depth: SpaceTiefe;
    slug: string;
    name: string;
    kind: SpaceKind;
    description: string;
    accentColor: string;
    visibility: SpaceVisibility;
    joinPolicy: SpaceJoinPolicy;
    memberListVisibility: SpaceMemberListVisibility;
    status: SpaceStatus;
    lockOwnerNode?: string | null;
    lockExpiresAt?: string | null;
    inheritParentAdmins: boolean;
    storageMode: SpaceStorageMode;
    storageNodeId: string;
    storageQuotaBytes: number | null;
    storageUsedBytes: number;
    storageSoftLimitPercent: number;
    actorUri?: string | null;
    homeInstance?: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }

  export interface SpaceBreadcrumbEintrag {
    id: string;
    name: string;
    slug: string;
    kind: SpaceKind;
    depth: SpaceTiefe;
  }

  export interface SpaceLockInfo {
    ownerNode: string;
    expiresAt: string | null;
  }

  export interface MemberSpaceSummary {
    spaceId: string;
    parentSpaceId: string | null;
    rootSpaceId: string;
    depth: SpaceTiefe;
    slug: string;
    name: string;
    kind: SpaceKind;
    accentColor: string;
    status: SpaceStatus;
    effectiveRole: SpaceRolle;
    tags: string[];
  }

  export interface ActiveScope {
    type: ScopeTyp;
    spaceId?: string;
  }

  export interface SpaceMitgliedschaft {
    id: string;
    userUuid: string;
    spaceId: string;
    role: SpaceRolle;
    tags: string[];
    status: MitgliedschaftStatus;
    joinedAt: string;
  }

  export interface EinladungEintrag {
    id: string;
    spaceId: string;
    role: SpaceRolle;
    tags: string[];
    alsoJoinRoot: boolean;
    zielEmail?: string;
    bestaetigungErforderlich: boolean;
    gueltigBis: string;
    aktiv: boolean;
    erstelltAm: string;
  }

  export type PluginSurfaceTyp = 'app' | 'headless' | 'system';

  export interface PluginSidebarItem {
    id: string;
    label: string;
    routeSegment: string;
    requiredRoles?: SpaceRolle[];
    badgeKey?: string;
  }

  export interface PluginSidebarGroup {
    id: string;
    label: string;
    items: PluginSidebarItem[];
  }

  export interface PluginSettingsPanelDef {
    id: string;
    target: SettingsPanelZiel;
    group: string;
    label: string;
    routeSegment: string;
    requiredRoles?: SpaceRolle[];
  }

  export interface PluginNavigationManifest {
    surface: PluginSurfaceTyp;
    scopes: PluginScopeEbene[];
    section?: PluginNavigationSection;
    order?: number;
    sidebarGroups?: PluginSidebarGroup[];
    settingsPanels?: PluginSettingsPanelDef[];
    defaultSidebarCollapsed?: boolean;
  }

  export interface PluginManifest {
    id: PluginId;
    name: string;
    kurzbeschreibung: string;
    version: string;
    sdkVersion: PluginSdkVersion;
    minCoreVersion: string;
    catalogCategory: PluginCatalogCategory;
    icon: PluginIconName;
    permissions: PluginPermission[];
    navigation: PluginNavigationManifest;
    storagePrefix?: string;
    repositoryUrl?: string;
    author?: string;
  }

  export interface NotificationEmpfaengerInfo {
    uuid: string;
    vollerName: string;
    benutzername: string;
    email: string;
    preferredLocale: UnterstuetzteSprache;
  }

  export interface NotificationPayload {
    eventType: string;
    title: string;
    message: string;
    linkPath?: string;
    priority?: NotificationPrioritaet;
    recipientUserUuids?: string[];
    channels?: string[];
    metadata?: Record<string, unknown>;
  }

  export interface NotificationDispatchEvent {
    eventType: string;
    title: string;
    message: string;
    linkPath?: string;
    priority: NotificationPrioritaet;
    sourcePluginId: string;
    spaceId?: string;
    recipients: NotificationEmpfaengerInfo[];
    metadata: Record<string, unknown>;
    createdAt: string;
  }

  export interface NotificationChannelErgebnis {
    channelId: string;
    providerPluginId: string;
    status: 'sent' | 'skipped' | 'failed';
    delivered: number;
    error?: string;
  }

  export interface NotificationDispatchErgebnis {
    notificationIds: string[];
    recipientCount: number;
    channelResults: NotificationChannelErgebnis[];
  }

  export interface PluginNotificationChannelInfo {
    id: string;
    label: string;
    description?: string;
    providerPluginId: string;
    aktiv: boolean;
  }

  export interface PluginNotificationScope {
    send(payload: NotificationPayload): Promise<NotificationDispatchErgebnis>;
    listChannels(): Promise<PluginNotificationChannelInfo[]>;
  }

  export interface VerfuegbaresFachModulInfo {
    pluginId: PluginId;
    version: string;
    manifest: PluginManifest;
  }

  export interface PluginCoreOrgScope {
    listSpaces(optionen?: {
      parentSpaceId?: string | null;
      rootSpaceId?: string;
      includeArchived?: boolean;
      includeLocked?: boolean;
    }): Promise<SpaceKontext[]>;
    getSpaceTree(
      rootOrSpaceId: string,
      optionen?: { includeArchived?: boolean }
    ): Promise<SpaceKontext[]>;
    findSpace?(spaceId: string): Promise<SpaceKontext | null>;
    createSpace(input: {
      parentSpaceId?: string | null;
      slug: string;
      name: string;
      kind?: SpaceKind;
      description?: string;
      accentColor?: string;
      visibility?: SpaceVisibility;
      joinPolicy?: SpaceJoinPolicy;
      memberListVisibility?: SpaceMemberListVisibility;
      inheritParentAdmins?: boolean;
      storageMode?: SpaceStorageMode;
      metadata?: Record<string, unknown>;
    }): Promise<SpaceKontext>;
    updateSpace(
      spaceId: string,
      patch: {
        name?: string;
        kind?: SpaceKind;
        description?: string;
        accentColor?: string;
        visibility?: SpaceVisibility;
        joinPolicy?: SpaceJoinPolicy;
        memberListVisibility?: SpaceMemberListVisibility;
        inheritParentAdmins?: boolean;
        metadata?: Record<string, unknown>;
      }
    ): Promise<SpaceKontext | null>;
    moveSpace(spaceId: string, newParentSpaceId: string | null): Promise<SpaceKontext | null>;
    setSpaceStatus(spaceId: string, status: 'ACTIVE' | 'ARCHIVED'): Promise<SpaceKontext | null>;
    listSpaceMembers(
      spaceId: string
    ): Promise<Array<SpaceMitgliedschaft & { user: BenutzerKonto }>>;
    upsertSpaceMembership(input: {
      userUuid: string;
      spaceId: string;
      role: SpaceRolle;
      tags?: string[];
      status?: MitgliedschaftStatus;
    }): Promise<SpaceMitgliedschaft>;
    removeSpaceMembership(spaceId: string, userUuid: string): Promise<boolean>;
    createInvitation(input: {
      spaceId: string;
      role?: SpaceRolle;
      tags?: string[];
      alsoJoinRoot?: boolean;
      zielEmail?: string;
      bestaetigungErforderlich?: boolean;
      gueltigBis: string;
    }): Promise<{ einladung: EinladungEintrag; token: string; pfad: string }>;
    listInvitations(spaceId: string): Promise<EinladungEintrag[]>;
    revokeInvitation(invitationId: string): Promise<boolean>;
    listAvailableModules(): Promise<VerfuegbaresFachModulInfo[]>;
    listScopeModules(scopeTyp: ScopeTyp, scopeId: string): Promise<PluginId[]>;
    setScopeModuleEnabled(
      scopeTyp: ScopeTyp,
      scopeId: string,
      pluginId: PluginId,
      enabled: boolean
    ): Promise<void>;
  }

  export interface PluginCoreUsersScope {
    listUsers(): Promise<BenutzerKonto[]>;
    findUser(userUuid: string): Promise<BenutzerKonto | null>;
    createUser(input: {
      benutzername: string;
      vollerName: string;
      email: string;
      passwort: string;
      istSysadmin?: boolean;
      metadata?: Record<string, unknown>;
    }): Promise<BenutzerKonto>;
    updateUser(
      userUuid: string,
      patch: {
        vollerName?: string;
        email?: string;
        istSysadmin?: boolean;
        accountStatus?: BenutzerAccountStatus;
        metadata?: Record<string, unknown>;
      }
    ): Promise<BenutzerKonto | null>;
    createPasswordResetToken(
      userUuid: string,
      expiresInHours?: number
    ): Promise<{ token: string; gueltigBis: string }>;
    deleteUser(userUuid: string): Promise<boolean>;
    getRegistrationMode(): Promise<RegistrierungsModus>;
    setRegistrationMode(mode: RegistrierungsModus): Promise<RegistrierungsModus>;
  }

  export interface AnalyticsRollupPunkt {
    bucketDate: string;
    scopeKey: string;
    pluginId: string;
    metricKey: string;
    eventCount: number;
    uniqueActors: number | null;
    suppressed: boolean;
  }

  export interface PluginCoreAnalyticsScope {
    queryRollups(params: {
      scopeKey?: string;
      pluginId?: string;
      fromDate: string;
      toDate: string;
    }): Promise<AnalyticsRollupPunkt[]>;
    getAnalyticsEnabled?(): Promise<boolean>;
    setAnalyticsEnabled?(enabled: boolean): Promise<boolean>;
  }

  export interface PluginCoreAdminScope {
    org?: PluginCoreOrgScope;
    users?: PluginCoreUsersScope;
    analytics?: PluginCoreAnalyticsScope;
  }

  export interface PluginLaufzeitKontext {
    pluginId: PluginId;
    activeScope: ActiveScope;
    space: SpaceKontext | null;
    spaceBreadcrumbs: SpaceBreadcrumbEintrag[];
    effectiveRole: SpaceRolle | null;
    user: BenutzerKonto;
    userTags: string[];
    memberSpaces: readonly MemberSpaceSummary[];
    isReadOnly: boolean;
    lockInfo?: SpaceLockInfo | null;
    activeView: string;
    navigateToView: (routeSegment: string) => void;
    locale: UnterstuetzteSprache;
    apiBaseUrl: string;
    apiFetch: (subPfad: string, init?: RequestInit) => Promise<Response>;
  }

  export interface PluginAnsichtProps {
    ctx: PluginLaufzeitKontext;
  }

  export interface PluginSettingsPanelProps {
    panelId: string;
    target: SettingsPanelZiel;
    space: SpaceKontext | null;
    spaceBreadcrumbs?: SpaceBreadcrumbEintrag[];
    effectiveRole?: SpaceRolle | null;
    isReadOnly?: boolean;
    lockInfo?: SpaceLockInfo | null;
    user: BenutzerKonto;
    locale: UnterstuetzteSprache;
    apiFetch: (subPfad: string, init?: RequestInit) => Promise<Response>;
    onContextRefresh: () => Promise<void>;
  }

  export interface SidelinePlugin {
    manifest: PluginManifest;
    HauptAnsicht?: ComponentType<PluginAnsichtProps>;
    OeffentlicheAnsicht?: ComponentType<{ token: string; locale: UnterstuetzteSprache }>;
    SettingsPanel?: ComponentType<PluginSettingsPanelProps>;
  }

  export interface PluginSqlMigration {
    name: string;
    sql: string;
  }

  export interface PluginDbScope {
    readonly schemaName: string;
    query<T = Record<string, unknown>>(
      sql: string,
      params?: unknown[]
    ): Promise<{ rows: T[]; rowCount: number }>;
  }

  export interface PluginBackendAnfrage {
    method: string;
    path: string;
    scope: 'user' | 'space' | 'system';
    params: Record<string, string>;
    query: Record<string, unknown>;
    body: unknown;
  }

  export interface PluginBackendAntwort {
    status: number;
    body: unknown;
  }

  export interface PluginBackendKontext {
    pluginId: PluginId;
    manifest: PluginManifest;
    db: PluginDbScope;
    notifications?: PluginNotificationScope;
    coreAdmin?: PluginCoreAdminScope;
    user: BenutzerKonto;
    locale: UnterstuetzteSprache;
    activeScope: ActiveScope;
    space: SpaceKontext | null;
    spaceBreadcrumbs: SpaceBreadcrumbEintrag[];
    effectiveRole: SpaceRolle | null;
    userTags: string[];
    memberSpaces: readonly MemberSpaceSummary[];
    isReadOnly: boolean;
    lockInfo?: SpaceLockInfo | null;
    hasPermission(permission: PluginPermission): boolean;
    hasApprovedCapability(capability: PrivilegiertePluginPermission): boolean;
  }

  export interface SidelineBackendPlugin {
    manifest: PluginManifest;
    migrations?: PluginSqlMigration[];
    handleRequest?: (
      req: PluginBackendAnfrage,
      ctx: PluginBackendKontext
    ) => Promise<PluginBackendAntwort>;
  }

  export function definierePlugin(plugin: SidelinePlugin): SidelinePlugin;
  export function definiereBackendPlugin(plugin: SidelineBackendPlugin): SidelineBackendPlugin;
}
