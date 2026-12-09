declare module '@sidelineos/plugin-sdk' {
  import type { ComponentType } from 'react';

  export type UnterstuetzteSprache = 'de' | 'en';
  export type PluginId = string;

  /** Rollen auf Vereinsebene (#23). Ein CLUB_ADMIN ist unveränderlich TEAM_ADMIN in allen Teams seines Vereins. */
  export type ClubRolle = 'CLUB_ADMIN' | 'CLUB_MEMBER';

  /** Rollen auf Teamebene (sportartneutral). */
  export type TeamRolle = 'TEAM_ADMIN' | 'STAFF' | 'MEMBER';

  export type MitgliedschaftStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED';

  /** Team-Lebenszyklus (#25): Archivierte Teams bleiben im Lesemodus erhalten. */
  export type TeamStatus = 'ACTIVE' | 'ARCHIVED';

  export type ScopeTyp = 'user' | 'club' | 'team';

  export type BenutzerAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  export type ProfilSichtbarkeit = 'private' | 'authenticated' | 'public';
  export type RegistrierungsModus = 'open' | 'invite_only' | 'closed';

  export type NotificationPrioritaet = 'info' | 'warning' | 'urgent';

  export const SIDELINE_SDK_VERSION: '2.0';
  export type PluginSdkVersion = typeof SIDELINE_SDK_VERSION;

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
    | 'shield';

  export type StandardPluginPermission =
    | 'db:plugin-schema'
    | 'storage:team-rw'
    | 'storage:club-rw'
    | 'notifications:send'
    | 'notifications:channel'
    | 'share:public-links'
    | 'theme:presets'
    | 'ui:account-panel'
    | 'ui:club-panel'
    | 'ui:system-panel';

  export type PrivilegiertePluginPermission =
    | 'storage:provider'
    | 'core:org-manage'
    | 'core:users-manage'
    | 'core:plugins-manage'
    | 'core:storage-quota-manage'
    | 'core:storage-nodes-manage'
    | 'dev:git-install';

  export type PluginPermission = StandardPluginPermission | PrivilegiertePluginPermission;

  export const PRIVILEGIERTE_CAPABILITIES: readonly PrivilegiertePluginPermission[];

  export function istPrivilegierteCapability(
    permission: PluginPermission
  ): permission is PrivilegiertePluginPermission;

  export interface ClubSpeicherStatus {
    nodeId: string;
    quotaBytes: number | null;
    usedBytes: number;
    softLimitPercent: number;
    auslastungProzent: number | null;
    softLimitErreicht: boolean;
    hardLimitErreicht: boolean;
  }

  export type BenutzerSpeicherStatus = ClubSpeicherStatus;

  export interface BenutzerKonto {
    uuid: string;
    benutzername: string;
    vollerName: string;
    email: string;
    istSysadmin: boolean;
    accountStatus?: BenutzerAccountStatus;
    profileVisibility?: ProfilSichtbarkeit;
    speicher?: ClubSpeicherStatus;
    preferredLocale: UnterstuetzteSprache;
    preferredTheme?: string;
    metadata: Record<string, unknown>;
    erstelltAm: string;
  }

  export interface ClubKontext {
    id: string;
    slug: string;
    name: string;
    speicher: ClubSpeicherStatus;
    metadata: Record<string, unknown>;
    erstelltAm: string;
  }

  export interface TeamKontext {
    id: string;
    clubId: string;
    slug: string;
    name: string;
    status: TeamStatus;
    akzentFarbe: string;
    metadata: Record<string, unknown>;
    erstelltAm: string;
  }

  export interface ClubMitgliedschaft {
    id: string;
    userUuid: string;
    clubId: string;
    rolle: ClubRolle;
    status: MitgliedschaftStatus;
    beigetretenAm: string;
  }

  export interface TeamMitgliedschaft {
    id: string;
    userUuid: string;
    teamId: string;
    rolle: TeamRolle;
    groups: string[];
    status: MitgliedschaftStatus;
    beigetretenAm: string;
  }

  export interface EinladungEintrag {
    id: string;
    clubId: string;
    teamId: string | null;
    clubRolle: ClubRolle;
    teamRolle: TeamRolle;
    groups: string[];
    zielEmail?: string;
    bestaetigungErforderlich: boolean;
    gueltigBis: string;
    aktiv: boolean;
    erstelltAm: string;
  }

  export type SidelineCssToken =
    | '--sl-color-scheme'
    | '--sl-bg-canvas'
    | '--sl-bg-topbar'
    | '--sl-bg-surface'
    | '--sl-bg-elevated'
    | '--sl-border'
    | '--sl-border-strong'
    | '--sl-text-heading'
    | '--sl-text-primary'
    | '--sl-text-muted'
    | '--sl-text-subtle'
    | '--sl-accent'
    | '--sl-accent-hover'
    | '--sl-accent-contrast'
    | '--sl-danger'
    | '--sl-danger-text'
    | '--sl-success'
    | '--sl-success-text'
    | '--sl-warning-text';

  export interface PluginThemePreset {
    id: string;
    name: string;
    beschreibung?: string;
    colorScheme: 'dark' | 'light';
    tokens: Partial<Record<SidelineCssToken, string>>;
    overrideTeamAccent?: boolean;
  }

  export type PluginSurfaceTyp = 'app' | 'headless' | 'system';
  export type PluginScopeEbene = 'user' | 'club' | 'team' | 'global';
  export type SettingsPanelZiel = 'account' | 'club' | 'system';

  export interface PluginSidebarItem {
    id: string;
    label: string;
    routeSegment: string;
    requiredClubRoles?: ClubRolle[];
    requiredTeamRoles?: TeamRolle[];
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
    requiredClubRoles?: ClubRolle[];
    requiredTeamRoles?: TeamRolle[];
  }

  export interface PluginNavigationManifest {
    surface: PluginSurfaceTyp;
    scopes: PluginScopeEbene[];
    sidebarGroups?: PluginSidebarGroup[];
    settingsPanels?: PluginSettingsPanelDef[];
  }

  export interface PluginManifest {
    id: PluginId;
    name: string;
    kurzbeschreibung: string;
    version: string;
    sdkVersion: PluginSdkVersion;
    minCoreVersion: string;
    icon: PluginIconName;
    permissions: PluginPermission[];
    navigation: PluginNavigationManifest;
    storagePrefix?: string;
    repositoryUrl?: string;
    author?: string;
    themes?: PluginThemePreset[];
  }

  export interface StorageMultipartPartRef {
    partNumber: number;
    etag: string;
  }

  export interface StoragePresignUploadParams {
    objectPath: string;
    contentType?: string;
    fileSizeBytes?: number;
    expiresInSeconds?: number;
  }

  export interface StoragePresignDownloadParams {
    objectPath: string;
    expiresInSeconds?: number;
  }

  export interface PluginStorageScope {
    readonly prefix: string;
    getSignedUploadUrl(
      params: StoragePresignUploadParams
    ): Promise<{ url: string; key: string; expiresIn: number }>;
    getSignedDownloadUrl(
      params: StoragePresignDownloadParams
    ): Promise<{ url: string; key: string; expiresIn: number }>;
    initiateMultipartUpload(params: {
      objectPath: string;
      contentType?: string;
      fileSizeBytes?: number;
    }): Promise<{ uploadId: string; key: string; maxFileSizeBytes: number }>;
    getSignedMultipartPartUrl(params: {
      objectPath: string;
      uploadId: string;
      partNumber: number;
      expiresInSeconds?: number;
    }): Promise<{ url: string; key: string; partNumber: number; expiresIn: number }>;
    completeMultipartUpload(params: {
      objectPath: string;
      uploadId: string;
      parts: StorageMultipartPartRef[];
    }): Promise<{ key: string; etag?: string; location?: string }>;
    abortMultipartUpload(params: { objectPath: string; uploadId: string }): Promise<void>;
    deleteObject(objectPath: string, estimatedBytes?: number): Promise<void>;
  }

  export interface StorageProviderAdapter {
    readonly providerId: string;
    readonly label: string;
    presignUpload(params: {
      nodeId: string;
      key: string;
      contentType?: string;
      expiresInSeconds: number;
    }): Promise<{ url: string; key: string; expiresIn: number }>;
    presignDownload(params: {
      nodeId: string;
      key: string;
      expiresInSeconds: number;
    }): Promise<{ url: string; key: string; expiresIn: number }>;
    initiateMultipartUpload(params: {
      nodeId: string;
      key: string;
      contentType?: string;
    }): Promise<{ uploadId: string; key: string }>;
    presignMultipartPart(params: {
      nodeId: string;
      key: string;
      uploadId: string;
      partNumber: number;
      expiresInSeconds: number;
    }): Promise<{ url: string; key: string; partNumber: number; expiresIn: number }>;
    completeMultipartUpload(params: {
      nodeId: string;
      key: string;
      uploadId: string;
      parts: StorageMultipartPartRef[];
    }): Promise<{ key: string; etag?: string; location?: string }>;
    abortMultipartUpload(params: { nodeId: string; key: string; uploadId: string }): Promise<void>;
    deleteObject(params: { nodeId: string; key: string }): Promise<void>;
    healthCheck?(nodeId?: string): Promise<{ ok: boolean; nachricht: string }>;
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
    clubId?: string;
    teamId?: string;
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

  export interface PluginNotificationChannelDef {
    id: string;
    label: string;
    description?: string;
    explicitOnly?: boolean;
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
    listClubs(): Promise<ClubKontext[]>;
    createClub(input: {
      slug: string;
      name: string;
      metadata?: Record<string, unknown>;
    }): Promise<ClubKontext>;
    updateClub(
      clubId: string,
      patch: { name?: string; metadata?: Record<string, unknown> }
    ): Promise<ClubKontext | null>;
    listTeams(clubId: string, optionen?: { includeArchived?: boolean }): Promise<TeamKontext[]>;
    createTeam(input: {
      clubId: string;
      slug: string;
      name: string;
      akzentFarbe?: string;
      metadata?: Record<string, unknown>;
    }): Promise<TeamKontext>;
    updateTeam(
      teamId: string,
      patch: { name?: string; akzentFarbe?: string; metadata?: Record<string, unknown> }
    ): Promise<TeamKontext | null>;
    setTeamStatus(teamId: string, status: TeamStatus): Promise<TeamKontext | null>;
    listClubMembers(clubId: string): Promise<Array<ClubMitgliedschaft & { user: BenutzerKonto }>>;
    upsertClubMembership(input: {
      userUuid: string;
      clubId: string;
      rolle: ClubRolle;
      status?: MitgliedschaftStatus;
    }): Promise<ClubMitgliedschaft>;
    /** Optionale Core-Erweiterung (#2): Entfernt Vereinsmitgliedschaft inkl. Team-Zuordnungen ohne Löschen des autarken User-Kontos. */
    removeClubMembership?(clubId: string, userUuid: string): Promise<boolean>;
    listTeamMembers(teamId: string): Promise<Array<TeamMitgliedschaft & { user: BenutzerKonto }>>;
    upsertTeamMembership(input: {
      userUuid: string;
      teamId: string;
      rolle: TeamRolle;
      groups?: string[];
      status?: MitgliedschaftStatus;
    }): Promise<TeamMitgliedschaft>;
    /** Optionale Core-Erweiterung (#2): Entfernt Teammitgliedschaft ohne Vereinsmitgliedschaft oder User-Konto anzutasten. */
    removeTeamMembership?(teamId: string, userUuid: string): Promise<boolean>;
    createInvitation(input: {
      clubId: string;
      teamId?: string | null;
      clubRolle?: ClubRolle;
      teamRolle?: TeamRolle;
      groups?: string[];
      zielEmail?: string;
      bestaetigungErforderlich?: boolean;
      gueltigBis: string;
    }): Promise<{ einladung: EinladungEintrag; token: string; pfad: string }>;
    listInvitations(clubId: string): Promise<EinladungEintrag[]>;
    revokeInvitation(invitationId: string): Promise<boolean>;
    /** Liefert ausschließlich global aktivierte Fachmodule (`surface === 'app'`) für Vereinsadmins (#28). */
    listAvailableModules(): Promise<VerfuegbaresFachModulInfo[]>;
    /** Liest freigeschaltete Module für den eigenen Verein oder eigene Teams (#28). */
    listScopeModules(scopeTyp: ScopeTyp, scopeId: string): Promise<PluginId[]>;
    /** Schaltet ein global aktives Fachmodul für den eigenen Verein oder ein eigenes Team frei/aus (#28). */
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
    /** Erzeugt ein einmaliges Passwort-Reset-Token (Standard: 24h, 1–168h konfigurierbar). */
    createPasswordResetToken(
      userUuid: string,
      expiresInHours?: number
    ): Promise<{ token: string; gueltigBis: string }>;
    /** DSGVO-konforme Löschung (Core schützt aktives Eigenkonto und letzten aktiven Sysadmin). */
    deleteUser(userUuid: string): Promise<boolean>;
    /** Liest den globalen Registrierungs-Modus (`open` | `invite_only` | `closed`). */
    getRegistrationMode(): Promise<RegistrierungsModus>;
    /** Setzt den globalen Registrierungs-Modus (`open` | `invite_only` | `closed`). */
    setRegistrationMode(mode: RegistrierungsModus): Promise<RegistrierungsModus>;
  }

  export interface PluginUpgradeErgebnis {
    pluginId: PluginId;
    version: string;
    previousVersion: string | null;
    approvedCapabilities: PrivilegiertePluginPermission[];
    pendingCapabilities: PrivilegiertePluginPermission[];
    reloadRequired: boolean;
  }

  export interface PluginRollbackErgebnis {
    pluginId: PluginId;
    version: string;
    rolledBackFromVersion: string;
    reloadRequired: boolean;
    dbHinweis: string;
  }

  export interface PluginCorePluginsScope {
    listInstalled(): Promise<
      Array<{
        pluginId: PluginId;
        version: string;
        previousVersion?: string | null;
        enabledGlobally: boolean;
        approvedCapabilities: PrivilegiertePluginPermission[];
        pendingCapabilities?: PrivilegiertePluginPermission[];
        manifest: PluginManifest;
        lastError?: string | null;
      }>
    >;
    setEnabledGlobally(pluginId: PluginId, enabled: boolean): Promise<boolean>;
    setScopeModuleEnabled(
      scopeTyp: ScopeTyp,
      scopeId: string,
      pluginId: PluginId,
      enabled: boolean
    ): Promise<void>;
    listScopeModules(scopeTyp: ScopeTyp, scopeId: string): Promise<PluginId[]>;
    installArchiveBuffer(
      archiveBuffer: Uint8Array,
      sourceLabel?: string
    ): Promise<{ pluginId: PluginId; version: string }>;
    installArchiveUrl(archiveUrl: string): Promise<{ pluginId: PluginId; version: string }>;
    upgradePlugin(
      pluginId: PluginId,
      source: { archiveUrl?: string; archiveBuffer?: Uint8Array; sourceLabel?: string }
    ): Promise<PluginUpgradeErgebnis>;
    rollbackPlugin(pluginId: PluginId): Promise<PluginRollbackErgebnis>;
    uninstall(pluginId: PluginId): Promise<boolean>;
  }

  export interface PluginCoreStorageQuotaScope {
    getClubStorage(clubId: string): Promise<ClubSpeicherStatus | null>;
    setClubQuota(
      clubId: string,
      params: { quotaBytes: number | null; softLimitPercent?: number }
    ): Promise<ClubSpeicherStatus | null>;
    reconcileClubUsage(clubId: string, exactUsedBytes: number): Promise<ClubSpeicherStatus | null>;
  }

  export interface PluginCoreStorageNodesScope {
    getClubNode(clubId: string): Promise<string | null>;
    assignClubNode(clubId: string, nodeId: string): Promise<ClubSpeicherStatus | null>;
  }

  export interface PluginCoreAdminScope {
    org?: PluginCoreOrgScope;
    users?: PluginCoreUsersScope;
    plugins?: PluginCorePluginsScope;
    storageQuota?: PluginCoreStorageQuotaScope;
    storageNodes?: PluginCoreStorageNodesScope;
  }

  export interface PluginLaufzeitKontext {
    pluginId: PluginId;
    club: ClubKontext | null;
    team: TeamKontext | null;
    isReadOnly: boolean;
    clubRolle: ClubRolle | null;
    effektiveTeamRolle: TeamRolle | null;
    user: BenutzerKonto;
    userGroups: string[];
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
    club: ClubKontext | null;
    team: TeamKontext | null;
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
    scope: 'user' | 'team' | 'club' | 'system';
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
    storage?: PluginStorageScope;
    notifications?: PluginNotificationScope;
    coreAdmin?: PluginCoreAdminScope;
    user: BenutzerKonto;
    locale: UnterstuetzteSprache;
    club: ClubKontext | null;
    team: TeamKontext | null;
    isReadOnly: boolean;
    clubRolle: ClubRolle | null;
    effektiveTeamRolle: TeamRolle | null;
    userGroups: string[];
    hasPermission(permission: PluginPermission): boolean;
    hasApprovedCapability(capability: PrivilegiertePluginPermission): boolean;
  }

  export interface PluginPublicKontext {
    pluginId: PluginId;
    manifest: PluginManifest;
    getSignedDownloadUrlForTeam?: (params: {
      teamId: string;
      objectPath: string;
      expiresInSeconds?: number;
    }) => Promise<{ url: string; key: string; expiresIn: number }>;
  }

  export interface SidelineBackendPlugin {
    manifest: PluginManifest;
    migrations?: PluginSqlMigration[];
    storageProvider?: StorageProviderAdapter;
    notificationChannels?: PluginNotificationChannelDef[];
    deliverNotification?: (
      event: NotificationDispatchEvent,
      ctx: { pluginId: PluginId; manifest: PluginManifest; channelId: string; db: PluginDbScope }
    ) => Promise<{ delivered: number; error?: string }>;
    handleRequest?: (
      req: PluginBackendAnfrage,
      ctx: PluginBackendKontext
    ) => Promise<PluginBackendAntwort>;
    handlePublicRequest?: (
      req: Omit<PluginBackendAnfrage, 'params' | 'scope'>,
      db: PluginDbScope,
      publicCtx: PluginPublicKontext
    ) => Promise<PluginBackendAntwort>;
  }

  export function definierePlugin(plugin: SidelinePlugin): SidelinePlugin;
  export function definiereBackendPlugin(plugin: SidelineBackendPlugin): SidelineBackendPlugin;
}
