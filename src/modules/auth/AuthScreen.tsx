import React, { useState } from 'react';
import { HardHat, Lock, Mail, ShieldCheck, User, Wifi, WifiOff } from 'lucide-react';
import { ROLE_DEFINITIONS } from '@/config/rbac';
import { useAuth } from '@/context/AuthContext';
import { useSync } from '@/context/SyncContext';
import type { RoleCode } from '@/types/domain';

export function AuthScreen() {
  const { isFirstRun, signIn, registerUser } = useAuth();
  const { isOnline } = useSync();

  const [mode, setMode] = useState<'login' | 'register'>(isFirstRun ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<RoleCode>('administrateur');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        if (password.length < 6) {
          throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
        }
        await registerUser({
          email,
          password,
          full_name: fullName,
          role: isFirstRun ? 'administrateur' : role,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur d’authentification.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-navy-900 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg">
            <HardHat className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">Chantier Manager</h1>
          <p className="mt-1 text-sm text-slate-400">
            Plateforme de gestion de chantiers — Offline-First
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-xs font-medium text-slate-300">
            {isOnline ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-400" /> Connexion disponible
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-amber-400" /> Mode hors ligne actif
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-white p-6 shadow-2xl sm:p-8">
          <h2 className="text-lg font-semibold text-slate-900">
            {isFirstRun
              ? 'Configuration initiale — Compte Administrateur'
              : mode === 'login'
                ? 'Connexion à votre espace'
                : 'Créer un compte utilisateur'}
          </h2>
          {isFirstRun && (
            <p className="mt-1 text-xs text-slate-500">
              Aucun utilisateur local enregistré. Créez le premier compte Administrateur pour démarrer.
            </p>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nom complet
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex: Karim Benali"
                    className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@entreprise.fr"
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {mode === 'register' && !isFirstRun && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Rôle métier
                </label>
                <div className="relative">
                  <ShieldCheck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as RoleCode)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {Object.values(ROLE_DEFINITIONS).map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting
                ? 'Traitement...'
                : mode === 'login'
                  ? 'Se connecter'
                  : isFirstRun
                    ? 'Créer le compte Administrateur'
                    : 'Créer le compte'}
            </button>
          </form>

          {!isFirstRun && (
            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode(mode === 'login' ? 'register' : 'login');
                }}
                className="text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                {mode === 'login'
                  ? 'Créer un nouveau compte utilisateur'
                  : 'Déjà un compte ? Se connecter'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

