import type { PluginSqlMigration } from '@sidelineos/plugin-sdk';

/**
 * Optionale Schema-Migrationen im isolierten Plugin-Schema `plugin_org_admin`.
 * SidelineOS-Core setzt `search_path` automatisch auf `plugin_org_admin`.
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
];
