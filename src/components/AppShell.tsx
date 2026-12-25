import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Feather, Mail, Settings, Volume2, VolumeX } from 'lucide-react';
import { isLocalMode } from '../app/config';
import { isFoleyMuted, setFoleyMuted } from '../domain/foley';
import { useAuth } from '../features/auth/AuthContext';

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [muted, setMuted] = useState(isFoleyMuted());

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    setFoleyMuted(next);
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <div className="airmail-stripe w-full shrink-0" aria-hidden="true" />

      {isLocalMode && (
        <div className="bg-[#0e261d] border-b brass-rule px-4 py-1.5 text-center text-xs text-[#e7dcc5]">
          Local workspace mode — letters stay privately in this browser until Supabase is connected.
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#0e261d]/95 backdrop-blur-sm border-b brass-rule shadow-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-3 sm:px-6 gap-2">
          <Link
            to="/"
            className="flex items-center gap-2 text-[#fbf3e2] hover:opacity-90 transition-opacity min-h-[44px] min-w-0"
          >
            <img
              src={`${import.meta.env.BASE_URL}icons/favicon.svg`}
              alt=""
              className="h-8 w-8 shrink-0 rounded-md border border-[#c89a3f]/65 shadow-sm"
              width={32}
              height={32}
            />
            <span className="font-serif-display text-base sm:text-lg font-medium tracking-tight leading-none text-[#fbf3e2] whitespace-nowrap">
              <span className="sm:hidden">Post Office</span>
              <span className="hidden sm:inline">The Little Post Office</span>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <Link
              to="/box"
              aria-label="Keepsake Box"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[8px] px-2 md:px-2.5 text-sm font-medium text-[#e9dec6] hover:bg-[#1d4737] hover:text-[#fffdf7] transition-colors"
            >
              <Archive className="h-4 w-4 text-[#e5c378]" aria-hidden="true" />
              <span className="hidden md:inline">Keepsake Box</span>
            </Link>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Turn sound on' : 'Mute foley sound'}
              title={muted ? 'Turn sound on' : 'Mute foley sound'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-[#e9dec6] hover:bg-[#1d4737] transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 opacity-70" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#f0b95a]" aria-hidden="true" />
              )}
            </button>

            {user ? (
              <>
                <Link
                  to="/letters"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-2.5 text-sm font-medium text-[#e9dec6] hover:bg-[#1d4737] hover:text-[#fffdf7] transition-colors"
                >
                  <Mail className="h-4 w-4 text-[#c89a3f]" aria-hidden="true" />
                  <span className="hidden sm:inline">My Letters</span>
                </Link>
                <Link
                  to="/letters/new"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[#961e26] border border-[#c89a3f]/50 px-3 text-sm font-medium text-[#fff7eb] hover:bg-[#75151c] transition-colors shadow-sm"
                >
                  <Feather className="h-4 w-4" aria-hidden="true" />
                  <span>Write</span>
                </Link>
                <Link
                  to="/settings"
                  aria-label="Settings"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-[#e9dec6] hover:bg-[#1d4737] hover:text-[#fffdf7] transition-colors"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <Link
                to="/sign-in"
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[#c89a3f]/70 bg-[#1d4737] px-3.5 text-sm font-medium text-[#fbf3e2] hover:bg-[#265c47] transition-colors"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>

      <footer className="relative z-10 border-t brass-rule bg-[#0e261d]/85 px-4 py-6 text-center text-xs text-[#d6cbb3]">
        Made for words worth keeping · Your handwriting always stays untouched.
      </footer>
    </div>
  );
}
