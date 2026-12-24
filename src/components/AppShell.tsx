import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Feather, Mail, Settings } from 'lucide-react';
import { isLocalMode } from '../app/config';
import { useAuth } from '../features/auth/AuthContext';

export function AppShell({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <div className="min-h-dvh flex flex-col">
      <div className="airmail-stripe w-full shrink-0" aria-hidden="true" />

      {isLocalMode && (
        <div className="bg-[#0c251d] border-b brass-rule px-4 py-1.5 text-center text-xs text-[#e7dcc5]">
          Local workspace mode — letters stay privately in this browser until Supabase is connected.
        </div>
      )}

      <header className="sticky top-0 z-30 bg-[#0c251d]/95 backdrop-blur-sm border-b brass-rule shadow-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#fbf4e4] hover:opacity-90 transition-opacity min-h-[44px]"
          >
            <img
              src={`${import.meta.env.BASE_URL}icons/favicon.svg`}
              alt=""
              className="h-8 w-8 rounded-md border border-[#c49a48]/60 shadow-sm"
              width={32}
              height={32}
            />
            <span className="font-serif-display text-lg font-medium tracking-tight leading-none text-[#fbf4e4]">
              The Little Post Office
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-2">
            {user ? (
              <>
                <Link
                  to="/letters"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] px-3 text-sm font-medium text-[#e9dec6] hover:bg-[#194234] hover:text-[#fffdf7] transition-colors"
                >
                  <Mail className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
                  <span className="hidden sm:inline">My Letters</span>
                </Link>
                <Link
                  to="/letters/new"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-[#8e1b22] border border-[#c49a48]/45 px-3.5 text-sm font-medium text-[#fff7eb] hover:bg-[#6f1218] transition-colors shadow-sm"
                >
                  <Feather className="h-4 w-4" aria-hidden="true" />
                  <span>Write</span>
                </Link>
                <Link
                  to="/settings"
                  aria-label="Settings"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-[#e9dec6] hover:bg-[#194234] hover:text-[#fffdf7] transition-colors"
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <Link
                to="/sign-in"
                className="inline-flex min-h-[44px] items-center rounded-[8px] border border-[#c49a48]/70 bg-[#194234] px-4 text-sm font-medium text-[#fbf4e4] hover:bg-[#215442] transition-colors"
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

      <footer className="border-t brass-rule bg-[#0c251d]/80 px-4 py-6 text-center text-xs text-[#d6cbb3]">
        Made for words worth keeping · Your handwriting always stays untouched.
      </footer>
    </div>
  );
}
