import { IndianStamp } from '../../components/IndianStamp';
import type { EnvelopeConfig } from '../../domain/envelope';

/** A sealed letter as it looks lying on the desk, face up. */
export function EnvelopePreview({ envelope }: { envelope: EnvelopeConfig }) {
  return (
    <div className="desk-envelope" data-testid="envelope-preview">
      <IndianStamp id={envelope.stampTheme} className="desk-envelope-stamp" />
      {envelope.senderDisplayName && (
        <span className="desk-envelope-from">From {envelope.senderDisplayName}</span>
      )}
      <span className="desk-envelope-name">{envelope.recipientDisplayName || 'You'}</span>
    </div>
  );
}
