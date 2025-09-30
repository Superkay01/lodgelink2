// components/dashboard/profile/SecurityForm.tsx
'use client';

import { useMemo, useState } from 'react';

function strengthScore(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw)) s++;
  if (/[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4); // 0..4
}

export default function SecurityForm({
  isGoogleAccount,
  onChangePassword,
}: {
  isGoogleAccount: boolean;
  onChangePassword: (current: string, next: string) => Promise<void>;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const score = useMemo(() => strengthScore(next), [next]);
  const disabled = isGoogleAccount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (disabled) return;
    if (next !== confirm) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (score < 2) {
      setError('Please use a stronger password (min 8 chars, mix of cases, numbers).');
      return;
    }
    setBusy(true);
    try {
      await onChangePassword(current, next);
      setCurrent(''); setNext(''); setConfirm('');
    } catch (e: any) {
      setError(e?.message || 'Failed to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-[color:var(--color-white)] rounded-2xl shadow-lg p-4 sm:p-6 ring-1 ring-black/5">
      <header className="mb-4">
        <h2 className="text-lg font-semibold text-[color:var(--color-dark-gray)]">Security</h2>
        <p className="text-sm text-[color:var(--color-medium-gray)]">
          Manage your password and account security
        </p>
      </header>

      {isGoogleAccount && (
        <div
          className="mb-4 rounded-lg border-l-4 p-3 text-sm"
          style={{
            borderLeftColor: 'var(--color-periwinkle)',
            background: 'rgba(105,127,225,0.08)',
            color: 'var(--color-dark-gray)',
          }}
        >
          This account is signed in with Google. Password is managed by Google and cannot be changed here.
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate aria-disabled={disabled}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Current password
            </label>
            <input
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              disabled={disabled}
              className={`w-full rounded-lg border p-2.5 min-h-[44px]
                         ${disabled ? 'bg-gray-100 cursor-not-allowed' : ''}
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]`}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              New password
            </label>
            <input
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              disabled={disabled}
              className={`w-full rounded-lg border p-2.5 min-h-[44px]
                         ${disabled ? 'bg-gray-100 cursor-not-allowed' : ''}
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]`}
            />
            {/* Strength meter */}
            {!disabled && (
              <div className="mt-1 h-2 w-full rounded bg-gray-100 overflow-hidden">
                <div
                  className="h-2"
                  style={{
                    width: `${(score / 4) * 100}%`,
                    background:
                      score >= 3
                        ? 'var(--color-bright-green)'
                        : score === 2
                        ? 'var(--color-periwinkle)'
                        : 'var(--color-steel-blue)',
                    transition: 'width 200ms ease',
                  }}
                />
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-[color:var(--color-dark-gray)] mb-1">
              Confirm new password
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              disabled={disabled}
              className={`w-full rounded-lg border p-2.5 min-h-[44px]
                         ${disabled ? 'bg-gray-100 cursor-not-allowed' : ''}
                         focus:outline-none focus:ring-2 focus:ring-[color:var(--color-periwinkle)]`}
            />
          </div>
        </div>

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <div className="mt-5">
          <button
            type="submit"
            disabled={busy || disabled}
            className="px-4 py-2.5 rounded-lg text-sm font-medium
                       bg-[color:var(--color-royal-blue)] text-[color:var(--color-white)]
                       hover:bg-[color:var(--color-medium-blue)]
                       disabled:opacity-60
                       focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[color:var(--color-periwinkle)]"
            aria-busy={busy}
          >
            {busy ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </section>
  );
}
