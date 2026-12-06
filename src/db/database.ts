import Dexie, { type Table } from 'dexie';
import type {
  ActivityLog,
  AppNotification,
  Building,
  DailyReport,
  DeliveryItem,
  DeliveryNote,
  DocumentVersion,
  Employee,
  EmployeeAttendance,
  Floor,
  Inspection,
  InspectionItem,
  InventoryLocation,
  InventoryMovement,
  LocalBlobRecord,
  Material,
  Project,
  ProjectDocument,
  ProjectMember,
  Reservation,
  Subtask,
  Supplier,
  SyncConflict,
  SyncOperation,
  Task,
  TaskAttachment,
  TaskComment,
  Team,
  TeamMember,
  TechnicalLot,
  UserProfile,
  Zone,
} from '@/types/domain';

export interface SyncMetaRecord {
  key: string;
  value: string;
}

export class ChantierDatabase extends Dexie {
  users!: Table<UserProfile, string>;
  projects!: Table<Project, string>;
  project_members!: Table<ProjectMember, string>;
  technical_lots!: Table<TechnicalLot, string>;
  buildings!: Table<Building, string>;
  floors!: Table<Floor, string>;
  zones!: Table<Zone, string>;
  tasks!: Table<Task, string>;
  subtasks!: Table<Subtask, string>;
  task_comments!: Table<TaskComment, string>;
  task_attachments!: Table<TaskAttachment, string>;
  employees!: Table<Employee, string>;
  employee_attendance!: Table<EmployeeAttendance, string>;
  teams!: Table<Team, string>;
  team_members!: Table<TeamMember, string>;
  suppliers!: Table<Supplier, string>;
  delivery_notes!: Table<DeliveryNote, string>;
  delivery_items!: Table<DeliveryItem, string>;
  materials!: Table<Material, string>;
  inventory_locations!: Table<InventoryLocation, string>;
  inventory_movements!: Table<InventoryMovement, string>;
  documents!: Table<ProjectDocument, string>;
  document_versions!: Table<DocumentVersion, string>;
  inspections!: Table<Inspection, string>;
  inspection_items!: Table<InspectionItem, string>;
  reservations!: Table<Reservation, string>;
  daily_reports!: Table<DailyReport, string>;
  notifications!: Table<AppNotification, string>;
  sync_operations!: Table<SyncOperation, string>;
  sync_conflicts!: Table<SyncConflict, string>;
  local_blobs!: Table<LocalBlobRecord, string>;
  activity_logs!: Table<ActivityLog, string>;
  sync_meta!: Table<SyncMetaRecord, string>;

  constructor() {
    super('ChantierManagerDB');

    this.version(1).stores({
      users: 'id, email, role, is_active, deleted_at',
      projects: 'id, reference, status, project_manager_id, site_manager_id, deleted_at, _sync_status',
      project_members: 'id, project_id, user_id, deleted_at',
      technical_lots: 'id, project_id, code, order, deleted_at',
      buildings: 'id, project_id, code, deleted_at',
      floors: 'id, project_id, building_id, level_number, deleted_at',
      zones: 'id, project_id, building_id, floor_id, code, deleted_at',
      tasks:
        'id, project_id, lot_id, building_id, floor_id, zone_id, assigned_employee_id, assigned_team_id, status, priority, deadline, deleted_at, _sync_status',
      subtasks: 'id, task_id, order, is_completed, deleted_at',
      task_comments: 'id, task_id, author_id, created_at, deleted_at',
      task_attachments: 'id, task_id, local_blob_key, is_cached_locally, deleted_at',
      employees: 'id, reference, full_name, team_id, availability, deleted_at',
      teams: 'id, name, project_id, leader_employee_id, deleted_at',
      team_members: 'id, team_id, employee_id, deleted_at',
      delivery_notes: 'id, bl_reference, project_id, supplier_id, delivery_date, status, deleted_at, _sync_status',
      reservations: 'id, reference, project_id, lot_id, zone_id, status, deadline, deleted_at',
      notifications: 'id, user_id, type, is_read, project_id, created_at, deleted_at',
      sync_operations: 'id, entity_type, entity_id, status, next_retry_at, created_at',
      local_blobs: 'key, entity_type, entity_id, uploaded, created_at',
      activity_logs: 'id, project_id, entity_type, entity_id, actor_id, timestamp',
      sync_meta: 'key',
    });

    this.version(2).stores({
      employee_attendance: 'id, employee_id, project_id, date, deleted_at',
      suppliers: 'id, code, name, deleted_at',
      delivery_items: 'id, delivery_note_id, material_id, deleted_at',
      materials: 'id, reference, category, deleted_at',
      inventory_locations: 'id, type, project_id, deleted_at',
      inventory_movements: 'id, material_id, movement_type, date, origin_location_id, destination_location_id, delivery_note_id, idempotency_key, deleted_at',
      documents: 'id, project_id, lot_id, floor_id, category, status, deleted_at',
      document_versions: 'id, document_id, version_number, local_blob_key, is_cached_locally, deleted_at',
      inspections: 'id, project_id, lot_id, zone_id, inspection_date, result, deleted_at',
      inspection_items: 'id, inspection_id, order, status, deleted_at',
      daily_reports: 'id, project_id, report_date, site_manager_id, deleted_at',
      sync_conflicts: 'id, operation_id, entity_type, entity_id, resolved, created_at',
    });
  }
}

export const db = new ChantierDatabase();
