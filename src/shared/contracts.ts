import type {
  BenutzerAccountStatus,
  BenutzerKonto,
  ClubKontext,
  ClubMitgliedschaft,
  ClubRolle,
  ClubSpeicherStatus,
  EinladungEintrag,
  MitgliedschaftStatus,
  NotificationDispatchErgebnis,
  PluginNotificationChannelInfo,
  ProfilSichtbarkeit,
  RegistrierungsModus,
  TeamKontext,
  TeamMitgliedschaft,
  TeamRolle,
} from '@sidelineos/plugin-sdk';

export interface TeamUebersichtEintrag extends TeamKontext {
  mitgliederAnzahl: number;
  kannBearbeiten: boolean;
}

export interface TeamsAntwortDTO {
  club: ClubKontext;
  teams: TeamUebersichtEintrag[];
  istClubAdmin: boolean;
  verwalteteTeamIds: string[];
}

export interface TeamMitgliedZuordnungDTO {
  teamId: string;
  teamName: string;
  teamStatus: TeamKontext['status'];
  akzentFarbe: string;
  rolle: TeamRolle;
  groups: string[];
  status: MitgliedschaftStatus;
}

export interface ClubMitgliedMitTeamsDTO {
  mitgliedschaft: ClubMitgliedschaft;
  user: Pick<BenutzerKonto, 'uuid' | 'benutzername' | 'vollerName' | 'email' | 'erstelltAm'>;
  teams: TeamMitgliedZuordnungDTO[];
  istLetzterAktiverClubAdmin: boolean;
}

export interface ClubMitgliederAntwortDTO {
  clubId: string;
  aktiverClubAdminAnzahl: number;
  members: ClubMitgliedMitTeamsDTO[];
  teams: TeamKontext[];
  unterstuetztDirekteEntfernung: boolean;
}

export interface TeamMitgliedEintragDTO {
  id: string;
  userUuid: string;
  teamId: string;
  rolle: TeamRolle;
  groups: string[];
  status: MitgliedschaftStatus;
  beigetretenAm: string;
  user: Pick<BenutzerKonto, 'uuid' | 'benutzername' | 'vollerName' | 'email'>;
}

export interface TeamMitgliederAntwortDTO {
  clubId: string;
  istClubAdmin: boolean;
  teams: TeamKontext[];
  membersByTeam: Record<string, TeamMitgliedEintragDTO[]>;
  unterstuetztDirekteEntfernung: boolean;
}

export interface GruppenVorlageDTO {
  id: string;
  clubId: string | null;
  name: string;
  groups: string[];
  vordefiniert: boolean;
  erstelltAm?: string;
}

export interface EinladungenAntwortDTO {
  clubId: string;
  istClubAdmin: boolean;
  verwalteteTeamIds: string[];
  invitations: EinladungEintrag[];
  teams: TeamKontext[];
  notificationChannels: PluginNotificationChannelInfo[];
  smtpAktiv: boolean;
}

export interface EinladungErstellenAntwortDTO {
  einladung: EinladungEintrag;
  token: string;
  pfad: string;
  notification?: NotificationDispatchErgebnis | null;
}

export interface ClubModulEintragDTO {
  pluginId: string;
  name: string;
  kurzbeschreibung: string;
  version: string;
  scopes: Array<'user' | 'club' | 'team' | 'global'>;
  clubAktiv: boolean;
  teamAktivMap: Record<string, boolean>;
  quelle: 'core' | 'runtime-discovery' | 'plugin-settings';
}

export interface ClubModuleAntwortDTO {
  clubId: string;
  teams: TeamKontext[];
  modules: ClubModulEintragDTO[];
  coreSteuerungAktiv: boolean;
  hinweisCode?: 'CORE_SCOPE_MODULES_UNAVAILABLE' | null;
}

/** Strikte Metadaten-only-Ansicht für Sysadmins (#23) — keinerlei Vereinsinhalte. */
export interface SystemClubMetadatenDTO {
  id: string;
  slug: string;
  name: string;
  teamCount: number;
  activeTeamCount: number;
  archivedTeamCount: number;
  speicher: ClubSpeicherStatus;
  erstelltAm: string;
}

export interface SystemClubsAntwortDTO {
  clubs: SystemClubMetadatenDTO[];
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

export interface SystemClubErstellenAntwortDTO {
  club: SystemClubMetadatenDTO;
  initialAdmin: {
    uuid: string;
    benutzername: string;
    vollerName: string;
    email: string;
    neuAngelegt: boolean;
  } | null;
}

export const STANDARD_GRUPPEN_VORLAGEN: readonly GruppenVorlageDTO[] = [
  {
    id: 'preset-american-football',
    clubId: null,
    name: 'American Football',
    groups: ['Offense', 'Defense', 'Special Teams', 'O-Line', 'D-Line', 'Skill', 'Coaches'],
    vordefiniert: true,
  },
  {
    id: 'preset-fussball',
    clubId: null,
    name: 'Fußball',
    groups: ['Torwart', 'Abwehr', 'Mittelfeld', 'Sturm', 'Trainerstab'],
    vordefiniert: true,
  },
  {
    id: 'preset-basketball',
    clubId: null,
    name: 'Basketball / Hallensport',
    groups: ['Guards', 'Forwards', 'Center', 'U19', 'Coaches'],
    vordefiniert: true,
  },
  {
    id: 'preset-verein',
    clubId: null,
    name: 'Vereinsorganisation',
    groups: ['Vorstand', 'Jugendleitung', 'Kassenwart', 'Orga-Team', 'Schiedsrichter'],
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

export function normalisiereClubRolle(wert: unknown): ClubRolle | null {
  if (wert === 'CLUB_ADMIN') return 'CLUB_ADMIN';
  if (wert === 'CLUB_MEMBER' || wert === 'MEMBER') return 'CLUB_MEMBER';
  return null;
}

export function istGueltigeTeamRolle(wert: unknown): wert is TeamRolle {
  return wert === 'TEAM_ADMIN' || wert === 'STAFF' || wert === 'MEMBER';
}

export function istGueltigerMitgliedschaftStatus(wert: unknown): wert is MitgliedschaftStatus {
  return wert === 'ACTIVE' || wert === 'PENDING' || wert === 'SUSPENDED';
}

export function istGueltigerScopeTyp(wert: unknown): wert is 'club' | 'team' {
  return wert === 'club' || wert === 'team';
}

export function istGueltigerRegistrierungsModus(wert: unknown): wert is RegistrierungsModus {
  return wert === 'open' || wert === 'invite_only' || wert === 'closed';
}

export function istGueltigerAccountStatus(wert: unknown): wert is 'ACTIVE' | 'SUSPENDED' {
  return wert === 'ACTIVE' || wert === 'SUSPENDED';
}

export function bereinigeGruppen(eingabe: unknown): string[] {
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

export function teileTeamMitgliedschaft(
  m: TeamMitgliedschaft,
  team: TeamKontext
): TeamMitgliedZuordnungDTO {
  return {
    teamId: team.id,
    teamName: team.name,
    teamStatus: team.status,
    akzentFarbe: team.akzentFarbe,
    rolle: m.rolle,
    groups: [...m.groups],
    status: m.status,
  };
}
