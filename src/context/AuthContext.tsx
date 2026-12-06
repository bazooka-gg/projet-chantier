import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { canAccessProject, hasPermission } from '@/config/rbac';
import { firebaseAuth, isFirebaseConfigured } from '@/services/firebase';
import type { ModuleKey, PermissionAction, RoleCode, UserProfile } from '@/types/domain';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isFirstRun: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  registerUser: (data: {
    email: string;
    password: string;
    full_name: string;
    role: RoleCode;
    phone?: string;
    assigned_project_ids?: string[];
  }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  can: (module: ModuleKey, action: PermissionAction) => boolean;
  canViewProject: (projectId: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const SESSION_STORAGE_KEY = 'cm_active_user_id';

async function hashPasswordLocal(password: string): Promise<string> {
  const encoded = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFirstRun, setIsFirstRun] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const usersCount = await db.users.filter((u) => !u.deleted_at).count();
        if (!active) return;
        setIsFirstRun(usersCount === 0);

        const savedId = localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedId) {
          const found = await db.users.get(savedId);
          if (found && !found.deleted_at && found.is_active) {
            setUser(found);
          } else {
            localStorage.removeItem(SESSION_STORAGE_KEY);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadSession();

    let unsubFirebase: (() => void) | undefined;
    if (isFirebaseConfigured && firebaseAuth) {
      unsubFirebase = onAuthStateChanged(firebaseAuth, async (fbUser) => {
        if (!fbUser?.email) return;
        const localUser = await db.users
          .where('email')
          .equalsIgnoreCase(fbUser.email)
          .first();
        if (localUser && !localUser.deleted_at && localUser.is_active) {
          localStorage.setItem(SESSION_STORAGE_KEY, localUser.id);
          setUser(localUser);
        }
      });
    }

    return () => {
      active = false;
      unsubFirebase?.();
    };
  }, []);

  async function signIn(email: string, password: string): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();

    if (isFirebaseConfigured && firebaseAuth && navigator.onLine) {
      await signInWithEmailAndPassword(firebaseAuth, normalizedEmail, password);
    }

    const localUsers = await db.users.toArray();
    const matched = localUsers.find(
      (u) => !u.deleted_at && u.email.toLowerCase() === normalizedEmail
    );

    if (!matched) {
      throw new Error('Aucun compte trouvé avec cette adresse e-mail.');
    }
    if (!matched.is_active) {
      throw new Error('Ce compte utilisateur est désactivé.');
    }

    const credMeta = await db.sync_meta.get(`pwd_${matched.id}`);
    const incomingHash = await hashPasswordLocal(password);
    if (credMeta && credMeta.value !== incomingHash) {
      throw new Error('Mot de passe incorrect.');
    }

    localStorage.setItem(SESSION_STORAGE_KEY, matched.id);
    setUser(matched);
    setIsFirstRun(false);
  }

  async function registerUser(data: {
    email: string;
    password: string;
    full_name: string;
    role: RoleCode;
    phone?: string;
    assigned_project_ids?: string[];
  }): Promise<UserProfile> {
    const normalizedEmail = data.email.trim().toLowerCase();
    const existing = await db.users
      .filter((u) => !u.deleted_at && u.email.toLowerCase() === normalizedEmail)
      .first();

    if (existing) {
      throw new Error('Un utilisateur avec cette adresse e-mail existe déjà.');
    }

    if (isFirebaseConfigured && firebaseAuth && navigator.onLine) {
      await createUserWithEmailAndPassword(firebaseAuth, normalizedEmail, data.password);
    }

    const actorId = user?.id ?? 'system';
    const actorName = user?.full_name ?? data.full_name;
    const newProfile: UserProfile = {
      ...buildNewBaseRecord(actorId),
      email: normalizedEmail,
      full_name: data.full_name.trim(),
      role: data.role,
      phone: data.phone?.trim() || '',
      assigned_project_ids: data.assigned_project_ids ?? [],
      is_active: true,
    };

    const pwdHash = await hashPasswordLocal(data.password);
    await db.sync_meta.put({ key: `pwd_${newProfile.id}`, value: pwdHash });

    const saved = await saveEntityWithSync(
      db.users,
      'users',
      'create',
      newProfile,
      { userId: user?.id ?? newProfile.id, userName: actorName },
      `Création du compte utilisateur "${newProfile.full_name}" (${newProfile.role})`
    );

    if (!user) {
      localStorage.setItem(SESSION_STORAGE_KEY, saved.id);
      setUser(saved);
    }
    setIsFirstRun(false);
    return saved;
  }

  async function logout(): Promise<void> {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    if (isFirebaseConfigured && firebaseAuth) {
      await signOut(firebaseAuth).catch(() => undefined);
    }
    setUser(null);
  }

  function can(module: ModuleKey, action: PermissionAction): boolean {
    return hasPermission(user?.role, module, action);
  }

  function canViewProject(projectId: string): boolean {
    if (!user) return false;
    return canAccessProject(user.role, user.assigned_project_ids, projectId);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, isFirstRun, signIn, registerUser, logout, can, canViewProject }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

