import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { RequireAuth } from '../features/auth/RequireAuth';
import { SignInPage } from '../features/auth/SignInPage';
import { LetterPagesPage } from '../features/composer/LetterPagesPage';
import { NewLetterPage } from '../features/composer/NewLetterPage';
import { SendLetterPage } from '../features/composer/SendLetterPage';
import { PackDeskPage } from '../features/envelope/PackDeskPage';
import { HomePage } from '../features/home/HomePage';
import { ProcessPageEditor } from '../features/image-processor/ProcessPageEditor';
import { KeepsakeBoxPage } from '../features/keepsakes/KeepsakeBoxPage';
import { LetterDetailsPage } from '../features/letters/LetterDetailsPage';
import { MyLettersPage } from '../features/letters/MyLettersPage';
import { RecipientLetterPage } from '../features/recipient/RecipientLetterPage';
import { SenderPreviewPage } from '../features/recipient/SenderPreviewPage';
import { SettingsPage } from '../features/settings/SettingsPage';

function NotFoundPage() {
  return (
    <div className="paper-surface mx-auto max-w-md overflow-hidden text-center my-8">
      <div className="p-8">
        <p className="font-semibold text-[13px] text-[#8e1b22]">404</p>
        <h1 className="mt-2 text-2xl font-medium text-[#1c1b18]">Wrong mailbox</h1>
        <p className="mt-2 text-sm text-[#5c4e3c]">
          We couldn&apos;t find that page in the post office.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-[#8e1b22] border border-[#c49a48]/55 px-5 text-sm font-medium text-[#fff7eb] hover:bg-[#6f1218]"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        {/* Recipient route: zero account required, full tabletop atmosphere */}
        <Route
          path="/l/:token"
          element={
            <div className="min-h-dvh flex flex-col">
              <main className="flex-1 w-full">
                <RecipientLetterPage />
              </main>
            </div>
          }
        />

        {/* Sender's own preview: same view, nothing recorded */}
        <Route
          path="/letters/:id/preview"
          element={
            <RequireAuth>
              <div className="min-h-dvh flex flex-col">
                <main className="flex-1 w-full">
                  <SenderPreviewPage />
                </main>
              </div>
            </RequireAuth>
          }
        />

        {/* Full-screen desks: home, with a sample letter to open, and packing */}
        <Route
          path="/letters/:id/envelope"
          element={
            <RequireAuth>
              <PackDeskPage />
            </RequireAuth>
          }
        />
        <Route path="/" element={<HomePage />} />
        <Route path="/try" element={<Navigate to="/" replace />} />

        {/* Sender Studio & Public Keepsake Box routes */}
        <Route
          path="*"
          element={
            <AppShell>
              <Routes>
                <Route path="/box" element={<KeepsakeBoxPage />} />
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
                  path="/letters/:id"
                  element={
                    <RequireAuth>
                      <LetterDetailsPage />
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
                  path="/letters/:id/send"
                  element={
                    <RequireAuth>
                      <SendLetterPage />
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
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
