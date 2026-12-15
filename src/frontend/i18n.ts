import type {
  BenutzerAccountStatus,
  PluginCatalogCategory,
  PluginNavigationSection,
  ProfilSichtbarkeit,
  RegistrierungsModus,
  SpaceJoinPolicy,
  SpaceKind,
  SpaceMemberListVisibility,
  SpaceRolle,
  SpaceStatus,
  SpaceVisibility,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';

export function istEnglisch(locale: UnterstuetzteSprache): boolean {
  return locale === 'en';
}

export function tText(locale: UnterstuetzteSprache, de: string, en: string): string {
  return locale === 'en' ? en : de;
}

export function spaceKindLabel(kind: SpaceKind, locale: UnterstuetzteSprache): string {
  const mapDe: Record<SpaceKind, string> = {
    club: 'Verein',
    department: 'Abteilung / Sparte',
    team: 'Team',
    unit: 'Unit / Positionsgruppe',
    event: 'Event / Camp',
    group: 'Gruppe',
    project: 'Projekt',
  };
  const mapEn: Record<SpaceKind, string> = {
    club: 'Club',
    department: 'Department',
    team: 'Team',
    unit: 'Unit',
    event: 'Event / Camp',
    group: 'Group',
    project: 'Project',
  };
  return locale === 'en' ? mapEn[kind] : mapDe[kind];
}

export function spaceRolleLabel(role: SpaceRolle, locale: UnterstuetzteSprache): string {
  if (locale === 'en') {
    if (role === 'SPACE_ADMIN') return 'Space Admin';
    if (role === 'STAFF') return 'Staff / Coach';
    if (role === 'GUEST') return 'Guest (Read-only)';
    return 'Member';
  }
  if (role === 'SPACE_ADMIN') return 'Space-Admin';
  if (role === 'STAFF') return 'Trainer / Staff';
  if (role === 'GUEST') return 'Gast (Lesend)';
  return 'Mitglied';
}

export function spaceStatusLabel(status: SpaceStatus, locale: UnterstuetzteSprache): string {
  if (locale === 'en') {
    if (status === 'ARCHIVED') return 'Archived';
    if (status === 'LOCKED') return 'Locked';
    return 'Active';
  }
  if (status === 'ARCHIVED') return 'Archiviert';
  if (status === 'LOCKED') return 'Gesperrt';
  return 'Aktiv';
}

export function spaceVisibilityLabel(
  visibility: SpaceVisibility,
  locale: UnterstuetzteSprache
): string {
  if (locale === 'en') {
    if (visibility === 'public') return 'Public';
    if (visibility === 'org') return 'Organization';
    return 'Private';
  }
  if (visibility === 'public') return 'Öffentlich';
  if (visibility === 'org') return 'Organisation';
  return 'Privat';
}

export function joinPolicyLabel(policy: SpaceJoinPolicy, locale: UnterstuetzteSprache): string {
  if (locale === 'en') {
    if (policy === 'open') return 'Open join';
    if (policy === 'approval') return 'Request & approval';
    return 'Invite only';
  }
  if (policy === 'open') return 'Offener Beitritt';
  if (policy === 'approval') return 'Anfrage & Freigabe';
  return 'Nur per Einladung';
}

export function memberListVisibilityLabel(
  visibility: SpaceMemberListVisibility,
  locale: UnterstuetzteSprache
): string {
  if (locale === 'en') {
    return visibility === 'admins_only' ? 'Space admins only' : 'All space members';
  }
  return visibility === 'admins_only' ? 'Nur Space-Admins' : 'Alle Space-Mitglieder';
}

export function catalogCategoryLabel(
  category: PluginCatalogCategory,
  locale: UnterstuetzteSprache
): string {
  const mapDe: Record<PluginCatalogCategory, string> = {
    core: 'System / Core',
    dev: 'Entwicklung',
    tactics: 'Taktik & Analyse',
    creation: 'Erstellung',
    organisation: 'Organisation',
    community: 'Community',
    data: 'Datenpakete',
  };
  const mapEn: Record<PluginCatalogCategory, string> = {
    core: 'Core',
    dev: 'Development',
    tactics: 'Tactics & Analysis',
    creation: 'Creation',
    organisation: 'Organisation',
    community: 'Community',
    data: 'Data Packs',
  };
  return locale === 'en' ? mapEn[category] : mapDe[category];
}

export function navigationSectionLabel(
  section: PluginNavigationSection | undefined,
  locale: UnterstuetzteSprache
): string {
  if (!section) return tText(locale, 'Allgemein', 'General');
  const mapDe: Record<PluginNavigationSection, string> = {
    overview: 'Übersicht',
    organisation: 'Organisation',
    tactics: 'Taktik',
    creation: 'Erstellung',
    members: 'Mitglieder',
    community: 'Community',
    tools: 'Werkzeuge',
  };
  const mapEn: Record<PluginNavigationSection, string> = {
    overview: 'Overview',
    organisation: 'Organisation',
    tactics: 'Tactics',
    creation: 'Creation',
    members: 'Members',
    community: 'Community',
    tools: 'Tools',
  };
  return locale === 'en' ? mapEn[section] : mapDe[section];
}

export function accountStatusLabel(
  status: BenutzerAccountStatus,
  locale: UnterstuetzteSprache
): string {
  if (locale === 'en') {
    if (status === 'SUSPENDED') return 'Suspended';
    if (status === 'DELETED') return 'Deleted';
    return 'Active';
  }
  if (status === 'SUSPENDED') return 'Gesperrt';
  if (status === 'DELETED') return 'Gelöscht';
  return 'Aktiv';
}

export function profilSichtbarkeitLabel(
  visibility: ProfilSichtbarkeit,
  locale: UnterstuetzteSprache
): string {
  if (locale === 'en') {
    if (visibility === 'public') return 'Public';
    if (visibility === 'authenticated') return 'Members';
    return 'Private';
  }
  if (visibility === 'public') return 'Öffentlich';
  if (visibility === 'authenticated') return 'Angemeldet';
  return 'Privat';
}

export function registrierungsModusLabel(
  mode: RegistrierungsModus,
  locale: UnterstuetzteSprache
): string {
  if (locale === 'en') {
    if (mode === 'open') return 'Open Registration';
    if (mode === 'closed') return 'Closed';
    return 'Invite Only';
  }
  if (mode === 'open') return 'Offene Registrierung';
  if (mode === 'closed') return 'Geschlossen';
  return 'Nur per Einladung';
}

export function formatDatum(iso: string, locale: UnterstuetzteSprache): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDatumZeit(iso: string, locale: UnterstuetzteSprache): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
