import { useState } from 'react';
import { useCurrentUser } from './api/hooks';
import { AuthModal } from './features/auth/AuthModal';
import { ContestsPage } from './features/contests/ContestsPage';
import { EditorPage } from './features/editor/EditorPage';
import { GalleryPage } from './features/gallery/GalleryPage';
import { TopNav, type AppTab } from './features/layout/TopNav';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('studio');
  const [pendingContestId, setPendingContestId] = useState<string | null>(null);
  useCurrentUser();

  return (
    <div className="flex h-full min-h-screen flex-col bg-white text-ink">
      <TopNav activeTab={activeTab} onChangeTab={setActiveTab} />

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
