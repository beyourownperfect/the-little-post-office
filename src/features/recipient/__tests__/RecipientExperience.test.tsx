import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultEnvelopeConfig } from '../../../domain/envelope';

vi.mock('../../../services/keepsakeService', () => ({
  isKeepsakeSaved: vi.fn().mockResolvedValue(false),
  saveToKeepsakeBox: vi.fn().mockResolvedValue(undefined),
}));
import { HoldToSealButton } from '../../envelope/HoldToSealButton';
import type { ResolvedDeliveryPayload } from '../../../services/deliveryService';
import { SampleParcelDemo } from '../../desk-opening/SampleParcelDemo';
import { BrassDialLock } from '../../puzzle-lock/BrassDialLock';
import { MendedSealPuzzle } from '../../puzzle-lock/MendedSealPuzzle';
import { TypewriterWordLock } from '../../puzzle-lock/TypewriterWordLock';
import { LetterReader } from '../LetterReader';

describe('Assemble with Care puzzle locks', () => {
  it('BrassDialLock spins dials and calls onAttemptUnlock with 4-digit code', async () => {
    const attempt = vi.fn().mockResolvedValue({ ok: true });
    render(<BrassDialLock hint="Date clue" onAttemptUnlock={attempt} />);

    await userEvent.click(screen.getByRole('button', { name: 'Increase dial 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase dial 4' }));
    await userEvent.click(screen.getByRole('button', { name: 'Increase dial 4' }));
    await userEvent.click(screen.getByRole('button', { name: /Pull brass latch/i }));
    expect(attempt).toHaveBeenCalledWith('1002');
  });

  it('TypewriterWordLock stamps letters and submits secret word', async () => {
    const attempt = vi.fn().mockResolvedValue({ ok: true });
    render(<TypewriterWordLock hint="Warm drink" onAttemptUnlock={attempt} />);

    await userEvent.click(screen.getByRole('button', { name: 'C' }));
    await userEvent.click(screen.getByRole('button', { name: 'H' }));
    await userEvent.click(screen.getByRole('button', { name: 'A' }));
    await userEvent.click(screen.getByRole('button', { name: 'I' }));
    await userEvent.click(screen.getByRole('button', { name: /Pull return lever/i }));
    expect(attempt).toHaveBeenCalledWith('CHAI');
  });

  it('MendedSealPuzzle completes after placing all 6 pieces', () => {
    vi.useFakeTimers();
    try {
      const onComplete = vi.fn();
      render(<MendedSealPuzzle onComplete={onComplete} />);
      const buttons = screen.getAllByRole('button', { name: /seal piece/i });
      expect(buttons).toHaveLength(6);
      for (const btn of buttons) {
        fireEvent.click(btn);
      }
      act(() => {
        vi.advanceTimersByTime(700);
      });
      expect(onComplete).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SampleParcelDemo', () => {
  it('opens the live sample parcel through seal break and pull', async () => {
    render(<SampleParcelDemo />);
    await userEvent.click(screen.getByRole('button', { name: /Break sample wax seal/i }));
    const pullBtn = await screen.findByRole('button', { name: /Pull out letter/i });
    await userEvent.click(pullBtn);
    expect(screen.getByText(/Some notes deserve more than a notification/i)).toBeInTheDocument();
  });
});

describe('LetterReader', () => {
  const samplePayload: ResolvedDeliveryPayload = {
    state: 'ready',
    lockType: 'none',
    envelope: {
      ...createDefaultEnvelopeConfig({
        senderDisplayName: 'Sandeep',
        recipientDisplayName: 'Meera',
        displayDate: '2026-12-25',
      }),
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

  it('supports zoom controls, magnifying loupe toggle, stack view, and archival backup button', async () => {
    render(
      <MemoryRouter>
        <LetterReader shareToken={'a'.repeat(43)} payload={samplePayload} onFoldBack={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('100%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Zoom in/i }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Use magnifying loupe/i }));
    expect(screen.getByRole('button', { name: /Hide magnifying loupe/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save offline backup/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Keep in my Keepsake Box/i })).toBeInTheDocument();
  });

  it('hides downloads and archival backup when allowDownload is false', () => {
    render(
      <MemoryRouter>
        <LetterReader
          payload={{ ...samplePayload, letter: { ...samplePayload.letter, allowDownload: false } }}
          onFoldBack={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /Download/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save offline backup/i })).not.toBeInTheDocument();
  });

  it('shows the one-shot echo box only when allowEcho is enabled and shareToken is present', () => {
    const { rerender } = render(
      <MemoryRouter>
        <LetterReader shareToken={'a'.repeat(43)} payload={samplePayload} onFoldBack={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/Leave a line back/i)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <LetterReader
          shareToken={'a'.repeat(43)}
          payload={{ ...samplePayload, envelope: { ...samplePayload.envelope, allowEcho: false } }}
          onFoldBack={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByLabelText(/Leave a line back/i)).not.toBeInTheDocument();
  });
});

describe('HoldToSealButton', () => {
  it('seals via the accessible tap fallback', () => {
    const onSealed = vi.fn();
    render(<HoldToSealButton sealTheme="oxblood_quill" onSealed={onSealed} />);
    fireEvent.click(screen.getByRole('button', { name: /Tap instead to seal/i }));
    expect(onSealed).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Sealed.')).toBeInTheDocument();
  });
});
