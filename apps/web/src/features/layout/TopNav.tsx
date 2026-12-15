import { Hexagon, LogOut, Snowflake, User } from 'lucide-react';
import { useLogoutMutation } from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';

export type AppTab = 'studio' | 'gallery' | 'contests';

interface TopNavProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  festiveEnabled: boolean;
  onToggleFestive: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'gallery', label: 'Entwürfe' },
  { id: 'contests', label: 'Wettbewerbe' },
];

export function TopNav({
  activeTab,
  onChangeTab,
  festiveEnabled,
  onToggleFestive,
}: TopNavProps) {
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const logout = useLogoutMutation();

  return (
    <header className="flex h-14 w-full min-w-0 shrink-0 items-center justify-between gap-2 border-b border-hairline bg-white px-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-8">
        <button
          type="button"
          onClick={() => onChangeTab('studio')}
          title="TRIKOT-BEE"
          aria-label="TRIKOT-BEE Studio"
          className="flex shrink-0 items-center gap-1.5 text-sm font-semibold tracking-tight text-ink sm:gap-2"
        >
          <Hexagon className="h-4 w-4 text-bee" strokeWidth={2.2} />
          <span className="hidden tracking-wider sm:inline">TRIKOT-BEE</span>
        </button>

        <nav className="flex min-w-0 items-center gap-0.5 sm:gap-1" aria-label="Hauptnavigation">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-xs ${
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

      <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          aria-pressed={festiveEnabled}
          onClick={onToggleFestive}
          title={festiveEnabled ? 'Festtags-Effekte ausschalten' : 'Festtags-Effekte einschalten'}
          aria-label={festiveEnabled ? 'Festtags-Effekte ausschalten' : 'Festtags-Effekte einschalten'}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors sm:px-2.5 ${
            festiveEnabled
              ? 'border-emerald-600/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-hairline bg-white text-zinc-500 hover:border-zinc-400 hover:text-ink'
          }`}
        >
          <Snowflake className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{festiveEnabled ? 'Festtag' : 'Aus'}</span>
        </button>

        {user ? (
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
            <div className="flex min-w-0 items-center gap-1 text-xs text-zinc-600 sm:gap-1.5">
              <User className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="max-w-[72px] truncate font-medium text-ink sm:max-w-[140px]">
                {user.username}
              </span>
              {user.role !== 'USER' && (
                <span className="hidden rounded border border-hairline px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-500 sm:inline-block">
                  {user.role}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => logout.mutate()}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-hairline px-2 py-1 text-xs text-zinc-600 transition-colors hover:border-zinc-400 hover:text-ink sm:px-2.5"
              title="Abmelden"
              aria-label="Abmelden"
            >
              <LogOut className="h-3 w-3" />
              <span className="hidden sm:inline">Abmelden</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={openAuthModal}
            className="shrink-0 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-[11px] font-medium text-white transition-opacity hover:opacity-85 sm:px-3.5 sm:text-xs"
          >
            Anmelden
          </button>
        )}
      </div>
    </header>
  );
}
