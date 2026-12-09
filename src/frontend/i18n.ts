import type {
  BenutzerAccountStatus,
  ClubRolle,
  ProfilSichtbarkeit,
  RegistrierungsModus,
  TeamRolle,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';

export function istEnglisch(locale: UnterstuetzteSprache): boolean {
  return locale === 'en';
}

export function tText(locale: UnterstuetzteSprache, de: string, en: string): string {
  return locale === 'en' ? en : de;
}

export function clubRolleLabel(rolle: ClubRolle, locale: UnterstuetzteSprache): string {
  if (locale === 'en') {
    return rolle === 'CLUB_ADMIN' ? 'Club Admin' : 'Club Member';
  }
  return rolle === 'CLUB_ADMIN' ? 'Vereinsadmin' : 'Vereinsmitglied';
}

export function teamRolleLabel(rolle: TeamRolle, locale: UnterstuetzteSprache): string {
  if (locale === 'en') {
    if (rolle === 'TEAM_ADMIN') return 'Team Admin';
    if (rolle === 'STAFF') return 'Staff / Coach';
    return 'Member';
  }
  if (rolle === 'TEAM_ADMIN') return 'Team-Admin';
  if (rolle === 'STAFF') return 'Trainer / Staff';
  return 'Mitglied';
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
