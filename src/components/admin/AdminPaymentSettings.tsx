import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  PlusCircle,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Building2,
  Smartphone,
  Wallet,
  Save,
  RefreshCw,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import { PaymentChannel, PaymentChannelType } from '../../types';
import { storage, safeCopyToClipboard } from '../../lib/storage';
import { getSuperAdminAuthHeaders } from '../../lib/superAdminSession';

interface ChannelFormState {
  providerName: string;
  paymentType: PaymentChannelType;
  accountName: string;
  accountNumber: string;
  bankName: string;
  dialCode: string;
  instructions: string;
  isActive: boolean;
}

const EMPTY_FORM: ChannelFormState = {
  providerName: '',
  paymentType: 'mobile_money',
  accountName: 'Mukisa Brian',
  accountNumber: '',
  bankName: '',
  dialCode: '',
  instructions: '',
  isActive: true,
};

const PAYMENT_TYPE_LABELS: Record<PaymentChannelType, string> = {
  mobile_money: 'Mobile Money',
  bank_account: 'Bank Account',
  other: 'Other',
};

export const AdminPaymentSettings: React.FC = () => {
  const [channels, setChannels] = useState<PaymentChannel[]>(() => storage.getPaymentChannels(false));
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [addForm, setAddForm] = useState<ChannelFormState>(EMPTY_FORM);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<ChannelFormState>(EMPTY_FORM);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setSuccessMsg(msg);
  };

  const showError = (msg: string) => {
    setSuccessMsg(null);
    setErrorMsg(msg);
  };

  const fetchAdminChannels = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/admin/payment-channels', {
        headers: getSuperAdminAuthHeaders(),
        cache: 'no-store',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        paymentChannels?: PaymentChannel[];
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || `Failed to load payment channels (HTTP ${resp.status}).`);
      }
      const list = Array.isArray(data.paymentChannels) ? data.paymentChannels : [];
      setChannels(list);
      storage.setPaymentChannelsCache(list.filter((c) => c.isActive !== false), true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Could not fetch payment channels.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdminChannels();
  }, [fetchAdminChannels]);

  const applyServerUpdate = (
    allChannels: PaymentChannel[] | undefined,
    activeChannels: PaymentChannel[] | undefined
  ) => {
    const nextAll = Array.isArray(allChannels) ? allChannels : [];
    const nextActive = Array.isArray(activeChannels)
      ? activeChannels
      : nextAll.filter((c) => c.isActive !== false);
    setChannels(nextAll);
    storage.setPaymentChannelsCache(nextActive, true);
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!addForm.providerName.trim()) {
      showError('Please enter a payment provider name.');
      return;
    }
    if (!addForm.accountName.trim()) {
      showError('Please enter the account holder name.');
      return;
    }
    if (!addForm.accountNumber.trim()) {
      showError('Please enter the phone number or bank account number.');
      return;
    }
    if (addForm.paymentType === 'bank_account' && !addForm.bankName.trim()) {
      showError('Please enter the bank name for Bank Account channels.');
      return;
    }

    setSaving(true);
    try {
      const resp = await fetch('/api/admin/payment-channels', {
        method: 'POST',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify(addForm),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        channel?: PaymentChannel;
        paymentChannels?: PaymentChannel[];
        activePaymentChannels?: PaymentChannel[];
        error?: string;
      };
      if (!resp.ok || !data.success) {
        throw new Error(data.error || `Could not save payment channel (HTTP ${resp.status}).`);
      }
      applyServerUpdate(data.paymentChannels, data.activePaymentChannels);
      setAddForm(EMPTY_FORM);
      setShowAddForm(false);
      showSuccess(
        `Added "${data.channel?.providerName}" (${data.channel?.accountNumber}) and synced across the application.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add payment channel.');
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (ch: PaymentChannel) => {
    setConfirmDeleteId(null);
    setEditingId(ch.id);
    setEditForm({
      providerName: ch.providerName || '',
      paymentType: ch.paymentType || 'mobile_money',
      accountName: ch.accountName || '',
      accountNumber: ch.accountNumber || '',
      bankName: ch.bankName || '',
      dialCode: ch.dialCode || '',
      instructions: ch.instructions || '',
      isActive: ch.isActive !== false,
    });
    setErrorMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!editForm.providerName.trim() || !editForm.accountName.trim() || !editForm.accountNumber.trim()) {
      showError('Provider name, account holder name, and number are required.');
      return;
    }
    if (editForm.paymentType === 'bank_account' && !editForm.bankName.trim()) {
      showError('Bank name is required for Bank Account channels.');
      return;
    }

    setBusyId(id);
    try {
      const resp = await fetch(`/api/admin/payment-channels/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify(editForm),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        channel?: PaymentChannel;
        paymentChannels?: PaymentChannel[];
        activePaymentChannels?: PaymentChannel[];
        error?: string;
      };
      if (!resp.ok || !data.success) {
        throw new Error(data.error || `Failed to update payment channel (HTTP ${resp.status}).`);
      }
      applyServerUpdate(data.paymentChannels, data.activePaymentChannels);
      setEditingId(null);
      showSuccess(
        `Saved changes for "${data.channel?.providerName}" (${data.channel?.accountNumber}). All payment pages updated automatically.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (ch: PaymentChannel) => {
    const nextActive = !(ch.isActive !== false);
    setBusyId(ch.id);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/admin/payment-channels/${encodeURIComponent(ch.id)}/status`, {
        method: 'PATCH',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        paymentChannels?: PaymentChannel[];
        activePaymentChannels?: PaymentChannel[];
        error?: string;
      };
      if (!resp.ok || !data.success) {
        throw new Error(data.error || `Failed to update status (HTTP ${resp.status}).`);
      }
      applyServerUpdate(data.paymentChannels, data.activePaymentChannels);
      showSuccess(
        `${ch.providerName} is now ${nextActive ? 'Active (visible to users)' : 'Inactive (hidden from payment forms)'}.`
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update channel status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteChannel = async (ch: PaymentChannel) => {
    setBusyId(ch.id);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/admin/payment-channels/${encodeURIComponent(ch.id)}`, {
        method: 'DELETE',
        headers: getSuperAdminAuthHeaders(),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        paymentChannels?: PaymentChannel[];
        activePaymentChannels?: PaymentChannel[];
        error?: string;
      };
      if (!resp.ok || !data.success) {
        throw new Error(data.error || `Failed to delete channel (HTTP ${resp.status}).`);
      }
      applyServerUpdate(data.paymentChannels, data.activePaymentChannels);
      setConfirmDeleteId(null);
      if (editingId === ch.id) setEditingId(null);
      showSuccess(`Deleted "${ch.providerName}" (${ch.accountNumber}).`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete payment channel.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = (id: string, value: string) => {
    safeCopyToClipboard(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const activeCount = channels.filter((c) => c.isActive !== false).length;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Super Admin Exclusive · Auto-Synced Across App
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-amber-500" />
            <span>Payment Settings</span>
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Manage MTN Mobile Money, Airtel Money, Bank Accounts, and any custom payment channels. Any edits automatically update registration, subscription, wallet, and landing payment screens.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchAdminChannels}
            disabled={loading}
            className="px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setErrorMsg(null);
            }}
            className="px-4 py-2.5 rounded-xl bg-[#0B192C] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center gap-2 shadow cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-amber-400" />
            <span>{showAddForm ? 'Close Form' : 'Add Payment Channel'}</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-700 hover:text-rose-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add Payment Channel Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateChannel}
          className="bg-amber-50/50 rounded-2xl border-2 border-amber-300 p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-amber-200 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Add New Payment Channel</h3>
              <p className="text-[11px] text-slate-600">
                Enter any Mobile Money provider, Bank Account, or custom payment method.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Payment Provider Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={addForm.providerName}
                onChange={(e) => setAddForm({ ...addForm, providerName: e.target.value })}
                placeholder="e.g. MTN Mobile Money, Airtel Money, Stanbic Bank, FlexiPay"
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Payment Type <span className="text-rose-600">*</span>
              </label>
              <select
                value={addForm.paymentType}
                onChange={(e) =>
                  setAddForm({ ...addForm, paymentType: e.target.value as PaymentChannelType })
                }
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              >
                <option value="mobile_money">Mobile Money</option>
                <option value="bank_account">Bank Account</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Account Holder Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={addForm.accountName}
                onChange={(e) => setAddForm({ ...addForm, accountName: e.target.value })}
                placeholder="e.g. Mukisa Brian or BodaCare Uganda Ltd"
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Phone Number or Bank Account Number <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={addForm.accountNumber}
                onChange={(e) => setAddForm({ ...addForm, accountNumber: e.target.value })}
                placeholder={
                  addForm.paymentType === 'bank_account' ? 'e.g. 9030012345678' : 'e.g. 0766848865'
                }
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Bank Name {addForm.paymentType === 'bank_account' ? <span className="text-rose-600">*</span> : '(if applicable)'}
              </label>
              <input
                type="text"
                required={addForm.paymentType === 'bank_account'}
                value={addForm.bankName}
                onChange={(e) => setAddForm({ ...addForm, bankName: e.target.value })}
                placeholder="e.g. Stanbic Bank Uganda, Centenary Bank"
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                USSD / Short Code (optional)
              </label>
              <input
                type="text"
                value={addForm.dialCode}
                onChange={(e) => setAddForm({ ...addForm, dialCode: e.target.value })}
                placeholder="e.g. *165#, *185#, *290#"
                className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-800 mb-1">
                Additional Payment Instructions
              </label>
              <textarea
                rows={2}
                value={addForm.instructions}
                onChange={(e) => setAddForm({ ...addForm, instructions: e.target.value })}
                placeholder="e.g. Dial *165#, choose Send Money, use your phone number as reference, and submit the SMS Transaction ID."
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-amber-200">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={addForm.isActive}
                onChange={(e) => setAddForm({ ...addForm, isActive: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Activate immediately for users</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Existing Payment Accounts List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Configured Payment Channels ({channels.length})
            </h3>
            <p className="text-xs text-slate-500">
              {activeCount} active channel(s) currently shown to riders, passengers, and visitors.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 self-start sm:self-auto">
            Database-Backed · Persistent Across Restarts
          </span>
        </div>

        {loading && channels.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Loading payment channels...
          </div>
        ) : channels.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">No payment channels configured</p>
            <p className="text-xs text-slate-500">
              Click &quot;Add Payment Channel&quot; above to add Mobile Money, Bank Account, or custom payment options.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {channels.map((ch) => {
              const isEditing = editingId === ch.id;
              const isBusy = busyId === ch.id;
              const isActive = ch.isActive !== false;
              const isMtn = ch.providerName.toUpperCase().includes('MTN');
              const isAirtel = ch.providerName.toUpperCase().includes('AIRTEL');

              return (
                <div
                  key={ch.id}
                  className={`rounded-2xl border p-4 transition-all ${
                    isEditing
                      ? 'border-sky-400 bg-sky-50/40'
                      : isActive
                      ? 'border-slate-200 bg-slate-50/50'
                      : 'border-slate-200 bg-slate-100/80 opacity-80'
                  }`}
                >
                  {!isEditing ? (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Channel Details */}
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              ch.paymentType === 'bank_account'
                                ? 'bg-indigo-100 text-indigo-700'
                                : ch.paymentType === 'other'
                                ? 'bg-teal-100 text-teal-700'
                                : isMtn
                                ? 'bg-amber-400 text-slate-950'
                                : isAirtel
                                ? 'bg-rose-600 text-white'
                                : 'bg-sky-100 text-sky-700'
                            }`}
                          >
                            {ch.paymentType === 'bank_account' ? (
                              <Building2 className="w-4 h-4" />
                            ) : ch.paymentType === 'other' ? (
                              <Wallet className="w-4 h-4" />
                            ) : (
                              <Smartphone className="w-4 h-4" />
                            )}
                          </span>

                          <h4 className="text-sm font-black text-slate-900">{ch.providerName}</h4>

                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                            {PAYMENT_TYPE_LABELS[ch.paymentType] || 'Other'}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-slate-200 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {isActive ? 'Active' : 'Inactive'}
                          </span>

                          {ch.dialCode && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 text-amber-900">
                              {ch.dialCode}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-500">Number / Account:</span>
                            <span className="font-mono font-black text-slate-900 text-sm">
                              {ch.accountNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(ch.id, ch.accountNumber)}
                              className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer"
                              title="Copy account number"
                            >
                              {copiedId === ch.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          <div>
                            <span className="text-slate-500">Account Name: </span>
                            <strong className="text-slate-900">{ch.accountName}</strong>
                          </div>

                          {ch.bankName && (
                            <div>
                              <span className="text-slate-500">Bank: </span>
                              <strong className="text-slate-900">{ch.bankName}</strong>
                            </div>
                          )}
                        </div>

                        {ch.instructions && (
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            Instructions: {ch.instructions}
                          </p>
                        )}
                      </div>

                      {/* Controls: Active Switch, Edit, Delete */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {/* Active/Inactive Switch */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isActive}
                          disabled={isBusy}
                          onClick={() => handleToggleActive(ch)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className={`w-8 h-4 rounded-full relative transition-colors inline-block ${
                              isActive ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                          >
                            <span
                              className={`w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform ${
                                isActive ? 'translate-x-4 left-0.5' : 'translate-x-0 left-0.5'
                              }`}
                            />
                          </span>
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>

                        {/* Edit Button */}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => startEditing(ch)}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:border-sky-500 hover:text-sky-700 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {/* Delete Button / Inline Confirmation */}
                        {confirmDeleteId === ch.id ? (
                          <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-300 px-2.5 py-1.5 rounded-xl">
                            <span className="text-[11px] font-bold text-rose-800">Delete?</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteChannel(ch)}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              {isBusy ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(ch.id)}
                            className="px-3 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 hover:border-rose-400 text-rose-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Inline Edit Form */
                    <form
                      onSubmit={(e) => handleSaveEdit(e, ch.id)}
                      className="space-y-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between border-b border-sky-200 pb-2">
                        <span className="font-black text-slate-900 text-sm">
                          Editing: {ch.providerName}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Payment Provider Name <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={editForm.providerName}
                            onChange={(e) =>
                              setEditForm({ ...editForm, providerName: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Payment Type <span className="text-rose-600">*</span>
                          </label>
                          <select
                            value={editForm.paymentType}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                paymentType: e.target.value as PaymentChannelType,
                              })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          >
                            <option value="mobile_money">Mobile Money</option>
                            <option value="bank_account">Bank Account</option>
                            <option value="other">Other</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Account Holder Name <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={editForm.accountName}
                            onChange={(e) =>
                              setEditForm({ ...editForm, accountName: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Phone Number or Bank Account Number <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={editForm.accountNumber}
                            onChange={(e) =>
                              setEditForm({ ...editForm, accountNumber: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            Bank Name {editForm.paymentType === 'bank_account' ? <span className="text-rose-600">*</span> : '(if applicable)'}
                          </label>
                          <input
                            type="text"
                            required={editForm.paymentType === 'bank_account'}
                            value={editForm.bankName}
                            onChange={(e) =>
                              setEditForm({ ...editForm, bankName: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-800 mb-1">
                            USSD / Short Code (optional)
                          </label>
                          <input
                            type="text"
                            value={editForm.dialCode}
                            onChange={(e) =>
                              setEditForm({ ...editForm, dialCode: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block font-bold text-slate-800 mb-1">
                            Additional Payment Instructions
                          </label>
                          <textarea
                            rows={2}
                            value={editForm.instructions}
                            onChange={(e) =>
                              setEditForm({ ...editForm, instructions: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-sky-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editForm.isActive}
                            onChange={(e) =>
                              setEditForm({ ...editForm, isActive: e.target.checked })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>Channel Active</span>
                        </label>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={isBusy}
                            className="px-5 py-2 rounded-xl bg-[#0B192C] hover:bg-slate-800 disabled:opacity-60 text-white font-extrabold flex items-center gap-1.5 shadow cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5 text-amber-400" />
                            <span>{isBusy ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
