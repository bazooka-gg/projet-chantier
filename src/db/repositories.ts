import type { Table } from 'dexie';
import { db } from './database';
import type {
  ActivityLog,
  BaseRecord,
  Building,
  Floor,
  LocalBlobRecord,
  Project,
  SyncAction,
  SyncOperation,
  TechnicalLot,
  Zone,
} from '@/types/domain';
import { DEFAULT_TECHNICAL_LOTS } from '@/config/constants';

export function newId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

interface ActorContext {
  userId: string;
  userName: string;
}

/**
 * Persists an entity locally in IndexedDB, appends an idempotent sync_operation,
 * and records an audit entry in activity_logs inside one atomic transaction.
 */
export async function saveEntityWithSync<T extends BaseRecord>(
  table: Table<T, string>,
  entityType: string,
  action: SyncAction,
  record: T,
  actor: ActorContext,
  logDetails: string,
  projectId: string | null = null
): Promise<T> {
  const now = nowIso();
  const baseVersion = action === 'create' ? 0 : record._version;
  const nextRecord: T = {
    ...record,
    updated_at: now,
    updated_by: actor.userId,
    _version: baseVersion + 1,
    _sync_status: 'pending',
  };

  const syncOp: SyncOperation = {
    id: newId(),
    entity_type: entityType,
    entity_id: nextRecord.id,
    action,
    payload: nextRecord as unknown as Record<string, unknown>,
    base_version: baseVersion,
    status: 'pending',
    retry_count: 0,
    next_retry_at: null,
    last_error: null,
    created_at: now,
    updated_at: now,
  };

  const logEntry: ActivityLog = {
    id: newId(),
    project_id: projectId,
    entity_type: entityType,
    entity_id: nextRecord.id,
    action,
    actor_id: actor.userId,
    actor_name: actor.userName,
    details: logDetails,
    timestamp: now,
  };

  await db.transaction('rw', [table, db.sync_operations, db.activity_logs], async () => {
    await table.put(nextRecord);
    await db.sync_operations.add(syncOp);
    await db.activity_logs.add(logEntry);
  });

  return nextRecord;
}

export function buildNewBaseRecord(actorId: string): BaseRecord {
  const now = nowIso();
  return {
    id: newId(),
    created_at: now,
    updated_at: now,
    created_by: actorId,
    updated_by: actorId,
    deleted_at: null,
    _version: 0,
    _sync_status: 'pending',
  };
}

/**
 * Creates a construction site and initializes the standard technical lots
 * inside the same offline-first transaction.
 */
export async function createProjectWithDefaultLots(
  input: Omit<Project, keyof BaseRecord>,
  actor: ActorContext
): Promise<Project> {
  const now = nowIso();
  const project: Project = {
    ...buildNewBaseRecord(actor.userId),
    ...input,
    _version: 1,
    _sync_status: 'pending',
  };

  const lots: TechnicalLot[] = DEFAULT_TECHNICAL_LOTS.map((lot, index) => ({
    ...buildNewBaseRecord(actor.userId),
    project_id: project.id,
    name: lot.name,
    code: lot.code,
    is_custom: false,
    order: index + 1,
    _version: 1,
    _sync_status: 'pending',
  }));

  const ops: SyncOperation[] = [
    {
      id: newId(),
      entity_type: 'projects',
      entity_id: project.id,
      action: 'create',
      payload: project as unknown as Record<string, unknown>,
      base_version: 0,
      status: 'pending',
      retry_count: 0,
      next_retry_at: null,
      last_error: null,
      created_at: now,
      updated_at: now,
    },
    ...lots.map(
      (lot): SyncOperation => ({
        id: newId(),
        entity_type: 'technical_lots',
        entity_id: lot.id,
        action: 'create',
        payload: lot as unknown as Record<string, unknown>,
        base_version: 0,
        status: 'pending',
        retry_count: 0,
        next_retry_at: null,
        last_error: null,
        created_at: now,
        updated_at: now,
      })
    ),
  ];

  const logEntry: ActivityLog = {
    id: newId(),
    project_id: project.id,
    entity_type: 'projects',
    entity_id: project.id,
    action: 'create',
    actor_id: actor.userId,
    actor_name: actor.userName,
    details: `Création du chantier "${project.name}" (${project.reference}) avec ${lots.length} lots techniques`,
    timestamp: now,
  };

  await db.transaction(
    'rw',
    [db.projects, db.technical_lots, db.sync_operations, db.activity_logs],
    async () => {
      await db.projects.put(project);
      await db.technical_lots.bulkPut(lots);
      await db.sync_operations.bulkAdd(ops);
      await db.activity_logs.add(logEntry);
    }
  );

  return project;
}

export async function saveLocalBlob(
  file: File,
  entityType: string,
  entityId: string
): Promise<LocalBlobRecord> {
  const key = `blob_${newId()}`;
  const record: LocalBlobRecord = {
    key,
    blob: file,
    mime_type: file.type || 'application/octet-stream',
    file_name: file.name,
    entity_type: entityType,
    entity_id: entityId,
    uploaded: false,
    storage_path: null,
    created_at: nowIso(),
  };
  await db.local_blobs.put(record);
  return record;
}

export async function createBuilding(
  projectId: string,
  name: string,
  code: string,
  actor: ActorContext
): Promise<Building> {
  const b: Building = {
    ...buildNewBaseRecord(actor.userId),
    project_id: projectId,
    name,
    code,
  };
  return saveEntityWithSync(
    db.buildings,
    'buildings',
    'create',
    b,
    actor,
    `Ajout du bâtiment "${name}"`,
    projectId
  );
}

export async function createFloor(
  projectId: string,
  buildingId: string,
  name: string,
  levelNumber: number,
  actor: ActorContext
): Promise<Floor> {
  const f: Floor = {
    ...buildNewBaseRecord(actor.userId),
    project_id: projectId,
    building_id: buildingId,
    name,
    level_number: levelNumber,
  };
  return saveEntityWithSync(
    db.floors,
    'floors',
    'create',
    f,
    actor,
    `Ajout du niveau "${name}"`,
    projectId
  );
}

export async function createZone(
  projectId: string,
  buildingId: string,
  floorId: string,
  name: string,
  code: string,
  zoneType: string,
  actor: ActorContext
): Promise<Zone> {
  const z: Zone = {
    ...buildNewBaseRecord(actor.userId),
    project_id: projectId,
    building_id: buildingId,
    floor_id: floorId,
    name,
    code,
    zone_type: zoneType,
  };
  return saveEntityWithSync(
    db.zones,
    'zones',
    'create',
    z,
    actor,
    `Ajout de la zone "${name}"`,
    projectId
  );
}

