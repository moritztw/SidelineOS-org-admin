import type {
  AnalyticsRollupPunkt,
  BenutzerAccountStatus,
  BenutzerKonto,
  EinladungEintrag,
  MitgliedschaftStatus,
  NotificationDispatchErgebnis,
  PluginCatalogCategory,
  PluginNavigationSection,
  PluginNotificationChannelInfo,
  ProfilSichtbarkeit,
  RegistrierungsModus,
  SpaceBreadcrumbEintrag,
  SpaceJoinPolicy,
  SpaceKind,
  SpaceKontext,
  SpaceMemberListVisibility,
  SpaceMitgliedschaft,
  SpaceRolle,
  SpaceStatus,
  SpaceTiefe,
  SpaceVisibility,
} from '@sidelineos/plugin-sdk';

export interface SpaceAllgemeinAntwortDTO {
  space: SpaceKontext;
  breadcrumbs: SpaceBreadcrumbEintrag[];
  effectiveRole: SpaceRolle | null;
  isReadOnly: boolean;
  kannBearbeiten: boolean;
  kannArchivieren: boolean;
  parentSpaceName: string | null;
  storagePoolSourceName: string | null;
}

export interface UnterSpaceEintragDTO extends SpaceKontext {
  mitgliederAnzahl: number;
  direkteKinderAnzahl: number;
  teilbaumHoehe: number;
  kannBearbeiten: boolean;
  kannVerschieben: boolean;
}

export interface VerschiebeZielDTO {
  id: string;
  name: string;
  kind: SpaceKind;
  depth: SpaceTiefe;
  pfadLabel: string;
}

export interface UnterSpacesAntwortDTO {
  space: SpaceKontext;
  children: UnterSpaceEintragDTO[];
  maxDepth: 3;
  kannUnterSpaceAnlegen: boolean;
  isReadOnly: boolean;
  moeglicheVerschiebeZiele: VerschiebeZielDTO[];
}

export interface KindSpaceZuordnungDTO {
  spaceId: string;
  spaceName: string;
  spaceKind: SpaceKind;
  spaceStatus: SpaceStatus;
  accentColor: string;
  role: SpaceRolle;
  tags: string[];
  status: MitgliedschaftStatus;
}

export interface SpaceMitgliedEintragDTO {
  mitgliedschaft: SpaceMitgliedschaft;
  user: Pick<BenutzerKonto, 'uuid' | 'benutzername' | 'vollerName' | 'email' | 'erstelltAm'>;
  kindSpaces: KindSpaceZuordnungDTO[];
  istLetzterAktiverSpaceAdmin: boolean;
}

export interface SpaceMitgliederAntwortDTO {
  space: SpaceKontext;
  aktiverSpaceAdminAnzahl: number;
  members: SpaceMitgliedEintragDTO[];
  verwalteteKindSpaces: SpaceKontext[];
  isReadOnly: boolean;
}

export interface TagVorlageDTO {
  id: string;
  spaceId: string | null;
  name: string;
  tags: string[];
  vordefiniert: boolean;
  erstelltAm?: string;
}

export interface EinladungenAntwortDTO {
  space: SpaceKontext;
  zielSpaces: SpaceKontext[];
  invitations: EinladungEintrag[];
  notificationChannels: PluginNotificationChannelInfo[];
  smtpAktiv: boolean;
  isReadOnly: boolean;
}

export interface EinladungErstellenAntwortDTO {
  einladung: EinladungEintrag;
  token: string;
  pfad: string;
  notification?: NotificationDispatchErgebnis | null;
}

export interface SpaceModulEintragDTO {
  pluginId: string;
  name: string;
  kurzbeschreibung: string;
  version: string;
  catalogCategory: PluginCatalogCategory;
  navigationSection?: PluginNavigationSection;
  scopes: Array<'user' | 'space' | 'global'>;
  spaceAktiv: boolean;
  kindAktivMap: Record<string, boolean>;
  quelle: 'core' | 'plugin-settings';
}

export interface SpaceModuleAntwortDTO {
  space: SpaceKontext;
  kindSpaces: SpaceKontext[];
  modules: SpaceModulEintragDTO[];
  coreSteuerungAktiv: boolean;
  isReadOnly: boolean;
  hinweisCode?: 'CORE_SCOPE_MODULES_UNAVAILABLE' | null;
}

/** Strikte Metadaten-only-Ansicht für Sysadmins — keinerlei fachliche Space-Inhalte. */
export interface SystemSpaceMetadatenDTO {
  id: string;
  slug: string;
  name: string;
  kind: SpaceKind;
  status: SpaceStatus;
  accentColor: string;
  visibility: SpaceVisibility;
  lockOwnerNode?: string | null;
  lockExpiresAt?: string | null;
  childSpaceCount: number;
  activeChildCount: number;
  archivedChildCount: number;
  lockedChildCount: number;
  storageNodeId: string;
  storageQuotaBytes: number | null;
  storageUsedBytes: number;
  storageSoftLimitPercent: number;
  createdAt: string;
}

export interface SystemSpacesAntwortDTO {
  spaces: SystemSpaceMetadatenDTO[];
}

export interface SystemSpaceErstellenAntwortDTO {
  space: SystemSpaceMetadatenDTO;
  initialAdmin: {
    uuid: string;
    benutzername: string;
    vollerName: string;
    email: string;
    neuAngelegt: boolean;
  } | null;
}

export interface SystemBenutzerEintragDTO {
  uuid: string;
  benutzername: string;
  vollerName: string;
  email: string;
  istSysadmin: boolean;
  accountStatus: BenutzerAccountStatus;
  profileVisibility: ProfilSichtbarkeit;
  erstelltAm: string;
  istEigenesKonto: boolean;
  istLetzterAktiverSysadmin: boolean;
}

export type SystemBenutzerAuswahlDTO = Pick<
  SystemBenutzerEintragDTO,
  'uuid' | 'benutzername' | 'vollerName' | 'email' | 'istSysadmin'
>;

export interface SystemBenutzerAntwortDTO {
  users: SystemBenutzerEintragDTO[];
  aktiverSysadminAnzahl: number;
  registrationMode: RegistrierungsModus;
}

export interface SystemRegistrierungsModusAntwortDTO {
  mode: RegistrierungsModus;
}

export interface SystemPasswordResetAntwortDTO {
  userUuid: string;
  token: string;
  gueltigBis: string;
  resetEndpoint: string;
}

export interface SystemAnalyticsScopeOptionDTO {
  scopeKey: string;
  label: string;
}

export interface SystemAnalyticsAntwortDTO {
  fromDate: string;
  toDate: string;
  scopeKey: string;
  pluginId: string;
  analyticsEnabled: boolean | null;
  kannToggleSteuern: boolean;
  rollups: AnalyticsRollupPunkt[];
  gesamtEreignisse: number;
  unterdrueckteZeilen: number;
  verfuegbareScopes: SystemAnalyticsScopeOptionDTO[];
  verfuegbarePlugins: string[];
}

export const SPACE_KINDS: readonly SpaceKind[] = [
  'club',
  'department',
  'team',
  'unit',
  'event',
  'group',
  'project',
];

export const SPACE_ROLLEN: readonly SpaceRolle[] = ['SPACE_ADMIN', 'STAFF', 'MEMBER', 'GUEST'];

export const STANDARD_TAG_VORLAGEN: readonly TagVorlageDTO[] = [
  {
    id: 'preset-american-football',
    spaceId: null,
    name: 'American Football',
    tags: ['Offense', 'Defense', 'Special Teams', 'O-Line', 'D-Line', 'Skill', 'Coaches'],
    vordefiniert: true,
  },
  {
    id: 'preset-fussball',
    spaceId: null,
    name: 'Fußball',
    tags: ['Torwart', 'Abwehr', 'Mittelfeld', 'Sturm', 'Trainerstab'],
    vordefiniert: true,
  },
  {
    id: 'preset-basketball',
    spaceId: null,
    name: 'Basketball / Hallensport',
    tags: ['Guards', 'Forwards', 'Center', 'U19', 'Coaches'],
    vordefiniert: true,
  },
  {
    id: 'preset-verein',
    spaceId: null,
    name: 'Vereinsorganisation',
    tags: ['Vorstand', 'Jugendleitung', 'Kassenwart', 'Orga-Team', 'Schiedsrichter'],
    vordefiniert: true,
  },
];

export const AKZENT_FARBEN_PALETTE: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#2563eb', label: 'Cobalt' },
  { hex: '#16a34a', label: 'Turf' },
  { hex: '#dc2626', label: 'Crimson' },
  { hex: '#0891b2', label: 'Cyan' },
  { hex: '#7c3aed', label: 'Violet' },
  { hex: '#ea580c', label: 'Orange' },
  { hex: '#475569', label: 'Slate' },
];

export function normalisiereSlug(eingabe: string): string {
  const ersetzt = eingabe
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ersetzt.slice(0, 48);
}

export function istGueltigerSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug);
}

export function istGueltigeHexFarbe(wert: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(wert.trim());
}

export function istGueltigerSpaceKind(wert: unknown): wert is SpaceKind {
  return typeof wert === 'string' && (SPACE_KINDS as readonly string[]).includes(wert);
}

export function istGueltigeSpaceRolle(wert: unknown): wert is SpaceRolle {
  return typeof wert === 'string' && (SPACE_ROLLEN as readonly string[]).includes(wert);
}

export function istGueltigeSpaceVisibility(wert: unknown): wert is SpaceVisibility {
  return wert === 'private' || wert === 'org' || wert === 'public';
}

export function istGueltigeJoinPolicy(wert: unknown): wert is SpaceJoinPolicy {
  return wert === 'invite_only' || wert === 'approval' || wert === 'open';
}

export function istGueltigeMemberListVisibility(
  wert: unknown
): wert is SpaceMemberListVisibility {
  return wert === 'members' || wert === 'admins_only';
}

export function istGueltigerMitgliedschaftStatus(wert: unknown): wert is MitgliedschaftStatus {
  return wert === 'ACTIVE' || wert === 'PENDING' || wert === 'SUSPENDED';
}

export function istGueltigerRegistrierungsModus(wert: unknown): wert is RegistrierungsModus {
  return wert === 'open' || wert === 'invite_only' || wert === 'closed';
}

export function istGueltigerAccountStatus(wert: unknown): wert is 'ACTIVE' | 'SUSPENDED' {
  return wert === 'ACTIVE' || wert === 'SUSPENDED';
}

export function bereinigeTags(eingabe: unknown): string[] {
  if (!Array.isArray(eingabe)) return [];
  const gesehen = new Set<string>();
  const ergebnis: string[] = [];
  for (const eintrag of eingabe) {
    if (typeof eintrag !== 'string') continue;
    const sauber = eintrag.trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!sauber) continue;
    const key = sauber.toLowerCase();
    if (gesehen.has(key)) continue;
    gesehen.add(key);
    ergebnis.push(sauber);
    if (ergebnis.length >= 24) break;
  }
  return ergebnis;
}

export function formatiereBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const einheiten = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(einheiten.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const wert = bytes / 1024 ** idx;
  return `${wert >= 100 || idx === 0 ? Math.round(wert) : wert.toFixed(1)} ${einheiten[idx]}`;
}
