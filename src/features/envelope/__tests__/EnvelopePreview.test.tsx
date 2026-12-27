import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDefaultEnvelopeConfig } from '../../../domain/envelope';
import { EnvelopePreview } from '../EnvelopePreview';

describe('EnvelopePreview', () => {
  it('shows who the letter is for, who it is from, and its stamp', () => {
    const envelope = createDefaultEnvelopeConfig({
      stampTheme: 'lotus_prem',
      recipientDisplayName: 'Meera',
      senderDisplayName: 'Sandeep',
    });
    render(<EnvelopePreview envelope={envelope} />);
    expect(screen.getByText('Meera')).toBeInTheDocument();
    expect(screen.getByText('From Sandeep')).toBeInTheDocument();
    expect(screen.getByLabelText(/Lotus, love/)).toBeInTheDocument();
  });
});
