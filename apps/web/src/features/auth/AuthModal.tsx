import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useLoginMutation, useRegisterMutation } from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';

export function AuthModal() {
  const open = useAuthStore((s) => s.authModalOpen);
  const close = useAuthStore((s) => s.closeAuthModal);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const login = useLoginMutation();
  const register = useRegisterMutation();

  if (!open) return null;

  const activeError = (mode === 'login' ? login.error : register.error) as Error | null;
  const isPending = login.isPending || register.isPending;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (mode === 'login') {
        await login.mutateAsync({ email, password });
      } else {
        await register.mutateAsync({ username, email, password });
      }
      setPassword('');
      login.reset();
      register.reset();
      close();
    } catch {
      // Handled via mutation error state
    }
  };

  const handleClose = () => {
    login.reset();
    register.reset();
    close();
  };

  const handleSwitchMode = (next: 'login' | 'register') => {
    setMode(next);
    login.reset();
    register.reset();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-sm rounded-lg border border-hairline bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            {mode === 'login' ? 'Anmelden' : 'Account erstellen'}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded p-1 text-zinc-400 hover:text-ink"
            aria-label="Schließen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-md border border-hairline p-0.5 text-xs">
          <button
            type="button"
            onClick={() => handleSwitchMode('login')}
            className={`rounded py-1.5 font-medium transition-colors ${
              mode === 'login' ? 'bg-ink text-white' : 'text-zinc-500 hover:text-ink'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('register')}
            className={`rounded py-1.5 font-medium transition-colors ${
              mode === 'register' ? 'bg-ink text-white' : 'text-zinc-500 hover:text-ink'
            }`}
          >
            Registrieren
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Benutzername
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="kit_designer"
                className="w-full rounded-md border border-hairline px-3 py-2 text-xs text-ink outline-none focus:border-ink"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-600">
              E-Mail
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-md border border-hairline px-3 py-2 text-xs text-ink outline-none focus:border-ink"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-zinc-600">
              Passwort
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-hairline px-3 py-2 text-xs text-ink outline-none focus:border-ink"
            />
          </div>

          {activeError && (
            <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {activeError.message}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-md bg-ink py-2 text-xs font-medium text-white transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {isPending
              ? 'Bitte warten…'
              : mode === 'login'
                ? 'Anmelden'
                : 'Account anlegen'}
          </button>
        </form>
      </div>
    </div>
  );
}
