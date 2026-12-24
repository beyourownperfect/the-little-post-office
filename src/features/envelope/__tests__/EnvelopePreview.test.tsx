import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDefaultEnvelopeConfig } from '../../../domain/envelope';
import { EnvelopePreview } from '../EnvelopePreview';

describe('EnvelopePreview', () => {
  it('renders recipient, sender, note, stamp, and wax seal labels', () => {
    const env = createDefaultEnvelopeConfig({
      envelopeTheme: 'par_avion_airmail',
      stampTheme: 'banyan_bird',
      sealTheme: 'emerald_leaf',
      recipientDisplayName: 'Meera',
      senderDisplayName: 'Sandeep',
      displayDate: '2026-12-24',
    });

    render(<EnvelopePreview envelope={env} messageNote="Read with chai." />);
    expect(screen.getByText('Meera')).toBeInTheDocument();
    expect(screen.getByText(/FROM: Sandeep/i)).toBeInTheDocument();
    expect(screen.getByText(/Read with chai/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Postage stamp: Songbird/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Wax seal: Emerald Leaf/i)).toBeInTheDocument();
  });

  it('renders Registered Mail badge when registered_post theme is selected', () => {
    const env = createDefaultEnvelopeConfig({ envelopeTheme: 'registered_post' });
    render(<EnvelopePreview envelope={env} />);
    expect(screen.getByText('REGISTERED')).toBeInTheDocument();
  });
});
