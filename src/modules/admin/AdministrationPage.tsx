import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, RefreshCw, Shield, UserPlus, Users } from 'lucide-react';
import { db } from '@/db/database';
import { saveEntityWithSync } from '@/db/repositories';
import { ROLE_DEFINITIONS } from '@/config/rbac';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { ConflictResolutionModal } from './ConflictResolutionModal';
import type { RoleCode, UserProfile } from '@/types/domain';

export function AdministrationPage() {
  const { user, registerUser } = useAuth();
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const syncOps = useLiveQuery(
    () => db.sync_operations.orderBy('created_at').reverse().limit(25).toArray(),
    [],
    []
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const conflictsCount = useLiveQuery(
    () => db.sync_conflicts.filter((c) => !c.resolved).count(),
    [],
    0
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<RoleCode>('chef_chantier');
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await registerUser({
        email,
        password,
        full_name: fullName,
        role,
        assigned_project_ids: selectedProjects,
      });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setSelectedProjects([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    }
  }

  async function handleRoleChange(target: UserProfile, nextRole: RoleCode) {
    await saveEntityWithSync(
      db.users,
      'users',
      'update',
      { ...target, role: nextRole },
      actor,
      `Changement de rôle pour ${target.full_name} → ${ROLE_DEFINITIONS[nextRole].label}`
    );
  }

  async function handleToggleActive(target: UserProfile) {
    await saveEntityWithSync(
      db.users,
      'users',
      'update',
      { ...target, is_active: !target.is_active },
      actor,
      `${target.is_active ? 'Désactivation' : 'Activation'} du compte ${target.full_name}`
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Administration</h1>
          <p className="text-sm text-slate-500">
            Gestion des utilisateurs, rôles RBAC, accès chantiers et file de synchronisation
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConflictsOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Conflits ({conflictsCount})
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" /> Nouvel utilisateur
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <Users className="h-4 w-4 text-blue-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Comptes utilisateurs ({users.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Nom</th>
                <th className="px-4 py-3">E-mail</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      disabled={u.id === user?.id}
                      onChange={(e) => void handleRoleChange(u, e.target.value as RoleCode)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium"
                    >
                      {Object.values(ROLE_DEFINITIONS).map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      className={
                        u.is_active
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border-slate-200'
                      }
                    >
                      {u.is_active ? 'Actif' : 'Désactivé'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {u.id !== user?.id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(u)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        {u.is_active ? 'Désactiver' : 'Activer'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Roles Reference */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          <Shield className="h-4 w-4 text-blue-600" />
          Matrice des 7 rôles métier
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {Object.values(ROLE_DEFINITIONS).map((r) => (
            <div key={r.code} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-sm font-bold text-slate-900">{r.label}</p>
              <p className="mt-1 text-xs text-slate-600">{r.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Sync Operations Queue Inspector */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
          <RefreshCw className="h-4 w-4 text-blue-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Journal de synchronisation locale ({syncOps.length} dernières opérations)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Opération</th>
                <th className="px-4 py-2.5">Entité</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Statut</th>
                <th className="px-4 py-2.5">Horodatage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {syncOps.map((op) => (
                <tr key={op.id}>
                  <td className="px-4 py-2 font-mono text-[11px] text-slate-500">
                    {op.id.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-2 font-medium text-slate-800">{op.entity_type}</td>
                  <td className="px-4 py-2">{op.action}</td>
                  <td className="px-4 py-2">
                    <Badge
                      className={
                        op.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : op.status === 'failed' || op.status === 'conflict'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }
                    >
                      {op.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-2 text-slate-500">
                    {new Date(op.created_at).toLocaleString('fr-FR')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Créer un compte utilisateur"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nom complet</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mot de passe</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Rôle</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as RoleCode)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {Object.values(ROLE_DEFINITIONS).map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {projects.length > 0 && role !== 'administrateur' && role !== 'directeur' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chantiers autorisés
              </label>
              <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {projects.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={selectedProjects.includes(p.id)}
                      onChange={(e) =>
                        setSelectedProjects((prev) =>
                          e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                        )
                      }
                    />
                    <span>
                      {p.reference} — {p.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3">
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
              Créer
            </button>
          </div>
        </form>
      </Modal>

      <ConflictResolutionModal open={conflictsOpen} onClose={() => setConflictsOpen(false)} />
    </div>
  );
}

