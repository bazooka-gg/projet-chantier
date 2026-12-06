import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, ArrowLeftRight, MapPin, Package, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, newId, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { InventoryLocation, InventoryMovement, InventoryMovementType, Material } from '@/types/domain';

const MATERIAL_CATEGORIES = [
  'Tuyauterie',
  'Raccords',
  'Gaines',
  'Ventilateurs',
  'Sprinklers',
  'Détecteurs',
  'Câbles',
  'Armoires électriques',
  'Fixations',
  'Autre',
];

const MOVEMENT_LABELS: Record<InventoryMovementType, string> = {
  entry: 'Entrée de stock',
  exit: 'Sortie de stock',
  transfer: 'Transfert entre sites',
  return: 'Retour au dépôt',
  correction: 'Correction d’inventaire',
};

export function InventoryPage() {
  const { user, can } = useAuth();
  const [tab, setTab] = useState<'stock' | 'movements' | 'locations'>('stock');
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  const materials = useLiveQuery(() => db.materials.filter((m) => !m.deleted_at).toArray(), [], []);
  const locations = useLiveQuery(
    () => db.inventory_locations.filter((l) => !l.deleted_at).toArray(),
    [],
    []
  );
  const movements = useLiveQuery(
    () => db.inventory_movements.filter((m) => !m.deleted_at).reverse().toArray(),
    [],
    []
  );
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);

  // Material form
  const [matRef, setMatRef] = useState('');
  const [matDesig, setMatDesig] = useState('');
  const [matCat, setMatCat] = useState(MATERIAL_CATEGORIES[0]);
  const [matUnit, setMatUnit] = useState('u');
  const [matMin, setMatMin] = useState('5');
  const [matDesc, setMatDesc] = useState('');

  // Location form
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState<InventoryLocation['type']>('warehouse');
  const [locProjectId, setLocProjectId] = useState('');

  // Movement form
  const [movMaterialId, setMovMaterialId] = useState('');
  const [movType, setMovType] = useState<InventoryMovementType>('entry');
  const [movQty, setMovQty] = useState('1');
  const [movOriginId, setMovOriginId] = useState('');
  const [movDestId, setMovDestId] = useState('');
  const [movRef, setMovRef] = useState('');
  const [movComments, setMovComments] = useState('');

  // Stock is strictly calculated from recorded movements, never manually overwritten!
  const calculatedStock = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of materials) totals.set(m.id, 0);

    for (const mv of movements) {
      const current = totals.get(mv.material_id) ?? 0;
      if (mv.movement_type === 'entry' || mv.movement_type === 'return') {
        totals.set(mv.material_id, current + mv.quantity);
      } else if (mv.movement_type === 'exit') {
        totals.set(mv.material_id, current - mv.quantity);
      } else if (mv.movement_type === 'correction') {
        totals.set(mv.material_id, current + mv.quantity);
      }
      // transfer keeps global company stock unchanged while moving between locations
    }
    return totals;
  }, [materials, movements]);

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleCreateMaterial(e: React.FormEvent) {
    e.preventDefault();
    const mat: Material = {
      ...buildNewBaseRecord(actor.userId),
      reference: matRef.trim().toUpperCase(),
      designation: matDesig.trim(),
      category: matCat,
      unit: matUnit.trim() || 'u',
      description: matDesc.trim(),
      min_stock_threshold: Number(matMin) || 0,
    };
    await saveEntityWithSync(
      db.materials,
      'materials',
      'create',
      mat,
      actor,
      `Création du matériel "${mat.designation}" (${mat.reference})`
    );
    setMaterialModalOpen(false);
    setMatRef('');
    setMatDesig('');
    setMatDesc('');
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    const loc: InventoryLocation = {
      ...buildNewBaseRecord(actor.userId),
      name: locName.trim(),
      type: locType,
      project_id: locType === 'site' ? locProjectId || null : null,
    };
    await saveEntityWithSync(
      db.inventory_locations,
      'inventory_locations',
      'create',
      loc,
      actor,
      `Création de l'emplacement de stock "${loc.name}"`
    );
    setLocationModalOpen(false);
    setLocName('');
  }

  async function handleCreateMovement(e: React.FormEvent) {
    e.preventDefault();
    const targetMatId = movMaterialId || materials[0]?.id;
    if (!targetMatId) return;

    const mv: InventoryMovement = {
      ...buildNewBaseRecord(actor.userId),
      material_id: targetMatId,
      movement_type: movType,
      quantity: Number(movQty) || 0,
      date: new Date().toISOString().slice(0, 10),
      origin_location_id: movOriginId || null,
      destination_location_id: movDestId || null,
      responsible_employee_id: actor.userId,
      delivery_note_id: null,
      operation_ref: movRef.trim(),
      comments: movComments.trim(),
      idempotency_key: newId(),
    };

    await saveEntityWithSync(
      db.inventory_movements,
      'inventory_movements',
      'create',
      mv,
      actor,
      `${MOVEMENT_LABELS[mv.movement_type]} (${mv.quantity})`
    );
    setMovementModalOpen(false);
    setMovQty('1');
    setMovRef('');
    setMovComments('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock et matériel</h1>
          <p className="text-sm text-slate-500">
            Quantités calculées automatiquement par mouvements d’inventaire (sans données financières)
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {can('inventory', 'create') && (
            <>
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <MapPin className="h-3.5 w-3.5" /> Emplacement
              </button>
              <button
                type="button"
                onClick={() => setMaterialModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" /> Matériel
              </button>
              <button
                type="button"
                disabled={materials.length === 0}
                onClick={() => {
                  setMovMaterialId(materials[0]?.id ?? '');
                  setMovementModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> Mouvement de stock
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ['stock', `État des stocks (${materials.length})`],
            ['movements', `Mouvements (${movements.length})`],
            ['locations', `Emplacements (${locations.length})`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === k ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'stock' &&
        (materials.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Aucun matériel référencé"
            description="Ajoutez vos articles techniques (tuyauterie, raccords, sprinklers, détecteurs, câbles...) puis enregistrez des mouvements."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Référence</th>
                  <th className="px-4 py-3">Désignation</th>
                  <th className="px-4 py-3">Catégorie</th>
                  <th className="px-4 py-3">Stock calculé</th>
                  <th className="px-4 py-3">Seuil min.</th>
                  <th className="px-4 py-3">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materials.map((m) => {
                  const qty = calculatedStock.get(m.id) ?? 0;
                  const low = qty <= m.min_stock_threshold;
                  return (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        {m.reference}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{m.designation}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{m.category}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {qty} {m.unit}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {m.min_stock_threshold} {m.unit}
                      </td>
                      <td className="px-4 py-3">
                        {low ? (
                          <Badge className="bg-rose-50 text-rose-700 border-rose-200">
                            <AlertTriangle className="h-3 w-3" /> Stock bas
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">
                            Disponible
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {tab === 'movements' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Matériel</th>
                <th className="px-4 py-3">Quantité</th>
                <th className="px-4 py-3">Réf. opération</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((mv) => {
                const mat = materials.find((m) => m.id === mv.material_id);
                return (
                  <tr key={mv.id}>
                    <td className="px-4 py-2.5 text-slate-600">{mv.date}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {MOVEMENT_LABELS[mv.movement_type]}
                    </td>
                    <td className="px-4 py-2.5">{mat?.designation ?? '-'}</td>
                    <td className="px-4 py-2.5 font-bold">
                      {mv.quantity} {mat?.unit ?? ''}
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{mv.operation_ref || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'locations' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {locations.map((loc) => (
            <div key={loc.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-bold text-slate-900">{loc.name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {loc.type === 'warehouse'
                  ? 'Dépôt central'
                  : loc.type === 'site'
                    ? 'Chantier'
                    : 'Zone de stockage'}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Material Modal */}
      <Modal
        open={materialModalOpen}
        onClose={() => setMaterialModalOpen(false)}
        title="Nouveau matériel"
      >
        <form onSubmit={handleCreateMaterial} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={matRef}
              onChange={(e) => setMatRef(e.target.value)}
              placeholder="Référence (ex: SPR-K80)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <select
              value={matCat}
              onChange={(e) => setMatCat(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <input
            required
            value={matDesig}
            onChange={(e) => setMatDesig(e.target.value)}
            placeholder="Désignation technique"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={matUnit}
              onChange={(e) => setMatUnit(e.target.value)}
              placeholder="Unité (u, m, ml, kg)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              value={matMin}
              onChange={(e) => setMatMin(e.target.value)}
              placeholder="Seuil minimum"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={matDesc}
            onChange={(e) => setMatDesc(e.target.value)}
            placeholder="Description technique"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMaterialModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>

      {/* Location Modal */}
      <Modal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        title="Nouvel emplacement de stock"
      >
        <form onSubmit={handleCreateLocation} className="space-y-4">
          <input
            required
            value={locName}
            onChange={(e) => setLocName(e.target.value)}
            placeholder="Nom (ex: Dépôt Central Nord)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={locType}
            onChange={(e) => setLocType(e.target.value as InventoryLocation['type'])}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="warehouse">Dépôt central</option>
            <option value="site">Chantier</option>
            <option value="storage_zone">Zone de stockage</option>
          </select>
          {locType === 'site' && (
            <select
              value={locProjectId}
              onChange={(e) => setLocProjectId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">-- Chantier --</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference} — {p.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLocationModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Créer
            </button>
          </div>
        </form>
      </Modal>

      {/* Movement Modal */}
      <Modal
        open={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title="Nouveau mouvement de stock"
      >
        <form onSubmit={handleCreateMovement} className="space-y-4">
          <select
            required
            value={movMaterialId}
            onChange={(e) => setMovMaterialId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {materials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.reference} — {m.designation}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={movType}
              onChange={(e) => setMovType(e.target.value as InventoryMovementType)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(MOVEMENT_LABELS) as InventoryMovementType[]).map((k) => (
                <option key={k} value={k}>
                  {MOVEMENT_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              value={movQty}
              onChange={(e) => setMovQty(e.target.value)}
              placeholder="Quantité"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={movOriginId}
              onChange={(e) => setMovOriginId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Origine (optionnel)</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              value={movDestId}
              onChange={(e) => setMovDestId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Destination (optionnel)</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <input
            value={movRef}
            onChange={(e) => setMovRef(e.target.value)}
            placeholder="Référence BL / opération"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            value={movComments}
            onChange={(e) => setMovComments(e.target.value)}
            placeholder="Commentaires"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMovementModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Valider le mouvement
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

