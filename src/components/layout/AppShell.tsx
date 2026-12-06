import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  FileText,
  FolderOpen,
  HardHat,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  Settings,
  Truck,
  Users,
  Wifi,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { NAVIGATION_ITEMS } from '@/config/constants';
import { ROLE_DEFINITIONS } from '@/config/rbac';
import { useAuth } from '@/context/AuthContext';
import { useSync } from '@/context/SyncContext';
import type { ModuleKey } from '@/types/domain';

const MODULE_ICONS: Record<ModuleKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: Building2,
  tasks: CheckSquare,
  planning: CalendarDays,
  deliveries: Truck,
  inventory: Package,
  suppliers: HardHat,
  teams: Users,
  documents: FolderOpen,
  inspections: ClipboardCheck,
  reservations: AlertTriangle,
  reports: FileText,
  notifications: Bell,
  administration: Settings,
};

interface AppShellProps {
  activeModule: ModuleKey;
  onNavigate: (module: ModuleKey) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  unreadNotificationsCount: number;
  children: React.ReactNode;
}

export function AppShell({
  activeModule,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  unreadNotificationsCount,
  children,
}: AppShellProps) {
  const { user, can, logout } = useAuth();
  const {
    isOnline,
    isSyncing,
    pendingCount,
    failedCount,
    conflictCount,
    pendingUploadsCount,
    lastSyncAt,
    lastSyncMessage,
    firebaseReady,
    triggerSync,
  } = useSync();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false);

  const visibleNavItems = NAVIGATION_ITEMS.filter((item) => can(item.key, 'read'));
  const totalPending = pendingCount + pendingUploadsCount;

  const roleLabel = user ? ROLE_DEFINITIONS[user.role]?.label ?? user.role : '';

  const renderNavList = (onSelect?: () => void) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {visibleNavItems.map((item) => {
        const Icon = MODULE_ICONS[item.key];
        const isActive = activeModule === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              onNavigate(item.key);
              onSelect?.();
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${
              isActive
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.key === 'notifications' && unreadNotificationsCount > 0 && (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Navy Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:bg-navy-900 lg:text-slate-100">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow">
            <HardHat className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold tracking-wide text-white">CHANTIER MANAGER</p>
            <p className="truncate text-[11px] text-slate-400">Gestion Technique Terrain</p>
          </div>
        </div>

        {renderNavList()}

        <div className="border-t border-slate-800 p-4">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-800/70 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user?.full_name}</p>
              <p className="truncate text-[11px] text-slate-400">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Se déconnecter"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-700 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-navy-900 text-slate-100">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <HardHat className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-white">CHANTIER MANAGER</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(() => setMobileMenuOpen(false))}
            <div className="border-t border-slate-800 p-4">
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700"
              >
                <LogOut className="h-4 w-4" />
                Déconnexion ({user?.full_name})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 shadow-2xs sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Rechercher un chantier, une référence, une tâche..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Offline/Online & Sync Status Indicator */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSyncPopoverOpen((v) => !v)}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
                  !isOnline
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : conflictCount > 0 || failedCount > 0
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : totalPending > 0
                        ? 'border-blue-200 bg-blue-50 text-blue-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                {isOnline ? (
                  <Wifi className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {isOnline ? 'En ligne' : 'Hors ligne'}
                </span>
                {totalPending > 0 && (
                  <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[11px] font-bold">
                    {totalPending} en attente
                  </span>
                )}
              </button>

              {syncPopoverOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <span className="text-sm font-semibold text-slate-900">
                      État de synchronisation
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isOnline ? 'Connecté' : 'Hors ligne'}
                    </span>
                  </div>

                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Opérations en attente</dt>
                      <dd className="font-semibold text-slate-900">{pendingCount}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Fichiers à téléverser</dt>
                      <dd className="font-semibold text-slate-900">{pendingUploadsCount}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Échecs / Conflits</dt>
                      <dd className="font-semibold text-rose-600">
                        {failedCount} / {conflictCount}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Dernière synchronisation</dt>
                      <dd className="font-medium text-slate-700">
                        {lastSyncAt
                          ? new Date(lastSyncAt).toLocaleString('fr-FR')
                          : 'Jamais'}
                      </dd>
                    </div>
                  </dl>

                  {!firebaseReady && (
                    <p className="mt-3 rounded-lg bg-slate-100 p-2 text-[11px] text-slate-600">
                      Mode local IndexedDB actif. Configurez les variables Firebase dans{' '}
                      <code>.env</code> pour activer la synchronisation cloud.
                    </p>
                  )}

                  {lastSyncMessage && (
                    <p className="mt-2 rounded-lg bg-blue-50 p-2 text-[11px] text-blue-800">
                      {lastSyncMessage}
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={isSyncing || !isOnline}
                    onClick={() => void triggerSync()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    {isSyncing ? 'Synchronisation...' : 'Synchroniser maintenant'}
                  </button>
                </div>
              )}
            </div>

            {can('notifications', 'read') && (
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 pb-24 sm:p-6 lg:pb-8">{children}</main>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white py-2 lg:hidden">
          {(['dashboard', 'projects', 'tasks'] as ModuleKey[])
            .filter((k) => can(k, 'read'))
            .map((key) => {
              const Icon = MODULE_ICONS[key];
              const navItem = NAVIGATION_ITEMS.find((i) => i.key === key);
              const isActive = activeModule === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigate(key)}
                  className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
                    isActive ? 'text-blue-600' : 'text-slate-500'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span>{navItem?.label.split(' ')[0]}</span>
                </button>
              );
            })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium text-slate-500"
          >
            <Menu className="h-5 w-5" />
            <span>Plus</span>
          </button>
        </nav>
      </div>
    </div>
  );
}

