import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  DailyReport,
  DeliveryItem,
  DeliveryNote,
  Inspection,
  InspectionItem,
  Project,
  Supplier,
} from '@/types/domain';

export function generateDeliveryNotePdf(
  bl: DeliveryNote,
  items: DeliveryItem[],
  project: Project | undefined,
  supplier: Supplier | undefined,
  receiverName: string
): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('BON DE LIVRAISON', 14, 18);
  doc.setFontSize(10);
  doc.text(`Référence BL : ${bl.bl_reference}`, 14, 26);
  doc.text(`Date de livraison : ${bl.delivery_date}`, 14, 32);
  doc.text(`Statut : ${bl.status}`, 14, 38);

  doc.text(`Chantier : ${project ? `${project.reference} — ${project.name}` : '-'}`, 14, 46);
  doc.text(`Fournisseur : ${supplier?.name ?? '-'}`, 14, 52);
  doc.text(`Lieu de réception : ${bl.location}`, 14, 58);
  doc.text(`Réceptionnaire : ${receiverName}`, 14, 64);
  doc.text(`BL Fournisseur : ${bl.supplier_bl_ref || '-'}`, 14, 70);

  autoTable(doc, {
    startY: 78,
    head: [['Désignation', 'Réf.', 'Unité', 'Commandé', 'Livré', 'Accepté', 'Refusé', 'Manquant', 'État']],
    body: items.map((it) => [
      it.designation,
      it.technical_ref,
      it.unit,
      it.ordered_qty ?? '-',
      it.delivered_qty,
      it.accepted_qty,
      it.rejected_qty,
      it.missing_qty,
      it.condition,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  if (bl.observations) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
    doc.setFontSize(9);
    doc.text(`Observations : ${bl.observations}`, 14, finalY + 10);
  }

  doc.save(`${bl.bl_reference}.pdf`);
}

export function generateDailyReportPdf(
  report: DailyReport,
  project: Project | undefined,
  managerName: string,
  presentNames: string[]
): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('RAPPORT JOURNALIER DE CHANTIER', 14, 18);
  doc.setFontSize(10);
  doc.text(`Chantier : ${project ? `${project.reference} — ${project.name}` : '-'}`, 14, 28);
  doc.text(`Date : ${report.report_date}`, 14, 34);
  doc.text(`Chef de chantier : ${managerName}`, 14, 40);
  doc.text(`Effectif présent (${presentNames.length}) : ${presentNames.join(', ') || 'Aucun'}`, 14, 46, {
    maxWidth: 180,
  });

  autoTable(doc, {
    startY: 58,
    head: [['Rubrique', 'Détails']],
    body: [
      ['Travaux réalisés', report.work_performed || '-'],
      ['Tâches terminées', report.tasks_completed_summary || '-'],
      ['Tâches en cours', report.tasks_in_progress_summary || '-'],
      ['Livraisons reçues', report.deliveries_summary || '-'],
      ['Matériaux utilisés', report.materials_used_summary || '-'],
      ['Problèmes rencontrés', report.problems_encountered || '-'],
      ['Réserves créées', report.reservations_summary || '-'],
      ['Commentaires généraux', report.general_comments || '-'],
    ],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  doc.save(`Rapport_${project?.reference ?? 'Chantier'}_${report.report_date}.pdf`);
}

export function generateInspectionPdf(
  inspection: Inspection,
  items: InspectionItem[],
  project: Project | undefined,
  inspectorName: string
): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('RAPPORT DE CONTRÔLE QUALITÉ', 14, 18);
  doc.setFontSize(10);
  doc.text(`Chantier : ${project ? `${project.reference} — ${project.name}` : '-'}`, 14, 28);
  doc.text(`Type de contrôle : ${inspection.template_type}`, 14, 34);
  doc.text(`Date : ${inspection.inspection_date} | Contrôleur : ${inspectorName}`, 14, 40);
  doc.text(`Résultat global : ${inspection.result.toUpperCase()}`, 14, 46);

  autoTable(doc, {
    startY: 54,
    head: [['Point de contrôle', 'Statut', 'Commentaire']],
    body: items.map((it) => [it.label, it.status, it.comment || '-']),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  doc.save(`Controle_${inspection.template_type}_${inspection.inspection_date}.pdf`);
}

