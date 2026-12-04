import { Hexagon, LogOut, User } from 'lucide-react';
import { useLogoutMutation } from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';

export type AppTab = 'studio' | 'gallery' | 'contests';

interface TopNavProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'gallery', label: 'Entwürfe' },
  { id: 'contests', label: 'Wettbewerbe' },
];

export function TopNav({ activeTab, onChangeTab }: TopNavProps) {
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const logout = useLogoutMutation();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-hairline bg-white px-5">
      <div className="flex items-center gap-8">
        <button
          type="button"
          onClick={() => onChangeTab('studio')}
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink"
        >
          <Hexagon className="h-4 w-4 text-bee" strokeWidth={2.2} />
          <span className="tracking-wider">TRIKOT-BEE</span>
        </button>

        <nav className="flex items-center gap-1" aria-label="Hauptnavigation">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-100 text-ink'
                    : 'text-zinc-500 hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        {user ? (
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-zinc-600">
              <User className="h-3.5 w-3.5 text-zinc-400" />
              <span className="font-medium text-ink">{user.username}</span>
              {user.role !== 'USER' && (
                <span className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-500">
                  {user.role}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => logout.mutate()}
              className="inline-flex items-center gap-1 rounded-md border border-hairline px-2.5 py-1 text-xs text-zinc-600 transition-colors hover:border-zinc-400 hover:text-ink"
              title="Abmelden"
            >
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:inline">Abmelden</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={openAuthModal}
            className="rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-85"
          >
            Anmelden
          </button>
        )}
      </div>
    </header>
  );
}
