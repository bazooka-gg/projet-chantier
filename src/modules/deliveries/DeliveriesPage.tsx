import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, FileDown, Lock, Plus, Trash2, Truck } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, nowIso, saveEntityWithSync, saveLocalBlob } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { generateDeliveryNotePdf } from '@/services/pdfGenerator';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { DeliveryItem, DeliveryNote, DeliveryStatus } from '@/types/domain';

const BL_STATUS_LABELS: Record<DeliveryStatus, { label: string; color: string }> = {
  brouillon: { label: 'Brouillon', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  en_attente_reception: {
    label: 'En attente de réception',
    color: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  recu_partiellement: {
    label: 'Reçu partiellement',
    color: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  recu_completement: {
    label: 'Reçu complètement',
    color: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  non_conforme: { label: 'Non conforme', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  valide: { label: 'Validé', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

interface DraftItem {
  designation: string;
  technical_ref: string;
  unit: string;
  ordered_qty: string;
  delivered_qty: string;
  accepted_qty: string;
  rejected_qty: string;
  missing_qty: string;
  condition: DeliveryItem['condition'];
  comments: string;
}

export function DeliveriesPage() {
  const { user, can, canViewProject } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBlId, setSelectedBlId] = useState<string | null>(null);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const suppliers = useLiveQuery(() => db.suppliers.filter((s) => !s.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const deliveries = useLiveQuery(
    () => db.delivery_notes.filter((d) => !d.deleted_at).reverse().toArray(),
    [],
    []
  );
  const allItems = useLiveQuery(
    () => db.delivery_items.filter((i) => !i.deleted_at).toArray(),
    [],
    []
  );

  // Create form state
  const [projectId, setProjectId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('Zone de déchargement');
  const [supplierBlRef, setSupplierBlRef] = useState('');
  const [poRef, setPoRef] = useState('');
  const [status, setStatus] = useState<DeliveryStatus>('en_attente_reception');
  const [observations, setObservations] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([
    {
      designation: '',
      technical_ref: '',
      unit: 'u',
      ordered_qty: '',
      delivered_qty: '1',
      accepted_qty: '1',
      rejected_qty: '0',
      missing_qty: '0',
      condition: 'conforme',
      comments: '',
    },
  ]);

  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const filteredDeliveries = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return deliveries.filter((d) => {
      if (!allowed.has(d.project_id)) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      return true;
    });
  }, [deliveries, accessibleProjects, statusFilter]);

  function openCreateModal() {
    setProjectId(accessibleProjects[0]?.id ?? '');
    setSupplierId(suppliers[0]?.id ?? '');
    setDeliveryDate(new Date().toISOString().slice(0, 10));
    setLocation('Zone de déchargement');
    setSupplierBlRef('');
    setPoRef('');
    setStatus('en_attente_reception');
    setObservations('');
    setHasSignature(false);
    setDraftItems([
      {
        designation: '',
        technical_ref: '',
        unit: 'u',
        ordered_qty: '',
        delivered_qty: '1',
        accepted_qty: '1',
        rejected_qty: '0',
        missing_qty: '0',
        condition: 'conforme',
        comments: '',
      },
    ]);
    setCreateOpen(true);
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawing(true);
    setHasSignature(true);
  }

  function drawMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawing || !sigCanvasRef.current) return;
    const canvas = sigCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  }

  function endDraw() {
    setIsDrawing(false);
  }

  function clearSignature() {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
    const blRef = `BL-${new Date().getFullYear()}-${String(deliveries.length + 1).padStart(4, '0')}`;
    const base = buildNewBaseRecord(actor.userId);

    let sigBlobKey: string | null = null;
    if (hasSignature && sigCanvasRef.current) {
      const blob = await new Promise<Blob | null>((resolve) =>
        sigCanvasRef.current?.toBlob(resolve, 'image/png')
      );
      if (blob) {
        const file = new File([blob], `${blRef}_signature.png`, { type: 'image/png' });
        const savedBlob = await saveLocalBlob(file, 'delivery_notes', base.id);
        sigBlobKey = savedBlob.key;
      }
    }

    const note: DeliveryNote = {
      ...base,
      bl_reference: blRef,
      project_id: projectId,
      supplier_id: supplierId,
      delivery_date: deliveryDate,
      location,
      receiver_employee_id: actor.userId,
      supplier_bl_ref: supplierBlRef,
      po_ref: poRef || null,
      status,
      observations,
      signature_blob_key: sigBlobKey,
      validated_at: status === 'valide' ? nowIso() : null,
      validated_by: status === 'valide' ? actor.userId : null,
    };

    await saveEntityWithSync(
      db.delivery_notes,
      'delivery_notes',
      'create',
      note,
      actor,
      `Création du bon de livraison ${blRef}`,
      projectId
    );

    for (const row of draftItems.filter((r) => r.designation.trim())) {
      const item: DeliveryItem = {
        ...buildNewBaseRecord(actor.userId),
        delivery_note_id: note.id,
        material_id: null,
        designation: row.designation.trim(),
        technical_ref: row.technical_ref.trim(),
        unit: row.unit.trim() || 'u',
        ordered_qty: row.ordered_qty ? Number(row.ordered_qty) : null,
        delivered_qty: Number(row.delivered_qty) || 0,
        accepted_qty: Number(row.accepted_qty) || 0,
        rejected_qty: Number(row.rejected_qty) || 0,
        missing_qty: Number(row.missing_qty) || 0,
        condition: row.condition,
        comments: row.comments,
      };
      await saveEntityWithSync(
        db.delivery_items,
        'delivery_items',
        'create',
        item,
        actor,
        `Ligne ajoutée au BL ${blRef} : ${item.designation}`,
        projectId
      );
    }

    setCreateOpen(false);
  }

  async function handleValidateBl(bl: DeliveryNote) {
    if (bl.status === 'valide') return;
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
    await saveEntityWithSync(
      db.delivery_notes,
      'delivery_notes',
      'update',
      {
        ...bl,
        status: 'valide',
        validated_at: nowIso(),
        validated_by: actor.userId,
      },
      actor,
      `Validation définitive du bon de livraison ${bl.bl_reference}`,
      bl.project_id
    );
  }

  const activeBl = selectedBlId ? deliveries.find((d) => d.id === selectedBlId) ?? null : null;
  const activeBlItems = activeBl
    ? allItems.filter((i) => i.delivery_note_id === activeBl.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Bons de livraison</h1>
          <p className="text-sm text-slate-500">
            Réception matériel, contrôle des écarts, signature et export PDF
          </p>
        </div>

        {can('deliveries', 'create') && accessibleProjects.length > 0 && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nouveau bon de livraison
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
            statusFilter === 'all'
              ? 'bg-navy-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600'
          }`}
        >
          Tous ({filteredDeliveries.length})
        </button>
        {(Object.keys(BL_STATUS_LABELS) as DeliveryStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              statusFilter === st
                ? 'bg-navy-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {BL_STATUS_LABELS[st].label}
          </button>
        ))}
      </div>

      {filteredDeliveries.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="Aucun bon de livraison"
          description="Enregistrez vos réceptions de chantier même hors ligne et générez des BL imprimables en PDF."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Réf. BL</th>
                <th className="px-4 py-3">Chantier</th>
                <th className="px-4 py-3">Fournisseur</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDeliveries.map((bl) => {
                const proj = projects.find((p) => p.id === bl.project_id);
                const sup = suppliers.find((s) => s.id === bl.supplier_id);
                const st = BL_STATUS_LABELS[bl.status];
                const items = allItems.filter((i) => i.delivery_note_id === bl.id);
                const receiverName =
                  users.find((u) => u.id === bl.receiver_employee_id)?.full_name ?? '-';

                return (
                  <tr key={bl.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                      {bl.bl_reference}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {proj ? `${proj.reference} — ${proj.name}` : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{sup?.name ?? '-'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{bl.delivery_date}</td>
                    <td className="px-4 py-3">
                      <Badge className={st.color}>
                        {bl.status === 'valide' && <Lock className="h-3 w-3" />}
                        {st.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedBlId(bl.id)}
                          className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                        >
                          Détails
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            generateDeliveryNotePdf(bl, items, proj, sup, receiverName)
                          }
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <FileDown className="h-3.5 w-3.5" /> PDF
                        </button>
                        {bl.status !== 'valide' && can('deliveries', 'validate') && (
                          <button
                            type="button"
                            onClick={() => void handleValidateBl(bl)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Valider
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create BL Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouveau bon de livraison"
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Chantier</label>
              <select
                required
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {accessibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fournisseur
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Sélectionner --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Date de livraison
              </label>
              <input
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lieu de réception
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Réf. BL fournisseur
              </label>
              <input
                type="text"
                value={supplierBlRef}
                onChange={(e) => setSupplierBlRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                N° commande (optionnel)
              </label>
              <input
                type="text"
                value={poRef}
                onChange={(e) => setPoRef(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Statut</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DeliveryStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {(Object.keys(BL_STATUS_LABELS) as DeliveryStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {BL_STATUS_LABELS[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase text-slate-700">
                Articles réceptionnés
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    {
                      designation: '',
                      technical_ref: '',
                      unit: 'u',
                      ordered_qty: '',
                      delivered_qty: '1',
                      accepted_qty: '1',
                      rejected_qty: '0',
                      missing_qty: '0',
                      condition: 'conforme',
                      comments: '',
                    },
                  ])
                }
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                + Ajouter une ligne
              </button>
            </div>

            {draftItems.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-8"
              >
                <input
                  placeholder="Désignation"
                  required
                  value={row.designation}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, designation: e.target.value } : r))
                    )
                  }
                  className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <input
                  placeholder="Réf. tech"
                  value={row.technical_ref}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, technical_ref: e.target.value } : r))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  placeholder="Livré"
                  value={row.delivered_qty}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, delivered_qty: e.target.value } : r))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  placeholder="Accepté"
                  value={row.accepted_qty}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, accepted_qty: e.target.value } : r))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <input
                  type="number"
                  placeholder="Refusé"
                  value={row.rejected_qty}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, rejected_qty: e.target.value } : r))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
                <select
                  value={row.condition}
                  onChange={(e) =>
                    setDraftItems((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? { ...r, condition: e.target.value as DeliveryItem['condition'] }
                          : r
                      )
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="conforme">Conforme</option>
                  <option value="endommage">Endommagé</option>
                  <option value="incomplet">Incomplet</option>
                  <option value="non_conforme">Non conforme</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="flex items-center justify-center rounded border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Observations</label>
            <textarea
              rows={2}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* Signature Pad */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Signature du réceptionnaire
              </label>
              <button
                type="button"
                onClick={clearSignature}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Effacer
              </button>
            </div>
            <canvas
              ref={sigCanvasRef}
              width={480}
              height={100}
              onPointerDown={startDraw}
              onPointerMove={drawMove}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
              className="w-full touch-none rounded-lg border border-slate-300 bg-slate-50"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Enregistrer le BL
            </button>
          </div>
        </form>
      </Modal>

      {/* BL Detail Modal */}
      <Modal
        open={Boolean(activeBl)}
        onClose={() => setSelectedBlId(null)}
        title={activeBl ? `Bon de livraison ${activeBl.bl_reference}` : ''}
        subtitle={
          activeBl?.status === 'valide'
            ? 'Document validé et verrouillé — traçabilité garantie'
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {activeBl && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-500">Date :</span>{' '}
                <span className="font-semibold">{activeBl.delivery_date}</span>
              </div>
              <div>
                <span className="text-slate-500">Lieu :</span>{' '}
                <span className="font-semibold">{activeBl.location}</span>
              </div>
              <div>
                <span className="text-slate-500">BL Fournisseur :</span>{' '}
                <span className="font-semibold">{activeBl.supplier_bl_ref || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">Statut :</span>{' '}
                <span className="font-semibold">{BL_STATUS_LABELS[activeBl.status].label}</span>
              </div>
            </div>

            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Désignation</th>
                  <th className="px-3 py-2">Livré</th>
                  <th className="px-3 py-2">Accepté</th>
                  <th className="px-3 py-2">Refusé</th>
                  <th className="px-3 py-2">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeBlItems.map((it) => (
                  <tr key={it.id}>
                    <td className="px-3 py-2 font-medium">{it.designation}</td>
                    <td className="px-3 py-2">{it.delivered_qty}</td>
                    <td className="px-3 py-2">{it.accepted_qty}</td>
                    <td className="px-3 py-2">{it.rejected_qty}</td>
                    <td className="px-3 py-2">{it.condition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}

