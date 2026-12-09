import type {
  ClubRolle,
  PluginBackendAnfrage,
  PluginBackendAntwort,
  PluginBackendKontext,
  TeamKontext,
} from '@sidelineos/plugin-sdk';
import {
  STANDARD_GRUPPEN_VORLAGEN,
  bereinigeGruppen,
  istGueltigerAccountStatus,
  istGueltigerMitgliedschaftStatus,
  istGueltigerRegistrierungsModus,
  istGueltigerScopeTyp,
  istGueltigerSlug,
  istGueltigeHexFarbe,
  istGueltigeTeamRolle,
  normalisiereClubRolle,
  normalisiereSlug,
  teileTeamMitgliedschaft,
  type ClubMitgliedMitTeamsDTO,
  type ClubModulEintragDTO,
  type GruppenVorlageDTO,
  type SystemBenutzerEintragDTO,
  type SystemClubMetadatenDTO,
  type TeamMitgliedEintragDTO,
  type TeamUebersichtEintrag,
} from '../shared/contracts.ts';

function json(status: number, body: unknown): PluginBackendAntwort {
  return { status, body };
}

function fehler(status: number, nachricht: string, code?: string): PluginBackendAntwort {
  return {
    status,
    body: code ? { fehler: nachricht, code } : { fehler: nachricht },
  };
}

function normalisierePfad(rawPath: string): string {
  const bereinigt = (rawPath || '/').trim().replace(/\/+$/, '');
  if (!bereinigt) return '/';
  return bereinigt.startsWith('/') ? bereinigt : `/${bereinigt}`;
}

function leseObjektBody(body: unknown): Record<string, unknown> {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return {};
}

function parseBoolQuery(wert: unknown, fallback = false): boolean {
  if (typeof wert === 'boolean') return wert;
  if (typeof wert === 'string') {
    const v = wert.trim().toLowerCase();
    if (v === 'true' || v === '1' || v === 'yes') return true;
    if (v === 'false' || v === '0' || v === 'no') return false;
  }
  return fallback;
}

function erzeugeId(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

interface VereinBerechtigung {
  istClubAdmin: boolean;
  verwalteteTeamIds: Set<string>;
  alleTeams: TeamKontext[];
}

/**
 * Ermittelt strikt mandanten- und teamgebundene Rechte innerhalb eines Vereins.
 * Ein TEAM_ADMIN darf ausschließlich Teams bearbeiten/einladen, für die er
 * innerhalb dieses Vereins `TEAM_ADMIN` ist.
 */
async function ermittleVereinBerechtigung(
  clubId: string,
  ctx: PluginBackendKontext
): Promise<VereinBerechtigung> {
  const org = ctx.coreAdmin?.org;
  if (!org) {
    return {
      istClubAdmin: false,
      verwalteteTeamIds: new Set<string>(),
      alleTeams: [],
    };
  }

  const istClubAdmin = ctx.clubRolle === 'CLUB_ADMIN' || ctx.user.istSysadmin;
  const alleTeams = await org.listTeams(clubId, { includeArchived: true });
  const verwalteteTeamIds = new Set<string>();

  if (istClubAdmin) {
    for (const team of alleTeams) {
      verwalteteTeamIds.add(team.id);
    }
    return { istClubAdmin: true, verwalteteTeamIds, alleTeams };
  }

  for (const team of alleTeams) {
    try {
      const mitglieder = await org.listTeamMembers(team.id);
      const eintrag = mitglieder.find((m) => m.userUuid === ctx.user.uuid);
      if (eintrag && eintrag.status === 'ACTIVE' && eintrag.rolle === 'TEAM_ADMIN') {
        verwalteteTeamIds.add(team.id);
      }
    } catch {
      // Kein Zugriff auf fremde Teams
    }
  }

  if (ctx.effektiveTeamRolle === 'TEAM_ADMIN' && ctx.team && ctx.team.clubId === clubId) {
    verwalteteTeamIds.add(ctx.team.id);
  }

  return { istClubAdmin: false, verwalteteTeamIds, alleTeams };
}

function baueSystemClubMetadaten(
  club: {
    id: string;
    slug: string;
    name: string;
    speicher: SystemClubMetadatenDTO['speicher'];
    erstelltAm: string;
  },
  teams: TeamKontext[]
): SystemClubMetadatenDTO {
  const activeTeamCount = teams.filter((t) => t.status === 'ACTIVE').length;
  const archivedTeamCount = teams.filter((t) => t.status === 'ARCHIVED').length;
  return {
    id: club.id,
    slug: club.slug,
    name: club.name,
    teamCount: teams.length,
    activeTeamCount,
    archivedTeamCount,
    speicher: club.speicher,
    erstelltAm: club.erstelltAm,
  };
}

interface GroupTemplateRow {
  id: string;
  club_id: string;
  name: string;
  groups_json: string;
  created_at: string;
}

function istAktiverSysadminKonto(user: {
  istSysadmin: boolean;
  accountStatus?: string;
}): boolean {
  return (
    user.istSysadmin &&
    user.accountStatus !== 'SUSPENDED' &&
    user.accountStatus !== 'DELETED'
  );
}

async function handleSystemScope(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext,
  pfad: string
): Promise<PluginBackendAntwort> {
  if (!ctx.user.istSysadmin) {
    return fehler(403, 'Sysadmin-Berechtigung erforderlich.', 'SYSADMIN_REQUIRED');
  }

  const method = req.method.toUpperCase();

  // ==========================================================================
  // A. Globaler Registrierungsmodus & Benutzerverwaltung (`core:users-manage`)
  // ==========================================================================

  if (pfad === '/registration-mode' || pfad === '/users' || pfad.startsWith('/users/')) {
    if (!ctx.hasApprovedCapability('core:users-manage') || !ctx.coreAdmin?.users) {
      return fehler(
        403,
        'Privilegierte Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_MISSING'
      );
    }

    const usersApi = ctx.coreAdmin.users;

    // GET /system/registration-mode
    if (method === 'GET' && pfad === '/registration-mode') {
      const mode = await usersApi.getRegistrationMode();
      return json(200, { mode });
    }

    // PUT /system/registration-mode
    if (method === 'PUT' && pfad === '/registration-mode') {
      const body = leseObjektBody(req.body);
      if (!istGueltigerRegistrierungsModus(body.mode)) {
        return fehler(
          400,
          'Ungültiger Registrierungsmodus. Erlaubt: invite_only, open oder closed.',
          'INVALID_REGISTRATION_MODE'
        );
      }
      const mode = await usersApi.setRegistrationMode(body.mode);
      return json(200, { mode });
    }

    // GET /system/users — Vollständige Benutzerübersicht für Sysadmins (#31)
    if (method === 'GET' && pfad === '/users') {
      const [alleBenutzer, registrationMode] = await Promise.all([
        usersApi.listUsers(),
        usersApi.getRegistrationMode(),
      ]);
      const aktiverSysadminAnzahl = alleBenutzer.filter(istAktiverSysadminKonto).length;

      const users: SystemBenutzerEintragDTO[] = alleBenutzer.map((u) => {
        const accountStatus = u.accountStatus ?? 'ACTIVE';
        const istAktivSys = istAktiverSysadminKonto({
          istSysadmin: u.istSysadmin,
          accountStatus,
        });
        return {
          uuid: u.uuid,
          benutzername: u.benutzername,
          vollerName: u.vollerName,
          email: u.email,
          istSysadmin: u.istSysadmin,
          accountStatus,
          profileVisibility: u.profileVisibility ?? 'private',
          erstelltAm: u.erstelltAm,
          istEigenesKonto: u.uuid === ctx.user.uuid,
          istLetzterAktiverSysadmin: istAktivSys && aktiverSysadminAnzahl <= 1,
        };
      });

      return json(200, {
        users,
        aktiverSysadminAnzahl,
        registrationMode,
      });
    }

    // POST /system/users/:userUuid/password-reset
    const resetMatch = pfad.match(/^\/users\/([^/]+)\/password-reset$/);
    if (method === 'POST' && resetMatch) {
      const userUuid = decodeURIComponent(resetMatch[1]);
      const ziel = await usersApi.findUser(userUuid);
      if (!ziel) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }

      const body = leseObjektBody(req.body);
      let expiresInHours = 24;
      if (body.expiresInHours !== undefined) {
        if (
          typeof body.expiresInHours !== 'number' ||
          !Number.isFinite(body.expiresInHours) ||
          body.expiresInHours < 1 ||
          body.expiresInHours > 168
        ) {
          return fehler(
            400,
            'Gültigkeitsdauer (expiresInHours) muss zwischen 1 und 168 Stunden liegen.',
            'INVALID_EXPIRY'
          );
        }
        expiresInHours = Math.floor(body.expiresInHours);
      }

      const ergebnis = await usersApi.createPasswordResetToken(userUuid, expiresInHours);
      return json(201, {
        userUuid,
        token: ergebnis.token,
        gueltigBis: ergebnis.gueltigBis,
        resetEndpoint: '/api/v2/auth/reset-password',
      });
    }

    // PATCH /system/users/:userUuid — Konto sperren/reaktivieren, Sysadmin-Status oder Stammdaten ändern
    const patchUserMatch = pfad.match(/^\/users\/([^/]+)$/);
    if (method === 'PATCH' && patchUserMatch) {
      const userUuid = decodeURIComponent(patchUserMatch[1]);
      const ziel = await usersApi.findUser(userUuid);
      if (!ziel) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }

      const body = leseObjektBody(req.body);
      const patch: {
        vollerName?: string;
        email?: string;
        istSysadmin?: boolean;
        accountStatus?: 'ACTIVE' | 'SUSPENDED';
        metadata?: Record<string, unknown>;
      } = {};

      if (body.vollerName !== undefined) {
        const vollerName = typeof body.vollerName === 'string' ? body.vollerName.trim() : '';
        if (vollerName.length < 2 || vollerName.length > 80) {
          return fehler(400, 'Voller Name muss zwischen 2 und 80 Zeichen lang sein.');
        }
        patch.vollerName = vollerName;
      }

      if (body.email !== undefined) {
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return fehler(400, 'Bitte eine gültige E-Mail-Adresse angeben.');
        }
        patch.email = email;
      }

      if (body.istSysadmin !== undefined) {
        if (typeof body.istSysadmin !== 'boolean') {
          return fehler(400, 'istSysadmin muss ein Wahrheitswert (boolean) sein.');
        }
        patch.istSysadmin = body.istSysadmin;
      }

      if (body.accountStatus !== undefined) {
        if (!istGueltigerAccountStatus(body.accountStatus)) {
          return fehler(400, 'accountStatus muss "ACTIVE" oder "SUSPENDED" sein.');
        }
        patch.accountStatus = body.accountStatus;
      }

      if (
        body.metadata !== undefined &&
        typeof body.metadata === 'object' &&
        body.metadata !== null &&
        !Array.isArray(body.metadata)
      ) {
        patch.metadata = body.metadata as Record<string, unknown>;
      }

      if (Object.keys(patch).length === 0) {
        return fehler(400, 'Keine gültigen Änderungen angegeben.');
      }

      if (userUuid === ctx.user.uuid && patch.accountStatus === 'SUSPENDED') {
        return fehler(
          409,
          'Das eigene aktive Sysadmin-Konto kann nicht gesperrt werden.',
          'SELF_SUSPEND_BLOCKED'
        );
      }

      const alleBenutzer = await usersApi.listUsers();
      const aktiverSysadminAnzahl = alleBenutzer.filter(istAktiverSysadminKonto).length;
      const zielIstAktiverSysadmin = istAktiverSysadminKonto(ziel);
      const bleibtAktiverSysadmin =
        (patch.istSysadmin ?? ziel.istSysadmin) &&
        (patch.accountStatus ?? ziel.accountStatus ?? 'ACTIVE') === 'ACTIVE';

      if (zielIstAktiverSysadmin && !bleibtAktiverSysadmin && aktiverSysadminAnzahl <= 1) {
        return fehler(
          409,
          'Der letzte aktive Sysadmin kann nicht gesperrt oder herabgestuft werden.',
          'LAST_SYSADMIN_LOCKOUT'
        );
      }

      const aktualisiert = await usersApi.updateUser(userUuid, patch);
      if (!aktualisiert) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }
      return json(200, { user: aktualisiert });
    }

    // DELETE /system/users/:userUuid — DSGVO-Löschung über Core-SDK
    const deleteUserMatch = pfad.match(/^\/users\/([^/]+)$/);
    if (method === 'DELETE' && deleteUserMatch) {
      const userUuid = decodeURIComponent(deleteUserMatch[1]);
      if (userUuid === ctx.user.uuid) {
        return fehler(
          409,
          'Das eigene aktive Konto kann nicht über die Systemverwaltung gelöscht werden.',
          'SELF_DELETE_BLOCKED'
        );
      }

      const ziel = await usersApi.findUser(userUuid);
      if (!ziel) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }

      const alleBenutzer = await usersApi.listUsers();
      const aktiverSysadminAnzahl = alleBenutzer.filter(istAktiverSysadminKonto).length;
      if (istAktiverSysadminKonto(ziel) && aktiverSysadminAnzahl <= 1) {
        return fehler(
          409,
          'Der letzte aktive Sysadmin kann nicht gelöscht werden.',
          'LAST_SYSADMIN_LOCKOUT'
        );
      }

      const geloescht = await usersApi.deleteUser(userUuid);
      if (!geloescht) {
        return fehler(404, 'Benutzerkonto konnte nicht gelöscht werden.', 'USER_NOT_FOUND');
      }
      return json(200, { ok: true, uuid: userUuid });
    }

    return fehler(404, `Unbekannter Benutzerverwaltungs-Endpunkt: ${method} ${pfad}`);
  }

  // ==========================================================================
  // B. Vereins-Metadaten & Anlage (`core:org-manage`)
  // ==========================================================================

  if (!ctx.hasApprovedCapability('core:org-manage') || !ctx.coreAdmin?.org) {
    return fehler(
      403,
      'Privilegierte Capability "core:org-manage" ist für org-admin nicht freigegeben.',
      'CAPABILITY_MISSING'
    );
  }

  const org = ctx.coreAdmin.org;

  // GET /system/clubs — Strikt Metadaten-only (#23)
  if (method === 'GET' && pfad === '/clubs') {
    const clubs = await org.listClubs();
    const ergebnis: SystemClubMetadatenDTO[] = [];
    for (const club of clubs) {
      const teams = await org.listTeams(club.id, { includeArchived: true });
      ergebnis.push(baueSystemClubMetadaten(club, teams));
    }
    return json(200, { clubs: ergebnis });
  }

  // POST /system/clubs — Neuen Verein anlegen & optional ersten CLUB_ADMIN zuordnen (#23)
  if (method === 'POST' && pfad === '/clubs') {
    const body = leseObjektBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 90) {
      return fehler(400, 'Vereinsname muss zwischen 2 und 90 Zeichen lang sein.', 'INVALID_NAME');
    }

    const rawSlug =
      typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : name;
    const slug = normalisiereSlug(rawSlug);
    if (!istGueltigerSlug(slug)) {
      return fehler(
        400,
        'Vereins-Slug muss 3–48 Zeichen lang sein (nur a-z, 0-9 und Bindestrich).',
        'INVALID_SLUG'
      );
    }

    const bestehende = await org.listClubs();
    if (bestehende.some((c) => c.slug.toLowerCase() === slug)) {
      return fehler(409, `Ein Verein mit dem Slug "${slug}" existiert bereits.`, 'SLUG_CONFLICT');
    }

    // Erst-Admin vorab validieren, bevor der Verein angelegt wird
    const initialAdminRaw =
      body.initialAdmin && typeof body.initialAdmin === 'object'
        ? (body.initialAdmin as Record<string, unknown>)
        : null;

    let adminModus: 'none' | 'existing' | 'new' = 'none';
    let existingUserUuid = '';
    let newAdminInput: {
      benutzername: string;
      vollerName: string;
      email: string;
      passwort: string;
    } | null = null;

    if (initialAdminRaw) {
      const modus = typeof initialAdminRaw.mode === 'string' ? initialAdminRaw.mode : 'none';
      if (modus === 'existing') {
        adminModus = 'existing';
        existingUserUuid =
          typeof initialAdminRaw.userUuid === 'string' ? initialAdminRaw.userUuid.trim() : '';
        if (!existingUserUuid) {
          return fehler(400, 'Bitte einen bestehenden Benutzer als Vereinsadmin auswählen.');
        }
        if (!ctx.hasApprovedCapability('core:users-manage') || !ctx.coreAdmin.users) {
          return fehler(403, 'Capability "core:users-manage" fehlt für Benutzerzuordnung.');
        }
        const gefunden = await ctx.coreAdmin.users.findUser(existingUserUuid);
        if (!gefunden) {
          return fehler(404, 'Ausgewählter Benutzer für Vereinsadmin wurde nicht gefunden.');
        }
      } else if (modus === 'new') {
        adminModus = 'new';
        if (!ctx.hasApprovedCapability('core:users-manage') || !ctx.coreAdmin.users) {
          return fehler(403, 'Capability "core:users-manage" fehlt zum Anlegen eines Benutzers.');
        }
        const benutzername =
          typeof initialAdminRaw.benutzername === 'string'
            ? initialAdminRaw.benutzername.trim().toLowerCase()
            : '';
        const vollerName =
          typeof initialAdminRaw.vollerName === 'string'
            ? initialAdminRaw.vollerName.trim()
            : '';
        const email =
          typeof initialAdminRaw.email === 'string'
            ? initialAdminRaw.email.trim().toLowerCase()
            : '';
        const passwort =
          typeof initialAdminRaw.passwort === 'string' ? initialAdminRaw.passwort : '';

        if (!/^[a-z0-9._-]{3,40}$/.test(benutzername)) {
          return fehler(
            400,
            'Benutzername des Erst-Admins muss 3–40 Zeichen (a-z, 0-9, ., _, -) enthalten.'
          );
        }
        if (vollerName.length < 2 || vollerName.length > 80) {
          return fehler(400, 'Bitte den vollständigen Namen des Erst-Admins angeben.');
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return fehler(400, 'Bitte eine gültige E-Mail-Adresse für den Erst-Admin angeben.');
        }
        if (passwort.length < 8) {
          return fehler(400, 'Das Initialpasswort muss mindestens 8 Zeichen lang sein.');
        }
        newAdminInput = { benutzername, vollerName, email, passwort };
      }
    }

    const sichereMetadaten: Record<string, unknown> = {};
    if (typeof body.sportart === 'string' && body.sportart.trim()) {
      sichereMetadaten.sportart = body.sportart.trim().slice(0, 60);
    }
    if (typeof body.region === 'string' && body.region.trim()) {
      sichereMetadaten.region = body.region.trim().slice(0, 60);
    }

    const neuerClub = await org.createClub({
      slug,
      name,
      metadata: sichereMetadaten,
    });

    let zugeordneterAdmin: {
      uuid: string;
      benutzername: string;
      vollerName: string;
      email: string;
      neuAngelegt: boolean;
    } | null = null;

    if (adminModus === 'existing' && ctx.coreAdmin.users) {
      const user = await ctx.coreAdmin.users.findUser(existingUserUuid);
      if (user) {
        await org.upsertClubMembership({
          userUuid: user.uuid,
          clubId: neuerClub.id,
          rolle: 'CLUB_ADMIN',
          status: 'ACTIVE',
        });
        zugeordneterAdmin = {
          uuid: user.uuid,
          benutzername: user.benutzername,
          vollerName: user.vollerName,
          email: user.email,
          neuAngelegt: false,
        };
      }
    } else if (adminModus === 'new' && newAdminInput && ctx.coreAdmin.users) {
      const created = await ctx.coreAdmin.users.createUser({
        benutzername: newAdminInput.benutzername,
        vollerName: newAdminInput.vollerName,
        email: newAdminInput.email,
        passwort: newAdminInput.passwort,
        istSysadmin: false,
      });
      await org.upsertClubMembership({
        userUuid: created.uuid,
        clubId: neuerClub.id,
        rolle: 'CLUB_ADMIN',
        status: 'ACTIVE',
      });
      zugeordneterAdmin = {
        uuid: created.uuid,
        benutzername: created.benutzername,
        vollerName: created.vollerName,
        email: created.email,
        neuAngelegt: true,
      };
    }

    return json(201, {
      club: baueSystemClubMetadaten(neuerClub, []),
      initialAdmin: zugeordneterAdmin,
    });
  }

  return fehler(404, `Unbekannter System-Endpunkt: ${method} ${pfad}`);
}

async function handleClubScope(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext,
  pfad: string
): Promise<PluginBackendAntwort> {
  const clubId = req.params.clubId || ctx.club?.id || '';
  if (!clubId) {
    return fehler(400, 'Vereins-ID (clubId) fehlt im Anfragekontext.');
  }

  if (ctx.club && ctx.club.id !== clubId && !ctx.user.istSysadmin) {
    return fehler(403, 'Mandantengrenze verletzt: Kein Zugriff auf fremden Verein.');
  }

  if (!ctx.hasApprovedCapability('core:org-manage') || !ctx.coreAdmin?.org) {
    return fehler(
      403,
      'Privilegierte Capability "core:org-manage" ist nicht freigegeben oder für diese Rolle nicht verfügbar.',
      'CAPABILITY_MISSING'
    );
  }

  const org = ctx.coreAdmin.org;
  const method = req.method.toUpperCase();
  const rechte = await ermittleVereinBerechtigung(clubId, ctx);
  const istTeamAdminIrgendwo = rechte.istClubAdmin || rechte.verwalteteTeamIds.size > 0;

  // ==========================================================================
  // 1. Teams & Archivierung (#23, #25)
  // ==========================================================================

  // GET /teams?includeArchived=true
  if (method === 'GET' && pfad === '/teams') {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Nur Vereins- oder Team-Admins dürfen die Teamverwaltung öffnen.');
    }

    const includeArchived = parseBoolQuery(req.query.includeArchived, true);
    const teamsRoh = await org.listTeams(clubId, { includeArchived });
    const gefiltert = rechte.istClubAdmin
      ? teamsRoh
      : teamsRoh.filter((t) => rechte.verwalteteTeamIds.has(t.id));

    const eintraege: TeamUebersichtEintrag[] = [];
    for (const team of gefiltert) {
      const members = await org.listTeamMembers(team.id);
      eintraege.push({
        ...team,
        mitgliederAnzahl: members.filter((m) => m.status === 'ACTIVE').length,
        kannBearbeiten: rechte.istClubAdmin || rechte.verwalteteTeamIds.has(team.id),
      });
    }

    return json(200, {
      club: ctx.club,
      teams: eintraege,
      istClubAdmin: rechte.istClubAdmin,
      verwalteteTeamIds: Array.from(rechte.verwalteteTeamIds),
    });
  }

  // POST /teams
  if (method === 'POST' && pfad === '/teams') {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen neue Teams anlegen.');
    }

    const body = leseObjektBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 80) {
      return fehler(400, 'Teamname muss zwischen 2 und 80 Zeichen lang sein.');
    }

    const rawSlug =
      typeof body.slug === 'string' && body.slug.trim() ? body.slug.trim() : name;
    const slug = normalisiereSlug(rawSlug);
    if (!istGueltigerSlug(slug)) {
      return fehler(400, 'Team-Slug muss 3–48 Zeichen lang sein (a-z, 0-9, Bindestrich).');
    }

    if (rechte.alleTeams.some((t) => t.slug.toLowerCase() === slug)) {
      return fehler(409, `Ein Team mit dem Slug "${slug}" existiert bereits im Verein.`);
    }

    const akzentFarbe =
      typeof body.akzentFarbe === 'string' && body.akzentFarbe.trim()
        ? body.akzentFarbe.trim()
        : '#f59e0b';
    if (!istGueltigeHexFarbe(akzentFarbe)) {
      return fehler(400, 'Akzentfarbe muss ein gültiger Hex-Farbwert sein (z. B. #f59e0b).');
    }

    const metadata: Record<string, unknown> = {};
    if (typeof body.saison === 'string' && body.saison.trim()) {
      metadata.saison = body.saison.trim().slice(0, 40);
    }
    if (typeof body.altersklasse === 'string' && body.altersklasse.trim()) {
      metadata.altersklasse = body.altersklasse.trim().slice(0, 40);
    }
    if (body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)) {
      Object.assign(metadata, body.metadata);
    }

    const erstellt = await org.createTeam({
      clubId,
      slug,
      name,
      akzentFarbe,
      metadata,
    });
    return json(201, { team: erstellt });
  }

  // POST /teams/:teamId/archive (#25)
  const archiveMatch = pfad.match(/^\/teams\/([^/]+)\/archive$/);
  if (method === 'POST' && archiveMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Teams archivieren.');
    }
    const teamId = decodeURIComponent(archiveMatch[1]);
    const team = rechte.alleTeams.find((t) => t.id === teamId);
    if (!team) {
      return fehler(404, 'Team nicht in diesem Verein gefunden.');
    }
    const aktualisiert = await org.setTeamStatus(teamId, 'ARCHIVED');
    return json(200, { team: aktualisiert });
  }

  // POST /teams/:teamId/restore (#25)
  const restoreMatch = pfad.match(/^\/teams\/([^/]+)\/restore$/);
  if (method === 'POST' && restoreMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Teams reaktivieren.');
    }
    const teamId = decodeURIComponent(restoreMatch[1]);
    const team = rechte.alleTeams.find((t) => t.id === teamId);
    if (!team) {
      return fehler(404, 'Team nicht in diesem Verein gefunden.');
    }
    const aktualisiert = await org.setTeamStatus(teamId, 'ACTIVE');
    return json(200, { team: aktualisiert });
  }

  // PATCH /teams/:teamId
  const patchTeamMatch = pfad.match(/^\/teams\/([^/]+)$/);
  if (method === 'PATCH' && patchTeamMatch) {
    const teamId = decodeURIComponent(patchTeamMatch[1]);
    const team = rechte.alleTeams.find((t) => t.id === teamId);
    if (!team) {
      return fehler(404, 'Team nicht in diesem Verein gefunden.');
    }
    if (!rechte.istClubAdmin && !rechte.verwalteteTeamIds.has(teamId)) {
      return fehler(
        403,
        'Team-Admins dürfen ausschließlich Teams bearbeiten, für die sie TEAM_ADMIN sind.'
      );
    }

    const body = leseObjektBody(req.body);
    const patch: { name?: string; akzentFarbe?: string; metadata?: Record<string, unknown> } = {};

    if (body.name !== undefined) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (name.length < 2 || name.length > 80) {
        return fehler(400, 'Teamname muss zwischen 2 und 80 Zeichen lang sein.');
      }
      patch.name = name;
    }

    if (body.akzentFarbe !== undefined) {
      const farbe = typeof body.akzentFarbe === 'string' ? body.akzentFarbe.trim() : '';
      if (!istGueltigeHexFarbe(farbe)) {
        return fehler(400, 'Akzentfarbe muss ein gültiger Hex-Farbwert sein (z. B. #f59e0b).');
      }
      patch.akzentFarbe = farbe;
    }

    if (
      body.metadata !== undefined &&
      typeof body.metadata === 'object' &&
      body.metadata !== null &&
      !Array.isArray(body.metadata)
    ) {
      patch.metadata = {
        ...team.metadata,
        ...(body.metadata as Record<string, unknown>),
      };
    }

    const aktualisiert = await org.updateTeam(teamId, patch);
    if (!aktualisiert) {
      return fehler(404, 'Team nicht gefunden.');
    }
    return json(200, { team: aktualisiert });
  }

  // ==========================================================================
  // 2. Zentrale Vereinsmitglieder & Team-Zuweisungen (#26)
  // ==========================================================================

  // GET /members
  if (method === 'GET' && pfad === '/members') {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen die zentrale Vereins-Mitgliederliste einsehen.');
    }

    const includeSuspended = parseBoolQuery(req.query.includeSuspended, false);
    const alleClubMembers = await org.listClubMembers(clubId);
    const clubMembers = includeSuspended
      ? alleClubMembers
      : alleClubMembers.filter((m) => m.status !== 'SUSPENDED');

    const teamMap = new Map<string, TeamKontext>();
    for (const t of rechte.alleTeams) {
      teamMap.set(t.id, t);
    }

    const zuordnungenProUser = new Map<string, ClubMitgliedMitTeamsDTO['teams']>();
    for (const team of rechte.alleTeams) {
      const tmListe = await org.listTeamMembers(team.id);
      for (const tm of tmListe) {
        if (!includeSuspended && tm.status === 'SUSPENDED') continue;
        const ziel = zuordnungenProUser.get(tm.userUuid) ?? [];
        ziel.push(teileTeamMitgliedschaft(tm, team));
        zuordnungenProUser.set(tm.userUuid, ziel);
      }
    }

    const aktiveClubAdmins = alleClubMembers.filter(
      (m) => m.rolle === 'CLUB_ADMIN' && m.status === 'ACTIVE'
    );
    const aktiverClubAdminAnzahl = aktiveClubAdmins.length;

    const members: ClubMitgliedMitTeamsDTO[] = clubMembers.map((cm) => ({
      mitgliedschaft: {
        id: cm.id,
        userUuid: cm.userUuid,
        clubId: cm.clubId,
        rolle: cm.rolle,
        status: cm.status,
        beigetretenAm: cm.beigetretenAm,
      },
      user: {
        uuid: cm.user.uuid,
        benutzername: cm.user.benutzername,
        vollerName: cm.user.vollerName,
        email: cm.user.email,
        erstelltAm: cm.user.erstelltAm,
      },
      teams: (zuordnungenProUser.get(cm.userUuid) ?? []).sort((a, b) =>
        a.teamName.localeCompare(b.teamName, 'de')
      ),
      istLetzterAktiverClubAdmin:
        cm.rolle === 'CLUB_ADMIN' && cm.status === 'ACTIVE' && aktiverClubAdminAnzahl <= 1,
    }));

    return json(200, {
      clubId,
      aktiverClubAdminAnzahl,
      members,
      teams: Array.from(teamMap.values()),
      unterstuetztDirekteEntfernung: Boolean(org.removeClubMembership),
    });
  }

  // PUT /members/:userUuid — Club-Rolle ändern inkl. Lockout-Schutz (Blueprint §5)
  const memberRoleMatch = pfad.match(/^\/members\/([^/]+)$/);
  if (method === 'PUT' && memberRoleMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Vereinsrollen ändern.');
    }

    const userUuid = decodeURIComponent(memberRoleMatch[1]);
    const body = leseObjektBody(req.body);
    const neueRolle = normalisiereClubRolle(body.rolle);
    if (!neueRolle) {
      return fehler(400, 'Ungültige Vereinsrolle. Erlaubt: CLUB_ADMIN oder CLUB_MEMBER.');
    }

    const neuerStatus =
      body.status !== undefined
        ? istGueltigerMitgliedschaftStatus(body.status)
          ? body.status
          : null
        : 'ACTIVE';
    if (!neuerStatus) {
      return fehler(400, 'Ungültiger Mitgliedschaftsstatus.');
    }

    const clubMembers = await org.listClubMembers(clubId);
    const zielMitglied = clubMembers.find((m) => m.userUuid === userUuid);
    if (!zielMitglied) {
      return fehler(404, 'Vereinsmitglied nicht gefunden.');
    }

    const aktiveClubAdmins = clubMembers.filter(
      (m) => m.rolle === 'CLUB_ADMIN' && m.status === 'ACTIVE'
    );
    const istAktuellAktiverAdmin =
      zielMitglied.rolle === 'CLUB_ADMIN' && zielMitglied.status === 'ACTIVE';
    const bleibtAktiverAdmin = neueRolle === 'CLUB_ADMIN' && neuerStatus === 'ACTIVE';

    if (istAktuellAktiverAdmin && !bleibtAktiverAdmin && aktiveClubAdmins.length <= 1) {
      return fehler(
        409,
        'Der letzte aktive Vereinsadmin kann nicht herabgestuft oder gesperrt werden (Lockout-Schutz).',
        'LAST_CLUB_ADMIN_LOCKOUT'
      );
    }

    const gespeichert = await org.upsertClubMembership({
      userUuid,
      clubId,
      rolle: neueRolle,
      status: neuerStatus,
    });
    return json(200, { mitgliedschaft: gespeichert });
  }

  // DELETE /members/:userUuid — Mitgliedschaft aus Verein (+ Vereinsteams) entfernen; Benutzerkonto bleibt autark (#2)
  if (method === 'DELETE' && memberRoleMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Mitglieder aus dem Verein entfernen.');
    }

    const userUuid = decodeURIComponent(memberRoleMatch[1]);
    const clubMembers = await org.listClubMembers(clubId);
    const zielMitglied = clubMembers.find(
      (m) => m.userUuid === userUuid && m.status !== 'SUSPENDED'
    );
    if (!zielMitglied) {
      return fehler(404, 'Aktives Vereinsmitglied nicht gefunden.');
    }

    const aktiveClubAdmins = clubMembers.filter(
      (m) => m.rolle === 'CLUB_ADMIN' && m.status === 'ACTIVE'
    );
    if (
      zielMitglied.rolle === 'CLUB_ADMIN' &&
      zielMitglied.status === 'ACTIVE' &&
      aktiveClubAdmins.length <= 1
    ) {
      return fehler(
        409,
        'Der letzte aktive Vereinsadmin kann nicht aus dem Verein entfernt werden (Lockout-Schutz).',
        'LAST_CLUB_ADMIN_LOCKOUT'
      );
    }

    if (org.removeClubMembership) {
      const entfernt = await org.removeClubMembership(clubId, userUuid);
      if (!entfernt) {
        return fehler(404, 'Vereinsmitgliedschaft konnte nicht entfernt werden.');
      }
      return json(200, { ok: true, mode: 'removed', clubId, userUuid });
    }

    // Fallback solange Core removeClubMembership noch nicht anbietet:
    // Team-Zuordnungen im Verein + Vereinsmitgliedschaft auf SUSPENDED setzen (User-Konto bleibt unberührt).
    for (const team of rechte.alleTeams) {
      const tmListe = await org.listTeamMembers(team.id);
      const tm = tmListe.find((m) => m.userUuid === userUuid && m.status !== 'SUSPENDED');
      if (tm) {
        await org.upsertTeamMembership({
          userUuid,
          teamId: team.id,
          rolle: tm.rolle,
          groups: [],
          status: 'SUSPENDED',
        });
      }
    }
    await org.upsertClubMembership({
      userUuid,
      clubId,
      rolle: 'CLUB_MEMBER',
      status: 'SUSPENDED',
    });
    return json(200, { ok: true, mode: 'suspended', clubId, userUuid });
  }

  // GET /team-members — Team-Kader für TEAM_ADMIN (nur eigene Teams) oder CLUB_ADMIN (#2)
  if (method === 'GET' && pfad === '/team-members') {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Nur Vereins- oder Team-Admins dürfen Teammitglieder verwalten.');
    }

    const includeSuspended = parseBoolQuery(req.query.includeSuspended, false);
    const sichtbareTeams = rechte.istClubAdmin
      ? rechte.alleTeams
      : rechte.alleTeams.filter((t) => rechte.verwalteteTeamIds.has(t.id));

    const membersByTeam: Record<string, TeamMitgliedEintragDTO[]> = {};
    for (const team of sichtbareTeams) {
      const liste = await org.listTeamMembers(team.id);
      membersByTeam[team.id] = liste
        .filter((m) => includeSuspended || m.status !== 'SUSPENDED')
        .map((m) => ({
          id: m.id,
          userUuid: m.userUuid,
          teamId: m.teamId,
          rolle: m.rolle,
          groups: [...m.groups],
          status: m.status,
          beigetretenAm: m.beigetretenAm,
          user: {
            uuid: m.user.uuid,
            benutzername: m.user.benutzername,
            vollerName: m.user.vollerName,
            email: m.user.email,
          },
        }))
        .sort((a, b) => a.user.vollerName.localeCompare(b.user.vollerName, 'de'));
    }

    return json(200, {
      clubId,
      istClubAdmin: rechte.istClubAdmin,
      teams: sichtbareTeams,
      membersByTeam,
      unterstuetztDirekteEntfernung: Boolean(org.removeTeamMembership),
    });
  }

  // PUT /teams/:teamId/members/:userUuid — Bestehendes Vereinsmitglied direkt Team + groups[] zuweisen (#26)
  const teamMemberMatch = pfad.match(/^\/teams\/([^/]+)\/members\/([^/]+)$/);
  if (method === 'PUT' && teamMemberMatch) {
    const teamId = decodeURIComponent(teamMemberMatch[1]);
    const userUuid = decodeURIComponent(teamMemberMatch[2]);

    const team = rechte.alleTeams.find((t) => t.id === teamId);
    if (!team) {
      return fehler(404, 'Team nicht in diesem Verein gefunden.');
    }

    if (!rechte.istClubAdmin && !rechte.verwalteteTeamIds.has(teamId)) {
      return fehler(
        403,
        'Team-Admins dürfen ausschließlich Mitglieder in Teams verwalten, für die sie TEAM_ADMIN sind.'
      );
    }

    if (team.status === 'ARCHIVED') {
      return fehler(
        409,
        'Archivierte Teams befinden sich im Lesemodus. Bitte zuerst reaktivieren.',
        'TEAM_ARCHIVED'
      );
    }

    const body = leseObjektBody(req.body);
    if (!istGueltigeTeamRolle(body.rolle)) {
      return fehler(400, 'Ungültige Teamrolle. Erlaubt: TEAM_ADMIN, STAFF oder MEMBER.');
    }

    const status =
      body.status !== undefined
        ? istGueltigerMitgliedschaftStatus(body.status)
          ? body.status
          : null
        : 'ACTIVE';
    if (!status) {
      return fehler(400, 'Ungültiger Mitgliedschaftsstatus.');
    }

    // Sicherstellen, dass der Benutzer Mitglied dieses Vereins ist
    if (rechte.istClubAdmin) {
      const clubMembers = await org.listClubMembers(clubId);
      const imVerein = clubMembers.some((m) => m.userUuid === userUuid && m.status === 'ACTIVE');
      if (!imVerein) {
        return fehler(
          404,
          'Benutzer ist kein aktives Mitglied dieses Vereins und muss zuerst eingeladen werden.'
        );
      }
    }

    const groups = bereinigeGruppen(body.groups);
    const gespeichert = await org.upsertTeamMembership({
      userUuid,
      teamId,
      rolle: body.rolle,
      groups,
      status,
    });
    return json(200, { teamMitgliedschaft: gespeichert });
  }

  // DELETE /teams/:teamId/members/:userUuid — Mitglied aus Team entfernen; Vereinsmitgliedschaft & User-Konto bleiben erhalten (#2)
  if (method === 'DELETE' && teamMemberMatch) {
    const teamId = decodeURIComponent(teamMemberMatch[1]);
    const userUuid = decodeURIComponent(teamMemberMatch[2]);

    const team = rechte.alleTeams.find((t) => t.id === teamId);
    if (!team) {
      return fehler(404, 'Team nicht in diesem Verein gefunden.');
    }

    if (!rechte.istClubAdmin && !rechte.verwalteteTeamIds.has(teamId)) {
      return fehler(
        403,
        'Team-Admins dürfen ausschließlich Mitglieder aus Teams entfernen, für die sie TEAM_ADMIN sind.'
      );
    }

    if (team.status === 'ARCHIVED') {
      return fehler(
        409,
        'Archivierte Teams befinden sich im Lesemodus. Bitte zuerst reaktivieren.',
        'TEAM_ARCHIVED'
      );
    }

    const tmListe = await org.listTeamMembers(teamId);
    const ziel = tmListe.find((m) => m.userUuid === userUuid && m.status !== 'SUSPENDED');
    if (!ziel) {
      return fehler(404, 'Aktives Teammitglied nicht gefunden.');
    }

    if (org.removeTeamMembership) {
      const entfernt = await org.removeTeamMembership(teamId, userUuid);
      if (!entfernt) {
        return fehler(404, 'Teammitgliedschaft konnte nicht entfernt werden.');
      }
      return json(200, { ok: true, mode: 'removed', teamId, userUuid });
    }

    await org.upsertTeamMembership({
      userUuid,
      teamId,
      rolle: ziel.rolle,
      groups: [],
      status: 'SUSPENDED',
    });
    return json(200, { ok: true, mode: 'suspended', teamId, userUuid });
  }

  // ==========================================================================
  // 3. Sportartagnostische Gruppen-/Tag-Vorlagen (`plugin_org_admin.group_templates`)
  // ==========================================================================

  if (method === 'GET' && pfad === '/group-templates') {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Keine Berechtigung zum Abrufen von Gruppenvorlagen.');
    }
    const eigene: GruppenVorlageDTO[] = [];
    try {
      const res = await ctx.db.query<GroupTemplateRow>(
        `SELECT id, club_id, name, groups_json, created_at
         FROM group_templates
         WHERE club_id = $1
         ORDER BY created_at DESC`,
        [clubId]
      );
      for (const row of res.rows) {
        let parsed: unknown = [];
        try {
          parsed = JSON.parse(row.groups_json);
        } catch {
          parsed = [];
        }
        eigene.push({
          id: row.id,
          clubId: row.club_id,
          name: row.name,
          groups: bereinigeGruppen(parsed),
          vordefiniert: false,
          erstelltAm: row.created_at,
        });
      }
    } catch {
      // Tabelle optional, falls Migration noch nicht gelaufen
    }

    return json(200, {
      templates: [...eigene, ...STANDARD_GRUPPEN_VORLAGEN],
    });
  }

  if (method === 'POST' && pfad === '/group-templates') {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Vereins-Gruppenvorlagen anlegen.');
    }
    const body = leseObjektBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const groups = bereinigeGruppen(body.groups);
    if (name.length < 2 || name.length > 60) {
      return fehler(400, 'Vorlagenname muss zwischen 2 und 60 Zeichen lang sein.');
    }
    if (groups.length === 0) {
      return fehler(400, 'Bitte mindestens eine Gruppe/Tag angeben.');
    }

    const id = erzeugeId('gtpl');
    const createdAt = new Date().toISOString();
    await ctx.db.query(
      `INSERT INTO group_templates (id, club_id, name, groups_json, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, clubId, name, JSON.stringify(groups), createdAt]
    );

    const template: GruppenVorlageDTO = {
      id,
      clubId,
      name,
      groups,
      vordefiniert: false,
      erstelltAm: createdAt,
    };
    return json(201, { template });
  }

  const deleteTemplateMatch = pfad.match(/^\/group-templates\/([^/]+)$/);
  if (method === 'DELETE' && deleteTemplateMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Vereins-Gruppenvorlagen löschen.');
    }
    const templateId = decodeURIComponent(deleteTemplateMatch[1]);
    const res = await ctx.db.query(
      `DELETE FROM group_templates WHERE id = $1 AND club_id = $2`,
      [templateId, clubId]
    );
    if (res.rowCount === 0) {
      return fehler(404, 'Gruppenvorlage nicht gefunden.');
    }
    return json(200, { ok: true });
  }

  // ==========================================================================
  // 4. Einladungslinks (#26) + optionale Benachrichtigung über ctx.notifications
  // ==========================================================================

  // GET /invitations
  if (method === 'GET' && pfad === '/invitations') {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Nur Vereins- oder Team-Admins dürfen Einladungen verwalten.');
    }

    const alleEinladungen = await org.listInvitations(clubId);
    const sichtbare = rechte.istClubAdmin
      ? alleEinladungen
      : alleEinladungen.filter(
          (inv) => inv.teamId !== null && rechte.verwalteteTeamIds.has(inv.teamId)
        );

    const sichtbareTeams = rechte.istClubAdmin
      ? rechte.alleTeams
      : rechte.alleTeams.filter((t) => rechte.verwalteteTeamIds.has(t.id));

    const channels = ctx.notifications ? await ctx.notifications.listChannels() : [];
    const smtpAktiv = channels.some(
      (c) => c.aktiv && (c.id === 'smtp' || c.providerPluginId === 'channel-smtp')
    );

    return json(200, {
      clubId,
      istClubAdmin: rechte.istClubAdmin,
      verwalteteTeamIds: Array.from(rechte.verwalteteTeamIds),
      invitations: sichtbare,
      teams: sichtbareTeams,
      notificationChannels: channels,
      smtpAktiv,
    });
  }

  // POST /invitations
  if (method === 'POST' && pfad === '/invitations') {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Nur Vereins- oder Team-Admins dürfen Einladungslinks erzeugen.');
    }

    const body = leseObjektBody(req.body);
    const rawTeamId =
      typeof body.teamId === 'string' && body.teamId.trim() ? body.teamId.trim() : null;

    let clubRolle: ClubRolle = 'CLUB_MEMBER';
    if (body.clubRolle !== undefined) {
      const norm = normalisiereClubRolle(body.clubRolle);
      if (!norm) {
        return fehler(400, 'Ungültige Vereinsrolle für Einladung.');
      }
      clubRolle = norm;
    }

    const teamRolle =
      body.teamRolle !== undefined
        ? istGueltigeTeamRolle(body.teamRolle)
          ? body.teamRolle
          : null
        : 'MEMBER';
    if (!teamRolle) {
      return fehler(400, 'Ungültige Teamrolle für Einladung.');
    }

    // Sicherheitsregel §5: TEAM_ADMIN darf ausschließlich für eigene Teams einladen
    if (!rechte.istClubAdmin) {
      if (!rawTeamId) {
        return fehler(
          403,
          'Team-Admins können ausschließlich teamgebundene Einladungen für ihre eigenen Teams erstellen.'
        );
      }
      if (!rechte.verwalteteTeamIds.has(rawTeamId)) {
        return fehler(
          403,
          'Keine TEAM_ADMIN-Berechtigung für das ausgewählte Team.'
        );
      }
      if (clubRolle === 'CLUB_ADMIN') {
        return fehler(403, 'Team-Admins dürfen keine Vereinsadmin-Einladungen erstellen.');
      }
    }

    let zielTeam: TeamKontext | null = null;
    if (rawTeamId) {
      zielTeam = rechte.alleTeams.find((t) => t.id === rawTeamId) ?? null;
      if (!zielTeam) {
        return fehler(404, 'Ziel-Team nicht in diesem Verein gefunden.');
      }
      if (zielTeam.status === 'ARCHIVED') {
        return fehler(
          409,
          'Für archivierte Teams können keine Einladungen erstellt werden.',
          'TEAM_ARCHIVED'
        );
      }
    }

    const zielEmail =
      typeof body.zielEmail === 'string' && body.zielEmail.trim()
        ? body.zielEmail.trim().toLowerCase()
        : undefined;
    if (zielEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(zielEmail)) {
      return fehler(400, 'Bitte eine gültige Ziel-E-Mail-Adresse angeben.');
    }

    const gueltigTage =
      typeof body.gueltigTage === 'number' && Number.isFinite(body.gueltigTage)
        ? Math.min(90, Math.max(1, Math.floor(body.gueltigTage)))
        : 7;
    const gueltigBis =
      typeof body.gueltigBis === 'string' && !Number.isNaN(Date.parse(body.gueltigBis))
        ? new Date(body.gueltigBis).toISOString()
        : new Date(Date.now() + gueltigTage * 24 * 60 * 60 * 1000).toISOString();

    const groups = rawTeamId ? bereinigeGruppen(body.groups) : [];
    const bestaetigungErforderlich = body.bestaetigungErforderlich === true;

    const erstellt = await org.createInvitation({
      clubId,
      teamId: rawTeamId,
      clubRolle,
      teamRolle,
      groups,
      zielEmail,
      bestaetigungErforderlich,
      gueltigBis,
    });

    // Optionaler Versand über ctx.notifications.send (sofern channel-smtp / Kanäle aktiv)
    let notification = null;
    const sollSenden = body.sendNotification === true;
    if (sollSenden && ctx.notifications) {
      try {
        const channels = await ctx.notifications.listChannels();
        const smtpKanal = channels.find(
          (c) => c.aktiv && (c.id === 'smtp' || c.providerPluginId === 'channel-smtp')
        );
        if (smtpKanal || channels.some((c) => c.aktiv)) {
          const zielLabel = zielTeam
            ? `${ctx.club?.name ?? 'Verein'} · ${zielTeam.name}`
            : ctx.club?.name ?? 'Verein';
          notification = await ctx.notifications.send({
            eventType: 'org-admin.invitation.created',
            title: `Einladung zu ${zielLabel}`,
            message: zielEmail
              ? `Einladungslink für ${zielEmail} wurde erstellt (${erstellt.pfad}).`
              : `Ein neuer Einladungslink für ${zielLabel} wurde erstellt (${erstellt.pfad}).`,
            linkPath: erstellt.pfad,
            priority: 'info',
            ...(smtpKanal ? { channels: [smtpKanal.id] } : {}),
            metadata: {
              invitationId: erstellt.einladung.id,
              clubId,
              teamId: rawTeamId,
              zielEmail: zielEmail ?? null,
              invitePath: erstellt.pfad,
              groups,
            },
          });
        }
      } catch {
        // Einladung bleibt gültig, auch wenn Benachrichtigungskanal temporär nicht erreichbar ist
      }
    }

    return json(201, {
      ...erstellt,
      notification,
    });
  }

  // DELETE /invitations/:id
  const revokeInviteMatch = pfad.match(/^\/invitations\/([^/]+)$/);
  if (method === 'DELETE' && revokeInviteMatch) {
    if (!istTeamAdminIrgendwo) {
      return fehler(403, 'Keine Berechtigung zum Widerrufen von Einladungen.');
    }

    const invitationId = decodeURIComponent(revokeInviteMatch[1]);
    const alle = await org.listInvitations(clubId);
    const ziel = alle.find((inv) => inv.id === invitationId);
    if (!ziel) {
      return fehler(404, 'Einladung nicht in diesem Verein gefunden.');
    }

    if (!rechte.istClubAdmin) {
      if (!ziel.teamId || !rechte.verwalteteTeamIds.has(ziel.teamId)) {
        return fehler(
          403,
          'Team-Admins dürfen ausschließlich Einladungen ihrer eigenen Teams widerrufen.'
        );
      }
    }

    const widerrufen = await org.revokeInvitation(invitationId);
    if (!widerrufen) {
      return fehler(404, 'Einladung konnte nicht widerrufen werden.');
    }
    return json(200, { ok: true, id: invitationId });
  }

  // ==========================================================================
  // 5. Vereins-Module (`club-modules` Panel)
  // ==========================================================================

  const holeModulAdapter = () => {
    // 1. Bevorzugt: Mandantengebundene Modul-Methoden auf coreAdmin.org (falls vom Core bereitgestellt)
    if (
      org.listAvailableModules &&
      org.listScopeModules &&
      org.setScopeModuleEnabled
    ) {
      return {
        listModules: () => org.listAvailableModules!(),
        listScopeModules: (scopeTyp: 'club' | 'team', scopeId: string) =>
          org.listScopeModules!(scopeTyp, scopeId),
        setScopeModuleEnabled: (
          scopeTyp: 'club' | 'team',
          scopeId: string,
          pluginId: string,
          enabled: boolean
        ) => org.setScopeModuleEnabled!(scopeTyp, scopeId, pluginId, enabled),
      };
    }

    // 2. Alternativ: coreAdmin.plugins (wenn Core core:plugins-manage für CLUB_ADMIN mandantenbezogen freigibt)
    const corePlugins = ctx.coreAdmin?.plugins;
    if (corePlugins) {
      return {
        listModules: () => corePlugins.listInstalled(),
        listScopeModules: (scopeTyp: 'club' | 'team', scopeId: string) =>
          corePlugins.listScopeModules(scopeTyp, scopeId),
        setScopeModuleEnabled: (
          scopeTyp: 'club' | 'team',
          scopeId: string,
          pluginId: string,
          enabled: boolean
        ) => corePlugins.setScopeModuleEnabled(scopeTyp, scopeId, pluginId, enabled),
      };
    }

    return null;
  };

  if (method === 'GET' && pfad === '/modules') {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Vereinsmodule verwalten.');
    }

    const modulAdapter = holeModulAdapter();
    const modules: ClubModulEintragDTO[] = [];

    if (modulAdapter) {
      const installed = await modulAdapter.listModules();
      const clubAktive = new Set(await modulAdapter.listScopeModules('club', clubId));
      const teamAktiveMap = new Map<string, Set<string>>();
      for (const team of rechte.alleTeams) {
        teamAktiveMap.set(
          team.id,
          new Set(await modulAdapter.listScopeModules('team', team.id))
        );
      }

      for (const p of installed) {
        const globalDeaktiviert =
          'enabledGlobally' in p && (p as { enabledGlobally?: boolean }).enabledGlobally === false;
        if (globalDeaktiviert || p.manifest.navigation.surface !== 'app') continue;
        const teamAktivMap: Record<string, boolean> = {};
        for (const team of rechte.alleTeams) {
          teamAktivMap[team.id] = teamAktiveMap.get(team.id)?.has(p.pluginId) ?? false;
        }
        modules.push({
          pluginId: p.pluginId,
          name: p.manifest.name,
          kurzbeschreibung: p.manifest.kurzbeschreibung,
          version: p.version,
          scopes: p.manifest.navigation.scopes,
          clubAktiv: clubAktive.has(p.pluginId),
          teamAktivMap,
          quelle: 'core',
        });
      }

      modules.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    }

    return json(200, {
      clubId,
      teams: rechte.alleTeams,
      modules,
      coreSteuerungAktiv: Boolean(modulAdapter),
      hinweisCode: modulAdapter ? null : 'CORE_SCOPE_MODULES_UNAVAILABLE',
    });
  }

  const toggleModuleMatch = pfad.match(/^\/modules\/([^/]+)$/);
  if (method === 'PUT' && toggleModuleMatch) {
    if (!rechte.istClubAdmin) {
      return fehler(403, 'Nur Vereinsadmins dürfen Module aktivieren oder deaktivieren.');
    }

    const modulAdapter = holeModulAdapter();
    if (!modulAdapter) {
      return fehler(
        501,
        'Die laufende SidelineOS-Core-Version stellt Vereinsadmins noch keinen Schreibzugriff auf Scope-Module (core.scope_modules) bereit.',
        'CORE_SCOPE_MODULES_UNAVAILABLE'
      );
    }

    const pluginId = decodeURIComponent(toggleModuleMatch[1]);
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(pluginId)) {
      return fehler(400, 'Ungültige Plugin-ID.');
    }

    const body = leseObjektBody(req.body);
    const enabled = body.enabled === true;

    // Komfort-Aktion: Modul für alle aktiven Teams des Vereins gleichzeitig schalten
    if (body.scopeTyp === 'all-teams') {
      const aktiveTeams = rechte.alleTeams.filter((t) => t.status === 'ACTIVE');
      for (const team of aktiveTeams) {
        await modulAdapter.setScopeModuleEnabled('team', team.id, pluginId, enabled);
        try {
          await ctx.db.query(
            `INSERT INTO club_module_settings (club_id, scope_typ, scope_id, plugin_id, enabled, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (club_id, scope_typ, scope_id, plugin_id)
             DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at`,
            [clubId, 'team', team.id, pluginId, enabled, new Date().toISOString()]
          );
        } catch {
          // Optional
        }
      }
      return json(200, {
        ok: true,
        pluginId,
        scopeTyp: 'all-teams',
        updatedTeamIds: aktiveTeams.map((t) => t.id),
        enabled,
      });
    }

    if (!istGueltigerScopeTyp(body.scopeTyp)) {
      return fehler(400, 'scopeTyp muss "club", "team" oder "all-teams" sein.');
    }
    const scopeId =
      typeof body.scopeId === 'string' && body.scopeId.trim()
        ? body.scopeId.trim()
        : body.scopeTyp === 'club'
          ? clubId
          : '';
    if (!scopeId) {
      return fehler(400, 'scopeId fehlt.');
    }
    if (body.scopeTyp === 'club' && scopeId !== clubId) {
      return fehler(403, 'Kein Zugriff auf fremden Verein.');
    }
    if (body.scopeTyp === 'team' && !rechte.alleTeams.some((t) => t.id === scopeId)) {
      return fehler(404, 'Team gehört nicht zu diesem Verein.');
    }

    await modulAdapter.setScopeModuleEnabled(body.scopeTyp, scopeId, pluginId, enabled);

    try {
      await ctx.db.query(
        `INSERT INTO club_module_settings (club_id, scope_typ, scope_id, plugin_id, enabled, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (club_id, scope_typ, scope_id, plugin_id)
         DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at`,
        [clubId, body.scopeTyp, scopeId, pluginId, enabled, new Date().toISOString()]
      );
    } catch {
      // Optional
    }

    return json(200, {
      ok: true,
      pluginId,
      scopeTyp: body.scopeTyp,
      scopeId,
      enabled,
    });
  }

  return fehler(404, `Unbekannter Vereins-Endpunkt: ${method} ${pfad}`);
}

export async function handleOrgAdminRequest(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext
): Promise<PluginBackendAntwort> {
  const pfad = normalisierePfad(req.path);

  try {
    if (req.scope === 'system') {
      return await handleSystemScope(req, ctx, pfad);
    }
    if (req.scope === 'club' || req.scope === 'team') {
      return await handleClubScope(req, ctx, pfad);
    }
    return fehler(400, `Nicht unterstützter Scope: ${String(req.scope)}`);
  } catch (err) {
    const rawStatus =
      err && typeof err === 'object'
        ? (err as { status?: unknown; statusCode?: unknown }).status ??
          (err as { status?: unknown; statusCode?: unknown }).statusCode
        : undefined;
    const status =
      typeof rawStatus === 'number' &&
      Number.isInteger(rawStatus) &&
      rawStatus >= 400 &&
      rawStatus <= 599
        ? rawStatus
        : 500;
    const code =
      err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string'
        ? (err as { code: string }).code
        : undefined;
    const nachricht =
      err instanceof Error ? err.message : 'Unerwarteter Fehler im org-admin Backend.';
    return fehler(status, nachricht, code);
  }
}
