import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { isLocalMode } from '../../app/config';
import { Button } from '../../components/Button';
import { useAuth } from '../auth/AuthContext';

export function SettingsPage() {
  const { user, updateDisplayName, signOut } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const result = await updateDisplayName(name);
      if (result.ok) {
        setNotice('Saved your display name.');
      } else {
        setError(result.error ?? 'Could not save changes.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    navigate('/', { replace: true });
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-3xl font-medium text-[var(--color-ink)]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
          Keep your post office quiet and personal.
        </p>
      </div>

      <form onSubmit={handleSave} className="paper-card rounded-[12px] p-5 sm:p-6 space-y-4">
        <div>
          <label htmlFor="settings-email" className="block text-sm font-medium text-[var(--color-ink)] mb-1">
            Signed in as
          </label>
          <p id="settings-email" className="text-sm font-mono-meta text-[var(--color-ink-muted)]">
            {user?.email}
          </p>
        </div>

        <div>
          <label htmlFor="settings-display-name" className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
            Default sender name
          </label>
          <input
            id="settings-display-name"
            type="text"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="How you sign your letters"
            className="w-full min-h-[44px] rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-3.5 text-base text-[var(--color-ink)]"
          />
        </div>

        {notice && (
          <p className="text-sm text-[var(--color-sage)]">{notice}</p>
        )}
        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">{error}</p>
        )}

        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </form>

      <div className="paper-card rounded-[12px] p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 text-[var(--color-ink)]">
          <ShieldCheck className="h-5 w-5 text-[var(--color-sage)]" aria-hidden="true" />
          <h2 className="text-lg font-medium">Privacy & Storage</h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">
          {isLocalMode
            ? 'Currently running in local-first browser mode (IndexedDB). Your handwritten photos stay strictly on this device until you connect Supabase.'
            : 'Connected to Supabase with invite-only passwordless auth, private storage buckets, and automatic EXIF location stripping on processed pages.'}
        </p>
        <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">
          No ads, no social feeds, no AI rewriting, and no third-party analytics on your letters.
        </p>
      </div>

      <div className="pt-2">
        <Button variant="danger" onClick={() => void handleSignOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>
    </div>
  );
}
