import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarCheck, Phone, Plus, UserCheck, Users } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { Employee, EmployeeAttendance, Team } from '@/types/domain';

const AVAILABILITY_LABELS: Record<Employee['availability'], { label: string; color: string }> = {
  disponible: { label: 'Disponible', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  occupe: { label: 'En chantier', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  conge: { label: 'Congé', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  indisponible: { label: 'Indisponible', color: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export function TeamsPage() {
  const { user, can } = useAuth();
  const [tab, setTab] = useState<'employees' | 'teams' | 'attendance'>('employees');
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);

  const employees = useLiveQuery(() => db.employees.filter((e) => !e.deleted_at).toArray(), [], []);
  const teams = useLiveQuery(() => db.teams.filter((t) => !t.deleted_at).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const attendance = useLiveQuery(
    () => db.employee_attendance.filter((a) => !a.deleted_at).reverse().toArray(),
    [],
    []
  );

  // Employee form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [position, setPosition] = useState('Technicien SSI / Sprinkler');
  const [specialization, setSpecialization] = useState('Sprinkler & Désenfumage');
  const [availability, setAvailability] = useState<Employee['availability']>('disponible');
  const [teamId, setTeamId] = useState('');

  // Team form
  const [teamName, setTeamName] = useState('');
  const [teamProjectId, setTeamProjectId] = useState('');
  const [teamLeaderId, setTeamLeaderId] = useState('');

  // Attendance form
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attEmployeeId, setAttEmployeeId] = useState('');
  const [attProjectId, setAttProjectId] = useState('');
  const [attStatus, setAttStatus] = useState<EmployeeAttendance['status']>('present');

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    const emp: Employee = {
      ...buildNewBaseRecord(actor.userId),
      reference: `EMP-${String(employees.length + 1).padStart(3, '0')}`,
      full_name: fullName.trim(),
      phone: phone.trim(),
      position: position.trim(),
      specialization: specialization.trim(),
      availability,
      assigned_project_ids: [],
      team_id: teamId || null,
    };
    await saveEntityWithSync(
      db.employees,
      'employees',
      'create',
      emp,
      actor,
      `Ajout de l'employé "${emp.full_name}"`
    );
    setEmpModalOpen(false);
    setFullName('');
    setPhone('');
  }

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    const team: Team = {
      ...buildNewBaseRecord(actor.userId),
      name: teamName.trim(),
      project_id: teamProjectId || null,
      leader_employee_id: teamLeaderId || null,
    };
    await saveEntityWithSync(
      db.teams,
      'teams',
      'create',
      team,
      actor,
      `Création de l'équipe "${team.name}"`,
      team.project_id
    );
    setTeamModalOpen(false);
    setTeamName('');
  }

  async function handleAddAttendance(e: React.FormEvent) {
    e.preventDefault();
    const empId = attEmployeeId || employees[0]?.id;
    const projId = attProjectId || projects[0]?.id;
    if (!empId || !projId) return;

    const rec: EmployeeAttendance = {
      ...buildNewBaseRecord(actor.userId),
      employee_id: empId,
      project_id: projId,
      date: attDate,
      status: attStatus,
      notes: '',
    };
    await saveEntityWithSync(
      db.employee_attendance,
      'employee_attendance',
      'create',
      rec,
      actor,
      `Pointage enregistré (${attStatus})`,
      projId
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Équipes et employés</h1>
          <p className="text-sm text-slate-500">
            Profils techniques, constitution des équipes, affectations et pointage
          </p>
        </div>

        {can('teams', 'create') && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> Nouvelle équipe
            </button>
            <button
              type="button"
              onClick={() => setEmpModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-3.5 w-3.5" /> Nouvel employé
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {(
          [
            ['employees', `Employés (${employees.length})`],
            ['teams', `Équipes (${teams.length})`],
            ['attendance', `Pointage (${attendance.length})`],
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

      {tab === 'employees' &&
        (employees.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Aucun employé enregistré"
            description="Ajoutez vos techniciens, chefs d'équipe et opérateurs terrain."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {employees.map((emp) => {
              const av = AVAILABILITY_LABELS[emp.availability];
              const tm = teams.find((t) => t.id === emp.team_id);
              return (
                <div key={emp.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {emp.reference}
                    </span>
                    <Badge className={av.color}>{av.label}</Badge>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{emp.full_name}</h3>
                  <p className="text-xs font-medium text-blue-700">{emp.position}</p>
                  <p className="mt-1 text-xs text-slate-500">Spécialité : {emp.specialization}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                    <span className="flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5 text-slate-400" /> {emp.phone || '-'}
                    </span>
                    <span>{tm ? tm.name : 'Sans équipe'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}

      {tab === 'teams' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {teams.map((t) => {
            const proj = projects.find((p) => p.id === t.project_id);
            const leader = employees.find((e) => e.id === t.leader_employee_id);
            const members = employees.filter((e) => e.team_id === t.id);
            return (
              <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-bold text-slate-900">{t.name}</h3>
                <p className="text-xs text-slate-500">
                  Chantier : {proj ? `${proj.reference} — ${proj.name}` : 'Multi-chantiers'}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Chef d’équipe : {leader?.full_name ?? 'Non défini'}
                </p>
                <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <UserCheck className="h-3.5 w-3.5" /> {members.length} membre(s)
                </p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'attendance' && (
        <div className="space-y-4">
          {can('teams', 'update') && employees.length > 0 && projects.length > 0 && (
            <form
              onSubmit={handleAddAttendance}
              className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
            >
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={attEmployeeId || employees[0]?.id || ''}
                onChange={(e) => setAttEmployeeId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.full_name}
                  </option>
                ))}
              </select>
              <select
                value={attProjectId || projects[0]?.id || ''}
                onChange={(e) => setAttProjectId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference}
                  </option>
                ))}
              </select>
              <select
                value={attStatus}
                onChange={(e) => setAttStatus(e.target.value as EmployeeAttendance['status'])}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="present">Présent</option>
                <option value="retard">Retard</option>
                <option value="mission">En mission</option>
                <option value="absent">Absent</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <CalendarCheck className="h-3.5 w-3.5" /> Pointer
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Employé</th>
                  <th className="px-4 py-3">Chantier</th>
                  <th className="px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendance.map((a) => {
                  const emp = employees.find((e) => e.id === a.employee_id);
                  const proj = projects.find((p) => p.id === a.project_id);
                  return (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5">{a.date}</td>
                      <td className="px-4 py-2.5 font-medium">{emp?.full_name ?? '-'}</td>
                      <td className="px-4 py-2.5">{proj?.reference ?? '-'}</td>
                      <td className="px-4 py-2.5 font-semibold uppercase">{a.status}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Nouvel employé"
      >
        <form onSubmit={handleCreateEmployee} className="space-y-4">
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nom complet"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Téléphone"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            required
            value={position}
            onChange={(e) => setPosition(e.target.value)}
            placeholder="Poste"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            placeholder="Spécialisation technique"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value as Employee['availability'])}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="disponible">Disponible</option>
              <option value="occupe">En chantier</option>
              <option value="conge">Congé</option>
              <option value="indisponible">Indisponible</option>
            </select>
            <select
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Sans équipe</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEmpModalOpen(false)}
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

      {/* Team Modal */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title="Nouvelle équipe"
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <input
            required
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="Nom de l'équipe (ex: Équipe Sprinkler A)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={teamProjectId}
            onChange={(e) => setTeamProjectId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Multi-chantiers</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.reference} — {p.name}
              </option>
            ))}
          </select>
          <select
            value={teamLeaderId}
            onChange={(e) => setTeamLeaderId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Chef d’équipe (optionnel)</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(false)}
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
    </div>
  );
}

