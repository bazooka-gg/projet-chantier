import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardCheck, FileDown, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { generateInspectionPdf } from '@/services/pdfGenerator';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { Inspection, InspectionItem } from '@/types/domain';

const CHECKLIST_TEMPLATES: Record<string, string[]> = {
  Sprinkler: [
    'Pression réseau et essai hydrostatique conformes',
    'Espacement et orientation des têtes sprinkler',
    'Fixations et supportage des collecteurs',
    'Postes de contrôle et vannes étiquetés',
  ],
  Désenfumage: [
    'Ouverture / fermeture effective des volets',
    'Débit d’extraction mesuré conforme',
    'Asservissement SSI / coffret de relayage testé',
    'Étanchéité des conduits',
  ],
  'Détection incendie': [
    'Test fonctionnel des détecteurs optiques / thermiques',
    'Déclencheurs manuels accessibles et opérationnels',
    'Remontée d’alarme vers centrale SSI',
  ],
  'Extinction automatique': [
    'Pression des bouteilles / agents extincteurs',
    'Étanchéité du local protégé',
    'Temporisation et sirène d’évacuation',
  ],
  'Installations électriques': [
    'Continuité de mise à la terre',
    'Repérage et serrage des armoires TGBT',
    'Essai des disjoncteurs différentiels',
  ],
};

export function InspectionsPage() {
  const { user, can, canViewProject } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const lots = useLiveQuery(() => db.technical_lots.filter((l) => !l.deleted_at).toArray(), [], []);
  const inspections = useLiveQuery(
    () => db.inspections.filter((i) => !i.deleted_at).reverse().toArray(),
    [],
    []
  );
  const allItems = useLiveQuery(
    () => db.inspection_items.filter((it) => !it.deleted_at).toArray(),
    [],
    []
  );

  const [projectId, setProjectId] = useState('');
  const [lotId, setLotId] = useState('');
  const [templateType, setTemplateType] = useState('Sprinkler');
  const [comments, setComments] = useState('');
  const [checkRows, setCheckRows] = useState<
    Array<{ label: string; status: InspectionItem['status']; comment: string }>
  >([]);

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const visibleInspections = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return inspections.filter((i) => allowed.has(i.project_id));
  }, [inspections, accessibleProjects]);

  function openCreateModal() {
    setProjectId(accessibleProjects[0]?.id ?? '');
    setTemplateType('Sprinkler');
    setCheckRows(
      CHECKLIST_TEMPLATES.Sprinkler.map((label) => ({
        label,
        status: 'conforme',
        comment: '',
      }))
    );
    setComments('');
    setCreateOpen(true);
  }

  function handleTemplateChange(nextType: string) {
    setTemplateType(nextType);
    setCheckRows(
      (CHECKLIST_TEMPLATES[nextType] ?? []).map((label) => ({
        label,
        status: 'conforme',
        comment: '',
      }))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

    const hasNonConforme = checkRows.some((r) => r.status === 'non_conforme');
    const insp: Inspection = {
      ...buildNewBaseRecord(actor.userId),
      project_id: projectId,
      lot_id: lotId || null,
      zone_id: null,
      inspection_date: new Date().toISOString().slice(0, 10),
      inspector_id: actor.userId,
      template_type: templateType,
      result: hasNonConforme ? 'non_conforme' : 'conforme',
      comments,
    };

    await saveEntityWithSync(
      db.inspections,
      'inspections',
      'create',
      insp,
      actor,
      `Contrôle qualité "${templateType}" (${insp.result})`,
      projectId
    );

    for (let i = 0; i < checkRows.length; i++) {
      const r = checkRows[i];
      const item: InspectionItem = {
        ...buildNewBaseRecord(actor.userId),
        inspection_id: insp.id,
        label: r.label,
        status: r.status,
        comment: r.comment,
        order: i + 1,
      };
      await saveEntityWithSync(
        db.inspection_items,
        'inspection_items',
        'create',
        item,
        actor,
        `Point de contrôle : ${r.label} (${r.status})`,
        projectId
      );
    }

    setCreateOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Contrôle qualité</h1>
          <p className="text-sm text-slate-500">
            Checklists techniques (Sprinkler, Désenfumage, Détection incendie, Électricité...)
          </p>
        </div>

        {can('inspections', 'create') && accessibleProjects.length > 0 && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nouveau contrôle
          </button>
        )}
      </div>

      {visibleInspections.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Aucun contrôle qualité enregistré"
          description="Réalisez vos inspections techniques sur chantier et exportez les rapports en PDF."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleInspections.map((insp) => {
            const proj = projects.find((p) => p.id === insp.project_id);
            const items = allItems.filter((it) => it.inspection_id === insp.id);
            return (
              <div key={insp.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {proj?.reference} • {insp.inspection_date}
                  </span>
                  <Badge
                    className={
                      insp.result === 'conforme'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }
                  >
                    {insp.result === 'conforme' ? 'Conforme' : 'Non conforme'}
                  </Badge>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900">{insp.template_type}</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {items.filter((i) => i.status === 'conforme').length}/{items.length} points
                  conformes
                </p>
                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() =>
                      generateInspectionPdf(insp, items, proj, user?.full_name ?? 'Contrôleur')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileDown className="h-3.5 w-3.5" /> Exporter PDF
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvelle inspection qualité"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {accessibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference} — {p.name}
                </option>
              ))}
            </select>
            <select
              value={lotId}
              onChange={(e) => setLotId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Lot (optionnel)</option>
              {lots
                .filter((l) => l.project_id === projectId)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
            <select
              value={templateType}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {Object.keys(CHECKLIST_TEMPLATES).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            {checkRows.map((row, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center"
              >
                <span className="flex-1 text-xs font-medium text-slate-800">{row.label}</span>
                <select
                  value={row.status}
                  onChange={(e) =>
                    setCheckRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, status: e.target.value as InspectionItem['status'] } : r
                      )
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                >
                  <option value="conforme">Conforme</option>
                  <option value="non_conforme">Non conforme</option>
                  <option value="na">N/A</option>
                </select>
                <input
                  placeholder="Commentaire"
                  value={row.comment}
                  onChange={(e) =>
                    setCheckRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, comment: e.target.value } : r))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                />
              </div>
            ))}
          </div>

          <textarea
            rows={2}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Observations générales"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Enregistrer le contrôle
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

