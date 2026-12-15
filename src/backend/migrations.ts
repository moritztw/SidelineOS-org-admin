import type { PluginSqlMigration } from '@sidelineos/plugin-sdk';

/**
 * Schema-Migrationen im isolierten Plugin-Schema `plugin_org_admin`.
 * SidelineOS-Core setzt `search_path` automatisch auf `plugin_org_admin`.
 *
 * Migration `003_unified_spaces` migriert bestehende v0.2-Daten verlustfrei,
 * da SidelineOS-Core `club.id` und `team.id` 1:1 als `space.id` übernimmt.
 */
export const migrations: PluginSqlMigration[] = [
  {
    name: '001_group_templates',
    sql: `
      CREATE TABLE IF NOT EXISTS group_templates (
        id TEXT PRIMARY KEY,
        club_id TEXT NOT NULL,
        name TEXT NOT NULL,
        groups_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_group_templates_club_id
        ON group_templates (club_id);
    `,
  },
  {
    name: '002_club_module_settings',
    sql: `
      CREATE TABLE IF NOT EXISTS club_module_settings (
        club_id TEXT NOT NULL,
        scope_typ TEXT NOT NULL,
        scope_id TEXT NOT NULL,
        plugin_id TEXT NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (club_id, scope_typ, scope_id, plugin_id)
      );
      CREATE INDEX IF NOT EXISTS idx_club_module_settings_club
        ON club_module_settings (club_id);
    `,
  },
  {
    name: '003_unified_spaces',
    sql: `
      ALTER TABLE group_templates
        ADD COLUMN IF NOT EXISTS space_id TEXT;

      UPDATE group_templates
        SET space_id = club_id
        WHERE space_id IS NULL;

      CREATE INDEX IF NOT EXISTS idx_group_templates_space_id
        ON group_templates (space_id);

      CREATE TABLE IF NOT EXISTS space_module_settings (
        space_id TEXT NOT NULL,
        plugin_id TEXT NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (space_id, plugin_id)
      );

      INSERT INTO space_module_settings (space_id, plugin_id, enabled, updated_at)
      SELECT scope_id, plugin_id, enabled, updated_at
      FROM club_module_settings
      ON CONFLICT (space_id, plugin_id) DO NOTHING;
    `,
  },
];
