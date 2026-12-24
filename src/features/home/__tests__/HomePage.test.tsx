import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from '../HomePage';

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    setUser: vi.fn(),
    refreshUser: vi.fn(),
    updateDisplayName: vi.fn(),
    signOut: vi.fn(),
  }),
}));

describe('HomePage', () => {
  it('displays the main headline and Write a letter call to action', () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /Some things are still worth writing down/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Write a letter/i })).toBeInTheDocument();
  });
});
