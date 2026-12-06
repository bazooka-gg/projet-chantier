import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { HardHat, Mail, MapPin, Phone, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { Supplier } from '@/types/domain';

const supplierSchema = z.object({
  code: z.string().min(2, 'Code requis'),
  name: z.string().min(2, 'Raison sociale requise'),
  contact_name: z.string().min(2, 'Nom du contact requis'),
  phone: z.string().min(4, 'Téléphone requis'),
  email: z.string().email('E-mail invalide').or(z.literal('')),
  address: z.string().optional(),
  categories: z.string().optional(),
  notes: z.string().optional(),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

export function SuppliersPage() {
  const { user, can } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);

  const suppliers = useLiveQuery(
    () => db.suppliers.filter((s) => !s.deleted_at).toArray(),
    [],
    []
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
  });

  function openCreate() {
    reset({
      code: `FRN-${String(suppliers.length + 1).padStart(3, '0')}`,
      name: '',
      contact_name: '',
      phone: '',
      email: '',
      address: '',
      categories: '',
      notes: '',
    });
    setModalOpen(true);
  }

  async function onSubmit(values: SupplierFormValues) {
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
    const supplier: Supplier = {
      ...buildNewBaseRecord(actor.userId),
      code: values.code.toUpperCase(),
      name: values.name,
      contact_name: values.contact_name,
      phone: values.phone,
      email: values.email ?? '',
      address: values.address ?? '',
      categories: (values.categories ?? '')
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      notes: values.notes ?? '',
    };

    await saveEntityWithSync(
      db.suppliers,
      'suppliers',
      'create',
      supplier,
      actor,
      `Ajout du fournisseur "${supplier.name}"`
    );
    setModalOpen(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Fournisseurs</h1>
          <p className="text-sm text-slate-500">
            Répertoire des fournisseurs techniques pour les bons de livraison
          </p>
        </div>

        {can('suppliers', 'create') && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nouveau fournisseur
          </button>
        )}
      </div>

      {suppliers.length === 0 ? (
        <EmptyState
          icon={HardHat}
          title="Aucun fournisseur enregistré"
          description="Ajoutez vos fournisseurs de matériel technique (sprinklers, gaines, câbles, tuyauterie...)."
          action={
            can('suppliers', 'create') ? (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Ajouter un fournisseur
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {suppliers.map((s) => (
            <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {s.code}
              </span>
              <h3 className="mt-2.5 text-base font-bold text-slate-900">{s.name}</h3>
              <p className="text-xs text-slate-500">Contact : {s.contact_name}</p>
              <div className="mt-3 space-y-1 text-xs text-slate-600">
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-slate-400" /> {s.phone}
                </p>
                {s.email && (
                  <p className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {s.email}
                  </p>
                )}
                {s.address && (
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" /> {s.address}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Nouveau fournisseur">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Code</label>
              <input
                {...register('code')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Raison sociale
              </label>
              <input
                {...register('name')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact principal
              </label>
              <input
                {...register('contact_name')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Téléphone</label>
              <input
                {...register('phone')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">E-mail</label>
              <input
                type="email"
                {...register('email')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Catégories (séparées par virgules)
              </label>
              <input
                {...register('categories')}
                placeholder="Sprinklers, Tuyauterie"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Adresse</label>
            <input
              {...register('address')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

