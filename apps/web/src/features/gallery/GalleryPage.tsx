import { Globe, Lock, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DesignDTO } from '@trikot-bee/shared';
import {
  useDeleteDesignMutation,
  useMyDesigns,
  usePublicDesigns,
  useUpdateDesignMutation,
} from '../../api/hooks';
import { useAuthStore } from '../../stores/authStore';
import { useEditorStore } from '../../stores/editorStore';

interface GalleryPageProps {
  onOpenInEditor: () => void;
}

function DesignCard({
  design,
  isOwner,
  onEdit,
  onTogglePublic,
  onDelete,
}: {
  design: DesignDTO;
  isOwner: boolean;
  onEdit: () => void;
  onTogglePublic?: () => void;
  onDelete?: () => void;
}) {
  const [showBack, setShowBack] = useState(false);
  const previewUrl = showBack ? design.previewBackUrl : design.previewFrontUrl;

  return (
    <article className="group flex flex-col overflow-hidden rounded-lg border border-hairline bg-white">
      <div className="relative flex aspect-[4/5] items-center justify-center bg-surface">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={design.title}
            className="h-full w-full object-contain p-3"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-zinc-400">
            <div
              className="h-12 w-12 rounded-full border border-hairline"
              style={{ backgroundColor: design.configJson.baseColor }}
            />
            <span className="font-mono text-[10px]">KEIN SNAPSHOT</span>
          </div>
        )}

        {design.previewFrontUrl && design.previewBackUrl && (
          <button
            type="button"
            onClick={() => setShowBack((s) => !s)}
            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-hairline bg-white/90 px-2.5 py-1 text-[10px] font-medium text-zinc-600 hover:text-ink"
          >
            <RotateCw className="h-2.5 w-2.5" />
            {showBack ? 'Hinten' : 'Vorne'}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-hairline px-3.5 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-xs font-medium text-ink">{design.title}</h3>
          <p className="font-mono text-[10px] text-zinc-400">
            {design.username ? `@${design.username} · ` : ''}
            {design.configJson.cut}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {isOwner && onTogglePublic && (
            <button
              type="button"
              onClick={onTogglePublic}
              title={design.isPublic ? 'Privat stellen' : 'Veröffentlichen'}
              className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-ink"
            >
              {design.isPublic ? (
                <Globe className="h-3.5 w-3.5 text-bee" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onEdit}
            title="Im Studio öffnen"
            className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-ink"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {isOwner && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              title="Löschen"
              className="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function GalleryPage({ onOpenInEditor }: GalleryPageProps) {
  const [scope, setScope] = useState<'mine' | 'public'>('mine');
  const user = useAuthStore((s) => s.user);
  const openAuthModal = useAuthStore((s) => s.openAuthModal);
  const loadDesign = useEditorStore((s) => s.loadDesign);
  const resetDesign = useEditorStore((s) => s.resetDesign);

  const myDesigns = useMyDesigns(Boolean(user));
  const publicDesigns = usePublicDesigns();
  const updateDesign = useUpdateDesignMutation();
  const deleteDesign = useDeleteDesignMutation();

  const items = scope === 'mine' ? (myDesigns.data ?? []) : (publicDesigns.data ?? []);
  const isLoading = scope === 'mine' ? myDesigns.isLoading : publicDesigns.isLoading;

  const handleOpenDesign = (design: DesignDTO) => {
    loadDesign(design);
    onOpenInEditor();
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">Entwürfe</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Private Trikot-Entwürfe sind strikt isoliert, bis du sie veröffentlichst.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-md border border-hairline p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope('mine')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                scope === 'mine' ? 'bg-ink text-white' : 'text-zinc-500 hover:text-ink'
              }`}
            >
              Meine Kits
            </button>
            <button
              type="button"
              onClick={() => setScope('public')}
              className={`rounded px-3 py-1 font-medium transition-colors ${
                scope === 'public' ? 'bg-ink text-white' : 'text-zinc-500 hover:text-ink'
              }`}
            >
              Community
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              resetDesign();
              onOpenInEditor();
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-85"
          >
            <Plus className="h-3.5 w-3.5" />
            Neues Kit
          </button>
        </div>
      </div>

      {scope === 'mine' && !user ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-hairline py-20 text-center">
          <p className="text-sm font-medium text-ink">
            Melde dich an, um deine Entwürfe zu verwalten
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Gespeicherte Designs können direkt in Wettbewerbe eingereicht werden.
          </p>
          <button
            type="button"
            onClick={openAuthModal}
            className="mt-4 rounded-md bg-ink px-4 py-2 text-xs font-medium text-white"
          >
            Anmelden
          </button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[4/5] animate-pulse rounded-lg border border-hairline bg-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-hairline py-20 text-center">
          <p className="text-sm font-medium text-ink">Noch keine Entwürfe vorhanden</p>
          <p className="mt-1 text-xs text-zinc-500">
            Gestalte dein erstes Trikot im 3D-Studio.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {items.map((design) => (
            <DesignCard
              key={design.id}
              design={design}
              isOwner={Boolean(user && user.id === design.userId)}
              onEdit={() => handleOpenDesign(design)}
              onTogglePublic={() =>
                updateDesign.mutate({
                  id: design.id,
                  input: { isPublic: !design.isPublic },
                })
              }
              onDelete={() => deleteDesign.mutate(design.id)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
