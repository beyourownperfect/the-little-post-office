import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultEnvelopeConfig } from '../../../domain/envelope';
import type { ResolvedDeliveryPayload } from '../../../services/deliveryService';
import { EnvelopeOpeningSequence } from '../EnvelopeOpeningSequence';
import { LetterReader } from '../LetterReader';

describe('EnvelopeOpeningSequence', () => {
  it('allows skipping straight to the letter and triggers onComplete', async () => {
    const onComplete = vi.fn();
    render(
      <EnvelopeOpeningSequence
        envelope={createDefaultEnvelopeConfig({ recipientDisplayName: 'Meera' })}
        reducedMotion={false}
        onComplete={onComplete}
      />,
    );

    expect(screen.getByText(/For Meera/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Skip animation/i }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('LetterReader', () => {
  const samplePayload: ResolvedDeliveryPayload = {
    envelope: {
      envelopeTheme: 'par_avion_airmail',
      stampTheme: 'post_quill',
      sealTheme: 'oxblood_quill',
      senderDisplayName: 'Sandeep',
      recipientDisplayName: 'Meera',
      displayDate: '2026-12-24',
      messageNote: 'Read slowly.',
    },
    letter: {
      title: 'December Letter',
      allowDownload: true,
      pageCount: 2,
      pages: [
        { order: 0, url: 'blob:p1', width: 800, height: 1000 },
        { order: 1, url: 'blob:p2', width: 800, height: 1000 },
      ],
    },
    expiresAt: null,
    isLocalPreview: true,
  };

  it('supports zoom controls and conditional download buttons', async () => {
    const onFoldBack = vi.fn();
    render(<LetterReader payload={samplePayload} onFoldBack={onFoldBack} />);

    expect(screen.getByText('100%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Zoom in/i }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Reset zoom/i }));
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Download/i })).toHaveLength(2);
  });

  it('hides download buttons when allowDownload is false', () => {
    render(
      <LetterReader
        payload={{
          ...samplePayload,
          letter: { ...samplePayload.letter, allowDownload: false },
        }}
        onFoldBack={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Download/i })).not.toBeInTheDocument();
  });
});
