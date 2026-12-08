import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldAlert,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Users,
  Bike,
  UserCheck,
  MapPin,
  Zap,
  Wrench,
  Briefcase,
  Radar,
  Shield,
  Search,
  RotateCcw,
  PlusCircle,
  Unlock,
  History,
  CheckSquare,
  Square,
  ArrowRight,
  LogOut,
  Edit3,
  LayoutGrid,
  ShieldCheck,
  Ban,
} from 'lucide-react';
import type {
  BatterySwapStation,
  BusinessListing,
  PassengerProfile,
  ResetCategoryId,
  RiderProfile,
  SelectiveDeleteTarget,
  Stage,
  SystemResetOverviewItem,
  SystemResetOverviewPayload,
  SystemResetResult,
  UserRole,
} from '../../types';
import { storage } from '../../lib/storage';
import { usePaymentChannels, formatPaymentChannelsSummary } from '../../lib/usePaymentChannels';
import {
  clearSuperAdminSession,
  getSuperAdminAuthHeaders,
  getSuperAdminSessionInfo,
  getSuperAdminToken,
  subscribeSuperAdminSession,
} from '../../lib/superAdminSession';
import {
  MaintenanceCentreFormModal,
  PassengerFormModal,
  RiderFormModal,
  StageFormModal,
  StationFormModal,
} from './CentralAdminModals';

interface AdminControlCentreProps {
  currentRole?: UserRole;
  onRequestAdminLogin?: () => void;
  onDataChanged?: () => void;
  onOpenAdminPortal?: (section?: string) => void;
  onNavigateRegistryTab?: (
    registryTab: 'riders' | 'passengers' | 'stages' | 'stations' | 'centres' | 'jobs'
  ) => void;
}

const CATEGORY_META: Array<{
  id: ResetCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  coreMemberCategory: boolean;
}> = [
  {
    id: 'riders',
    label: 'Boda Riders',
    shortLabel: 'Riders',
    description: 'Registered boda riders, profiles & active USSD sessions',
    icon: Bike,
    coreMemberCategory: true,
  },
  {
    id: 'passengers',
    label: 'Passengers / Customers',
    shortLabel: 'Passengers',
    description: 'Registered passengers & assisted customer accounts',
    icon: UserCheck,
    coreMemberCategory: true,
  },
  {
    id: 'stages',
    label: 'Boda Stages',
    shortLabel: 'Stages',
    description: 'Registered stages & chairperson rosters',
    icon: MapPin,
    coreMemberCategory: true,
  },
  {
    id: 'swap_stations',
    label: 'Battery Swap Stations',
    shortLabel: 'Swap Stations',
    description: 'E-Boda swap hubs, battery stock & operator profiles',
    icon: Zap,
    coreMemberCategory: true,
  },
  {
    id: 'maintenance_centres',
    label: 'Maintenance Centres & Garages',
    shortLabel: 'Garages',
    description: 'Partner mechanics, garages & spare parts dealers',
    icon: Wrench,
    coreMemberCategory: true,
  },
  {
    id: 'jobs',
    label: 'Published Jobs & Employers',
    shortLabel: 'Jobs',
    description: 'Published job contracts & broadcast delivery logs',
    icon: Briefcase,
    coreMemberCategory: false,
  },
  {
    id: 'discovered_jobs',
    label: 'Discovered Job Adverts',
    shortLabel: 'Discovered',
    description: 'Daily automated discovered job candidate records',
    icon: Radar,
    coreMemberCategory: false,
  },
  {
    id: 'non_super_admins',
    label: 'Delegated Sub-Admins',
    shortLabel: 'Sub-Admins',
    description: 'Non-Super-Admin operator accounts (Brian Mukisa protected)',
    icon: Users,
    coreMemberCategory: true,
  },
];

const ALL_RESET_CATEGORY_IDS: ResetCategoryId[] = CATEGORY_META.map((c) => c.id);

export const AdminControlCentre: React.FC<AdminControlCentreProps> = ({
  currentRole = 'super_admin',
  onRequestAdminLogin,
  onDataChanged,
  onOpenAdminPortal,
  onNavigateRegistryTab,
}) => {
  const [sessionInfo, setSessionInfo] = useState(() => getSuperAdminSessionInfo());
  const activePaymentChannels = usePaymentChannels(true);
  const [subTab, setSubTab] = useState<'directory' | 'register' | 'reset' | 'audit'>('directory');
  const [overview, setOverview] = useState<SystemResetOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  // Directory Search, Filters & Multi-Select State
  const [categoryFilter, setCategoryFilter] = useState<'all' | ResetCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectiveDeleteTarget>>({});
  const [selectiveReason, setSelectiveReason] = useState('');
  const [showSelectiveModal, setShowSelectiveModal] = useState(false);
  const [selectiveBusy, setSelectiveBusy] = useState(false);
  const [quickStatusBusyId, setQuickStatusBusyId] = useState<string | null>(null);

  // Complete & Category Reset State
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [selectedResetCategories, setSelectedResetCategories] = useState<ResetCategoryId[]>(
    ALL_RESET_CATEGORY_IDS
  );
  const [resetReason, setResetReason] = useState('');
  const [resetDialogMode, setResetDialogMode] = useState<'complete' | 'category' | null>(null);
  const [resetDialogCategories, setResetDialogCategories] = useState<ResetCategoryId[]>([]);
  const [resetDialogStep, setResetDialogStep] = useState<1 | 2>(1);
  const [confirmationInput, setConfirmationInput] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [lastResetSummary, setLastResetSummary] = useState<string | null>(null);

  // Direct Manual Registration & Inline Edit Modals State
  const [stagesCache, setStagesCache] = useState<Stage[]>(() => storage.getStages());
  const [showRiderModal, setShowRiderModal] = useState(false);
  const [showPassengerModal, setShowPassengerModal] = useState(false);
  const [showStageModal, setShowStageModal] = useState(false);
  const [showStationModal, setShowStationModal] = useState(false);
  const [showCentreModal, setShowCentreModal] = useState(false);
  const [editingRider, setEditingRider] = useState<RiderProfile | null>(null);
  const [editingPassenger, setEditingPassenger] = useState<PassengerProfile | null>(null);
  const [editingStage, setEditingStage] = useState<Stage | null>(null);
  const [editingStation, setEditingStation] = useState<BatterySwapStation | null>(null);
  const [editingCentre, setEditingCentre] = useState<BusinessListing | null>(null);

  useEffect(() => {
    const unsub = subscribeSuperAdminSession(() => {
      setSessionInfo(getSuperAdminSessionInfo());
    });
    return unsub;
  }, []);

  useEffect(() => {
    const syncStages = () => setStagesCache(storage.getStages());
    window.addEventListener('bodacare:directory-updated', syncStages);
    return () => window.removeEventListener('bodacare:directory-updated', syncStages);
  }, []);

  const showNotice = useCallback((type: 'success' | 'warning' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 8000);
  }, []);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    return getSuperAdminAuthHeaders();
  }, []);

  const parseApiJson = useCallback(async <T,>(resp: Response, endpointLabel: string): Promise<T> => {
    const rawText = await resp.text();
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const trimmed = rawText.trim();
    const looksLikeHtml =
      contentType.includes('text/html') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<html');

    if (looksLikeHtml) {
      throw new Error(
        `API endpoint (${endpointLabel}) returned HTML instead of JSON (HTTP ${resp.status}). Verify Netlify Functions and /api/* redirect routing are active.`
      );
    }

    if (!trimmed) {
      if (!resp.ok) {
        throw new Error(`Request to ${endpointLabel} failed (HTTP ${resp.status}).`);
      }
      return {} as T;
    }

    try {
      return JSON.parse(rawText) as T;
    } catch {
      throw new Error(`Invalid JSON response from ${endpointLabel} (HTTP ${resp.status}).`);
    }
  }, []);

  const fetchOverview = useCallback(async () => {
    const token = getSuperAdminToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/control-centre/overview', {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });
      const data = await parseApiJson<SystemResetOverviewPayload & { error?: string }>(
        resp,
        '/api/admin/control-centre/overview'
      );
      if (resp.status === 401 || resp.status === 403) {
        clearSuperAdminSession();
        setError(data.error || 'Super Admin session expired. Please sign in again.');
        return;
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to load Admin Control Centre data.');
      }
      setOverview(data);
      void storage.syncDirectoryFromServer();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Admin Control Centre backend.');
    } finally {
      setLoading(false);
    }
  }, [parseApiJson]);

  useEffect(() => {
    if (currentRole === 'super_admin' && sessionInfo.unlocked) {
      fetchOverview();
    }
  }, [currentRole, sessionInfo.unlocked, fetchOverview]);

  // Filtered items for Directory & Actions
  const visibleItems: SystemResetOverviewItem[] = useMemo(() => {
    if (!overview) return [];
    const list: SystemResetOverviewItem[] = [];
    for (const meta of CATEGORY_META) {
      if (categoryFilter !== 'all' && categoryFilter !== meta.id) continue;
      const items = overview.itemsByCategory[meta.id] || [];
      list.push(...items);
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [overview, categoryFilter, searchQuery]);

  // Strict Super Admin RBAC Guard (Main verified session only; no second passcode)
  if (currentRole !== 'super_admin' || !sessionInfo.unlocked) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-white rounded-2xl border border-rose-300 p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#0B192C] text-amber-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Super Administrator Access Only
            </span>
            <h2 className="text-lg font-extrabold text-slate-900">
              Admin Control Centre
            </h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Administrative member management, system reset controls, and directory governance are restricted exclusively to Brian Mukisa’s verified Super Administrator session.
            </p>
          </div>
          {onRequestAdminLogin && (
            <button
              type="button"
              onClick={onRequestAdminLogin}
              className="px-5 py-2.5 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow cursor-pointer"
            >
              <Shield className="w-4 h-4 text-amber-400" />
              <span>Sign In as Super Admin (Brian Mukisa)</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleSignOutAdmin = async () => {
    const token = getSuperAdminToken();
    if (token) {
      await fetch('/api/auth/super-admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    clearSuperAdminSession();
    setOverview(null);
    showNotice('warning', 'Super Admin session signed out.');
  };

  const selectedTargets = Object.values(selectedMap);

  const toggleSelectItem = (item: SystemResetOverviewItem) => {
    const key = `${item.category}:${item.id}`;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[key]) delete next[key];
      else next[key] = { category: item.category, id: item.id };
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const allSelected =
      visibleItems.length > 0 && visibleItems.every((it) => Boolean(selectedMap[`${it.category}:${it.id}`]));
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (allSelected) {
        for (const it of visibleItems) delete next[`${it.category}:${it.id}`];
      } else {
        for (const it of visibleItems) next[`${it.category}:${it.id}`] = { category: it.category, id: it.id };
      }
      return next;
    });
  };

  const toggleResetCategory = (catId: ResetCategoryId) => {
    setSelectedResetCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  };

  const openResetModal = (mode: 'complete' | 'category', categories: ResetCategoryId[]) => {
    setResetDialogMode(mode);
    setResetDialogCategories(categories);
    setResetDialogStep(1);
    setConfirmationInput('');
  };

  const handleDownloadBackup = async () => {
    setBackupBusy(true);
    try {
      const resp = await fetch('/api/admin/control-centre/backup', {
        headers: getAuthHeaders(),
      });
      if (resp.status === 401 || resp.status === 403) {
        clearSuperAdminSession();
        throw new Error('Super Admin session expired. Sign in again to export.');
      }
      if (!resp.ok) {
        const errData = await parseApiJson<{ error?: string }>(resp, '/api/admin/control-centre/backup').catch(
          () => ({} as { error?: string })
        );
        throw new Error(errData.error || 'Backup export failed.');
      }
      const jsonText = await resp.text();
      if (jsonText.trim().startsWith('<')) {
        throw new Error('Backup endpoint returned HTML instead of JSON. Check Netlify /api/* routing.');
      }
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStr = new Date().toISOString().split('T')[0];
      link.setAttribute('href', url);
      link.setAttribute('download', `bodacare-uganda-backup-${dateStr}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupDownloaded(true);
      showNotice('success', 'Full JSON backup exported! You can safely store it before running any reset.');
      await fetchOverview();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to export backup.');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmSelectiveDelete = async () => {
    if (selectedTargets.length === 0) return;
    setSelectiveBusy(true);
    try {
      const resp = await fetch('/api/admin/control-centre/delete-records', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          items: selectedTargets,
          reason: selectiveReason.trim() || 'Selective Super Admin cleanup',
        }),
      });
      const data = await parseApiJson<SystemResetResult & { error?: string }>(
        resp,
        '/api/admin/control-centre/delete-records'
      );
      if (resp.status === 401 || resp.status === 403) {
        clearSuperAdminSession();
        throw new Error(data.error || 'Super Admin authorization required.');
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Selective deletion failed.');
      }
      setOverview(data.overview);
      setSelectedMap({});
      setSelectiveReason('');
      setShowSelectiveModal(false);
      await storage.syncDirectoryFromServer();
      onDataChanged?.();
      showNotice('success', data.details || `Removed ${data.deletedCount} selected record(s).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Selective removal failed.');
    } finally {
      setSelectiveBusy(false);
    }
  };

  const handleExecuteAuthorizedReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetDialogMode) return;
    if (confirmationInput.trim().toUpperCase() !== 'RESET') {
      showNotice('error', 'Type RESET exactly to authorize this reset.');
      return;
    }

    setResetBusy(true);
    try {
      const isComplete = resetDialogMode === 'complete';
      const includeJobs = resetDialogCategories.includes('jobs') || resetDialogCategories.includes('discovered_jobs');
      const endpoint = isComplete
        ? '/api/admin/control-centre/reset-all'
        : '/api/admin/control-centre/reset-categories';
      const payload = isComplete
        ? {
            confirmationText: confirmationInput.trim(),
            includeJobs,
            reason: resetReason.trim() || 'Complete membership reset by Super Admin Brian Mukisa',
          }
        : {
            categories: resetDialogCategories,
            confirmationText: confirmationInput.trim(),
            reason: resetReason.trim() || `Category reset (${resetDialogCategories.join(', ')}) by Super Admin`,
          };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await parseApiJson<SystemResetResult & { error?: string }>(resp, endpoint);
      if (resp.status === 401 || resp.status === 403) {
        clearSuperAdminSession();
        throw new Error(data.error || 'Super Admin authorization required.');
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Reset failed.');
      }

      if (isComplete) {
        storage.applyClientMembershipReset({ includeJobs });
      } else {
        storage.applyClientMembershipReset({ categories: resetDialogCategories });
      }
      await storage.syncDirectoryFromServer();
      setOverview(data.overview);
      setSelectedMap({});
      setConfirmationInput('');
      setResetReason('');
      setResetDialogMode(null);
      setLastResetSummary(data.details);
      onDataChanged?.();
      showNotice(
        'success',
        `Reset completed successfully (${data.deletedCount} record(s) removed, ${data.revokedCount} access credential(s) revoked). Protected accounts & financials preserved.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Reset operation failed.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleUnrevoke = async (idOrPhone: string) => {
    try {
      const resp = await fetch('/api/admin/control-centre/unrevoke', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ idOrPhone }),
      });
      const data = await parseApiJson<{ overview: SystemResetOverviewPayload; error?: string }>(
        resp,
        '/api/admin/control-centre/unrevoke'
      );
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to restore access.');
      }
      setOverview(data.overview);
      showNotice('success', `Access block removed for "${idOrPhone}". They can now be re-registered.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Could not unblock account.');
    }
  };

  // Quick Rider Status Toggle (Verify / Suspend) right from Admin Control Centre
  const handleQuickRiderStatusToggle = async (item: SystemResetOverviewItem) => {
    if (item.category !== 'riders') return;
    let rider = storage.getRiders().find((r) => r.id === item.id);
    if (!rider) {
      await storage.syncDirectoryFromServer();
      rider = storage.getRiders().find((r) => r.id === item.id);
    }
    if (!rider) {
      showNotice('error', `Could not locate rider "${item.title}" for status update.`);
      return;
    }
    const isCurrentlyActive = rider.verificationStatus === 'verified' && rider.accountStatus === 'active';
    const updated: RiderProfile = {
      ...rider,
      verificationStatus: isCurrentlyActive ? 'suspended' : 'verified',
      accountStatus: isCurrentlyActive ? 'suspended' : 'active',
    };
    setQuickStatusBusyId(item.id);
    try {
      const resp = await fetch(`/api/admin/riders/${encodeURIComponent(rider.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(updated),
      });
      const json = await parseApiJson<{ rider: RiderProfile; error?: string }>(
        resp,
        `/api/admin/riders/${encodeURIComponent(rider.id)}`
      );
      if (!resp.ok) {
        throw new Error(json.error || 'Unable to update rider status.');
      }
      await storage.syncDirectoryFromServer();
      await fetchOverview();
      onDataChanged?.();
      showNotice(
        'success',
        isCurrentlyActive
          ? `Rider "${json.rider.fullName}" suspended.`
          : `Rider "${json.rider.fullName}" verified & activated.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update rider status.');
    } finally {
      setQuickStatusBusyId(null);
    }
  };

  // Direct Manual Registration & Edit Handlers
  const handleManualRegisterRider = async (
    rider: RiderProfile,
    channels: Array<'in_app' | 'sms' | 'whatsapp'>
  ) => {
    const isEdit = Boolean(editingRider);
    const endpoint = isEdit ? `/api/admin/riders/${encodeURIComponent(rider.id)}` : '/api/admin/riders';
    const resp = await fetch(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(isEdit ? rider : { rider, confirmationChannels: channels }),
    });
    const json = await parseApiJson<{
      rider: RiderProfile;
      deliveries?: Array<{ status: string }>;
      error?: string;
    }>(resp, endpoint);
    if (!resp.ok) {
      throw new Error(json.error || `Failed to save rider (HTTP ${resp.status})`);
    }
    setEditingRider(null);
    await storage.syncDirectoryFromServer();
    await fetchOverview();
    onDataChanged?.();
    if (isEdit) {
      showNotice('success', `Rider "${json.rider.fullName}" updated successfully.`);
      return;
    }
    const blockedCount = Array.isArray(json.deliveries)
      ? json.deliveries.filter((d) => d.status === 'blocked_unconfigured').length
      : 0;
    showNotice(
      blockedCount > 0 ? 'warning' : 'success',
      blockedCount > 0
        ? `Rider "${json.rider.fullName}" (${json.rider.riderIdNumber}) registered. In-app confirmation active; SMS/WhatsApp awaiting provider credentials.`
        : `Rider "${json.rider.fullName}" (${json.rider.riderIdNumber}) registered and welcome confirmation dispatched.`
    );
  };

  const handleManualRegisterPassenger = async (
    passenger: PassengerProfile,
    channels: Array<'in_app' | 'sms' | 'whatsapp'>
  ) => {
    const isEdit = Boolean(editingPassenger);
    const endpoint = isEdit
      ? `/api/admin/passengers/${encodeURIComponent(passenger.id)}`
      : '/api/admin/passengers';
    const resp = await fetch(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(isEdit ? passenger : { passenger, confirmationChannels: channels }),
    });
    const json = await parseApiJson<{ passenger: PassengerProfile; error?: string }>(resp, endpoint);
    if (!resp.ok) {
      throw new Error(json.error || `Failed to save passenger (HTTP ${resp.status})`);
    }
    setEditingPassenger(null);
    await storage.syncDirectoryFromServer();
    await fetchOverview();
    onDataChanged?.();
    showNotice(
      'success',
      isEdit
        ? `Passenger "${json.passenger.fullName}" updated successfully.`
        : `Passenger "${json.passenger.fullName}" (${json.passenger.passengerIdNumber}) registered.`
    );
  };

  const handleManualRegisterStage = async (stage: Stage) => {
    const isEdit = Boolean(editingStage);
    const endpoint = isEdit ? `/api/admin/stages/${encodeURIComponent(stage.id)}` : '/api/admin/stages';
    const resp = await fetch(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(stage),
    });
    const json = await parseApiJson<{ stage: Stage; error?: string }>(resp, endpoint);
    if (!resp.ok) {
      throw new Error(json.error || `Failed to save boda stage (HTTP ${resp.status})`);
    }
    setEditingStage(null);
    await storage.syncDirectoryFromServer();
    await fetchOverview();
    onDataChanged?.();
    showNotice(
      'success',
      isEdit
        ? `Boda Stage "${json.stage.name}" updated.`
        : `Boda Stage "${json.stage.name}" (${json.stage.stageCode}) registered.`
    );
  };

  const handleManualRegisterStation = async (station: BatterySwapStation) => {
    const isEdit = Boolean(editingStation);
    const endpoint = isEdit
      ? `/api/admin/stations/${encodeURIComponent(station.id)}`
      : '/api/admin/stations';
    const resp = await fetch(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(station),
    });
    const json = await parseApiJson<{ station: BatterySwapStation; error?: string }>(resp, endpoint);
    if (!resp.ok) {
      throw new Error(json.error || `Failed to save swap station (HTTP ${resp.status})`);
    }
    setEditingStation(null);
    await storage.syncDirectoryFromServer();
    await fetchOverview();
    onDataChanged?.();
    showNotice(
      'success',
      isEdit
        ? `Battery Swap Station "${json.station.name}" updated.`
        : `Battery Swap Station "${json.station.name}" (${json.station.stationCode}) registered.`
    );
  };

  const handleManualRegisterCentre = async (centre: BusinessListing) => {
    const isEdit = Boolean(editingCentre);
    const endpoint = isEdit
      ? `/api/admin/centres/${encodeURIComponent(centre.id)}`
      : '/api/admin/centres';
    const resp = await fetch(endpoint, {
      method: isEdit ? 'PUT' : 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(centre),
    });
    const json = await parseApiJson<{ centre: BusinessListing; error?: string }>(resp, endpoint);
    if (!resp.ok) {
      throw new Error(json.error || `Failed to save maintenance centre (HTTP ${resp.status})`);
    }
    setEditingCentre(null);
    await storage.syncDirectoryFromServer();
    await fetchOverview();
    onDataChanged?.();
    showNotice(
      'success',
      isEdit
        ? `Maintenance Centre "${json.centre.name}" updated.`
        : `Maintenance Centre "${json.centre.name}" (${json.centre.centreCode || json.centre.id}) registered.`
    );
  };

  const canInlineEditCategory = (cat: ResetCategoryId) =>
    cat === 'riders' ||
    cat === 'passengers' ||
    cat === 'stages' ||
    cat === 'swap_stations' ||
    cat === 'maintenance_centres';

  const handleOpenEditItem = async (item: SystemResetOverviewItem) => {
    const findRecord = () => {
      if (item.category === 'riders') return storage.getRiders().find((r) => r.id === item.id);
      if (item.category === 'passengers') return storage.getPassengers().find((p) => p.id === item.id);
      if (item.category === 'stages') return storage.getStages().find((s) => s.id === item.id);
      if (item.category === 'swap_stations') return storage.getSwapStations().find((st) => st.id === item.id);
      if (item.category === 'maintenance_centres') return storage.getBusinesses().find((b) => b.id === item.id);
      return undefined;
    };

    let record = findRecord();
    if (!record) {
      await storage.syncDirectoryFromServer();
      record = findRecord();
    }
    if (!record) {
      showNotice('error', `Could not load full details for "${item.title}". Try refreshing.`);
      return;
    }

    if (item.category === 'riders') {
      setEditingRider(record as RiderProfile);
      setShowRiderModal(true);
    } else if (item.category === 'passengers') {
      setEditingPassenger(record as PassengerProfile);
      setShowPassengerModal(true);
    } else if (item.category === 'stages') {
      setEditingStage(record as Stage);
      setShowStageModal(true);
    } else if (item.category === 'swap_stations') {
      setEditingStation(record as BatterySwapStation);
      setShowStationModal(true);
    } else if (item.category === 'maintenance_centres') {
      setEditingCentre(record as BusinessListing);
      setShowCentreModal(true);
    }
  };

  const handleSingleDeleteItem = (item: SystemResetOverviewItem) => {
    const key = `${item.category}:${item.id}`;
    setSelectedMap({ [key]: { category: item.category, id: item.id } });
    setShowSelectiveModal(true);
  };

  const dialogScheduledCount = resetDialogCategories.reduce(
    (sum, cat) => sum + (overview?.counts[cat] ?? 0),
    0
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* 1. Admin Control Centre Command Header */}
      <div className="bg-[#0B192C] text-white rounded-2xl p-5 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-lg">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" />
              Super Admin Exclusive
            </span>
            <span className="text-xs text-emerald-400 font-semibold">
              Verified Session: {sessionInfo.admin?.fullName || 'Brian Mukisa'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Admin Control Centre
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Manage registered boda riders, passengers, stages, battery swap stations, and garages—or execute full and category-level database resets safely under your verified Super Admin session.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openResetModal('complete', selectedResetCategories)}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs flex items-center gap-1.5 shadow cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>RESET ALL MEMBER DATA</span>
          </button>

          <button
            type="button"
            disabled={backupBusy}
            onClick={handleDownloadBackup}
            className="px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{backupBusy ? 'Exporting...' : 'JSON Backup'}</span>
          </button>

          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {onOpenAdminPortal && (
            <button
              type="button"
              onClick={() => onOpenAdminPortal('overview')}
              className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Open Operations & Finance Admin Portal"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Admin Portal</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOutAdmin}
            className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title="Sign out Super Admin session"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : toast.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-xs underline cursor-pointer shrink-0">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs font-bold text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Protected Core Assets Banner */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5">
          <Shield className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-emerald-950">Protected Platform Data — Permanently Preserved</p>
            <p className="text-emerald-800 text-[11px] mt-0.5">
              Super Admin (<strong>{overview?.protectedRecords.superAdminEmail || 'bmukisa@bodawerk.co.ug'}</strong>), Official Payment Channels (<strong>{formatPaymentChannelsSummary(activePaymentChannels)}</strong>), Support (<strong>0764430057</strong>), Branding &amp; Logos, Financial History, App Settings, and Audit Logs ({overview?.protectedRecords.auditLogsCount ?? 0} entries) are never removed during resets.
            </p>
          </div>
        </div>
        {overview?.lastResetAt && (
          <div className="text-[11px] text-emerald-900 bg-white px-3 py-1.5 rounded-lg border border-emerald-200 shrink-0 font-mono">
            Last Reset: <strong>{new Date(overview.lastResetAt).toLocaleString()}</strong>
          </div>
        )}
      </div>

      {/* Category Overview Cards */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {CATEGORY_META.map((cat) => {
            const Icon = cat.icon;
            const count = overview.counts[cat.id] || 0;
            const isActiveFilter = subTab === 'directory' && categoryFilter === cat.id;
            return (
              <div
                key={cat.id}
                className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                  isActiveFilter
                    ? 'bg-[#0B192C] text-white border-amber-400 shadow-sm'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSubTab('directory');
                    setCategoryFilter(cat.id);
                  }}
                  className="text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-4 h-4 ${isActiveFilter ? 'text-amber-400' : 'text-slate-500'}`} />
                    <span className="text-lg font-black font-mono tabular-nums">{count}</span>
                  </div>
                  <p className="text-[11px] font-bold truncate">{cat.shortLabel}</p>
                </button>
                <button
                  type="button"
                  disabled={count === 0}
                  onClick={() => openResetModal('category', [cat.id])}
                  className={`w-full py-1 rounded-lg text-[10px] font-bold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    isActiveFilter
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                  }`}
                >
                  {count === 0 ? 'Empty' : 'Clear'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean Database Post-Reset Quick Start Panel */}
      {(lastResetSummary ||
        (overview &&
          overview.counts.riders === 0 &&
          overview.counts.passengers === 0 &&
          overview.counts.stages === 0 &&
          overview.counts.swap_stations === 0)) && (
        <div className="bg-slate-900 text-white rounded-2xl p-5 border border-amber-400/40 space-y-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Clean Database Active — Manual Admin Registration Ready
            </span>
            <h3 className="text-base font-extrabold mt-0.5">
              Start Adding Clean BodaCare Uganda Members &amp; Locations
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              {lastResetSummary ||
                'Your membership directory is clean. Manually register verified boda riders, passengers, stages, swap stations, and garages below.'}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setEditingStage(null);
                setShowStageModal(true);
              }}
              className="p-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Stage</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingRider(null);
                setShowRiderModal(true);
              }}
              className="p-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Rider</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPassenger(null);
                setShowPassengerModal(true);
              }}
              className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Passenger</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingStation(null);
                setShowStationModal(true);
              }}
              className="p-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Swap Station</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCentre(null);
                setShowCentreModal(true);
              }}
              className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Garage</span>
            </button>
            {onNavigateRegistryTab && (
              <button
                type="button"
                onClick={() => onNavigateRegistryTab('jobs')}
                className="p-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Add Job</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sub-Navigation Tabs inside Admin Control Centre */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab('directory')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'directory' ? 'bg-[#0B192C] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Member Directory &amp; Actions ({overview?.totalRemovable ?? 0})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('register')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'register' ? 'bg-emerald-600 text-white' : 'text-emerald-800 hover:bg-emerald-50'
          }`}
        >
          <PlusCircle className="w-4 h-4" />
          <span>Register Members</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('reset')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'reset' ? 'bg-rose-600 text-white' : 'text-rose-700 hover:bg-rose-50'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Application &amp; Category Reset</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'audit' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Revoked ({overview?.revokedAccounts.length ?? 0}) &amp; Audit Log</span>
        </button>
      </div>

      {/* TAB 1: MEMBER DIRECTORY & INLINE ACTIONS */}
      {subTab === 'directory' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Member Directory, Verification &amp; Record Control
              </h2>
              <p className="text-xs text-slate-500">
                Register, edit, verify/suspend riders, or permanently delete selected directory records and revoke access.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingRider(null);
                  setShowRiderModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Rider</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingPassenger(null);
                  setShowPassengerModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Passenger</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStage(null);
                  setShowStageModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Stage</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingStation(null);
                  setShowStationModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Station</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCentre(null);
                  setShowCentreModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+ Garage</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, phone, plate number, stage, garage, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | ResetCategoryId)}
              className="w-full sm:w-auto p-2 text-xs bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
            >
              <option value="all">All Categories ({overview?.totalRemovable ?? 0})</option>
              {CATEGORY_META.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label} ({overview?.counts[cat.id] ?? 0})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={toggleSelectAllVisible}
              disabled={visibleItems.length === 0}
              className="w-full sm:w-auto px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              <CheckSquare className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {visibleItems.length > 0 &&
                visibleItems.every((it) => Boolean(selectedMap[`${it.category}:${it.id}`]))
                  ? 'Deselect Visible'
                  : `Select All (${visibleItems.length})`}
              </span>
            </button>

            {selectedTargets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSelectiveModal(true)}
                className="w-full sm:w-auto px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Selected ({selectedTargets.length})</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading directory records...</div>
          ) : visibleItems.length === 0 ? (
            <div className="py-12 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
              <p className="text-sm font-bold text-slate-700">No records found in this view.</p>
              <p className="text-xs text-slate-500">
                {overview?.totalRemovable === 0
                  ? 'Your directory is clean! Use the registration buttons above to add verified members.'
                  : 'Try adjusting your category filter or search term.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Responsive Card List */}
              <div className="space-y-2.5 md:hidden">
                {visibleItems.map((item) => {
                  const key = `${item.category}:${item.id}`;
                  const checked = Boolean(selectedMap[key]);
                  const catLabel = CATEGORY_META.find((c) => c.id === item.category)?.shortLabel || item.category;
                  const isRiderVerified = item.status.toLowerCase().includes('verified');
                  return (
                    <div
                      key={key}
                      className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                        checked ? 'bg-rose-50/70 border-rose-300' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleSelectItem(item)}
                          className="flex items-start gap-2.5 text-left cursor-pointer min-w-0 flex-1"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px] uppercase">
                                {catLabel}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold text-[10px] uppercase">
                                {item.status}
                              </span>
                            </div>
                            <p className="font-bold text-slate-900 mt-1 truncate">{item.title}</p>
                            <p className="text-slate-600 text-[11px] truncate">{item.subtitle}</p>
                            <p className="text-slate-500 text-[11px]">{item.location}</p>
                          </div>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                        {item.category === 'riders' && (
                          <button
                            type="button"
                            disabled={quickStatusBusyId === item.id}
                            onClick={() => void handleQuickRiderStatusToggle(item)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-50 ${
                              isRiderVerified
                                ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {isRiderVerified ? <Ban className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                            <span>{isRiderVerified ? 'Suspend' : 'Verify'}</span>
                          </button>
                        )}
                        {canInlineEditCategory(item.category) && (
                          <button
                            type="button"
                            onClick={() => void handleOpenEditItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-800 font-bold text-[11px] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleSingleDeleteItem(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Data Table */}
              <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-10">Pick</th>
                      <th className="p-3">Category</th>
                      <th className="p-3">Name / Title</th>
                      <th className="p-3">Details &amp; Phone</th>
                      <th className="p-3">Location</th>
                      <th className="p-3">Status &amp; Date</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleItems.map((item) => {
                      const key = `${item.category}:${item.id}`;
                      const checked = Boolean(selectedMap[key]);
                      const catLabel = CATEGORY_META.find((c) => c.id === item.category)?.shortLabel || item.category;
                      const isRiderVerified = item.status.toLowerCase().includes('verified');
                      return (
                        <tr
                          key={key}
                          onClick={() => toggleSelectItem(item)}
                          className={`cursor-pointer transition-colors ${
                            checked ? 'bg-rose-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="p-3">
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-rose-600" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400" />
                            )}
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px] uppercase">
                              {catLabel}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-900">
                            <div className="flex items-center gap-2">
                              {item.avatarUrl && (
                                <img
                                  src={item.avatarUrl}
                                  alt={item.title}
                                  className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              )}
                              <span>{item.title}</span>
                            </div>
                          </td>
                          <td className="p-3 text-slate-600">{item.subtitle}</td>
                          <td className="p-3 text-slate-600">{item.location}</td>
                          <td className="p-3 space-y-0.5">
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold text-[10px] uppercase">
                              {item.status}
                            </span>
                            {item.createdAt && (
                              <span className="block font-mono text-[10px] text-slate-400">
                                {new Date(item.createdAt).toLocaleDateString()}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1" onClick={(e) => e.stopPropagation()}>
                            {item.category === 'riders' && (
                              <button
                                type="button"
                                disabled={quickStatusBusyId === item.id}
                                onClick={() => void handleQuickRiderStatusToggle(item)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer disabled:opacity-50 ${
                                  isRiderVerified
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                }`}
                                title={isRiderVerified ? 'Suspend rider' : 'Verify & activate rider'}
                              >
                                {isRiderVerified ? <Ban className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                                <span>{isRiderVerified ? 'Suspend' : 'Verify'}</span>
                              </button>
                            )}
                            {canInlineEditCategory(item.category) && (
                              <button
                                type="button"
                                onClick={() => void handleOpenEditItem(item)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-800 font-bold text-[11px] cursor-pointer"
                                title={`Edit ${item.title}`}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSingleDeleteItem(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer"
                              title={`Delete ${item.title}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: DIRECT MANUAL REGISTRATION */}
      {subTab === 'register' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Manual Registration — Build Clean Membership Directory
              </h2>
              <p className="text-xs text-slate-500">
                Directly register verified Riders, Passengers, Boda Stages, Battery Swap Stations, and Maintenance Centres/Garages into the live database.
              </p>
            </div>
            {onNavigateRegistryTab && (
              <button
                type="button"
                onClick={() => onNavigateRegistryTab('riders')}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>Open Full Central Registry</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                    <Bike className="w-5 h-5" />
                  </div>
                  <span className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                    {overview?.counts.riders ?? 0}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-3">Register Boda Rider</h3>
                <p className="text-slate-600 mt-1">
                  Full name, telephone, WhatsApp, location, motorcycle plate, stage assignment, photo &amp; welcome alert.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingRider(null);
                  setShowRiderModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register New Rider</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <span className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                    {overview?.counts.passengers ?? 0}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-3">Register Passenger</h3>
                <p className="text-slate-600 mt-1">
                  Full name, telephone, WhatsApp, residential area, device type &amp; assisted onboarding confirmation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingPassenger(null);
                  setShowPassengerModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register New Passenger</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <span className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                    {overview?.counts.stages ?? 0}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-3">Register Boda Stage</h3>
                <p className="text-slate-600 mt-1">
                  Stage name, sub-county/village location, stage chairperson name, phone, GPS &amp; member count.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingStage(null);
                  setShowStageModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register New Stage</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center">
                    <Zap className="w-5 h-5" />
                  </div>
                  <span className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                    {overview?.counts.swap_stations ?? 0}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-3">Register Swap Station</h3>
                <p className="text-slate-600 mt-1">
                  Station name, physical location, operator contact person &amp; phone, packs &amp; operational status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingStation(null);
                  setShowStationModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register Swap Station</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center">
                    <Wrench className="w-5 h-5" />
                  </div>
                  <span className="font-mono font-extrabold text-lg text-slate-900 tabular-nums">
                    {overview?.counts.maintenance_centres ?? 0}
                  </span>
                </div>
                <h3 className="font-bold text-sm text-slate-900 mt-3">Register Garage / Centre</h3>
                <p className="text-slate-600 mt-1">
                  Garage name, lead mechanic, phone, electric/petrol service capability, brands &amp; hours.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCentre(null);
                  setShowCentreModal(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Register Garage / Centre</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMPLETE & CATEGORY APPLICATION RESET */}
      {subTab === 'reset' && (
        <div className="bg-white rounded-2xl border border-rose-200 p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-slate-900">
                Complete Membership Reset or Individual Category Clearing
              </h2>
              <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                Clear all member categories at once or uncheck categories you want to retain. Every deletion runs atomically inside the database, revokes removed logins and USSD sessions, and leaves Super Admin credentials, Mobile Money numbers, transactions, settings, and audit logs untouched.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openResetModal('complete', ALL_RESET_CATEGORY_IDS)}
              className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow cursor-pointer shrink-0"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>RESET ALL MEMBER DATA</span>
            </button>
          </div>

          {overview?.dependentCounts && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-bold text-slate-800">Linked Operational Data Impact:</span>
              <span className="text-slate-600">
                Stage Links: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.assignedRiderStageLinks}</strong>
              </span>
              <span className="text-slate-600">
                USSD Sessions: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.ussdSessions}</strong>
              </span>
              <span className="text-slate-600">
                Welcome Logs: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.welcomeNotifications}</strong>
              </span>
              <span className="text-slate-600">
                Member Notifications: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.memberNotifications}</strong>
              </span>
              <span className="text-slate-600">
                Job Deliveries: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.jobDeliveries}</strong>
              </span>
              <span className="text-slate-600">
                Push Subscriptions: <strong className="font-mono tabular-nums text-slate-900">{overview.dependentCounts.pushSubscriptions}</strong>
              </span>
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900">
                Select Categories to Clear Together or Clear Individually:
              </p>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedResetCategories(ALL_RESET_CATEGORY_IDS)}
                  className="text-slate-700 hover:underline font-semibold cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedResetCategories(['riders', 'passengers', 'stages', 'swap_stations', 'maintenance_centres'])
                  }
                  className="text-slate-700 hover:underline font-semibold cursor-pointer"
                >
                  Core Members &amp; Locations Only
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedResetCategories([])}
                  className="text-slate-500 hover:underline font-semibold cursor-pointer"
                >
                  Clear Selection
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {CATEGORY_META.map((cat) => {
                const Icon = cat.icon;
                const count = overview?.counts[cat.id] ?? 0;
                const checked = selectedResetCategories.includes(cat.id);
                return (
                  <div
                    key={cat.id}
                    className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                      checked ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleResetCategory(cat.id)}
                        className="mt-0.5 w-4 h-4 accent-rose-600 cursor-pointer"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                            <span className="truncate">{cat.shortLabel}</span>
                          </span>
                          <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                            {count}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">{cat.description}</p>
                      </div>
                    </label>
                    <button
                      type="button"
                      disabled={count === 0}
                      onClick={() => openResetModal('category', [cat.id])}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-rose-700 font-bold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {count === 0 ? 'Already Empty (0)' : `Clear Only ${cat.shortLabel} (${count})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-slate-100 text-xs">
            <div className="md:col-span-8">
              <label className="block font-semibold text-slate-700 mb-1">
                Audit Reason / Administrative Note (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Clearing test directory before live Luweero onboarding"
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs"
              />
            </div>
            <div className="md:col-span-4 flex justify-end">
              <button
                type="button"
                disabled={selectedResetCategories.length === 0}
                onClick={() =>
                  openResetModal(
                    selectedResetCategories.length === ALL_RESET_CATEGORY_IDS.length ? 'complete' : 'category',
                    selectedResetCategories
                  )
                }
                className="w-full px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear Selected ({selectedResetCategories.length} Categories)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REVOKED ACCESS & DELETION AUDIT */}
      {subTab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Revoked Accounts &amp; Blocked Phones</h2>
                <p className="text-[11px] text-slate-500">
                  Removed accounts are automatically blocked from signing in or self-registering until unblocked or manually re-registered by Brian Mukisa.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 text-xs font-bold font-mono tabular-nums">
                {overview?.revokedAccounts.length ?? 0} Blocked
              </span>
            </div>

            {!overview || overview.revokedAccounts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                No revoked accounts currently listed.
              </div>
            ) : (
              <div className="space-y-2">
                {overview.revokedAccounts.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">{rev.fullName}</p>
                      <p className="text-[11px] text-slate-600 font-mono">
                        {rev.phone || rev.email || rev.recordId} • <span className="uppercase">{rev.category}</span>
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Revoked {new Date(rev.revokedAt).toLocaleString()} by {rev.revokedBy}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnrevoke(rev.phone || rev.email || rev.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-slate-300 hover:border-emerald-400 text-slate-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Unlock className="w-3 h-3 text-emerald-600" />
                      <span>Restore Access</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Preserved Reset &amp; Deletion Audit Trail</h2>
              <p className="text-[11px] text-slate-500">
                Immutable security log preserved permanently across all system resets.
              </p>
            </div>

            {!overview || overview.resetAuditLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                No reset or deletion audit events recorded yet.
              </div>
            ) : (
              <div className="space-y-2">
                {overview.resetAuditLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-rose-800">{log.action}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {new Date(log.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-900">
                      Actor: {log.actorName} • Target: {log.target}
                    </p>
                    <p className="text-[11px] text-slate-600">{log.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SELECTIVE DELETE CONFIRMATION MODAL */}
      {showSelectiveModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain flex flex-col p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-rose-200 space-y-4 my-auto mx-auto">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Confirm Selective Deletion ({selectedTargets.length} records)
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Selected riders, passengers, stages, stations, garages, jobs, or sub-admins will be permanently removed from the database and public directories, and their login/USSD access revoked.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason for Removal (Recorded in Audit Log)
              </label>
              <input
                type="text"
                placeholder="e.g. Removing obsolete sample data"
                value={selectiveReason}
                onChange={(e) => setSelectiveReason(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSelectiveModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectiveBusy}
                onClick={handleConfirmSelectiveDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {selectiveBusy ? 'Deleting...' : `Delete ${selectedTargets.length} Record(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-STEP COMPLETE / CATEGORY RESET AUTHORIZATION MODAL */}
      {resetDialogMode && (
        <div className="fixed inset-0 z-50 overflow-y-auto overscroll-contain flex flex-col p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border-2 border-rose-400 space-y-4 my-auto mx-auto">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                  Confirmation Step {resetDialogStep} of 2
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {resetDialogMode === 'complete'
                    ? 'Permanent Complete Membership Reset'
                    : `Clear Selected Category Data (${resetDialogCategories.length})`}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  This operation executes directly against the live database and cannot be undone once confirmed.
                </p>
              </div>
            </div>

            {resetDialogStep === 1 ? (
              <div className="space-y-4">
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2 text-xs">
                  <p className="font-bold text-rose-950">
                    Records to be Permanently Deleted ({dialogScheduledCount} primary record(s)):
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-rose-900">
                    {resetDialogCategories.map((catId) => {
                      const meta = CATEGORY_META.find((m) => m.id === catId);
                      const count = overview?.counts[catId] ?? 0;
                      return (
                        <div key={catId} className="flex justify-between bg-white px-2.5 py-1 rounded border border-rose-200">
                          <span>{meta?.shortLabel || catId}:</span>
                          <strong className="font-mono tabular-nums">{count}</strong>
                        </div>
                      );
                    })}
                  </div>
                  {overview?.dependentCounts && (
                    <p className="text-[11px] text-rose-800 pt-1">
                      Also clears linked stage links ({overview.dependentCounts.assignedRiderStageLinks}), active USSD sessions ({overview.dependentCounts.ussdSessions}), member notifications ({overview.dependentCounts.memberNotifications}), and welcome logs ({overview.dependentCounts.welcomeNotifications}) for cleared categories.
                    </p>
                  )}
                </div>

                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-950 space-y-1">
                  <p className="font-bold">Protected &amp; Preserved (Will NOT be touched):</p>
                  <p>
                    • Brian Mukisa Super Admin account &amp; credentials ({overview?.protectedRecords.superAdminEmail || 'bmukisa@bodawerk.co.ug'})<br />
                    • Official Payment Channels ({formatPaymentChannelsSummary(activePaymentChannels)}) &amp; Support (0764430057)<br />
                    • Payment submissions, financial transaction history, logos, settings &amp; security audit logs
                  </p>
                </div>

                {!backupDownloaded && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 flex items-center justify-between gap-2">
                    <span>Recommended: Export a JSON backup copy first.</span>
                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={handleDownloadBackup}
                      className="px-2.5 py-1 bg-amber-400 text-slate-950 rounded-lg font-bold cursor-pointer shrink-0"
                    >
                      {backupBusy ? 'Exporting...' : 'Download Backup'}
                    </button>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetDialogMode(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetDialogStep(2)}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Continue to Step 2 Authorization
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleExecuteAuthorizedReset} className="space-y-4">
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 font-semibold">
                  Final Irreversible Warning: You are about to clear {dialogScheduledCount} primary record(s) across {resetDialogCategories.length} category/categories from the BodaCare Uganda database.
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Type <span className="font-mono text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">RESET</span> to authorize
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="RESET"
                    value={confirmationInput}
                    onChange={(e) => setConfirmationInput(e.target.value)}
                    className="w-full p-2.5 border-2 border-slate-300 focus:border-rose-600 rounded-xl text-xs font-mono uppercase font-bold"
                  />
                </div>

                <div className="flex justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetDialogStep(1)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setResetDialogMode(null)}
                      className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={resetBusy || confirmationInput.trim().toUpperCase() !== 'RESET'}
                      className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                    >
                      {resetBusy ? 'Resetting Database...' : 'Authorize & Execute Reset'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Direct Manual Registration & Edit Modals */}
      {showRiderModal && (
        <RiderFormModal
          initial={editingRider}
          stages={stagesCache}
          onSave={handleManualRegisterRider}
          onClose={() => {
            setShowRiderModal(false);
            setEditingRider(null);
          }}
        />
      )}
      {showPassengerModal && (
        <PassengerFormModal
          initial={editingPassenger}
          onSave={handleManualRegisterPassenger}
          onClose={() => {
            setShowPassengerModal(false);
            setEditingPassenger(null);
          }}
        />
      )}
      {showStageModal && (
        <StageFormModal
          initial={editingStage}
          onSave={handleManualRegisterStage}
          onClose={() => {
            setShowStageModal(false);
            setEditingStage(null);
          }}
        />
      )}
      {showStationModal && (
        <StationFormModal
          initial={editingStation}
          onSave={handleManualRegisterStation}
          onClose={() => {
            setShowStationModal(false);
            setEditingStation(null);
          }}
        />
      )}
      {showCentreModal && (
        <MaintenanceCentreFormModal
          initial={editingCentre}
          onSave={handleManualRegisterCentre}
          onClose={() => {
            setShowCentreModal(false);
            setEditingCentre(null);
          }}
        />
      )}
    </div>
  );
};
