import { Archive, Lock, Eye } from 'lucide-react';
import type {
  SpaceKontext,
  SpaceLockInfo,
  UnterstuetzteSprache,
} from '@sidelineos/plugin-sdk';
import { formatDatumZeit, tText } from './i18n.ts';

interface SpaceStatusBannerProps {
  space: SpaceKontext | null;
  isReadOnly?: boolean;
  lockInfo?: SpaceLockInfo | null;
  locale: UnterstuetzteSprache;
}

export function SpaceStatusBanner({
  space,
  isReadOnly,
  lockInfo,
  locale,
}: SpaceStatusBannerProps) {
  if (!space) return null;

  if (space.status === 'LOCKED') {
    const owner = space.lockOwnerNode ?? lockInfo?.ownerNode ?? null;
    const expires = space.lockExpiresAt ?? lockInfo?.expiresAt ?? null;
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border border-sl-danger/50 bg-sl-danger/10 px-4 py-3 text-sm text-sl-danger-text"
      >
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium">
            {tText(
              locale,
              'Dieser Space ist derzeit gesperrt (HTTP 423 SPACE_LOCKED).',
              'This space is currently locked (HTTP 423 SPACE_LOCKED).'
            )}
          </p>
          <p className="text-xs leading-relaxed text-sl-primary/90">
            {owner
              ? tText(
                  locale,
                  `Ausgecheckt durch Knoten "${owner}"`,
                  `Checked out by node "${owner}"`
                )
              : tText(
                  locale,
                  'Externer Schreibschutz aktiv (z. B. Camp-Mirroring / Föderation)',
                  'External write lock active (e.g. Camp Mirroring / Federation)'
                )}
            {expires && (
              <>
                <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
                  ·
                </span>
                {tText(locale, 'Sperre bis', 'Lock until')}{' '}
                <span className="font-mono tabular-nums">{formatDatumZeit(expires, locale)}</span>
              </>
            )}
            <span className="mx-1.5 text-sl-subtle" aria-hidden="true">
              ·
            </span>
            {tText(
              locale,
              'Alle Schreibaktionen sind deaktiviert. Entsperren erfolgt ausschließlich über Core bzw. SidelineOS-fedify.',
              'All write actions are disabled. Unlocking is handled exclusively by Core or SidelineOS-fedify.'
            )}
          </p>
        </div>
      </div>
    );
  }

  if (space.status === 'ARCHIVED') {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border border-sl-border-strong bg-sl-surface px-4 py-3 text-sm text-sl-warning-text"
      >
        <Archive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-medium">
            {tText(
              locale,
              'Archivierter Space (Lesemodus · HTTP 409 SPACE_ARCHIVED)',
              'Archived space (Read-only · HTTP 409 SPACE_ARCHIVED)'
            )}
          </p>
          <p className="text-xs text-sl-muted">
            {tText(
              locale,
              'Inhalte bleiben erhalten, Änderungen sind jedoch blockiert. Space-Admins können den Space unter "Allgemein & Status" jederzeit reaktivieren.',
              'Content remains preserved, while modifications are blocked. Space admins can reactivate the space under "General & Status".'
            )}
          </p>
        </div>
      </div>
    );
  }

  if (isReadOnly) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-lg border border-sl-border bg-sl-surface px-4 py-3 text-xs text-sl-muted"
      >
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-sl-subtle" aria-hidden="true" />
        <span>
          {tText(
            locale,
            'Schreibgeschützte Ansicht: Deine aktuelle Rolle erlaubt keine Änderungen in diesem Space.',
            'Read-only view: your current role does not permit changes in this space.'
          )}
        </span>
      </div>
    );
  }

  return null;
}
