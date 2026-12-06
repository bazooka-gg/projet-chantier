import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  CheckCircle2,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, nowIso, saveEntityWithSync, saveLocalBlob } from '@/db/repositories';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/config/constants';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import type { Subtask, Task, TaskAttachment, TaskComment, TaskStatus } from '@/types/domain';

export function TaskDetailModal({
  task,
  onClose,
}: {
  task: Task | null;
  onClose: () => void;
}) {
  const { user, can } = useAuth();
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [commentText, setCommentText] = useState('');
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  const subtasks = useLiveQuery(
    () =>
      task
        ? db.subtasks
            .where('task_id')
            .equals(task.id)
            .filter((s) => !s.deleted_at)
            .sortBy('order')
        : [],
    [task?.id],
    []
  );

  const comments = useLiveQuery(
    () =>
      task
        ? db.task_comments
            .where('task_id')
            .equals(task.id)
            .filter((c) => !c.deleted_at)
            .sortBy('created_at')
        : [],
    [task?.id],
    []
  );

  const attachments = useLiveQuery(
    () =>
      task
        ? db.task_attachments
            .where('task_id')
            .equals(task.id)
            .filter((a) => !a.deleted_at)
            .toArray()
        : [],
    [task?.id],
    []
  );

  const logs = useLiveQuery(
    () =>
      task
        ? db.activity_logs
            .where('entity_id')
            .equals(task.id)
            .reverse()
            .toArray()
        : [],
    [task?.id],
    []
  );

  useEffect(() => {
    let active = true;
    const created: string[] = [];

    async function loadPreviews() {
      const nextMap: Record<string, string> = {};
      for (const att of attachments) {
        if (att.is_photo && att.local_blob_key) {
          const rec = await db.local_blobs.get(att.local_blob_key);
          if (rec) {
            const url = URL.createObjectURL(rec.blob);
            created.push(url);
            nextMap[att.id] = url;
          }
        }
      }
      if (active) setBlobUrls(nextMap);
    }

    void loadPreviews();

    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachments]);

  if (!task) return null;

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
  const canUpdate = can('tasks', 'update');
  const canValidate = can('tasks', 'validate');

  async function handleStatusChange(nextStatus: TaskStatus) {
    if (!task) return;
    const updated: Task = {
      ...task,
      status: nextStatus,
      progress: nextStatus === 'termine' ? 100 : task.progress,
      completion_date: nextStatus === 'termine' ? nowIso().slice(0, 10) : task.completion_date,
    };
    await saveEntityWithSync(
      db.tasks,
      'tasks',
      'update',
      updated,
      actor,
      `Statut de "${task.title}" passé à ${TASK_STATUS_LABELS[nextStatus].label}`,
      task.project_id
    );
  }

  async function handleProgressChange(nextProgress: number) {
    if (!task) return;
    const updated: Task = {
      ...task,
      progress: nextProgress,
      status: nextProgress === 100 ? 'termine' : task.status === 'a_faire' && nextProgress > 0 ? 'en_cours' : task.status,
      completion_date: nextProgress === 100 ? nowIso().slice(0, 10) : task.completion_date,
    };
    await saveEntityWithSync(
      db.tasks,
      'tasks',
      'update',
      updated,
      actor,
      `Avancement de "${task.title}" mis à ${nextProgress}%`,
      task.project_id
    );
  }

  async function handleValidateTask() {
    if (!task) return;
    const updated: Task = {
      ...task,
      status: 'termine',
      progress: 100,
      validated_at: nowIso(),
      validated_by: actor.userId,
      completion_date: task.completion_date ?? nowIso().slice(0, 10),
    };
    await saveEntityWithSync(
      db.tasks,
      'tasks',
      'update',
      updated,
      actor,
      `Validation des travaux pour "${task.title}"`,
      task.project_id
    );
  }

  async function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !subtaskTitle.trim()) return;
    const st: Subtask = {
      ...buildNewBaseRecord(actor.userId),
      task_id: task.id,
      title: subtaskTitle.trim(),
      is_completed: false,
      completed_at: null,
      order: subtasks.length + 1,
    };
    await saveEntityWithSync(
      db.subtasks,
      'subtasks',
      'create',
      st,
      actor,
      `Sous-tâche ajoutée : "${st.title}"`,
      task.project_id
    );
    setSubtaskTitle('');
  }

  async function handleToggleSubtask(st: Subtask) {
    if (!task) return;
    const updated: Subtask = {
      ...st,
      is_completed: !st.is_completed,
      completed_at: !st.is_completed ? nowIso() : null,
    };
    await saveEntityWithSync(
      db.subtasks,
      'subtasks',
      'update',
      updated,
      actor,
      `Sous-tâche "${st.title}" ${updated.is_completed ? 'terminée' : 'réouverte'}`,
      task.project_id
    );
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!task || !commentText.trim()) return;
    const comment: TaskComment = {
      ...buildNewBaseRecord(actor.userId),
      task_id: task.id,
      author_id: actor.userId,
      author_name: actor.userName,
      content: commentText.trim(),
    };
    await saveEntityWithSync(
      db.task_comments,
      'task_comments',
      'create',
      comment,
      actor,
      `Commentaire ajouté sur "${task.title}"`,
      task.project_id
    );
    setCommentText('');
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>, isPhoto: boolean) {
    if (!task || !e.target.files?.length) return;
    const file = e.target.files[0];
    const blobRec = await saveLocalBlob(file, 'task_attachments', task.id);
    const att: TaskAttachment = {
      ...buildNewBaseRecord(actor.userId),
      task_id: task.id,
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      size: file.size,
      local_blob_key: blobRec.key,
      storage_path: null,
      download_url: null,
      is_cached_locally: true,
      is_photo: isPhoto || file.type.startsWith('image/'),
    };
    await saveEntityWithSync(
      db.task_attachments,
      'task_attachments',
      'create',
      att,
      actor,
      `Pièce jointe ajoutée (${file.name}) sur "${task.title}"`,
      task.project_id
    );
    e.target.value = '';
  }

  const stMeta = TASK_STATUS_LABELS[task.status];
  const prMeta = TASK_PRIORITY_LABELS[task.priority];

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title={task.title}
      subtitle={`Échéance : ${task.deadline} • Début : ${task.start_date}`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Status, Priority & Validation */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={stMeta.color}>{stMeta.label}</Badge>
            <Badge className={prMeta.color}>Priorité : {prMeta.label}</Badge>
            {task.validated_at && (
              <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" /> Travaux validés
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canUpdate && (
              <select
                value={task.status}
                onChange={(e) => void handleStatusChange(e.target.value as TaskStatus)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {TASK_STATUS_LABELS[s].label}
                  </option>
                ))}
              </select>
            )}
            {canValidate && !task.validated_at && (
              <button
                type="button"
                onClick={() => void handleValidateTask()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Valider les travaux
              </button>
            )}
          </div>
        </div>

        {/* Description & Progress */}
        <div className="space-y-3">
          {task.description && (
            <p className="text-sm text-slate-700 whitespace-pre-line">{task.description}</p>
          )}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Avancement</span>
              <span>{task.progress}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={!canUpdate}
              value={task.progress}
              onChange={(e) => void handleProgressChange(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        {/* Subtasks */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="mb-2.5 text-sm font-semibold text-slate-900">
            Sous-tâches ({subtasks.filter((s) => s.is_completed).length}/{subtasks.length})
          </h3>
          <div className="space-y-1.5">
            {subtasks.map((st) => (
              <label
                key={st.id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={st.is_completed}
                  disabled={!canUpdate}
                  onChange={() => void handleToggleSubtask(st)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span className={st.is_completed ? 'line-through text-slate-400' : 'text-slate-800'}>
                  {st.title}
                </span>
              </label>
            ))}
          </div>
          {canUpdate && (
            <form onSubmit={handleAddSubtask} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={subtaskTitle}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                placeholder="Ajouter une sous-tâche..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
              >
                <Plus className="h-3.5 w-3.5" /> Ajouter
              </button>
            </form>
          )}
        </div>

        {/* Photos & Attachments (Offline-first local blob queue) */}
        <div className="border-t border-slate-100 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Paperclip className="h-4 w-4 text-slate-500" />
              Photos et pièces jointes ({attachments.length})
            </h3>
            {canUpdate && (
              <div className="flex gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Camera className="h-3.5 w-3.5" /> Photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, true)}
                  />
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Paperclip className="h-3.5 w-3.5" /> Fichier
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e, false)}
                  />
                </label>
              </div>
            )}
          </div>

          {attachments.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs"
                >
                  {att.is_photo && blobUrls[att.id] ? (
                    <img
                      src={blobUrls[att.id]}
                      alt={att.file_name}
                      className="mb-1.5 h-24 w-full rounded object-cover"
                    />
                  ) : null}
                  <p className="truncate font-medium text-slate-800">{att.file_name}</p>
                  <p className="text-[11px] text-slate-400">
                    {att.is_cached_locally ? 'Stocké localement' : 'Cloud'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Comments */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <MessageSquare className="h-4 w-4 text-slate-500" />
            Commentaires ({comments.length})
          </h3>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                <div className="flex justify-between font-semibold text-slate-700">
                  <span>{c.author_name}</span>
                  <span className="font-normal text-slate-400">
                    {new Date(c.created_at).toLocaleString('fr-FR')}
                  </span>
                </div>
                <p className="mt-1 text-slate-800">{c.content}</p>
              </div>
            ))}
          </div>
          {canUpdate && (
            <form onSubmit={handleAddComment} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Écrire un commentaire..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Envoyer
              </button>
            </form>
          )}
        </div>

        {/* Activity History */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <History className="h-4 w-4 text-slate-500" />
            Historique d’activité
          </h3>
          <ul className="space-y-1.5 max-h-32 overflow-y-auto text-xs text-slate-600">
            {logs.map((l) => (
              <li key={l.id}>
                <span className="font-medium text-slate-800">{l.actor_name}</span> — {l.details}{' '}
                <span className="text-slate-400">
                  ({new Date(l.timestamp).toLocaleString('fr-FR')})
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Modal>
  );
}

