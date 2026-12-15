import { Globe, Lock, Pencil, Plus, RotateCw, Trash2, X } from 'lucide-react';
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
  isUpdating,
  onEdit,
  onTogglePublic,
  onDelete,
}: {
  design: DesignDTO;
  isOwner: boolean;
  isUpdating?: boolean;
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
              disabled={isUpdating}
              onClick={onTogglePublic}
              title={design.isPublic ? 'Privat stellen' : 'Veröffentlichen'}
              className="rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-ink disabled:opacity-40"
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
            title={isOwner ? 'Im Studio bearbeiten' : 'Als Kopie im Studio öffnen'}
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
  const [deletingDesign, setDeletingDesign] = useState<DesignDTO | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [galleryFeedback, setGalleryFeedback] = useState<string | null>(null);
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
    const isOwner = Boolean(user && user.id === design.userId);
    loadDesign(design, { asCopy: !isOwner });
    onOpenInEditor();
  };

  const handleConfirmDelete = async () => {
    if (!deletingDesign) return;
    setDeleteError(null);
    try {
      await deleteDesign.mutateAsync(deletingDesign.id);
      setDeletingDesign(null);
    } catch (err) {
      setDeleteError((err as Error).message || 'Löschen fehlgeschlagen.');
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-ink">Entwürfe</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Private Trikot-Entwürfe sind strikt isoliert, bis du sie veröffentlichst.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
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

      {galleryFeedback && (
        <div className="mb-6 flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <span>{galleryFeedback}</span>
          <button
            type="button"
            onClick={() => setGalleryFeedback(null)}
            className="text-red-500 hover:text-red-800"
            aria-label="Schließen"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
              isUpdating={updateDesign.isPending}
              onEdit={() => handleOpenDesign(design)}
              onTogglePublic={() => {
                setGalleryFeedback(null);
                updateDesign.mutate(
                  {
                    id: design.id,
                    input: { isPublic: !design.isPublic },
                  },
                  {
                    onError: (err) => {
                      setGalleryFeedback(
                        (err as Error).message || 'Sichtbarkeit konnte nicht aktualisiert werden.'
                      );
                    },
                  }
                );
              }}
              onDelete={() => {
                setDeleteError(null);
                setDeletingDesign(design);
              }}
            />
          ))}
        </div>
      )}

      {deletingDesign && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => !deleteDesign.isPending && setDeletingDesign(null)}
        >
          <div
            className="w-full max-w-sm rounded-lg border border-hairline bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Entwurf löschen</h2>
              <button
                type="button"
                disabled={deleteDesign.isPending}
                onClick={() => setDeletingDesign(null)}
                className="text-zinc-400 hover:text-ink"
                aria-label="Schließen"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-zinc-600">
              Möchtest du den Entwurf{' '}
              <span className="font-medium text-ink">„{deletingDesign.title}“</span>{' '}
              unwiderruflich löschen?
            </p>

            {deleteError && (
              <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {deleteError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteDesign.isPending}
                onClick={() => setDeletingDesign(null)}
                className="rounded-md border border-hairline px-3.5 py-2 text-xs font-medium text-zinc-600 hover:border-zinc-400 hover:text-ink"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={deleteDesign.isPending}
                onClick={() => void handleConfirmDelete()}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleteDesign.isPending ? 'Wird gelöscht…' : 'Endgültig löschen'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
