import { definiereBackendPlugin } from '@sidelineos/plugin-sdk';
import { manifest } from '../manifest.ts';
import { handleOrgAdminRequest } from './handlers.ts';
import { migrations } from './migrations.ts';

export const backendPlugin = definiereBackendPlugin({
  manifest,
  migrations,
  handleRequest: handleOrgAdminRequest,
});

export default backendPlugin;
