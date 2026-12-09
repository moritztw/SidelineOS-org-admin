import { definierePlugin, type PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import { manifest } from '../manifest.ts';
import { InvitesPanel } from './InvitesPanel.tsx';
import { MembersPanel } from './MembersPanel.tsx';
import { ModulesPanel } from './ModulesPanel.tsx';
import { SystemClubsPanel } from './SystemClubsPanel.tsx';
import { SystemUsersPanel } from './SystemUsersPanel.tsx';
import { TeamMembersPanel } from './TeamMembersPanel.tsx';
import { TeamsPanel } from './TeamsPanel.tsx';
import { tText } from './i18n.ts';

function renderPanelInhalt(props: PluginSettingsPanelProps) {
  switch (props.panelId) {
    case 'club-teams':
      return <TeamsPanel {...props} />;
    case 'club-members':
      return <MembersPanel {...props} />;
    case 'club-team-members':
      return <TeamMembersPanel {...props} />;
    case 'club-invites':
      return <InvitesPanel {...props} />;
    case 'club-modules':
      return <ModulesPanel {...props} />;
    case 'system-clubs':
      return <SystemClubsPanel {...props} />;
    case 'system-users':
      return <SystemUsersPanel {...props} />;
    default:
      return (
        <section className="rounded-lg border border-sl-border bg-sl-surface p-6 text-sm text-sl-muted">
          {tText(
            props.locale,
            `Unbekanntes org-admin Einstellungs-Panel: "${props.panelId}".`,
            `Unknown org-admin settings panel: "${props.panelId}".`
          )}
        </section>
      );
  }
}

export function OrgAdminSettingsPanel(props: PluginSettingsPanelProps) {
  return <div data-sl-plugin="org-admin">{renderPanelInhalt(props)}</div>;
}

export const plugin = definierePlugin({
  manifest,
  SettingsPanel: OrgAdminSettingsPanel,
});

export const frontendPlugin = plugin;
export default plugin;
