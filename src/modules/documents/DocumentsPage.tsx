import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Archive,
  CloudOff,
  Download,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Plus,
} from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync, saveLocalBlob } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { useSync } from '@/context/SyncContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { DocumentCategory, DocumentVersion, ProjectDocument } from '@/types/domain';

const DOC_CATEGORIES: DocumentCategory[] = [
  'Plans',
  'Fichiers DWG',
  'Fichiers DXF',
  'Documents PDF',
  'Fiches techniques',
  'Notes de calcul',
  'Documents fournisseurs',
  'Bons de livraison',
  'Rapports de contrôle',
  'Rapports de chantier',
  'Photographies',
];

export function DocumentsPage() {
  const { user, can, canViewProject } = useAuth();
  const { isOnline } = useSync();
  const [projectFilter, setProjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const lots = useLiveQuery(() => db.technical_lots.filter((l) => !l.deleted_at).toArray(), [], []);
  const floors = useLiveQuery(() => db.floors.filter((f) => !f.deleted_at).toArray(), [], []);
  const documents = useLiveQuery(
    () => db.documents.filter((d) => !d.deleted_at).reverse().toArray(),
    [],
    []
  );
  const versions = useLiveQuery(
    () => db.document_versions.filter((v) => !v.deleted_at).toArray(),
    [],
    []
  );

  // Form state
  const [docProjectId, setDocProjectId] = useState('');
  const [docLotId, setDocLotId] = useState('');
  const [docFloorId, setDocFloorId] = useState('');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Plans');
  const [docTitle, setDocTitle] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const filteredDocs = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return documents.filter((d) => {
      if (!allowed.has(d.project_id)) return false;
      if (projectFilter !== 'all' && d.project_id !== projectFilter) return false;
      if (categoryFilter !== 'all' && d.category !== categoryFilter) return false;
      return true;
    });
  }, [documents, accessibleProjects, projectFilter, categoryFilter]);

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetProjectId = docProjectId || accessibleProjects[0]?.id;
    if (!targetProjectId || !docFile) return;

    const docBase = buildNewBaseRecord(actor.userId);
    const verBase = buildNewBaseRecord(actor.userId);
    const blobRec = await saveLocalBlob(docFile, 'document_versions', verBase.id);

    const ext = docFile.name.split('.').pop()?.toUpperCase() ?? 'FILE';
    const ver: DocumentVersion = {
      ...verBase,
      document_id: docBase.id,
      version_number: 1,
      file_name: docFile.name,
      file_extension: ext,
      mime_type: docFile.type || 'application/octet-stream',
      size: docFile.size,
      storage_path: null,
      local_blob_key: blobRec.key,
      is_cached_locally: true,
      change_notes: docNotes.trim() || 'Version initiale',
    };

    const doc: ProjectDocument = {
      ...docBase,
      project_id: targetProjectId,
      lot_id: docLotId || null,
      floor_id: docFloorId || null,
      category: docCategory,
      title: docTitle.trim() || docFile.name,
      current_version_id: ver.id,
      status: 'current',
    };

    await saveEntityWithSync(
      db.documents,
      'documents',
      'create',
      doc,
      actor,
      `Ajout du document "${doc.title}" (${doc.category})`,
      targetProjectId
    );
    await saveEntityWithSync(
      db.document_versions,
      'document_versions',
      'create',
      ver,
      actor,
      `Version v1 ajoutée pour "${doc.title}"`,
      targetProjectId
    );

    setUploadOpen(false);
    setDocTitle('');
    setDocNotes('');
    setDocFile(null);
  }

  async function handleOpenLocal(doc: ProjectDocument, ver: DocumentVersion | undefined) {
    if (!ver || !ver.is_cached_locally || !ver.local_blob_key) return;
    const blobRec = await db.local_blobs.get(ver.local_blob_key);
    if (!blobRec) return;
    const url = URL.createObjectURL(blobRec.blob);
    if (ver.mime_type === 'application/pdf' || ver.mime_type.startsWith('image/')) {
      setPreviewTitle(`${doc.title} (${ver.file_name})`);
      setPreviewUrl(url);
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = ver.file_name;
      a.click();
    }
  }

  async function handleToggleObsolete(doc: ProjectDocument) {
    const nextStatus: ProjectDocument['status'] =
      doc.status === 'current' ? 'obsolete' : 'current';
    await saveEntityWithSync(
      db.documents,
      'documents',
      'update',
      { ...doc, status: nextStatus },
      actor,
      `Document "${doc.title}" marqué comme ${nextStatus === 'obsolete' ? 'obsolète' : 'en vigueur'}`,
      doc.project_id
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Documents et plans</h1>
          <p className="text-sm text-slate-500">
            Plans, DWG/DXF, PDF, fiches techniques avec disponibilité hors ligne explicite
          </p>
        </div>

        {can('documents', 'create') && accessibleProjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setDocProjectId(accessibleProjects[0]?.id ?? '');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Ajouter un document
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Tous les chantiers</option>
          {accessibleProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.reference} — {p.name}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Toutes les catégories</option>
          {DOC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {filteredDocs.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Aucun document enregistré"
          description="Téléversez vos plans, DWG, DXF, fiches techniques et PDF pour les consulter sur chantier même hors ligne."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredDocs.map((doc) => {
            const ver = versions.find((v) => v.id === doc.current_version_id);
            const proj = projects.find((p) => p.id === doc.project_id);
            const isLocal = Boolean(ver?.is_cached_locally);

            return (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge className="bg-slate-100 text-slate-700 border-slate-200">
                      {doc.category}
                    </Badge>
                    <Badge
                      className={
                        doc.status === 'current'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }
                    >
                      {doc.status === 'current' ? 'En vigueur' : 'Obsolète'}
                    </Badge>
                  </div>

                  <h3 className="mt-3 flex items-center gap-2 text-base font-bold text-slate-900">
                    <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                    <span className="truncate">{doc.title}</span>
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {proj?.reference} • v{ver?.version_number ?? 1} ({ver?.file_extension ?? 'FILE'})
                  </p>

                  <div className="mt-3">
                    {isLocal ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <HardDrive className="h-3.5 w-3.5" /> Disponible hors ligne
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                        <CloudOff className="h-3.5 w-3.5" />
                        {isOnline
                          ? 'Sur le cloud — téléchargement requis'
                          : 'Indisponible hors ligne (connexion requise)'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={!isLocal}
                    onClick={() => void handleOpenLocal(doc, ver)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-400"
                  >
                    {ver?.mime_type === 'application/pdf' || ver?.mime_type.startsWith('image/') ? (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Aperçu
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" /> Ouvrir
                      </>
                    )}
                  </button>

                  {can('documents', 'update') && (
                    <button
                      type="button"
                      onClick={() => void handleToggleObsolete(doc)}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      {doc.status === 'current' ? 'Marquer obsolète' : 'Réactiver'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Ajouter un document"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              required
              value={docProjectId}
              onChange={(e) => setDocProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {accessibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference} — {p.name}
                </option>
              ))}
            </select>

            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {DOC_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={docLotId}
              onChange={(e) => setDocLotId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Lot (optionnel)</option>
              {lots
                .filter((l) => l.project_id === docProjectId)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>

            <select
              value={docFloorId}
              onChange={(e) => setDocFloorId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Niveau (optionnel)</option>
              {floors
                .filter((f) => f.project_id === docProjectId)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          </div>

          <input
            required
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Titre du document (ex: Plan Sprinkler R+1)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <input
            type="file"
            required
            onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <input
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Notes de version"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Enregistrer localement
            </button>
          </div>
        </form>
      </Modal>

      {/* PDF / Image Preview Modal */}
      <Modal
        open={Boolean(previewUrl)}
        onClose={() => {
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(null);
        }}
        title={previewTitle}
        maxWidthClass="max-w-4xl"
      >
        {previewUrl && (
          <iframe
            src={previewUrl}
            title={previewTitle}
            className="h-[70vh] w-full rounded-lg border border-slate-200"
          />
        )}
      </Modal>
    </div>
  );
}
