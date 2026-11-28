import type { ClubRolle, TeamRolle, UnterstuetzteSprache } from '@sidelineos/plugin-sdk';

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

export function formatDatum(iso: string, locale: UnterstuetzteSprache): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
