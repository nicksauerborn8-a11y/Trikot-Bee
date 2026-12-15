import { useEffect, useState } from 'react';
import { useCurrentUser } from './api/hooks';
import { AuthModal } from './features/auth/AuthModal';
import { FestiveSnowOverlay } from './features/contests/ContestFestiveEffects';
import { ContestsPage } from './features/contests/ContestsPage';
import { EditorPage } from './features/editor/EditorPage';
import { GalleryPage } from './features/gallery/GalleryPage';
import { TopNav, type AppTab } from './features/layout/TopNav';

const FESTIVE_STORAGE_KEY = 'trikot-bee:festive:v1';

function readInitialFestiveEnabled(): boolean {
  try {
    return window.localStorage.getItem(FESTIVE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [pendingContestId, setPendingContestId] = useState<string | null>(null);
  const [festiveEnabled, setFestiveEnabled] = useState<boolean>(readInitialFestiveEnabled);
  useCurrentUser();

  useEffect(() => {
    try {
      window.localStorage.setItem(FESTIVE_STORAGE_KEY, String(festiveEnabled));
    } catch {
      // Ignore storage restrictions
    }
  }, [festiveEnabled]);

  return (
    <div className="flex h-full min-h-screen flex-col bg-white text-ink">
      <TopNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        festiveEnabled={festiveEnabled}
        onToggleFestive={() => setFestiveEnabled((v) => !v)}
      />
      <FestiveSnowOverlay enabled={festiveEnabled} />

      {activeTab === 'studio' && (
        <EditorPage
          onOpenContests={(contestId) => {
            if (contestId) setPendingContestId(contestId);
            setActiveTab('contests');
          }}
        />
      )}
      {activeTab === 'gallery' && (
        <GalleryPage onOpenInEditor={() => setActiveTab('studio')} />
      )}
      {activeTab === 'contests' && (
        <ContestsPage
          onOpenStudio={() => setActiveTab('studio')}
          initialContestId={pendingContestId}
          onClearInitialContestId={() => setPendingContestId(null)}
        />
      )}

      <AuthModal />
    </div>
  );
}
