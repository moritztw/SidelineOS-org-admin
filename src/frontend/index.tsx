import { definierePlugin, type PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import { manifest } from '../manifest.ts';
import { SpaceChildrenPanel } from './SpaceChildrenPanel.tsx';
import { SpaceGeneralPanel } from './SpaceGeneralPanel.tsx';
import { SpaceInvitesPanel } from './SpaceInvitesPanel.tsx';
import { SpaceMembersPanel } from './SpaceMembersPanel.tsx';
import { SpaceModulesPanel } from './SpaceModulesPanel.tsx';
import { SystemAnalyticsPanel } from './SystemAnalyticsPanel.tsx';
import { SystemSpacesPanel } from './SystemSpacesPanel.tsx';
import { SystemUsersPanel } from './SystemUsersPanel.tsx';
import { tText } from './i18n.ts';

function renderPanelInhalt(props: PluginSettingsPanelProps) {
  switch (props.panelId) {
    case 'space-general':
      return <SpaceGeneralPanel {...props} />;
    case 'space-children':
      return <SpaceChildrenPanel {...props} />;
    case 'space-members':
      return <SpaceMembersPanel {...props} />;
    case 'space-invites':
      return <SpaceInvitesPanel {...props} />;
    case 'space-modules':
      return <SpaceModulesPanel {...props} />;
    case 'system-spaces':
      return <SystemSpacesPanel {...props} />;
    case 'system-users':
      return <SystemUsersPanel {...props} />;
    case 'system-analytics':
      return <SystemAnalyticsPanel {...props} />;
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
