import type { ModuleKey, PermissionAction, RoleCode, RoleDefinition } from '@/types/domain';

const ALL_ACTIONS: PermissionAction[] = ['read', 'create', 'update', 'delete', 'validate'];
const READ_CREATE_UPDATE: PermissionAction[] = ['read', 'create', 'update'];
const READ_ONLY: PermissionAction[] = ['read'];

export const ROLE_DEFINITIONS: Record<RoleCode, RoleDefinition> = {
  administrateur: {
    code: 'administrateur',
    label: 'Administrateur',
    description: 'Accès complet à tous les modules, chantiers et paramètres système.',
    permissions: {
      dashboard: ALL_ACTIONS,
      projects: ALL_ACTIONS,
      tasks: ALL_ACTIONS,
      planning: ALL_ACTIONS,
      deliveries: ALL_ACTIONS,
      inventory: ALL_ACTIONS,
      suppliers: ALL_ACTIONS,
      teams: ALL_ACTIONS,
      documents: ALL_ACTIONS,
      inspections: ALL_ACTIONS,
      reservations: ALL_ACTIONS,
      reports: ALL_ACTIONS,
      notifications: ALL_ACTIONS,
      administration: ALL_ACTIONS,
    },
  },
  directeur: {
    code: 'directeur',
    label: 'Directeur',
    description: 'Accès à tous les chantiers et aux rapports globaux.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read', 'create', 'update', 'validate'],
      tasks: ['read', 'validate'],
      planning: ['read'],
      deliveries: ['read', 'validate'],
      inventory: ['read'],
      suppliers: ['read'],
      teams: ['read', 'update'],
      documents: ['read', 'create', 'update'],
      inspections: ['read', 'validate'],
      reservations: ['read', 'validate'],
      reports: ['read', 'validate'],
      notifications: ['read', 'update'],
      administration: [],
    },
  },
  conducteur_travaux: {
    code: 'conducteur_travaux',
    label: 'Conducteur de travaux',
    description: 'Gère les chantiers assignés, les équipes, le planning et les tâches.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read', 'create', 'update'],
      tasks: ALL_ACTIONS,
      planning: ALL_ACTIONS,
      deliveries: ['read', 'create', 'update', 'validate'],
      inventory: ['read', 'create'],
      suppliers: ['read', 'create', 'update'],
      teams: ['read', 'create', 'update'],
      documents: ['read', 'create', 'update'],
      inspections: ['read', 'create'],
      reservations: ['read', 'create', 'update', 'validate'],
      reports: ['read', 'create', 'update', 'validate'],
      notifications: ['read', 'update'],
      administration: [],
    },
  },
  chef_chantier: {
    code: 'chef_chantier',
    label: 'Chef de chantier',
    description: 'Gère les tâches terrain, livraisons, mouvements de stock et réserves.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read', 'update'],
      tasks: ['read', 'create', 'update', 'validate'],
      planning: ['read', 'update'],
      deliveries: ['read', 'create', 'update', 'validate'],
      inventory: ['read', 'create', 'update'],
      suppliers: ['read'],
      teams: ['read', 'update'],
      documents: ['read', 'create'],
      inspections: ['read', 'create', 'update'],
      reservations: ['read', 'create', 'update'],
      reports: ['read', 'create', 'update'],
      notifications: ['read', 'update'],
      administration: [],
    },
  },
  magasinier: {
    code: 'magasinier',
    label: 'Magasinier',
    description: 'Gère le matériel, les stocks et les bons de livraison.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read'],
      tasks: ['read'],
      planning: ['read'],
      deliveries: ['read', 'create', 'update', 'validate'],
      inventory: ALL_ACTIONS,
      suppliers: ['read', 'create', 'update'],
      teams: ['read'],
      documents: ['read', 'create'],
      inspections: [],
      reservations: [],
      reports: ['read'],
      notifications: ['read', 'update'],
      administration: [],
    },
  },
  technicien: {
    code: 'technicien',
    label: 'Technicien',
    description: 'Consulte ses tâches, met à jour l’avancement, ajoute photos et commentaires.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read'],
      tasks: ['read', 'update'],
      planning: ['read'],
      deliveries: ['read'],
      inventory: ['read'],
      suppliers: [],
      teams: ['read'],
      documents: ['read'],
      inspections: ['read'],
      reservations: ['read', 'update'],
      reports: ['read'],
      notifications: ['read', 'update'],
      administration: [],
    },
  },
  controleur: {
    code: 'controleur',
    label: 'Contrôleur',
    description: 'Gère les inspections, contrôles qualité et réserves.',
    permissions: {
      dashboard: READ_ONLY,
      projects: ['read'],
      tasks: ['read', 'validate'],
      planning: ['read'],
      deliveries: ['read'],
      inventory: [],
      suppliers: [],
      teams: ['read'],
      documents: ['read', 'create'],
      inspections: ALL_ACTIONS,
      reservations: ALL_ACTIONS,
      reports: READ_CREATE_UPDATE,
      notifications: ['read', 'update'],
      administration: [],
    },
  },
};

export function hasPermission(
  role: RoleCode | undefined,
  module: ModuleKey,
  action: PermissionAction
): boolean {
  if (!role) return false;
  const def = ROLE_DEFINITIONS[role];
  if (!def) return false;
  return def.permissions[module]?.includes(action) ?? false;
}

export function canAccessProject(
  role: RoleCode,
  assignedProjectIds: string[],
  projectId: string
): boolean {
  if (role === 'administrateur' || role === 'directeur') return true;
  return assignedProjectIds.includes(projectId);
}

