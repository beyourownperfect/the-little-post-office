import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultEnvelopeConfig } from '../../../domain/envelope';

vi.mock('../../../services/keepsakeService', () => ({
  isKeepsakeSaved: vi.fn().mockResolvedValue(false),
  saveToKeepsakeBox: vi.fn().mockResolvedValue(undefined),
}));
import type { ResolvedDeliveryPayload } from '../../../services/deliveryService';
import { LetterReader } from '../LetterReader';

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

  it('opens in full-page Fit mode, supports zoom controls, loupe toggle, and archival backup button', async () => {
    render(
      <MemoryRouter>
        <LetterReader shareToken={'a'.repeat(43)} payload={samplePayload} onFoldBack={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Fit')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Zoom in/i }));
    expect(screen.getByText('125%')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Use magnifying loupe/i }));
    expect(screen.getByRole('button', { name: /Hide magnifying loupe/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Save offline backup/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Keep in my Keepsake Box/i })).toBeInTheDocument();
  });

  it('renders enclosed photographs separately and flips to reveal the back caption', async () => {
    render(
      <MemoryRouter>
        <LetterReader
          payload={{
            ...samplePayload,
            letter: {
              ...samplePayload.letter,
              photos: [
                {
                  order: 2,
                  url: 'blob:photo1',
                  width: 1200,
                  height: 900,
                  caption: 'Darjeeling tea stall, Nov 2018',
                  photoDate: 'Nov 2018',
                },
              ],
            },
          }}
          onFoldBack={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Tucked photographs · 1/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Darjeeling tea stall/i }));
    expect(screen.getByRole('button', { name: /Flip print/i })).toBeInTheDocument();
    expect(screen.getByText('Darjeeling tea stall, Nov 2018')).toBeInTheDocument();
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
