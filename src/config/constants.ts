import type { ModuleKey, ProjectStatus, TaskPriority, TaskStatus } from '@/types/domain';

export interface NavItem {
  key: ModuleKey;
  label: string;
  phase: 1 | 2 | 3 | 4;
}

export const NAVIGATION_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Tableau de bord', phase: 1 },
  { key: 'projects', label: 'Chantiers', phase: 1 },
  { key: 'tasks', label: 'Travaux et tâches', phase: 1 },
  { key: 'planning', label: 'Planning', phase: 3 },
  { key: 'deliveries', label: 'Bons de livraison', phase: 3 },
  { key: 'inventory', label: 'Stock et matériel', phase: 3 },
  { key: 'suppliers', label: 'Fournisseurs', phase: 3 },
  { key: 'teams', label: 'Équipes', phase: 3 },
  { key: 'documents', label: 'Documents et plans', phase: 4 },
  { key: 'inspections', label: 'Contrôle qualité', phase: 4 },
  { key: 'reservations', label: 'Réserves', phase: 4 },
  { key: 'reports', label: 'Rapports', phase: 4 },
  { key: 'notifications', label: 'Notifications', phase: 4 },
  { key: 'administration', label: 'Administration', phase: 1 },
];

export const DEFAULT_TECHNICAL_LOTS = [
  { code: 'DES', name: 'Désenfumage' },
  { code: 'SPR', name: 'Sprinkler' },
  { code: 'DET', name: 'Détection incendie' },
  { code: 'EXT', name: 'Extinction automatique' },
  { code: 'COL', name: 'Colonnes sèches et humides' },
  { code: 'VEN', name: 'Ventilation' },
  { code: 'PLO', name: 'Plomberie' },
  { code: 'ELE', name: 'Électricité' },
];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, { label: string; color: string }> = {
  preparation: { label: 'Préparation', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  en_cours: { label: 'En cours', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  suspendu: { label: 'Suspendu', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  termine: { label: 'Terminé', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  archive: { label: 'Archivé', color: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export const TASK_STATUS_LABELS: Record<TaskStatus, { label: string; color: string; dot: string }> = {
  a_faire: { label: 'À faire', color: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
  en_cours: { label: 'En cours', color: 'bg-blue-50 text-blue-700 border-blue-200', dot: 'bg-blue-600' },
  en_attente: { label: 'En attente', color: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
  termine: { label: 'Terminé', color: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-600' },
  bloque: { label: 'Bloqué', color: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-600' },
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, { label: string; color: string }> = {
  basse: { label: 'Basse', color: 'bg-slate-100 text-slate-600' },
  moyenne: { label: 'Moyenne', color: 'bg-sky-50 text-sky-700' },
  haute: { label: 'Haute', color: 'bg-orange-50 text-orange-700' },
  urgente: { label: 'Urgente', color: 'bg-rose-100 text-rose-700 font-semibold' },
};

