import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { RequireAuth } from '../features/auth/RequireAuth';
import { SignInPage } from '../features/auth/SignInPage';
import { LetterPagesPage } from '../features/composer/LetterPagesPage';
import { NewLetterPage } from '../features/composer/NewLetterPage';
import { HomePage } from '../features/home/HomePage';
import { ProcessPageEditor } from '../features/image-processor/ProcessPageEditor';
import { MyLettersPage } from '../features/letters/MyLettersPage';
import { SettingsPage } from '../features/settings/SettingsPage';

function NotFoundPage() {
  return (
    <div className="paper-surface mx-auto max-w-md rounded-[14px] p-8 text-center my-8">
      <p className="font-mono-meta text-xs uppercase tracking-widest text-[var(--color-sepia)]">404</p>
      <h1 className="mt-2 text-2xl font-medium text-[var(--color-ink)]">Wrong mailbox</h1>
      <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
        We couldn&apos;t find that page in the post office.
      </p>
      <Link
        to="/"
        className="mt-5 inline-flex min-h-[44px] items-center rounded-[8px] bg-[var(--color-terracotta)] px-5 text-sm font-medium text-[#fffdf9] hover:bg-[var(--color-terracotta-dark)]"
      >
        Return home
      </Link>
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/sign-in" element={<SignInPage />} />
          <Route
            path="/letters"
            element={
              <RequireAuth>
                <MyLettersPage />
              </RequireAuth>
            }
          />
          <Route
            path="/letters/new"
            element={
              <RequireAuth>
                <NewLetterPage />
              </RequireAuth>
            }
          />
          <Route
            path="/letters/:id/pages"
            element={
              <RequireAuth>
                <LetterPagesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/letters/:id/pages/:pageId/edit"
            element={
              <RequireAuth>
                <ProcessPageEditor />
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth>
                <SettingsPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}
