import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Feather, Mail, Settings, Volume2, VolumeX } from 'lucide-react';
import { isLocalMode } from '../app/config';
import { isFoleyMuted, setFoleyMuted } from '../domain/foley';
import { useAuth } from '../features/auth/AuthContext';
import '../features/desk/desk.css';

/** Everything around the desk: the same wood, with the same controls floating over it. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [muted, setMuted] = useState(isFoleyMuted());

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setFoleyMuted(next);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-3 pt-2.5 sm:px-6">
        <Link
          to="/"
          className="flex min-h-[44px] items-center font-serif-display text-lg font-medium leading-tight text-[#fdf1da] [text-shadow:0_1px_6px_#000c]"
        >
          <span className="hidden sm:inline">The Little Post Office</span>
          <span className="desk-btn sm:hidden">Home</span>
        </Link>

        <nav aria-label="Primary navigation" className="flex shrink-0 items-center gap-1.5">
          <Link to="/box" aria-label="Keepsake Box" className="desk-btn">
            <Archive className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Keepsake box</span>
          </Link>
          {user && (
            <Link to="/letters" aria-label="My letters" className="desk-btn">
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span className="hidden md:inline">My letters</span>
            </Link>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            className="desk-btn"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 opacity-70" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {user ? (
            <>
              <Link to="/settings" aria-label="Settings" className="desk-btn">
                <Settings className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/letters/new" className="desk-btn wax">
                <Feather className="hidden h-4 w-4 min-[400px]:block" aria-hidden="true" />
                Write
              </Link>
            </>
          ) : (
            <Link to="/sign-in" className="desk-btn light">
              Sign in
            </Link>
          )}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>

      {isLocalMode && (
        <p className="px-4 pb-5 text-center text-sm text-[#e7dcc5] [text-shadow:0_1px_6px_#000c]">
          Test mode: letters are kept only in this browser.
        </p>
      )}
    </div>
  );
}
