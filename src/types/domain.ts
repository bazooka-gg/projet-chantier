export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'error';

export interface BaseRecord {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  updated_by: string;
  deleted_at: string | null;
  _version: number;
  _sync_status: SyncStatus;
}

export type RoleCode =
  | 'administrateur'
  | 'directeur'
  | 'conducteur_travaux'
  | 'chef_chantier'
  | 'magasinier'
  | 'technicien'
  | 'controleur';

export type ModuleKey =
  | 'dashboard'
  | 'projects'
  | 'tasks'
  | 'planning'
  | 'deliveries'
  | 'inventory'
  | 'suppliers'
  | 'teams'
  | 'documents'
  | 'inspections'
  | 'reservations'
  | 'reports'
  | 'notifications'
  | 'administration';

export type PermissionAction = 'read' | 'create' | 'update' | 'delete' | 'validate';

export interface RoleDefinition {
  code: RoleCode;
  label: string;
  description: string;
  permissions: Record<ModuleKey, PermissionAction[]>;
}

export interface UserProfile extends BaseRecord {
  email: string;
  full_name: string;
  role: RoleCode;
  phone?: string;
  employee_id?: string;
  assigned_project_ids: string[];
  is_active: boolean;
}

export type ProjectStatus =
  | 'preparation'
  | 'en_cours'
  | 'suspendu'
  | 'termine'
  | 'archive';

export interface Project extends BaseRecord {
  reference: string;
  name: string;
  client: string;
  address: string;
  project_manager_id: string;
  site_manager_id: string;
  start_date: string;
  expected_end_date: string;
  actual_end_date: string | null;
  status: ProjectStatus;
  description: string;
}

export interface ProjectMember extends BaseRecord {
  project_id: string;
  user_id: string;
  role_on_project: RoleCode;
}

export interface TechnicalLot extends BaseRecord {
  project_id: string;
  name: string;
  code: string;
  description?: string;
  is_custom: boolean;
  order: number;
}

export interface Building extends BaseRecord {
  project_id: string;
  name: string;
  code: string;
}

export interface Floor extends BaseRecord {
  project_id: string;
  building_id: string;
  name: string;
  level_number: number;
}

export interface Zone extends BaseRecord {
  project_id: string;
  building_id: string;
  floor_id: string;
  name: string;
  code: string;
  zone_type: string;
}

export type TaskStatus = 'a_faire' | 'en_cours' | 'en_attente' | 'termine' | 'bloque';
export type TaskPriority = 'basse' | 'moyenne' | 'haute' | 'urgente';

export interface Task extends BaseRecord {
  project_id: string;
  lot_id: string | null;
  building_id: string | null;
  floor_id: string | null;
  zone_id: string | null;
  title: string;
  description: string;
  assigned_employee_id: string | null;
  assigned_team_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string;
  deadline: string;
  completion_date: string | null;
  progress: number;
  is_recurring: boolean;
  recurrence_rule: string | null;
  dependency_task_ids: string[];
  validated_at: string | null;
  validated_by: string | null;
}

export interface Subtask extends BaseRecord {
  task_id: string;
  title: string;
  is_completed: boolean;
  completed_at: string | null;
  order: number;
}

export interface TaskComment extends BaseRecord {
  task_id: string;
  author_id: string;
  author_name: string;
  content: string;
}

export interface TaskAttachment extends BaseRecord {
  task_id: string;
  file_name: string;
  mime_type: string;
  size: number;
  local_blob_key: string | null;
  storage_path: string | null;
  download_url: string | null;
  is_cached_locally: boolean;
  is_photo: boolean;
}

export interface Employee extends BaseRecord {
  reference: string;
  full_name: string;
  phone: string;
  position: string;
  specialization: string;
  availability: 'disponible' | 'occupe' | 'conge' | 'indisponible';
  assigned_project_ids: string[];
  team_id: string | null;
}

export interface Team extends BaseRecord {
  name: string;
  leader_employee_id: string | null;
  project_id: string | null;
}

export interface TeamMember extends BaseRecord {
  team_id: string;
  employee_id: string;
  joined_at: string;
}

export type DeliveryStatus =
  | 'brouillon'
  | 'en_attente_reception'
  | 'recu_partiellement'
  | 'recu_completement'
  | 'non_conforme'
  | 'valide';

export interface DeliveryNote extends BaseRecord {
  bl_reference: string;
  project_id: string;
  supplier_id: string;
  delivery_date: string;
  location: string;
  receiver_employee_id: string;
  supplier_bl_ref: string;
  po_ref: string | null;
  status: DeliveryStatus;
  observations: string;
  signature_blob_key: string | null;
  validated_at: string | null;
  validated_by: string | null;
}

export interface Reservation extends BaseRecord {
  reference: string;
  project_id: string;
  lot_id: string | null;
  zone_id: string | null;
  description: string;
  responsible_id: string;
  creation_date: string;
  deadline: string;
  status: 'ouverte' | 'en_cours' | 'corrigee' | 'levee';
  corrective_action: string;
  closure_date: string | null;
  validated_by: string | null;
}

export interface AppNotification extends BaseRecord {
  user_id: string;
  type:
    | 'task_assigned'
    | 'task_deadline'
    | 'task_overdue'
    | 'task_completed'
    | 'delivery_new'
    | 'delivery_pending'
    | 'low_stock'
    | 'reservation_new'
    | 'reservation_deadline'
    | 'sync_error';
  title: string;
  message: string;
  entity_type: string;
  entity_id: string;
  project_id: string | null;
  is_read: boolean;
}

export type SyncAction = 'create' | 'update' | 'delete';
export type SyncOpStatus = 'pending' | 'in_flight' | 'failed' | 'completed' | 'conflict';

export interface SyncOperation {
  id: string;
  entity_type: string;
  entity_id: string;
  action: SyncAction;
  payload: Record<string, unknown>;
  base_version: number;
  status: SyncOpStatus;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocalBlobRecord {
  key: string;
  blob: Blob;
  mime_type: string;
  file_name: string;
  entity_type: string;
  entity_id: string;
  uploaded: boolean;
  storage_path: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  project_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_id: string;
  actor_name: string;
  details: string;
  timestamp: string;
}

export interface SyncConflict {
  id: string;
  operation_id: string;
  entity_type: string;
  entity_id: string;
  local_snapshot: Record<string, unknown>;
  server_snapshot: Record<string, unknown>;
  resolved: boolean;
  resolution: 'keep_local' | 'use_server' | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface Supplier extends BaseRecord {
  code: string;
  name: string;
  contact_name: string;
  phone: string;
  email: string;
  address: string;
  categories: string[];
  notes: string;
}

export interface DeliveryItem extends BaseRecord {
  delivery_note_id: string;
  material_id: string | null;
  designation: string;
  technical_ref: string;
  unit: string;
  ordered_qty: number | null;
  delivered_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  missing_qty: number;
  condition: 'conforme' | 'endommage' | 'incomplet' | 'non_conforme';
  comments: string;
}

export type MaterialCategory =
  | 'Tuyauterie'
  | 'Raccords'
  | 'Gaines'
  | 'Ventilateurs'
  | 'Sprinklers'
  | 'Détecteurs'
  | 'Câbles'
  | 'Armoires électriques'
  | 'Fixations'
  | string;

export interface Material extends BaseRecord {
  reference: string;
  designation: string;
  category: MaterialCategory;
  unit: string;
  description: string;
  min_stock_threshold: number;
}

export interface InventoryLocation extends BaseRecord {
  name: string;
  type: 'warehouse' | 'site' | 'storage_zone';
  project_id: string | null;
}

export type InventoryMovementType = 'entry' | 'exit' | 'transfer' | 'return' | 'correction';

export interface InventoryMovement extends BaseRecord {
  material_id: string;
  movement_type: InventoryMovementType;
  quantity: number;
  date: string;
  origin_location_id: string | null;
  destination_location_id: string | null;
  responsible_employee_id: string;
  delivery_note_id: string | null;
  operation_ref: string;
  comments: string;
  idempotency_key: string;
}

export interface EmployeeAttendance extends BaseRecord {
  employee_id: string;
  project_id: string;
  date: string;
  status: 'present' | 'absent' | 'retard' | 'mission';
  notes: string;
}

export type DocumentCategory =
  | 'Plans'
  | 'Fichiers DWG'
  | 'Fichiers DXF'
  | 'Documents PDF'
  | 'Fiches techniques'
  | 'Notes de calcul'
  | 'Documents fournisseurs'
  | 'Bons de livraison'
  | 'Rapports de contrôle'
  | 'Rapports de chantier'
  | 'Photographies';

export interface ProjectDocument extends BaseRecord {
  project_id: string;
  lot_id: string | null;
  floor_id: string | null;
  category: DocumentCategory;
  title: string;
  current_version_id: string | null;
  status: 'current' | 'obsolete';
}

export interface DocumentVersion extends BaseRecord {
  document_id: string;
  version_number: number;
  file_name: string;
  file_extension: string;
  mime_type: string;
  size: number;
  storage_path: string | null;
  local_blob_key: string | null;
  is_cached_locally: boolean;
  change_notes: string;
}

export interface Inspection extends BaseRecord {
  project_id: string;
  lot_id: string | null;
  zone_id: string | null;
  inspection_date: string;
  inspector_id: string;
  template_type: string;
  result: 'conforme' | 'non_conforme' | 'avec_reserves';
  comments: string;
}

export interface InspectionItem extends BaseRecord {
  inspection_id: string;
  label: string;
  status: 'conforme' | 'non_conforme' | 'na';
  comment: string;
  order: number;
}

export interface DailyReport extends BaseRecord {
  project_id: string;
  report_date: string;
  site_manager_id: string;
  present_employee_ids: string[];
  work_performed: string;
  tasks_completed_summary: string;
  tasks_in_progress_summary: string;
  deliveries_summary: string;
  materials_used_summary: string;
  problems_encountered: string;
  reservations_summary: string;
  general_comments: string;
}

