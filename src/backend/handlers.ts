import type {
  PluginBackendAnfrage,
  PluginBackendAntwort,
  PluginBackendKontext,
  PluginCoreOrgScope,
  SpaceKontext,
  SpaceRolle,
} from '@sidelineos/plugin-sdk';
import {
  STANDARD_TAG_VORLAGEN,
  bereinigeTags,
  istGueltigerAccountStatus,
  istGueltigerMitgliedschaftStatus,
  istGueltigerRegistrierungsModus,
  istGueltigerSlug,
  istGueltigerSpaceKind,
  istGueltigeHexFarbe,
  istGueltigeJoinPolicy,
  istGueltigeMemberListVisibility,
  istGueltigeSpaceRolle,
  istGueltigeSpaceVisibility,
  normalisiereSlug,
  type KindSpaceZuordnungDTO,
  type SpaceMitgliedEintragDTO,
  type SpaceModulEintragDTO,
  type SystemAnalyticsScopeOptionDTO,
  type SystemBenutzerEintragDTO,
  type SystemSpaceMetadatenDTO,
  type TagVorlageDTO,
  type UnterSpaceEintragDTO,
  type VerschiebeZielDTO,
} from '../shared/contracts.ts';

function json(status: number, body: unknown): PluginBackendAntwort {
  return { status, body };
}

function fehler(
  status: number,
  nachricht: string,
  code?: string,
  extra?: Record<string, unknown>
): PluginBackendAntwort {
  return {
    status,
    body: {
      fehler: nachricht,
      ...(code ? { code } : {}),
      ...(extra ?? {}),
    },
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

function istSpaceAdminKontext(ctx: PluginBackendKontext): boolean {
  return ctx.effectiveRole === 'SPACE_ADMIN' || ctx.user.istSysadmin;
}

function pruefeSpaceSchreibzugriff(
  space: SpaceKontext,
  ctx: PluginBackendKontext,
  optionen?: { erlaubeReaktivierung?: boolean }
): PluginBackendAntwort | null {
  if (space.status === 'LOCKED') {
    return fehler(
      423,
      `Der Space "${space.name}" ist derzeit extern gesperrt (z. B. Camp-Mirroring). Schreibvorgänge sind blockiert.`,
      'SPACE_LOCKED',
      {
        lockOwnerNode: space.lockOwnerNode ?? ctx.lockInfo?.ownerNode ?? null,
        lockExpiresAt: space.lockExpiresAt ?? ctx.lockInfo?.expiresAt ?? null,
      }
    );
  }
  if (space.status === 'ARCHIVED' && !optionen?.erlaubeReaktivierung) {
    return fehler(
      409,
      `Der Space "${space.name}" ist archiviert und schreibgeschützt. Reaktiviere ihn zuerst unter "Allgemein & Status".`,
      'SPACE_ARCHIVED'
    );
  }
  if (ctx.isReadOnly && !optionen?.erlaubeReaktivierung && space.status === 'ACTIVE') {
    return fehler(
      403,
      'Dieser Kontext befindet sich im schreibgeschützten Modus (z. B. Gastrolle).',
      'READ_ONLY'
    );
  }
  return null;
}

function istAktiverSysadminKonto(user: {
  istSysadmin: boolean;
  accountStatus?: string;
}): boolean {
  return Boolean(user.istSysadmin) && (user.accountStatus ?? 'ACTIVE') === 'ACTIVE';
}

function mapCoreFehlerAntwort(
  err: unknown,
  fallbackNachricht: string
): PluginBackendAntwort {
  const e = err as {
    status?: unknown;
    statusCode?: unknown;
    code?: unknown;
    message?: unknown;
    lockOwnerNode?: unknown;
    lockExpiresAt?: unknown;
  } | null;
  const rawStatus =
    typeof e?.status === 'number'
      ? e.status
      : typeof e?.statusCode === 'number'
        ? e.statusCode
        : null;
  const nachricht =
    typeof e?.message === 'string' && e.message.trim() ? e.message.trim() : fallbackNachricht;
  const code = typeof e?.code === 'string' && e.code.trim() ? e.code.trim() : undefined;

  if (rawStatus === 423 || code === 'SPACE_LOCKED') {
    return fehler(423, nachricht, 'SPACE_LOCKED', {
      lockOwnerNode: typeof e?.lockOwnerNode === 'string' ? e.lockOwnerNode : null,
      lockExpiresAt: typeof e?.lockExpiresAt === 'string' ? e.lockExpiresAt : null,
    });
  }
  if (rawStatus && rawStatus >= 400 && rawStatus < 600) {
    return fehler(rawStatus, nachricht, code);
  }
  if (/423|locked|gesperrt.*knoten/i.test(nachricht)) {
    return fehler(423, nachricht, 'SPACE_LOCKED');
  }
  if (/letzte.*(sysadmin|space.?admin)|selbstl|conflict|409|bereits vorhanden|zyklus|tiefe/i.test(nachricht)) {
    return fehler(409, nachricht, code ?? 'CONFLICT');
  }
  if (/nicht gefunden|not found|404/i.test(nachricht)) {
    return fehler(404, nachricht, code ?? 'NOT_FOUND');
  }
  return fehler(400, nachricht, code);
}

async function ladeBaumFuerRoot(
  org: PluginCoreOrgScope,
  rootSpaceId: string
): Promise<SpaceKontext[]> {
  if (typeof org.getSpaceTree === 'function') {
    return org.getSpaceTree(rootSpaceId, { includeArchived: true });
  }
  return org.listSpaces({
    rootSpaceId,
    includeArchived: true,
    includeLocked: true,
  });
}

function berechneNachkommenIds(alleSpaces: SpaceKontext[], startId: string): Set<string> {
  const kinderMap = new Map<string, SpaceKontext[]>();
  for (const s of alleSpaces) {
    if (!s.parentSpaceId) continue;
    const liste = kinderMap.get(s.parentSpaceId) ?? [];
    liste.push(s);
    kinderMap.set(s.parentSpaceId, liste);
  }

  const besucht = new Set<string>();
  const stack = [startId];
  while (stack.length > 0) {
    const aktuell = stack.pop()!;
    const kinder = kinderMap.get(aktuell) ?? [];
    for (const kind of kinder) {
      if (!besucht.has(kind.id)) {
        besucht.add(kind.id);
        stack.push(kind.id);
      }
    }
  }
  return besucht;
}

function berechneTeilbaumHoehe(alleSpaces: SpaceKontext[], spaceId: string): number {
  const kinderMap = new Map<string, SpaceKontext[]>();
  for (const s of alleSpaces) {
    if (!s.parentSpaceId) continue;
    const liste = kinderMap.get(s.parentSpaceId) ?? [];
    liste.push(s);
    kinderMap.set(s.parentSpaceId, liste);
  }

  const besucht = new Set<string>();
  function hoehe(id: string): number {
    if (besucht.has(id)) return 0;
    besucht.add(id);
    const kinder = kinderMap.get(id) ?? [];
    if (kinder.length === 0) return 0;
    let maxH = 0;
    for (const k of kinder) {
      const h = 1 + hoehe(k.id);
      if (h > maxH) maxH = h;
    }
    return maxH;
  }

  return hoehe(spaceId);
}

function bauePfadLabel(byId: Map<string, SpaceKontext>, space: SpaceKontext): string {
  const teile: string[] = [space.name];
  let curr = space.parentSpaceId ? byId.get(space.parentSpaceId) ?? null : null;
  let guard = 0;
  while (curr && guard < 8) {
    teile.unshift(curr.name);
    curr = curr.parentSpaceId ? byId.get(curr.parentSpaceId) ?? null : null;
    guard += 1;
  }
  return teile.join(' › ');
}

/**
 * Ermittelt, welche Nachkommen-Spaces des aktuellen Spaces vom aufrufenden
 * SPACE_ADMIN effektiv verwaltet werden dürfen (inkl. `inheritParentAdmins`).
 */
async function ermittleVerwalteteNachkommen(
  aktuellerSpace: SpaceKontext,
  alleBaumSpaces: SpaceKontext[],
  ctx: PluginBackendKontext,
  org: PluginCoreOrgScope
): Promise<Set<string>> {
  const verwaltet = new Set<string>();
  const byId = new Map(alleBaumSpaces.map((s) => [s.id, s]));
  const nachkommenIds = berechneNachkommenIds(alleBaumSpaces, aktuellerSpace.id);

  if (ctx.user.istSysadmin) {
    for (const id of nachkommenIds) verwaltet.add(id);
    return verwaltet;
  }

  const istAdminImAktuellen = ctx.effectiveRole === 'SPACE_ADMIN';

  // Nach Tiefe sortieren, damit Vererbung von Eltern auf Kinder sauber greift
  const sortierteNachkommen = alleBaumSpaces
    .filter((s) => nachkommenIds.has(s.id))
    .sort((a, b) => a.depth - b.depth);

  for (const kind of sortierteNachkommen) {
    const parentVerwaltet =
      kind.parentSpaceId === aktuellerSpace.id
        ? istAdminImAktuellen
        : kind.parentSpaceId !== null && verwaltet.has(kind.parentSpaceId);

    if (parentVerwaltet && kind.inheritParentAdmins) {
      verwaltet.add(kind.id);
      continue;
    }

    // Direkte SPACE_ADMIN-Mitgliedschaft prüfen (bei inheritParentAdmins === false)
    if (byId.has(kind.id)) {
      try {
        const members = await org.listSpaceMembers(kind.id);
        const eigen = members.find((m) => m.userUuid === ctx.user.uuid);
        if (eigen && eigen.status === 'ACTIVE' && eigen.role === 'SPACE_ADMIN') {
          verwaltet.add(kind.id);
        }
      } catch {
        // Kein direkter Zugriff auf vertraulichen Unter-Space
      }
    }
  }

  return verwaltet;
}

function loeseSpeicherPoolQuelle(
  space: SpaceKontext,
  baumById: Map<string, SpaceKontext>
): string | null {
  if (space.storageMode === 'own') {
    return space.name;
  }
  let curr = space.parentSpaceId ? baumById.get(space.parentSpaceId) ?? null : null;
  let guard = 0;
  while (curr && guard < 8) {
    if (curr.storageMode === 'own' || curr.parentSpaceId === null) {
      return curr.name;
    }
    curr = curr.parentSpaceId ? baumById.get(curr.parentSpaceId) ?? null : null;
    guard += 1;
  }
  return null;
}

function baueSystemSpaceMetadaten(
  root: SpaceKontext,
  baum: SpaceKontext[]
): SystemSpaceMetadatenDTO {
  const kinder = baum.filter((s) => s.id !== root.id);
  const activeChildCount = kinder.filter((s) => s.status === 'ACTIVE').length;
  const archivedChildCount = kinder.filter((s) => s.status === 'ARCHIVED').length;
  const lockedChildCount = kinder.filter((s) => s.status === 'LOCKED').length;

  return {
    id: root.id,
    slug: root.slug,
    name: root.name,
    kind: root.kind,
    status: root.status,
    accentColor: root.accentColor,
    visibility: root.visibility,
    lockOwnerNode: root.lockOwnerNode ?? null,
    lockExpiresAt: root.lockExpiresAt ?? null,
    childSpaceCount: kinder.length,
    activeChildCount,
    archivedChildCount,
    lockedChildCount,
    storageNodeId: root.storageNodeId,
    storageQuotaBytes: root.storageQuotaBytes,
    storageUsedBytes: root.storageUsedBytes,
    storageSoftLimitPercent: root.storageSoftLimitPercent,
    createdAt: root.createdAt,
  };
}

interface TagTemplateRow {
  id: string;
  space_id?: string | null;
  club_id: string;
  name: string;
  groups_json: string;
  created_at: string;
}

function formatIsoDatum(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function berechneStandardDatumsbereich(tage = 30): { fromDate: string; toDate: string } {
  const heute = new Date();
  const von = new Date(heute.getTime() - (tage - 1) * 24 * 60 * 60 * 1000);
  return {
    fromDate: formatIsoDatum(von),
    toDate: formatIsoDatum(heute),
  };
}

async function handleSystemScope(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext,
  pfad: string
): Promise<PluginBackendAntwort> {
  if (!ctx.user.istSysadmin) {
    return fehler(403, 'Nur System-Administratoren dürfen diesen Bereich verwenden.', 'FORBIDDEN');
  }

  const org = ctx.coreAdmin?.org;
  const usersScope = ctx.coreAdmin?.users;
  const analyticsScope = ctx.coreAdmin?.analytics;

  // --- Root-Spaces (Metadaten-only) ---
  if (req.method === 'GET' && pfad === '/spaces') {
    if (!org) {
      return fehler(
        403,
        'Capability "core:org-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const alleRootSpaces = await org.listSpaces({
      parentSpaceId: null,
      includeArchived: true,
      includeLocked: true,
    });
    const roots = alleRootSpaces.filter((s) => s.parentSpaceId === null || s.depth === 0);
    const metadaten: SystemSpaceMetadatenDTO[] = [];
    for (const root of roots) {
      const baum = await ladeBaumFuerRoot(org, root.id);
      metadaten.push(baueSystemSpaceMetadaten(root, baum));
    }
    metadaten.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return json(200, { spaces: metadaten });
  }

  if (req.method === 'POST' && pfad === '/spaces') {
    if (!org) {
      return fehler(
        403,
        'Capability "core:org-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const body = leseObjektBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : name;
    const slug = normalisiereSlug(rawSlug);
    const kind = istGueltigerSpaceKind(body.kind) ? body.kind : 'club';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';
    const accentColor =
      typeof body.accentColor === 'string' && istGueltigeHexFarbe(body.accentColor)
        ? body.accentColor.trim()
        : '#f59e0b';
    const visibility = istGueltigeSpaceVisibility(body.visibility) ? body.visibility : 'private';
    const joinPolicy = istGueltigeJoinPolicy(body.joinPolicy) ? body.joinPolicy : 'invite_only';

    if (name.length < 2 || name.length > 80) {
      return fehler(400, 'Space-Name muss zwischen 2 und 80 Zeichen lang sein.', 'VALIDATION_ERROR');
    }
    if (!istGueltigerSlug(slug)) {
      return fehler(
        400,
        'Space-Slug darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten (3–48 Zeichen).',
        'VALIDATION_ERROR'
      );
    }

    const existierend = await org.listSpaces({
      parentSpaceId: null,
      includeArchived: true,
      includeLocked: true,
    });
    if (existierend.some((s) => s.slug.toLowerCase() === slug.toLowerCase())) {
      return fehler(409, `Ein Wurzel-Space mit dem Slug "${slug}" existiert bereits.`, 'DUPLICATE_SLUG');
    }

    const initialAdminMode =
      typeof body.initialAdminMode === 'string' ? body.initialAdminMode : 'none';
    const initialAdminUserUuid =
      typeof body.initialAdminUserUuid === 'string' ? body.initialAdminUserUuid.trim() : '';
    const neuAdmin = leseObjektBody(body.newAdmin);

    let zielAdmin: {
      uuid: string;
      benutzername: string;
      vollerName: string;
      email: string;
      neuAngelegt: boolean;
    } | null = null;

    if (initialAdminMode === 'existing') {
      if (!usersScope) {
        return fehler(
          403,
          'Capability "core:users-manage" wird benötigt, um bestehende Benutzer zuzuweisen.',
          'CAPABILITY_REQUIRED'
        );
      }
      if (!initialAdminUserUuid) {
        return fehler(400, 'Bitte einen bestehenden Benutzer als initialen Space-Admin wählen.', 'VALIDATION_ERROR');
      }
      const gefunden = await usersScope.findUser(initialAdminUserUuid);
      if (!gefunden) {
        return fehler(404, 'Ausgewählter Benutzer wurde nicht gefunden.', 'USER_NOT_FOUND');
      }
      zielAdmin = {
        uuid: gefunden.uuid,
        benutzername: gefunden.benutzername,
        vollerName: gefunden.vollerName,
        email: gefunden.email,
        neuAngelegt: false,
      };
    } else if (initialAdminMode === 'create') {
      if (!usersScope) {
        return fehler(
          403,
          'Capability "core:users-manage" wird benötigt, um einen neuen Space-Admin anzulegen.',
          'CAPABILITY_REQUIRED'
        );
      }
      const benutzername =
        typeof neuAdmin.benutzername === 'string' ? neuAdmin.benutzername.trim().toLowerCase() : '';
      const vollerName = typeof neuAdmin.vollerName === 'string' ? neuAdmin.vollerName.trim() : '';
      const email = typeof neuAdmin.email === 'string' ? neuAdmin.email.trim().toLowerCase() : '';
      const passwort = typeof neuAdmin.passwort === 'string' ? neuAdmin.passwort : '';

      if (benutzername.length < 3) {
        return fehler(400, 'Benutzername des Admins muss mindestens 3 Zeichen lang sein.', 'VALIDATION_ERROR');
      }
      if (vollerName.length < 2) {
        return fehler(400, 'Vollständiger Name des Admins ist erforderlich.', 'VALIDATION_ERROR');
      }
      if (!email.includes('@')) {
        return fehler(400, 'Gültige E-Mail-Adresse des Admins ist erforderlich.', 'VALIDATION_ERROR');
      }
      if (passwort.length < 8) {
        return fehler(400, 'Initialpasswort muss mindestens 8 Zeichen lang sein.', 'VALIDATION_ERROR');
      }

      const alleUsers = await usersScope.listUsers();
      if (alleUsers.some((u) => u.benutzername.toLowerCase() === benutzername)) {
        return fehler(409, `Benutzername "${benutzername}" ist bereits vergeben.`, 'DUPLICATE_USER');
      }

      const angelegt = await usersScope.createUser({
        benutzername,
        vollerName,
        email,
        passwort,
        istSysadmin: false,
      });
      zielAdmin = {
        uuid: angelegt.uuid,
        benutzername: angelegt.benutzername,
        vollerName: angelegt.vollerName,
        email: angelegt.email,
        neuAngelegt: true,
      };
    }

    try {
      const neuerSpace = await org.createSpace({
        parentSpaceId: null,
        slug,
        name,
        kind,
        description,
        accentColor,
        visibility,
        joinPolicy,
        storageMode: 'own',
      });
      if (zielAdmin) {
        await org.upsertSpaceMembership({
          userUuid: zielAdmin.uuid,
          spaceId: neuerSpace.id,
          role: 'SPACE_ADMIN',
          tags: [],
          status: 'ACTIVE',
        });
      }
      return json(201, {
        space: baueSystemSpaceMetadaten(neuerSpace, [neuerSpace]),
        initialAdmin: zielAdmin,
      });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Wurzel-Space konnte nicht angelegt werden.');
    }
  }

  // --- Registrierungsmodus ---
  if (req.method === 'GET' && pfad === '/registration-mode') {
    if (!usersScope) {
      return fehler(
        403,
        'Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const mode = await usersScope.getRegistrationMode();
    return json(200, { mode });
  }

  if (req.method === 'PUT' && pfad === '/registration-mode') {
    if (!usersScope) {
      return fehler(
        403,
        'Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const body = leseObjektBody(req.body);
    if (!istGueltigerRegistrierungsModus(body.mode)) {
      return fehler(
        400,
        'Ungültiger Registrierungsmodus (erlaubt: invite_only, open, closed).',
        'VALIDATION_ERROR'
      );
    }
    try {
      const gesetzt = await usersScope.setRegistrationMode(body.mode);
      return json(200, { mode: gesetzt });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Registrierungsmodus konnte nicht gespeichert werden.');
    }
  }

  // --- Benutzerverwaltung ---
  if (req.method === 'GET' && pfad === '/users/select') {
    if (!usersScope) {
      return json(200, { users: [] });
    }
    const alle = await usersScope.listUsers();
    return json(200, {
      users: alle
        .filter((u) => (u.accountStatus ?? 'ACTIVE') === 'ACTIVE')
        .map((u) => ({
          uuid: u.uuid,
          benutzername: u.benutzername,
          vollerName: u.vollerName,
          email: u.email,
          istSysadmin: u.istSysadmin,
        })),
    });
  }

  if (req.method === 'GET' && pfad === '/users') {
    if (!usersScope) {
      return fehler(
        403,
        'Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const [alle, registrationMode] = await Promise.all([
      usersScope.listUsers(),
      usersScope.getRegistrationMode(),
    ]);
    const aktiverSysadminAnzahl = alle.filter(istAktiverSysadminKonto).length;
    const eintraege: SystemBenutzerEintragDTO[] = alle
      .map((u) => {
        const accountStatus = u.accountStatus ?? 'ACTIVE';
        const profileVisibility = u.profileVisibility ?? 'private';
        const istAktivSysadmin = istAktiverSysadminKonto({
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
          profileVisibility,
          erstelltAm: u.erstelltAm,
          istEigenesKonto: u.uuid === ctx.user.uuid,
          istLetzterAktiverSysadmin: istAktivSysadmin && aktiverSysadminAnzahl <= 1,
        };
      })
      .sort((a, b) => a.vollerName.localeCompare(b.vollerName, 'de'));

    return json(200, {
      users: eintraege,
      aktiverSysadminAnzahl,
      registrationMode,
    });
  }

  const userResetMatch = pfad.match(/^\/users\/([^/]+)\/password-reset$/);
  if (req.method === 'POST' && userResetMatch) {
    if (!usersScope) {
      return fehler(
        403,
        'Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const userUuid = decodeURIComponent(userResetMatch[1]);
    const ziel = await usersScope.findUser(userUuid);
    if (!ziel) {
      return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
    }
    const body = leseObjektBody(req.body);
    let expiresInHours = 24;
    if (body.expiresInHours !== undefined) {
      const parsed = Number(body.expiresInHours);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 168) {
        return fehler(
          400,
          'Gültigkeitsdauer muss eine ganze Zahl zwischen 1 und 168 Stunden sein.',
          'VALIDATION_ERROR'
        );
      }
      expiresInHours = parsed;
    }
    try {
      const ergebnis = await usersScope.createPasswordResetToken(userUuid, expiresInHours);
      return json(201, {
        userUuid,
        token: ergebnis.token,
        gueltigBis: ergebnis.gueltigBis,
        resetEndpoint: '/api/v3/auth/reset-password',
      });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Passwort-Reset-Token konnte nicht erzeugt werden.');
    }
  }

  const userMatch = pfad.match(/^\/users\/([^/]+)$/);
  if (userMatch) {
    if (!usersScope) {
      return fehler(
        403,
        'Capability "core:users-manage" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const userUuid = decodeURIComponent(userMatch[1]);

    if (req.method === 'PATCH') {
      const body = leseObjektBody(req.body);
      const patch: {
        vollerName?: string;
        email?: string;
        istSysadmin?: boolean;
        accountStatus?: 'ACTIVE' | 'SUSPENDED';
      } = {};

      if (body.vollerName !== undefined) {
        if (typeof body.vollerName !== 'string' || body.vollerName.trim().length < 2) {
          return fehler(400, 'Name muss mindestens 2 Zeichen enthalten.', 'VALIDATION_ERROR');
        }
        patch.vollerName = body.vollerName.trim();
      }
      if (body.email !== undefined) {
        if (typeof body.email !== 'string' || !body.email.trim().includes('@')) {
          return fehler(400, 'Gültige E-Mail-Adresse erforderlich.', 'VALIDATION_ERROR');
        }
        patch.email = body.email.trim().toLowerCase();
      }
      if (body.istSysadmin !== undefined) {
        if (typeof body.istSysadmin !== 'boolean') {
          return fehler(400, 'istSysadmin muss ein Boolean-Wert sein.', 'VALIDATION_ERROR');
        }
        patch.istSysadmin = body.istSysadmin;
      }
      if (body.accountStatus !== undefined) {
        if (!istGueltigerAccountStatus(body.accountStatus)) {
          return fehler(
            400,
            'Ungültiger Kontostatus (erlaubt: ACTIVE, SUSPENDED).',
            'VALIDATION_ERROR'
          );
        }
        patch.accountStatus = body.accountStatus;
      }

      if (Object.keys(patch).length === 0) {
        return fehler(400, 'Keine gültigen Änderungsfelder übermittelt.', 'VALIDATION_ERROR');
      }

      const alle = await usersScope.listUsers();
      const ziel = alle.find((u) => u.uuid === userUuid);
      if (!ziel) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }

      if (userUuid === ctx.user.uuid && patch.accountStatus === 'SUSPENDED') {
        return fehler(409, 'Das eigene aktive Benutzerkonto kann nicht gesperrt werden.', 'SELF_SUSPEND_FORBIDDEN');
      }

      const aktiverSysadminAnzahl = alle.filter(istAktiverSysadminKonto).length;
      const warAktiverSysadmin = istAktiverSysadminKonto(ziel);
      const bleibtAktiverSysadmin = istAktiverSysadminKonto({
        istSysadmin: patch.istSysadmin ?? ziel.istSysadmin,
        accountStatus: patch.accountStatus ?? ziel.accountStatus ?? 'ACTIVE',
      });

      if (warAktiverSysadmin && !bleibtAktiverSysadmin && aktiverSysadminAnzahl <= 1) {
        return fehler(
          409,
          'Der letzte aktive Sysadmin darf weder gesperrt noch herabgestuft werden.',
          'LAST_SYSADMIN'
        );
      }

      try {
        const aktualisiert = await usersScope.updateUser(userUuid, patch);
        if (!aktualisiert) {
          return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
        }
        return json(200, { user: aktualisiert });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Benutzerkonto konnte nicht aktualisiert werden.');
      }
    }

    if (req.method === 'DELETE') {
      if (userUuid === ctx.user.uuid) {
        return fehler(
          409,
          'Selbstlöschung ist blockiert. Ein anderer Sysadmin muss dieses Konto entfernen.',
          'SELF_DELETE_FORBIDDEN'
        );
      }

      const alle = await usersScope.listUsers();
      const ziel = alle.find((u) => u.uuid === userUuid);
      if (!ziel) {
        return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
      }
      const aktiverSysadminAnzahl = alle.filter(istAktiverSysadminKonto).length;
      if (istAktiverSysadminKonto(ziel) && aktiverSysadminAnzahl <= 1) {
        return fehler(409, 'Der letzte aktive Sysadmin kann nicht gelöscht werden.', 'LAST_SYSADMIN');
      }

      try {
        const geloescht = await usersScope.deleteUser(userUuid);
        if (!geloescht) {
          return fehler(404, 'Benutzerkonto nicht gefunden.', 'USER_NOT_FOUND');
        }
        return json(200, { deleted: true, userUuid });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Benutzerkonto konnte nicht gelöscht werden.');
      }
    }
  }

  // --- DSGVO-Nutzungsstatistiken (k-anonymisiert, core:analytics-read) ---
  if (req.method === 'GET' && pfad === '/analytics') {
    if (!analyticsScope) {
      return fehler(
        403,
        'Capability "core:analytics-read" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    const standard = berechneStandardDatumsbereich(30);
    const fromDate =
      typeof req.query.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fromDate)
        ? req.query.fromDate
        : standard.fromDate;
    const toDate =
      typeof req.query.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.toDate)
        ? req.query.toDate
        : standard.toDate;
    const scopeKey =
      typeof req.query.scopeKey === 'string' && req.query.scopeKey.trim()
        ? req.query.scopeKey.trim()
        : 'all';
    const pluginId =
      typeof req.query.pluginId === 'string' && req.query.pluginId.trim()
        ? req.query.pluginId.trim()
        : 'all';

    try {
      const [alleRollups, gefilterteRollups, analyticsEnabled] = await Promise.all([
        analyticsScope.queryRollups({ fromDate, toDate }),
        analyticsScope.queryRollups({
          fromDate,
          toDate,
          scopeKey: scopeKey === 'all' ? undefined : scopeKey,
          pluginId: pluginId === 'all' ? undefined : pluginId,
        }),
        typeof analyticsScope.getAnalyticsEnabled === 'function'
          ? analyticsScope.getAnalyticsEnabled()
          : Promise.resolve(null),
      ]);

      const verfuegbareScopes: SystemAnalyticsScopeOptionDTO[] = [
        { scopeKey: 'all', label: 'Alle Bereiche' },
        { scopeKey: 'global', label: 'Gesamtsystem (global)' },
      ];
      const scopeSet = new Set(['all', 'global']);

      if (org) {
        const roots = await org.listSpaces({
          parentSpaceId: null,
          includeArchived: true,
          includeLocked: true,
        });
        for (const root of roots) {
          const key = `space:${root.id}`;
          if (!scopeSet.has(key)) {
            scopeSet.add(key);
            verfuegbareScopes.push({ scopeKey: key, label: root.name });
          }
        }
      }
      for (const r of alleRollups) {
        if (!scopeSet.has(r.scopeKey)) {
          scopeSet.add(r.scopeKey);
          verfuegbareScopes.push({ scopeKey: r.scopeKey, label: r.scopeKey });
        }
      }

      const pluginSet = new Set<string>();
      for (const r of alleRollups) {
        pluginSet.add(r.pluginId);
      }

      // Verteidigung in Tiefe: k < 5 immer unterdrücken, selbst wenn ein älterer Mock rohe Zahlen liefert
      const normalisierteRollups = gefilterteRollups
        .map((r) => {
          const suppressed =
            r.suppressed || r.uniqueActors === null || (typeof r.uniqueActors === 'number' && r.uniqueActors < 5);
          return {
            ...r,
            suppressed,
            uniqueActors: suppressed ? null : r.uniqueActors,
          };
        })
        .sort((a, b) =>
          b.bucketDate !== a.bucketDate
            ? b.bucketDate.localeCompare(a.bucketDate)
            : b.eventCount - a.eventCount
        );

      const gesamtEreignisse = normalisierteRollups.reduce((acc, r) => acc + r.eventCount, 0);
      const unterdrueckteZeilen = normalisierteRollups.filter((r) => r.suppressed).length;

      return json(200, {
        fromDate,
        toDate,
        scopeKey,
        pluginId,
        analyticsEnabled,
        kannToggleSteuern: typeof analyticsScope.setAnalyticsEnabled === 'function',
        rollups: normalisierteRollups,
        gesamtEreignisse,
        unterdrueckteZeilen,
        verfuegbareScopes,
        verfuegbarePlugins: Array.from(pluginSet).sort(),
      });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Nutzungsstatistiken konnten nicht geladen werden.');
    }
  }

  if (req.method === 'PUT' && pfad === '/analytics/enabled') {
    if (!analyticsScope) {
      return fehler(
        403,
        'Capability "core:analytics-read" ist für org-admin nicht freigegeben.',
        'CAPABILITY_REQUIRED'
      );
    }
    if (typeof analyticsScope.setAnalyticsEnabled !== 'function') {
      return fehler(
        501,
        'Dieser Core-Stand steuert den Analytics-Schalter ausschließlich über die Core-Systemeinstellungen.',
        'NOT_SUPPORTED'
      );
    }
    const body = leseObjektBody(req.body);
    if (typeof body.enabled !== 'boolean') {
      return fehler(400, 'enabled muss ein Boolean-Wert sein.', 'VALIDATION_ERROR');
    }
    try {
      const enabled = await analyticsScope.setAnalyticsEnabled(body.enabled);
      return json(200, { enabled });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Analytics-Einstellung konnte nicht aktualisiert werden.');
    }
  }

  return fehler(404, `Unbekannte System-Route: ${req.method} ${pfad}`, 'NOT_FOUND');
}

async function handleSpaceScope(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext,
  pfad: string
): Promise<PluginBackendAntwort> {
  const org = ctx.coreAdmin?.org;
  if (!org) {
    return fehler(
      403,
      'Capability "core:org-manage" ist für org-admin nicht freigegeben.',
      'CAPABILITY_REQUIRED'
    );
  }
  if (!ctx.space) {
    return fehler(400, 'Kein Space-Kontext für diese Anfrage vorhanden.', 'SPACE_REQUIRED');
  }
  if (!istSpaceAdminKontext(ctx)) {
    return fehler(
      403,
      'Nur Space-Administratoren dürfen die Space-Einstellungen verwalten.',
      'FORBIDDEN'
    );
  }

  const aktuellerSpace = ctx.space;
  const alleBaumSpaces = await ladeBaumFuerRoot(org, aktuellerSpace.rootSpaceId);
  const baumById = new Map(alleBaumSpaces.map((s) => [s.id, s]));
  // Immer den aktuellsten Space-Datensatz aus dem Baum verwenden (z. B. nach Statuswechsel)
  const space = baumById.get(aktuellerSpace.id) ?? aktuellerSpace;
  const isReadOnly =
    ctx.isReadOnly || space.status === 'ARCHIVED' || space.status === 'LOCKED';

  // --- 1. Allgemein & Status ---
  if (req.method === 'GET' && pfad === '/general') {
    const parentSpace = space.parentSpaceId ? baumById.get(space.parentSpaceId) ?? null : null;
    return json(200, {
      space,
      breadcrumbs: ctx.spaceBreadcrumbs,
      effectiveRole: ctx.effectiveRole,
      isReadOnly,
      kannBearbeiten: !isReadOnly && istSpaceAdminKontext(ctx),
      kannArchivieren: space.status !== 'LOCKED' && istSpaceAdminKontext(ctx),
      parentSpaceName: parentSpace?.name ?? null,
      storagePoolSourceName: loeseSpeicherPoolQuelle(space, baumById),
    });
  }

  if (req.method === 'PATCH' && pfad === '/general') {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const body = leseObjektBody(req.body);
    const patch: {
      name?: string;
      kind?: SpaceKontext['kind'];
      description?: string;
      accentColor?: string;
      visibility?: SpaceKontext['visibility'];
      joinPolicy?: SpaceKontext['joinPolicy'];
      memberListVisibility?: SpaceKontext['memberListVisibility'];
      inheritParentAdmins?: boolean;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 80) {
        return fehler(400, 'Space-Name muss zwischen 2 und 80 Zeichen lang sein.', 'VALIDATION_ERROR');
      }
      patch.name = body.name.trim();
    }
    if (body.kind !== undefined) {
      if (!istGueltigerSpaceKind(body.kind)) {
        return fehler(400, 'Ungültige Space-Art.', 'VALIDATION_ERROR');
      }
      patch.kind = body.kind;
    }
    if (body.description !== undefined) {
      if (typeof body.description !== 'string') {
        return fehler(400, 'Beschreibung muss Text sein.', 'VALIDATION_ERROR');
      }
      patch.description = body.description.trim().slice(0, 400);
    }
    if (body.accentColor !== undefined) {
      if (typeof body.accentColor !== 'string' || !istGueltigeHexFarbe(body.accentColor)) {
        return fehler(400, 'Akzentfarbe muss ein gültiger Hex-Farbwert sein (z. B. #f59e0b).', 'VALIDATION_ERROR');
      }
      patch.accentColor = body.accentColor.trim();
    }
    if (body.visibility !== undefined) {
      if (!istGueltigeSpaceVisibility(body.visibility)) {
        return fehler(400, 'Ungültige Sichtbarkeit (private, org, public).', 'VALIDATION_ERROR');
      }
      patch.visibility = body.visibility;
    }
    if (body.joinPolicy !== undefined) {
      if (!istGueltigeJoinPolicy(body.joinPolicy)) {
        return fehler(400, 'Ungültige Beitrittsrichtlinie (invite_only, approval, open).', 'VALIDATION_ERROR');
      }
      patch.joinPolicy = body.joinPolicy;
    }
    if (body.memberListVisibility !== undefined) {
      if (!istGueltigeMemberListVisibility(body.memberListVisibility)) {
        return fehler(400, 'Ungültige Mitgliederlisten-Sichtbarkeit (members, admins_only).', 'VALIDATION_ERROR');
      }
      patch.memberListVisibility = body.memberListVisibility;
    }
    if (body.inheritParentAdmins !== undefined) {
      if (typeof body.inheritParentAdmins !== 'boolean') {
        return fehler(400, 'inheritParentAdmins muss ein Boolean-Wert sein.', 'VALIDATION_ERROR');
      }
      if (space.depth > 0) {
        patch.inheritParentAdmins = body.inheritParentAdmins;
      }
    }

    if (Object.keys(patch).length === 0) {
      return fehler(400, 'Keine gültigen Änderungsfelder übermittelt.', 'VALIDATION_ERROR');
    }

    try {
      const aktualisiert = await org.updateSpace(space.id, patch);
      if (!aktualisiert) {
        return fehler(404, 'Space nicht gefunden.', 'SPACE_NOT_FOUND');
      }
      return json(200, { space: aktualisiert });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Space konnte nicht aktualisiert werden.');
    }
  }

  if (req.method === 'PUT' && pfad === '/status') {
    const body = leseObjektBody(req.body);
    if (body.status !== 'ACTIVE' && body.status !== 'ARCHIVED') {
      return fehler(400, 'Status muss ACTIVE oder ARCHIVED sein.', 'VALIDATION_ERROR');
    }
    const sperre = pruefeSpaceSchreibzugriff(space, ctx, {
      erlaubeReaktivierung: body.status === 'ACTIVE' && space.status === 'ARCHIVED',
    });
    if (sperre) return sperre;

    try {
      const aktualisiert = await org.setSpaceStatus(space.id, body.status);
      if (!aktualisiert) {
        return fehler(404, 'Space nicht gefunden.', 'SPACE_NOT_FOUND');
      }
      return json(200, { space: aktualisiert });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Space-Status konnte nicht geändert werden.');
    }
  }

  // --- 2. Unter-Spaces (Baum, Anlegen, Bearbeiten, Archivieren, Verschieben) ---
  if (req.method === 'GET' && pfad === '/children') {
    const includeArchived = parseBoolQuery(req.query.includeArchived, true);
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    const nachkommenIds = berechneNachkommenIds(alleBaumSpaces, space.id);

    const kinder: UnterSpaceEintragDTO[] = [];
    for (const s of alleBaumSpaces) {
      if (!nachkommenIds.has(s.id)) continue;
      if (!includeArchived && s.status === 'ARCHIVED') continue;

      let mitgliederAnzahl = 0;
      try {
        const members = await org.listSpaceMembers(s.id);
        mitgliederAnzahl = members.filter((m) => m.status === 'ACTIVE').length;
      } catch {
        mitgliederAnzahl = 0;
      }

      const direkteKinderAnzahl = alleBaumSpaces.filter((c) => c.parentSpaceId === s.id).length;
      const teilbaumHoehe = berechneTeilbaumHoehe(alleBaumSpaces, s.id);
      const istVerwaltet = verwalteteIds.has(s.id);

      kinder.push({
        ...s,
        mitgliederAnzahl,
        direkteKinderAnzahl,
        teilbaumHoehe,
        kannBearbeiten: istVerwaltet && s.status !== 'LOCKED' && !isReadOnly,
        kannVerschieben: istVerwaltet && s.status !== 'LOCKED' && !isReadOnly,
      });
    }

    kinder.sort((a, b) =>
      a.depth !== b.depth ? a.depth - b.depth : a.name.localeCompare(b.name, 'de')
    );

    // Zulässige Verschiebe-Ziele innerhalb des verwalteten Teilbaums (aktueller Space + verwaltete Nachkommen mit Tiefe < 3)
    const moeglicheVerschiebeZiele: VerschiebeZielDTO[] = [];
    for (const kandidat of alleBaumSpaces) {
      if (kandidat.depth >= 3) continue;
      if (kandidat.status === 'LOCKED' || kandidat.status === 'ARCHIVED') continue;
      const erlaubt = kandidat.id === space.id || verwalteteIds.has(kandidat.id);
      if (!erlaubt) continue;
      moeglicheVerschiebeZiele.push({
        id: kandidat.id,
        name: kandidat.name,
        kind: kandidat.kind,
        depth: kandidat.depth,
        pfadLabel: bauePfadLabel(baumById, kandidat),
      });
    }
    moeglicheVerschiebeZiele.sort((a, b) =>
      a.depth !== b.depth ? a.depth - b.depth : a.pfadLabel.localeCompare(b.pfadLabel, 'de')
    );

    return json(200, {
      space,
      children: kinder,
      maxDepth: 3,
      kannUnterSpaceAnlegen: space.depth < 3 && !isReadOnly,
      isReadOnly,
      moeglicheVerschiebeZiele,
    });
  }

  if (req.method === 'POST' && pfad === '/children') {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const body = leseObjektBody(req.body);
    const parentSpaceId =
      typeof body.parentSpaceId === 'string' && body.parentSpaceId.trim()
        ? body.parentSpaceId.trim()
        : space.id;

    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (parentSpaceId !== space.id && !verwalteteIds.has(parentSpaceId)) {
      return fehler(403, 'Keine Admin-Berechtigung für den gewählten Eltern-Space.', 'FORBIDDEN');
    }

    const parentSpace = baumById.get(parentSpaceId);
    if (!parentSpace) {
      return fehler(404, 'Eltern-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const parentSperre = pruefeSpaceSchreibzugriff(parentSpace, ctx);
    if (parentSperre) return parentSperre;

    if (parentSpace.depth >= 3) {
      return fehler(
        409,
        'Maximale Hierarchietiefe (Ebene 3) erreicht. Unter diesem Space können keine weiteren Unter-Spaces angelegt werden.',
        'MAX_DEPTH_EXCEEDED'
      );
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : name;
    const slug = normalisiereSlug(rawSlug);
    const kind = istGueltigerSpaceKind(body.kind) ? body.kind : 'team';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';
    const accentColor =
      typeof body.accentColor === 'string' && istGueltigeHexFarbe(body.accentColor)
        ? body.accentColor.trim()
        : '#f59e0b';
    const visibility = istGueltigeSpaceVisibility(body.visibility) ? body.visibility : 'private';
    const joinPolicy = istGueltigeJoinPolicy(body.joinPolicy) ? body.joinPolicy : 'invite_only';
    const inheritParentAdmins =
      typeof body.inheritParentAdmins === 'boolean' ? body.inheritParentAdmins : true;

    if (name.length < 2 || name.length > 80) {
      return fehler(400, 'Name muss zwischen 2 und 80 Zeichen lang sein.', 'VALIDATION_ERROR');
    }
    if (!istGueltigerSlug(slug)) {
      return fehler(
        400,
        'Slug darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten (3–48 Zeichen).',
        'VALIDATION_ERROR'
      );
    }

    const geschwister = alleBaumSpaces.filter((s) => s.parentSpaceId === parentSpaceId);
    if (geschwister.some((s) => s.slug.toLowerCase() === slug.toLowerCase())) {
      return fehler(
        409,
        `Ein Unter-Space mit dem Slug "${slug}" existiert auf dieser Ebene bereits.`,
        'DUPLICATE_SLUG'
      );
    }

    try {
      const neu = await org.createSpace({
        parentSpaceId,
        slug,
        name,
        kind,
        description,
        accentColor,
        visibility,
        joinPolicy,
        inheritParentAdmins,
        storageMode: 'inherit_parent',
      });
      return json(201, { space: neu });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Unter-Space konnte nicht angelegt werden.');
    }
  }

  const childMoveMatch = pfad.match(/^\/children\/([^/]+)\/move$/);
  if (req.method === 'POST' && childMoveMatch) {
    const childId = decodeURIComponent(childMoveMatch[1]);
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (!verwalteteIds.has(childId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Unter-Space.', 'FORBIDDEN');
    }
    const zielKind = baumById.get(childId);
    if (!zielKind) {
      return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const sperre = pruefeSpaceSchreibzugriff(zielKind, ctx);
    if (sperre) return sperre;

    const body = leseObjektBody(req.body);
    const newParentSpaceId =
      typeof body.newParentSpaceId === 'string' && body.newParentSpaceId.trim()
        ? body.newParentSpaceId.trim()
        : null;

    if (!newParentSpaceId) {
      return fehler(400, 'Bitte einen gültigen Ziel-Eltern-Space angeben.', 'VALIDATION_ERROR');
    }
    if (newParentSpaceId === childId) {
      return fehler(409, 'Ein Space kann nicht in sich selbst verschoben werden.', 'CYCLE_DETECTED');
    }
    if (newParentSpaceId !== space.id && !verwalteteIds.has(newParentSpaceId)) {
      return fehler(403, 'Keine Admin-Berechtigung für den Ziel-Space.', 'FORBIDDEN');
    }

    const neuerParent = baumById.get(newParentSpaceId);
    if (!neuerParent) {
      return fehler(404, 'Ziel-Eltern-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const parentSperre = pruefeSpaceSchreibzugriff(neuerParent, ctx);
    if (parentSperre) return parentSperre;

    const nachkommenDesKindes = berechneNachkommenIds(alleBaumSpaces, childId);
    if (nachkommenDesKindes.has(newParentSpaceId)) {
      return fehler(
        409,
        'Zyklische Verschiebung blockiert: Ziel-Space liegt unterhalb des zu verschiebenden Spaces.',
        'CYCLE_DETECTED'
      );
    }

    const teilbaumHoehe = berechneTeilbaumHoehe(alleBaumSpaces, childId);
    if (neuerParent.depth + 1 + teilbaumHoehe > 3) {
      return fehler(
        409,
        `Verschiebung würde die maximale Hierarchietiefe von 3 Ebenen überschreiten (Zieltiefe ${neuerParent.depth + 1 + teilbaumHoehe}).`,
        'MAX_DEPTH_EXCEEDED'
      );
    }

    try {
      const verschoben = await org.moveSpace(childId, newParentSpaceId);
      if (!verschoben) {
        return fehler(404, 'Unter-Space konnte nicht verschoben werden.', 'SPACE_NOT_FOUND');
      }
      return json(200, { space: verschoben });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Unter-Space konnte nicht verschoben werden.');
    }
  }

  const childStatusMatch = pfad.match(/^\/children\/([^/]+)\/status$/);
  if (req.method === 'PUT' && childStatusMatch) {
    const childId = decodeURIComponent(childStatusMatch[1]);
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (!verwalteteIds.has(childId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Unter-Space.', 'FORBIDDEN');
    }
    const zielKind = baumById.get(childId);
    if (!zielKind) {
      return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const body = leseObjektBody(req.body);
    if (body.status !== 'ACTIVE' && body.status !== 'ARCHIVED') {
      return fehler(400, 'Status muss ACTIVE oder ARCHIVED sein.', 'VALIDATION_ERROR');
    }
    const sperre = pruefeSpaceSchreibzugriff(zielKind, ctx, {
      erlaubeReaktivierung: body.status === 'ACTIVE' && zielKind.status === 'ARCHIVED',
    });
    if (sperre) return sperre;

    try {
      const aktualisiert = await org.setSpaceStatus(childId, body.status);
      if (!aktualisiert) {
        return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
      }
      return json(200, { space: aktualisiert });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Status des Unter-Spaces konnte nicht geändert werden.');
    }
  }

  const childMemberMatch = pfad.match(/^\/children\/([^/]+)\/members\/([^/]+)$/);
  if (childMemberMatch) {
    const childId = decodeURIComponent(childMemberMatch[1]);
    const userUuid = decodeURIComponent(childMemberMatch[2]);
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (!verwalteteIds.has(childId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Unter-Space.', 'FORBIDDEN');
    }
    const zielKind = baumById.get(childId);
    if (!zielKind) {
      return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const sperre = pruefeSpaceSchreibzugriff(zielKind, ctx);
    if (sperre) return sperre;

    if (req.method === 'PUT') {
      const body = leseObjektBody(req.body);
      if (!istGueltigeSpaceRolle(body.role)) {
        return fehler(400, 'Ungültige Space-Rolle.', 'VALIDATION_ERROR');
      }
      const status =
        body.status === undefined
          ? 'ACTIVE'
          : istGueltigerMitgliedschaftStatus(body.status)
            ? body.status
            : null;
      if (!status) {
        return fehler(400, 'Ungültiger Mitgliedschaftsstatus.', 'VALIDATION_ERROR');
      }
      const tags = bereinigeTags(body.tags);

      const bestehend = await org.listSpaceMembers(childId);
      const aktiveAdmins = bestehend.filter((m) => m.status === 'ACTIVE' && m.role === 'SPACE_ADMIN');
      const istLetzterAdmin =
        aktiveAdmins.length === 1 && aktiveAdmins[0].userUuid === userUuid && !zielKind.inheritParentAdmins;
      if (istLetzterAdmin && (body.role !== 'SPACE_ADMIN' || status !== 'ACTIVE')) {
        return fehler(
          409,
          'Der letzte aktive Space-Admin eines eigenständigen Unter-Spaces kann nicht herabgestuft werden.',
          'LAST_SPACE_ADMIN'
        );
      }

      try {
        const gespeichert = await org.upsertSpaceMembership({
          userUuid,
          spaceId: childId,
          role: body.role,
          tags,
          status,
        });
        return json(200, { mitgliedschaft: gespeichert });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Kind-Space-Mitgliedschaft konnte nicht gespeichert werden.');
      }
    }

    if (req.method === 'DELETE') {
      const bestehend = await org.listSpaceMembers(childId);
      const aktiveAdmins = bestehend.filter((m) => m.status === 'ACTIVE' && m.role === 'SPACE_ADMIN');
      if (
        aktiveAdmins.length === 1 &&
        aktiveAdmins[0].userUuid === userUuid &&
        !zielKind.inheritParentAdmins
      ) {
        return fehler(
          409,
          'Der letzte aktive Space-Admin eines eigenständigen Unter-Spaces kann nicht entfernt werden.',
          'LAST_SPACE_ADMIN'
        );
      }
      try {
        const entfernt = await org.removeSpaceMembership(childId, userUuid);
        return json(200, { removed: entfernt, spaceId: childId, userUuid });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Mitgliedschaft konnte nicht entfernt werden.');
      }
    }
  }

  const childMatch = pfad.match(/^\/children\/([^/]+)$/);
  if (req.method === 'PATCH' && childMatch) {
    const childId = decodeURIComponent(childMatch[1]);
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (!verwalteteIds.has(childId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Unter-Space.', 'FORBIDDEN');
    }
    const zielKind = baumById.get(childId);
    if (!zielKind) {
      return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
    }
    const sperre = pruefeSpaceSchreibzugriff(zielKind, ctx);
    if (sperre) return sperre;

    const body = leseObjektBody(req.body);
    const patch: {
      name?: string;
      kind?: SpaceKontext['kind'];
      description?: string;
      accentColor?: string;
      inheritParentAdmins?: boolean;
    } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 80) {
        return fehler(400, 'Name muss zwischen 2 und 80 Zeichen lang sein.', 'VALIDATION_ERROR');
      }
      patch.name = body.name.trim();
    }
    if (body.kind !== undefined) {
      if (!istGueltigerSpaceKind(body.kind)) {
        return fehler(400, 'Ungültige Space-Art.', 'VALIDATION_ERROR');
      }
      patch.kind = body.kind;
    }
    if (body.description !== undefined && typeof body.description === 'string') {
      patch.description = body.description.trim().slice(0, 400);
    }
    if (body.accentColor !== undefined) {
      if (typeof body.accentColor !== 'string' || !istGueltigeHexFarbe(body.accentColor)) {
        return fehler(400, 'Ungültige Akzentfarbe.', 'VALIDATION_ERROR');
      }
      patch.accentColor = body.accentColor.trim();
    }
    if (typeof body.inheritParentAdmins === 'boolean') {
      patch.inheritParentAdmins = body.inheritParentAdmins;
    }

    if (Object.keys(patch).length === 0) {
      return fehler(400, 'Keine gültigen Änderungsfelder übermittelt.', 'VALIDATION_ERROR');
    }

    try {
      const aktualisiert = await org.updateSpace(childId, patch);
      if (!aktualisiert) {
        return fehler(404, 'Unter-Space nicht gefunden.', 'SPACE_NOT_FOUND');
      }
      return json(200, { space: aktualisiert });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Unter-Space konnte nicht aktualisiert werden.');
    }
  }

  // --- 3. Mitglieder & Tags ---
  if (req.method === 'GET' && pfad === '/members') {
    const mitglieder = await org.listSpaceMembers(space.id);
    const aktiverSpaceAdminAnzahl = mitglieder.filter(
      (m) => m.status === 'ACTIVE' && m.role === 'SPACE_ADMIN'
    ).length;

    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    const verwalteteKindSpaces = alleBaumSpaces
      .filter((s) => s.parentSpaceId === space.id && verwalteteIds.has(s.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));

    const kindZuordnungenProUser = new Map<string, KindSpaceZuordnungDTO[]>();
    for (const kind of verwalteteKindSpaces) {
      try {
        const kindMembers = await org.listSpaceMembers(kind.id);
        for (const km of kindMembers) {
          const liste = kindZuordnungenProUser.get(km.userUuid) ?? [];
          liste.push({
            spaceId: kind.id,
            spaceName: kind.name,
            spaceKind: kind.kind,
            spaceStatus: kind.status,
            accentColor: kind.accentColor,
            role: km.role,
            tags: [...km.tags],
            status: km.status,
          });
          kindZuordnungenProUser.set(km.userUuid, liste);
        }
      } catch {
        // Ignorieren, falls kein Zugriff
      }
    }

    const antwortMitglieder: SpaceMitgliedEintragDTO[] = mitglieder
      .map((m) => ({
        mitgliedschaft: {
          id: m.id,
          userUuid: m.userUuid,
          spaceId: m.spaceId,
          role: m.role,
          tags: [...m.tags],
          status: m.status,
          joinedAt: m.joinedAt,
        },
        user: {
          uuid: m.user.uuid,
          benutzername: m.user.benutzername,
          vollerName: m.user.vollerName,
          email: m.user.email,
          erstelltAm: m.user.erstelltAm,
        },
        kindSpaces: kindZuordnungenProUser.get(m.userUuid) ?? [],
        istLetzterAktiverSpaceAdmin:
          m.status === 'ACTIVE' && m.role === 'SPACE_ADMIN' && aktiverSpaceAdminAnzahl <= 1,
      }))
      .sort((a, b) => a.user.vollerName.localeCompare(b.user.vollerName, 'de'));

    return json(200, {
      space,
      aktiverSpaceAdminAnzahl,
      members: antwortMitglieder,
      verwalteteKindSpaces,
      isReadOnly,
    });
  }

  const memberMatch = pfad.match(/^\/members\/([^/]+)$/);
  if (memberMatch) {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const userUuid = decodeURIComponent(memberMatch[1]);
    const bestehend = await org.listSpaceMembers(space.id);
    const aktuell = bestehend.find((m) => m.userUuid === userUuid);
    const aktiveAdmins = bestehend.filter((m) => m.status === 'ACTIVE' && m.role === 'SPACE_ADMIN');
    const istLetzterAdmin =
      aktiveAdmins.length <= 1 &&
      aktiveAdmins.some((a) => a.userUuid === userUuid) &&
      (space.depth === 0 || !space.inheritParentAdmins);

    if (req.method === 'PUT') {
      const body = leseObjektBody(req.body);
      const role: SpaceRolle | null =
        body.role === undefined
          ? aktuell?.role ?? 'MEMBER'
          : istGueltigeSpaceRolle(body.role)
            ? body.role
            : null;
      if (!role) {
        return fehler(400, 'Ungültige Space-Rolle (SPACE_ADMIN, STAFF, MEMBER, GUEST).', 'VALIDATION_ERROR');
      }

      const status =
        body.status === undefined
          ? aktuell?.status ?? 'ACTIVE'
          : istGueltigerMitgliedschaftStatus(body.status)
            ? body.status
            : null;
      if (!status) {
        return fehler(400, 'Ungültiger Mitgliedschaftsstatus (ACTIVE, PENDING, SUSPENDED).', 'VALIDATION_ERROR');
      }

      const tags = body.tags === undefined ? aktuell?.tags ?? [] : bereinigeTags(body.tags);

      if (istLetzterAdmin && (role !== 'SPACE_ADMIN' || status !== 'ACTIVE')) {
        return fehler(
          409,
          'Der letzte aktive Space-Admin darf nicht herabgestuft oder gesperrt werden.',
          'LAST_SPACE_ADMIN'
        );
      }

      try {
        const gespeichert = await org.upsertSpaceMembership({
          userUuid,
          spaceId: space.id,
          role,
          tags,
          status,
        });
        return json(200, { mitgliedschaft: gespeichert });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Mitgliedschaft konnte nicht aktualisiert werden.');
      }
    }

    if (req.method === 'DELETE') {
      if (!aktuell) {
        return fehler(404, 'Mitgliedschaft in diesem Space wurde nicht gefunden.', 'NOT_FOUND');
      }
      if (istLetzterAdmin) {
        return fehler(
          409,
          'Der letzte aktive Space-Admin kann nicht aus dem Space entfernt werden.',
          'LAST_SPACE_ADMIN'
        );
      }
      try {
        const entfernt = await org.removeSpaceMembership(space.id, userUuid);
        return json(200, { removed: entfernt, spaceId: space.id, userUuid });
      } catch (err) {
        return mapCoreFehlerAntwort(err, 'Mitgliedschaft konnte nicht entfernt werden.');
      }
    }
  }

  // --- Tag-Vorlagen (isoliertes Schema plugin_org_admin) ---
  if (req.method === 'GET' && pfad === '/tag-templates') {
    const res = await ctx.db.query<TagTemplateRow>(
      `SELECT id, COALESCE(space_id, club_id) AS space_id, club_id, name, groups_json, created_at
       FROM group_templates
       WHERE COALESCE(space_id, club_id) = $1
       ORDER BY created_at DESC`,
      [space.id]
    );
    const eigene: TagVorlageDTO[] = res.rows.map((row) => {
      let tags: string[] = [];
      try {
        tags = bereinigeTags(JSON.parse(row.groups_json));
      } catch {
        tags = [];
      }
      return {
        id: row.id,
        spaceId: row.space_id ?? row.club_id,
        name: row.name,
        tags,
        vordefiniert: false,
        erstelltAm: row.created_at,
      };
    });
    return json(200, {
      templates: [...STANDARD_TAG_VORLAGEN, ...eigene],
    });
  }

  if (req.method === 'POST' && pfad === '/tag-templates') {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const body = leseObjektBody(req.body);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const tags = bereinigeTags(body.tags);
    if (name.length < 2 || name.length > 60) {
      return fehler(400, 'Vorlagenname muss zwischen 2 und 60 Zeichen lang sein.', 'VALIDATION_ERROR');
    }
    if (tags.length === 0) {
      return fehler(400, 'Mindestens ein Tag ist erforderlich.', 'VALIDATION_ERROR');
    }

    const id = erzeugeId('tpl');
    const createdAt = new Date().toISOString();
    await ctx.db.query(
      `INSERT INTO group_templates (id, club_id, space_id, name, groups_json, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, space.id, space.id, name, JSON.stringify(tags), createdAt]
    );
    return json(201, {
      template: {
        id,
        spaceId: space.id,
        name,
        tags,
        vordefiniert: false,
        erstelltAm: createdAt,
      },
    });
  }

  const tplDeleteMatch = pfad.match(/^\/tag-templates\/([^/]+)$/);
  if (req.method === 'DELETE' && tplDeleteMatch) {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const tplId = decodeURIComponent(tplDeleteMatch[1]);
    const res = await ctx.db.query(
      `DELETE FROM group_templates
       WHERE id = $1 AND COALESCE(space_id, club_id) = $2`,
      [tplId, space.id]
    );
    if (res.rowCount === 0) {
      return fehler(404, 'Tag-Vorlage nicht gefunden.', 'NOT_FOUND');
    }
    return json(200, { deleted: true, id: tplId });
  }

  // --- 4. Einladungen ---
  if (req.method === 'GET' && pfad === '/invites') {
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    const zielSpaces = [
      space,
      ...alleBaumSpaces
        .filter((s) => verwalteteIds.has(s.id) && s.status === 'ACTIVE')
        .sort((a, b) =>
          a.depth !== b.depth ? a.depth - b.depth : a.name.localeCompare(b.name, 'de')
        ),
    ];

    const einladungenAlle = [];
    for (const s of zielSpaces) {
      try {
        const liste = await org.listInvitations(s.id);
        einladungenAlle.push(...liste);
      } catch {
        // Ignorieren
      }
    }
    einladungenAlle.sort((a, b) => b.erstelltAm.localeCompare(a.erstelltAm));

    let notificationChannels: Awaited<
      ReturnType<NonNullable<PluginBackendKontext['notifications']>['listChannels']>
    > = [];
    if (ctx.notifications) {
      try {
        notificationChannels = await ctx.notifications.listChannels();
      } catch {
        notificationChannels = [];
      }
    }
    const smtpAktiv = notificationChannels.some(
      (c) => c.aktiv && (c.id === 'email' || c.id === 'smtp' || c.providerPluginId.includes('smtp'))
    );

    return json(200, {
      space,
      zielSpaces,
      invitations: einladungenAlle,
      notificationChannels,
      smtpAktiv,
      isReadOnly,
    });
  }

  if (req.method === 'POST' && pfad === '/invites') {
    const body = leseObjektBody(req.body);
    const targetSpaceId =
      typeof body.spaceId === 'string' && body.spaceId.trim() ? body.spaceId.trim() : space.id;
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);

    if (targetSpaceId !== space.id && !verwalteteIds.has(targetSpaceId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Ziel-Space.', 'FORBIDDEN');
    }
    const targetSpace = baumById.get(targetSpaceId) ?? space;
    const sperre = pruefeSpaceSchreibzugriff(targetSpace, ctx);
    if (sperre) return sperre;

    const role = istGueltigeSpaceRolle(body.role) ? body.role : 'MEMBER';
    const tags = bereinigeTags(body.tags);
    const alsoJoinRoot = targetSpace.depth > 0 ? Boolean(body.alsoJoinRoot ?? true) : false;
    const zielEmail =
      typeof body.zielEmail === 'string' && body.zielEmail.trim()
        ? body.zielEmail.trim().toLowerCase()
        : undefined;
    if (zielEmail && !zielEmail.includes('@')) {
      return fehler(400, 'Ungültige Ziel-E-Mail-Adresse.', 'VALIDATION_ERROR');
    }
    const bestaetigungErforderlich = Boolean(body.bestaetigungErforderlich);
    const gueltigTage = Number(body.gueltigTage ?? 7);
    if (!Number.isFinite(gueltigTage) || gueltigTage < 1 || gueltigTage > 90) {
      return fehler(400, 'Gültigkeit muss zwischen 1 und 90 Tagen liegen.', 'VALIDATION_ERROR');
    }
    const gueltigBis = new Date(Date.now() + gueltigTage * 24 * 60 * 60 * 1000).toISOString();

    try {
      const erstellt = await org.createInvitation({
        spaceId: targetSpace.id,
        role,
        tags,
        alsoJoinRoot,
        zielEmail,
        bestaetigungErforderlich,
        gueltigBis,
      });

      let notificationResult = null;
      if (Boolean(body.perEmailSenden) && zielEmail && ctx.notifications) {
        try {
          notificationResult = await ctx.notifications.send({
            eventType: 'org-admin.space-invitation',
            title: `Einladung zu ${targetSpace.name}`,
            message: `Du wurdest in den Space "${targetSpace.name}" eingeladen. Einladungslink: ${erstellt.pfad}`,
            linkPath: erstellt.pfad,
            priority: 'info',
            metadata: {
              spaceId: targetSpace.id,
              invitationId: erstellt.einladung.id,
              zielEmail,
              role,
            },
          });
        } catch {
          notificationResult = null;
        }
      }

      return json(201, {
        einladung: erstellt.einladung,
        token: erstellt.token,
        pfad: erstellt.pfad,
        notification: notificationResult,
      });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Einladung konnte nicht erstellt werden.');
    }
  }

  const inviteDeleteMatch = pfad.match(/^\/invites\/([^/]+)$/);
  if (req.method === 'DELETE' && inviteDeleteMatch) {
    const sperre = pruefeSpaceSchreibzugriff(space, ctx);
    if (sperre) return sperre;

    const invitationId = decodeURIComponent(inviteDeleteMatch[1]);
    try {
      const widerrufen = await org.revokeInvitation(invitationId);
      if (!widerrufen) {
        return fehler(404, 'Einladung nicht gefunden.', 'NOT_FOUND');
      }
      return json(200, { revoked: true, invitationId });
    } catch (err) {
      return mapCoreFehlerAntwort(err, 'Einladung konnte nicht widerrufen werden.');
    }
  }

  // --- 5. Module (Space & verwaltete Kind-Spaces) ---
  if (req.method === 'GET' && pfad === '/modules') {
    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    const kindSpaces = alleBaumSpaces
      .filter((s) => s.parentSpaceId === space.id && verwalteteIds.has(s.id) && s.status !== 'ARCHIVED')
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));

    const verfuegbar = await org.listAvailableModules();
    const fachModule = verfuegbar.filter((m) => m.manifest.navigation.surface === 'app');

    let coreSteuerungAktiv = true;
    let hinweisCode: 'CORE_SCOPE_MODULES_UNAVAILABLE' | null = null;
    const spaceAktivSet = new Set<string>();
    const kindAktivSets = new Map<string, Set<string>>();

    try {
      const aktivImSpace = await org.listScopeModules('space', space.id);
      for (const id of aktivImSpace) spaceAktivSet.add(id);

      for (const kind of kindSpaces) {
        const aktivImKind = await org.listScopeModules('space', kind.id);
        kindAktivSets.set(kind.id, new Set(aktivImKind));
      }
    } catch {
      coreSteuerungAktiv = false;
      hinweisCode = 'CORE_SCOPE_MODULES_UNAVAILABLE';
      const fallbackRes = await ctx.db.query<{
        space_id: string;
        plugin_id: string;
        enabled: boolean;
      }>(`SELECT space_id, plugin_id, enabled FROM space_module_settings`, []);
      for (const row of fallbackRes.rows) {
        if (!row.enabled) continue;
        if (row.space_id === space.id) {
          spaceAktivSet.add(row.plugin_id);
        } else {
          const s = kindAktivSets.get(row.space_id) ?? new Set<string>();
          s.add(row.plugin_id);
          kindAktivSets.set(row.space_id, s);
        }
      }
    }

    const modules: SpaceModulEintragDTO[] = fachModule
      .map((m) => {
        const kindAktivMap: Record<string, boolean> = {};
        for (const kind of kindSpaces) {
          kindAktivMap[kind.id] = kindAktivSets.get(kind.id)?.has(m.pluginId) ?? false;
        }
        return {
          pluginId: m.pluginId,
          name: m.manifest.name,
          kurzbeschreibung: m.manifest.kurzbeschreibung,
          version: m.version,
          catalogCategory: m.manifest.catalogCategory,
          navigationSection: m.manifest.navigation.section,
          scopes: [...m.manifest.navigation.scopes],
          spaceAktiv: spaceAktivSet.has(m.pluginId),
          kindAktivMap,
          quelle: (coreSteuerungAktiv ? 'core' : 'plugin-settings') as 'core' | 'plugin-settings',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));

    return json(200, {
      space,
      kindSpaces,
      modules,
      coreSteuerungAktiv,
      isReadOnly,
      hinweisCode,
    });
  }

  const modulePutMatch = pfad.match(/^\/modules\/([^/]+)$/);
  if (req.method === 'PUT' && modulePutMatch) {
    const pluginId = decodeURIComponent(modulePutMatch[1]);
    const body = leseObjektBody(req.body);
    const targetSpaceId =
      typeof body.spaceId === 'string' && body.spaceId.trim() ? body.spaceId.trim() : space.id;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : null;

    if (enabled === null) {
      return fehler(400, 'enabled muss ein Boolean-Wert sein.', 'VALIDATION_ERROR');
    }

    const verwalteteIds = await ermittleVerwalteteNachkommen(space, alleBaumSpaces, ctx, org);
    if (targetSpaceId !== space.id && !verwalteteIds.has(targetSpaceId)) {
      return fehler(403, 'Keine Admin-Berechtigung für diesen Space.', 'FORBIDDEN');
    }
    const targetSpace = baumById.get(targetSpaceId) ?? space;
    const sperre = pruefeSpaceSchreibzugriff(targetSpace, ctx);
    if (sperre) return sperre;

    try {
      await org.setScopeModuleEnabled('space', targetSpace.id, pluginId, enabled);
    } catch {
      await ctx.db.query(
        `INSERT INTO space_module_settings (space_id, plugin_id, enabled, updated_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (space_id, plugin_id)
         DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at`,
        [targetSpace.id, pluginId, enabled, new Date().toISOString()]
      );
    }

    return json(200, {
      spaceId: targetSpace.id,
      pluginId,
      enabled,
    });
  }

  return fehler(404, `Unbekannte Space-Route: ${req.method} ${pfad}`, 'NOT_FOUND');
}

export async function handleOrgAdminRequest(
  req: PluginBackendAnfrage,
  ctx: PluginBackendKontext
): Promise<PluginBackendAntwort> {
  const pfad = normalisierePfad(req.path);

  if (req.scope === 'system') {
    return handleSystemScope(req, ctx, pfad);
  }
  if (req.scope === 'space') {
    return handleSpaceScope(req, ctx, pfad);
  }
  return fehler(
    403,
    `Scope "${req.scope}" wird von org-admin nicht unterstützt (erwartet: space oder system).`,
    'UNSUPPORTED_SCOPE'
  );
}
