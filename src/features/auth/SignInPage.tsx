import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Mail, Sparkles } from 'lucide-react';
import { isLocalMode } from '../../app/config';
import { Button } from '../../components/Button';
import {
  requestPasswordlessSignIn,
  verifyEmailOtp,
} from '../../services/authService';
import { useAuth } from './AuthContext';

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const fromPath = (location.state as { from?: string } | null)?.from ?? '/letters';

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleRequestCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const result = await requestPasswordlessSignIn(email);
      if (!result.ok || !result.data) {
        setError(result.error ?? 'Could not send sign-in link.');
        return;
      }
      if (result.data.mode === 'local_signed_in' && result.data.user) {
        setUser(result.data.user);
        navigate(fromPath, { replace: true });
        return;
      }
      setStep('otp');
      setMessage('Check your inbox for a magic link or 6-digit code.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await verifyEmailOtp(email, otp);
      if (!result.ok || !result.data) {
        setError(result.error ?? 'Could not verify code.');
        return;
      }
      setUser(result.data);
      navigate(fromPath, { replace: true });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8 sm:py-16">
      <div className="paper-surface rounded-[14px] overflow-hidden">
        <div className="airmail-stripe w-full" aria-hidden="true" />
        <div className="p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#8e1b22] border border-[#c49a48]/60 text-[#fff7eb] shadow-sm">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-medium text-[var(--color-ink)]">
            Step inside the desk
          </h1>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            {isLocalMode
              ? 'Enter your email to open your private local desk on this device.'
              : 'Passwordless access for everyone. Enter your email to open or create your private letter desk.'}
          </p>
        </div>

        {step === 'email' ? (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div>
              <label htmlFor="signin-email" className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                Email address
              </label>
              <input
                id="signin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[46px] rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-3.5 text-base text-[var(--color-ink)] placeholder:text-[#66584a]/60"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-[8px] border border-[#e3c3c1] bg-[#fbefee] px-3 py-2 text-sm text-[var(--color-danger)]">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting
                ? 'Sending…'
                : isLocalMode
                  ? 'Open my local desk'
                  : 'Send sign-in link'}
            </Button>

            {isLocalMode && (
              <p className="flex items-start gap-2 rounded-[8px] bg-[#fffdf9] border border-[var(--color-linen)] p-3 text-xs text-[var(--color-ink-muted)]">
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-gold)] mt-0.5" aria-hidden="true" />
                <span>
                  Supabase is not connected yet, so this session stays strictly in your browser (IndexedDB). No email is sent and nothing leaves your device.
                </span>
              </p>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {message && (
              <p className="rounded-[8px] border border-[#cdd8c8] bg-[#ebf0e8] px-3 py-2 text-sm text-[var(--color-sage)]">
                {message}
              </p>
            )}
            <div>
              <label htmlFor="signin-otp" className="block text-sm font-medium text-[var(--color-ink)] mb-1.5">
                6-digit sign-in code
              </label>
              <input
                id="signin-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full min-h-[46px] rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-3.5 text-center font-mono-meta text-lg tracking-widest text-[var(--color-ink)]"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-[8px] border border-[#e3c3c1] bg-[#fbefee] px-3 py-2 text-sm text-[var(--color-danger)]">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? 'Verifying…' : 'Sign in'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setStep('email');
                setError(null);
              }}
            >
              Use a different email
            </Button>
          </form>
        )}
      </div>
      </div>
    </div>
  );
}
