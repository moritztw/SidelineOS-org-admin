import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { migrations } from '../src/backend/migrations.ts';
import { manifest } from '../src/manifest.ts';
import { MockSidelineCoreRuntime } from '../src/sandbox/mockCoreRuntime.ts';

async function apiJson(
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>,
  path: string,
  init?: RequestInit
): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await apiFetch(path, init);
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

describe('SidelineOS-org-admin v0.3.0 (SDK v3.0)', () => {
  it('erfüllt den SDK-v3.0-Manifest- und Taxonomie-Vertrag', () => {
    assert.equal(manifest.id, 'org-admin');
    assert.equal(manifest.version, '0.3.0');
    assert.equal(manifest.sdkVersion, '3.0');
    assert.equal(manifest.minCoreVersion, '0.3.0');
    assert.equal(manifest.catalogCategory, 'core');
    assert.equal(manifest.navigation.surface, 'system');
    assert.deepEqual(manifest.navigation.scopes, ['space', 'global']);

    assert.ok(manifest.permissions.includes('ui:space-panel'));
    assert.ok(manifest.permissions.includes('ui:system-panel'));
    assert.ok(manifest.permissions.includes('core:org-manage'));
    assert.ok(manifest.permissions.includes('core:users-manage'));
    assert.ok(manifest.permissions.includes('core:analytics-read'));
    assert.ok(!manifest.permissions.includes('core:space-lock'));

    const panels = manifest.navigation.settingsPanels ?? [];
    const spacePanels = panels.filter((p) => p.target === 'space');
    const systemPanels = panels.filter((p) => p.target === 'system');
    assert.equal(spacePanels.length, 5);
    assert.equal(systemPanels.length, 3);
    assert.deepEqual(
      spacePanels.map((p) => p.id),
      ['space-general', 'space-children', 'space-members', 'space-invites', 'space-modules']
    );
    assert.deepEqual(
      systemPanels.map((p) => p.id),
      ['system-spaces', 'system-users', 'system-analytics']
    );

    assert.ok(migrations.some((m) => m.name === '003_unified_spaces'));
  });

  it('verwaltet Stammdaten, Archivierung (409 SPACE_ARCHIVED) und Reaktivierung', async () => {
    const rt = new MockSidelineCoreRuntime();
    const api = rt.createApiFetch({
      scope: 'space',
      userUuid: 'usr_anna',
      spaceId: 'space_monarchs',
      locale: 'de',
    });

    const getRes = await apiJson(api, '/general');
    assert.equal(getRes.status, 200);
    assert.equal((getRes.body.space as { name: string }).name, 'Dresden Monarchs e.V.');

    const patchRes = await apiJson(api, '/general', {
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Dresden Monarchs Verein',
        visibility: 'public',
        joinPolicy: 'approval',
        memberListVisibility: 'admins_only',
      }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((patchRes.body.space as { visibility: string }).visibility, 'public');

    // Archivieren
    const archiveRes = await apiJson(api, '/status', {
      method: 'PUT',
      body: JSON.stringify({ status: 'ARCHIVED' }),
    });
    assert.equal(archiveRes.status, 200);
    assert.equal((archiveRes.body.space as { status: string }).status, 'ARCHIVED');

    // Schreiben auf archiviertem Space wird mit 409 SPACE_ARCHIVED blockiert
    const blockedPatch = await apiJson(api, '/general', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Darf nicht klappen' }),
    });
    assert.equal(blockedPatch.status, 409);
    assert.equal(blockedPatch.body.code, 'SPACE_ARCHIVED');

    // Reaktivieren ist erlaubt
    const reactivateRes = await apiJson(api, '/status', {
      method: 'PUT',
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    assert.equal(reactivateRes.status, 200);
    assert.equal((reactivateRes.body.space as { status: string }).status, 'ACTIVE');
  });

  it('blockiert Schreibzugriffe auf gesperrten Spaces mit HTTP 423 SPACE_LOCKED', async () => {
    const rt = new MockSidelineCoreRuntime();
    const api = rt.createApiFetch({
      scope: 'space',
      userUuid: 'usr_anna',
      spaceId: 'space_camp_2026',
      locale: 'de',
    });

    const patchLocked = await apiJson(api, '/general', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Gesperrtes Camp' }),
    });
    assert.equal(patchLocked.status, 423);
    assert.equal(patchLocked.body.code, 'SPACE_LOCKED');
    assert.equal(patchLocked.body.lockOwnerNode, 'camp-box-01.monarchs.local');

    const statusLocked = await apiJson(api, '/status', {
      method: 'PUT',
      body: JSON.stringify({ status: 'ARCHIVED' }),
    });
    assert.equal(statusLocked.status, 423);
    assert.equal(statusLocked.body.code, 'SPACE_LOCKED');
  });

  it('erzwingt Tiefengrenze (Ebene 3) und Zyklenfreiheit bei Unter-Spaces & moveSpace', async () => {
    const rt = new MockSidelineCoreRuntime();
    const rootApi = rt.createApiFetch({
      scope: 'space',
      userUuid: 'usr_anna',
      spaceId: 'space_monarchs',
      locale: 'de',
    });

    // Tiefe 3 darf keinen weiteren Unter-Space bekommen
    const tooDeep = await apiJson(rootApi, '/children', {
      method: 'POST',
      body: JSON.stringify({
        parentSpaceId: 'space_gfl_offense',
        name: 'QB Room',
        kind: 'group',
      }),
    });
    assert.equal(tooDeep.status, 409);
    assert.equal(tooDeep.body.code, 'MAX_DEPTH_EXCEEDED');

    // Zyklische Verschiebung von space_football unter seinen eigenen Nachkommen space_gfl blockieren
    const cycleRes = await apiJson(rootApi, '/children/space_football/move', {
      method: 'POST',
      body: JSON.stringify({ newParentSpaceId: 'space_gfl' }),
    });
    assert.equal(cycleRes.status, 409);
    assert.equal(cycleRes.body.code, 'CYCLE_DETECTED');

    // Gültiges Verschieben von space_gfl_offense (Tiefe 3) unter space_football (Tiefe 1) → neue Tiefe 2
    const validMove = await apiJson(rootApi, '/children/space_gfl_offense/move', {
      method: 'POST',
      body: JSON.stringify({ newParentSpaceId: 'space_football' }),
    });
    assert.equal(validMove.status, 200);
    assert.equal((validMove.body.space as { depth: number }).depth, 2);
  });

  it('verwaltet Mitglieder, GUEST-Rolle, Tags, Tag-Vorlagen und schützt letzten SPACE_ADMIN', async () => {
    const rt = new MockSidelineCoreRuntime();
    const api = rt.createApiFetch({
      scope: 'space',
      userUuid: 'usr_anna',
      spaceId: 'space_monarchs',
      locale: 'de',
    });

    // Letzten aktiven SPACE_ADMIN (usr_anna) nicht herabstufen oder entfernen
    const demoteLast = await apiJson(api, '/members/usr_anna', {
      method: 'PUT',
      body: JSON.stringify({ role: 'MEMBER' }),
    });
    assert.equal(demoteLast.status, 409);
    assert.equal(demoteLast.body.code, 'LAST_SPACE_ADMIN');

    const deleteLast = await apiJson(api, '/members/usr_anna', {
      method: 'DELETE',
    });
    assert.equal(deleteLast.status, 409);
    assert.equal(deleteLast.body.code, 'LAST_SPACE_ADMIN');

    // Mitglied auf GUEST setzen und Tags pflegen
    const updateMember = await apiJson(api, '/members/usr_jonas', {
      method: 'PUT',
      body: JSON.stringify({ role: 'GUEST', tags: ['QB', 'Video-Gast'] }),
    });
    assert.equal(updateMember.status, 200);

    // Mitgliedschaft entfernen — autarkes Benutzerkonto bleibt erhalten
    const removeRes = await apiJson(api, '/members/usr_lena', { method: 'DELETE' });
    assert.equal(removeRes.status, 200);
    assert.ok(rt.users.some((u) => u.uuid === 'usr_lena'));

    // Tag-Vorlage anlegen und löschen
    const tplCreate = await apiJson(api, '/tag-templates', {
      method: 'POST',
      body: JSON.stringify({ name: 'Specialists', tags: ['Kicker', 'Punter', 'LS'] }),
    });
    assert.equal(tplCreate.status, 201);
    const tplId = (tplCreate.body.template as { id: string }).id;
    const tplDel = await apiJson(api, `/tag-templates/${tplId}`, { method: 'DELETE' });
    assert.equal(tplDel.status, 200);
  });

  it('erstellt Space-Einladungen mit alsoJoinRoot und schaltet Space-Module', async () => {
    const rt = new MockSidelineCoreRuntime();
    const api = rt.createApiFetch({
      scope: 'space',
      userUuid: 'usr_anna',
      spaceId: 'space_monarchs',
      locale: 'de',
    });

    const inviteRes = await apiJson(api, '/invites', {
      method: 'POST',
      body: JSON.stringify({
        spaceId: 'space_gfl',
        role: 'GUEST',
        tags: ['Scout'],
        alsoJoinRoot: true,
        gueltigTage: 14,
      }),
    });
    assert.equal(inviteRes.status, 201);
    const einladung = inviteRes.body.einladung as {
      id: string;
      role: string;
      alsoJoinRoot: boolean;
    };
    assert.equal(einladung.role, 'GUEST');
    assert.equal(einladung.alsoJoinRoot, true);

    const revokeRes = await apiJson(api, `/invites/${einladung.id}`, { method: 'DELETE' });
    assert.equal(revokeRes.status, 200);

    // Module prüfen & umschalten
    const modRes = await apiJson(api, '/modules');
    assert.equal(modRes.status, 200);
    const modules = modRes.body.modules as Array<{ pluginId: string; catalogCategory: string }>;
    assert.ok(modules.some((m) => m.pluginId === 'calendar' && m.catalogCategory === 'organisation'));

    const toggleRes = await apiJson(api, '/modules/pdfme', {
      method: 'PUT',
      body: JSON.stringify({ spaceId: 'space_monarchs', enabled: true }),
    });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.enabled, true);
  });

  it('steuert Mandanten-Wurzel-Spaces, globale Benutzer und k-anonyme DSGVO-Analytics (Sysadmin)', async () => {
    const rt = new MockSidelineCoreRuntime();
    const sysApi = rt.createApiFetch({
      scope: 'system',
      userUuid: 'usr_sysadmin',
      locale: 'de',
    });

    // 1. Wurzel-Spaces Metadaten-only + Neuanlage
    const listSpaces = await apiJson(sysApi, '/spaces');
    assert.equal(listSpaces.status, 200);
    assert.equal((listSpaces.body.spaces as unknown[]).length, 2);

    const createRoot = await apiJson(sysApi, '/spaces', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Berlin Rebels',
        kind: 'club',
        initialAdminMode: 'existing',
        initialAdminUserUuid: 'usr_anna',
      }),
    });
    assert.equal(createRoot.status, 201);

    // 2. Registrierungsmodus & globale Benutzerverwaltung inkl. 409-Schutz
    const setMode = await apiJson(sysApi, '/registration-mode', {
      method: 'PUT',
      body: JSON.stringify({ mode: 'open' }),
    });
    assert.equal(setMode.status, 200);
    assert.equal(setMode.body.mode, 'open');

    const selfDelete = await apiJson(sysApi, '/users/usr_sysadmin', { method: 'DELETE' });
    assert.equal(selfDelete.status, 409);
    assert.equal(selfDelete.body.code, 'SELF_DELETE_FORBIDDEN');

    const resetToken = await apiJson(sysApi, '/users/usr_marco/password-reset', {
      method: 'POST',
      body: JSON.stringify({ expiresInHours: 12 }),
    });
    assert.equal(resetToken.status, 201);
    assert.equal(resetToken.body.resetEndpoint, '/api/v3/auth/reset-password');

    // 3. DSGVO-Nutzungsstatistiken (k >= 5, suppressed: true) & Toggle
    const analyticsRes = await apiJson(sysApi, '/analytics');
    assert.equal(analyticsRes.status, 200);
    const rollups = analyticsRes.body.rollups as Array<{
      suppressed: boolean;
      uniqueActors: number | null;
    }>;
    assert.ok(rollups.length > 0);
    for (const r of rollups) {
      if (r.suppressed) {
        assert.equal(r.uniqueActors, null);
      } else {
        assert.ok(typeof r.uniqueActors === 'number' && r.uniqueActors >= 5);
      }
    }

    const disableAnalytics = await apiJson(sysApi, '/analytics/enabled', {
      method: 'PUT',
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(disableAnalytics.status, 200);
    assert.equal(disableAnalytics.body.enabled, false);
  });
});
