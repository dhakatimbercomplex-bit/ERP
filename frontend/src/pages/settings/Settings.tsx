import React, { useEffect, useState, useRef } from 'react';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';

// ── User Management (Admin only) ───────────────────────────
interface UserItem {
  id: number; name: string; email: string; role: string;
  isActive: boolean; branchId?: number | null;
  branch?: { id: number; name: string; code: string } | null;
}
interface BranchItem { id: number; code: string; name: string; }

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<{ role: string; branchId: string; isActive: boolean }>({ role: '', branchId: '', isActive: true });
  const [saving, setSaving] = useState(false);

  // Create user form
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', email: '', password: '', role: 'ACCOUNTANT', branchId: '' });
  const [createErr, setCreateErr] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/auth/users'), api.get('/branches')])
      .then(([u, b]) => { setUsers(u.data); setBranches(b.data); })
      .finally(() => setLoading(false));
  }, []);

  const reload = () => {
    Promise.all([api.get('/auth/users'), api.get('/branches')])
      .then(([u, b]) => { setUsers(u.data); setBranches(b.data); });
  };

  const startEdit = (u: UserItem) => {
    setEditingId(u.id);
    setEditForm({ role: u.role, branchId: u.branchId?.toString() ?? '', isActive: u.isActive });
  };
  const cancelEdit = () => setEditingId(null);
  const saveEdit = async (id: number) => {
    setSaving(true);
    try {
      await api.put(`/auth/users/${id}`, {
        ...editForm,
        branchId: editForm.branchId ? Number(editForm.branchId) : null,
      });
      setEditingId(null);
      reload();
    } finally { setSaving(false); }
  };

  const createUser = async () => {
    if (!createForm.name || !createForm.email || !createForm.password) { setCreateErr('সব আবশ্যক ঘর পূরণ করুন'); return; }
    setCreating(true);
    try {
      await api.post('/auth/register', {
        ...createForm,
        branchId: createForm.branchId ? Number(createForm.branchId) : null,
      });
      setShowCreate(false);
      setCreateForm({ name: '', email: '', password: '', role: 'ACCOUNTANT', branchId: '' });
      setCreateErr('');
      reload();
    } catch (e: any) { setCreateErr(e.response?.data?.message || 'তৈরি ব্যর্থ'); }
    finally { setCreating(false); }
  };

  const roleBadge = (r: string) => {
    const c: Record<string, string> = { ADMIN: 'bg-purple-100 text-purple-700', MANAGER: 'bg-red-100 text-red-700', ACCOUNTANT: 'bg-green-100 text-green-700', VIEWER: 'bg-gray-100 text-gray-700' };
    return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${c[r] || 'bg-gray-100 text-gray-700'}`}>{r}</span>;
  };

  if (loading) return <div className="py-4 text-center text-gray-400 text-sm">লোড হচ্ছে…</div>;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-base font-semibold text-gray-800">User Management</h2>
          <p className="text-xs text-gray-500 mt-0.5">User-এর শাখা ও ভূমিকা পরিবর্তন করুন</p>
        </div>
        <button onClick={() => { setShowCreate(true); setCreateErr(''); }} className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700">+ নতুন User</button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm divide-y divide-gray-100">
          <thead>
            <tr className="text-xs font-semibold text-gray-500 uppercase bg-gray-50">
              {['নাম', 'ইমেইল', 'ভূমিকা', 'শাখা', 'স্ট্যাটাস', ''].map(h => (
                <th key={h} className="px-3 py-2 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-3 py-2 font-medium text-gray-800">{u.name}</td>
                <td className="px-3 py-2 text-gray-500">{u.email}</td>
                <td className="px-3 py-2">
                  {editingId === u.id ? (
                    <select value={editForm.role} onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))}
                      className="border rounded px-2 py-1 text-xs">
                      {['ADMIN','MANAGER','ACCOUNTANT','VIEWER'].map(r => <option key={r}>{r}</option>)}
                    </select>
                  ) : roleBadge(u.role)}
                </td>
                <td className="px-3 py-2">
                  {editingId === u.id ? (
                    <select value={editForm.branchId} onChange={e => setEditForm(f => ({ ...f, branchId: e.target.value }))}
                      className="border rounded px-2 py-1 text-xs">
                      <option value="">— সব শাখা (ADMIN) —</option>
                      {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  ) : (
                    <span className="text-gray-600">{u.branch?.name ?? (u.role === 'ADMIN' ? '— সকল —' : 'Main Branch')}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {editingId === u.id ? (
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={editForm.isActive} onChange={e => setEditForm(f => ({ ...f, isActive: e.target.checked }))} className="w-3.5 h-3.5" />
                      <span className="text-xs">সক্রিয়</span>
                    </label>
                  ) : (
                    <span className={`text-xs px-2 py-0.5 rounded-full ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                      {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {editingId === u.id ? (
                    <div className="flex gap-2">
                      <button onClick={() => saveEdit(u.id)} disabled={saving} className="text-xs bg-red-600 text-white px-2 py-1 rounded hover:bg-red-700 disabled:opacity-50">সংরক্ষণ</button>
                      <button onClick={cancelEdit} className="text-xs border px-2 py-1 rounded hover:bg-gray-50">বাতিল</button>
                    </div>
                  ) : (
                    <button onClick={() => startEdit(u)} className="text-xs text-red-600 hover:text-red-800 font-medium">সম্পাদনা</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create User Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-base font-bold text-gray-800 mb-4">নতুন User তৈরি করুন</h3>
            {createErr && <p className="text-sm text-red-600 bg-red-50 p-2 rounded mb-3">{createErr}</p>}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">নাম *</label>
                  <input className="w-full border rounded-lg px-3 py-2 text-sm" value={createForm.name}
                    onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))} placeholder="পূর্ণ নাম" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">ইমেইল *</label>
                  <input type="email" className="w-full border rounded-lg px-3 py-2 text-sm" value={createForm.email}
                    onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))} placeholder="email@example.com" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">পাসওয়ার্ড *</label>
                <input type="password" className="w-full border rounded-lg px-3 py-2 text-sm" value={createForm.password}
                  onChange={e => setCreateForm(f => ({ ...f, password: e.target.value }))} placeholder="••••••••" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">ভূমিকা</label>
                  <select className="w-full border rounded-lg px-3 py-2 text-sm" value={createForm.role}
                    onChange={e => setCreateForm(f => ({ ...f, role: e.target.value }))}>
                    {['ADMIN','MANAGER','ACCOUNTANT','VIEWER'].map(r => <option key={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">শাখা</label>
                  <select className="w-full border rounded-lg px-3 py-2 text-sm" value={createForm.branchId}
                    onChange={e => setCreateForm(f => ({ ...f, branchId: e.target.value }))}>
                    <option value="">— সব শাখা (ADMIN) —</option>
                    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded-lg text-sm">বাতিল</button>
              <button onClick={createUser} disabled={creating}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50">
                {creating ? 'তৈরি হচ্ছে…' : 'তৈরি করুন'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Settings: React.FC = () => {
  const { isAdmin } = useAuth();
  const [form, setForm] = useState({
    name: '', address: '', phone: '', email: '',
    website: '', taxNumber: '', currency: 'BDT',
    currencySymbol: '৳', financialYearStart: '01-01',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [logo, setLogo] = useState<string>(localStorage.getItem('companyLogo') || '');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setLogo(base64);
      localStorage.setItem('companyLogo', base64);
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => {
    setLogo('');
    localStorage.removeItem('companyLogo');
    if (fileRef.current) fileRef.current.value = '';
  };

  useEffect(() => {
    api.get('/settings').then(res => {
      const d = res.data;
      setForm({
        name: d.name || '', address: d.address || '', phone: d.phone || '',
        email: d.email || '', website: d.website || '', taxNumber: d.taxNumber || '',
        currency: d.currency || 'BDT', currencySymbol: d.currencySymbol || '৳',
        financialYearStart: d.financialYearStart || '01-01',
      });
    }).catch(err => console.error('Settings load error:', err))
      .finally(() => setLoading(false));
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', form);
      setSuccess('Settings saved successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div>
    </div>
  );

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Company Settings</h1>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        {success && (
          <div className="mb-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
            {success}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
              <input name="name" value={form.name} onChange={handleChange} required
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
              <input name="phone" value={form.phone} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <input name="email" type="email" value={form.email} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
              <input name="website" value={form.website} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tax / VAT Number</label>
              <input name="taxNumber" value={form.taxNumber} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
              <select name="currency" value={form.currency} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                <option value="BDT">BDT - Bangladeshi Taka</option>
                <option value="USD">USD - US Dollar</option>
                <option value="EUR">EUR - Euro</option>
                <option value="GBP">GBP - British Pound</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Currency Symbol</label>
              <input name="currencySymbol" value={form.currencySymbol} onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Financial Year Start (MM-DD)</label>
              <input name="financialYearStart" value={form.financialYearStart} onChange={handleChange} placeholder="01-01"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
            <input name="address" value={form.address} onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
          </div>
          <div className="pt-2">
            <button type="submit" disabled={saving}
              className="bg-red-600 text-white px-6 py-2.5 rounded-lg font-medium hover:bg-red-700 transition disabled:opacity-50">
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* User Management — ADMIN only */}
      {isAdmin && <UserManagement />}

      {/* Logo Upload */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mt-6">
        <h2 className="text-base font-semibold text-gray-800 mb-1">Company Logo</h2>
        <p className="text-sm text-gray-500 mb-4">Print ও PDF-এ এই logo দেখাবে। PNG বা JPG ফাইল upload করুন।</p>
        <div className="flex items-center gap-6">
          {/* Preview */}
          <div className="w-28 h-28 border-2 border-dashed border-gray-300 rounded-xl flex items-center justify-center bg-gray-50 overflow-hidden flex-shrink-0">
            {logo
              ? <img src={logo} alt="Logo" className="w-full h-full object-contain p-2" />
              : <span className="text-gray-400 text-xs text-center px-2">Logo দেখাবে এখানে</span>
            }
          </div>
          <div className="space-y-3">
            <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoChange} className="hidden" id="logo-upload" />
            <label htmlFor="logo-upload"
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition">
              📁 Logo Upload করুন
            </label>
            {logo && (
              <div>
                <button type="button" onClick={removeLogo}
                  className="text-red-500 text-sm hover:text-red-700 underline block">
                  ✕ Logo সরিয়ে ফেলুন
                </button>
                <p className="text-xs text-green-600 mt-1">✅ Logo save হয়েছে — সব print/PDF-এ দেখাবে</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reset Data Section */}
      <div className="bg-white rounded-xl shadow-sm border border-red-100 p-6 mt-6">
        <h2 className="text-base font-semibold text-red-600 mb-1">Danger Zone — Reset Data</h2>
        <p className="text-sm text-gray-500 mb-4">সব Loan, Advance, Receipts, Payments এবং Expenses মুছে নতুন করে শুরু করুন।</p>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm('⚠️ সতর্কবাণী: সমস্ত Loan, Advance, Receipts, Payments এবং Expenses স্থায়ীভাবে মুছে যাবে! আপনি কি নিশ্চিত?')) return;
            try {
              setSaving(true);
              // Fetch and delete all loans
              const loansRes = await api.get('/loans');
              for (const l of (loansRes.data || [])) {
                try { await api.delete(`/loans/${l.id}`); } catch {}
              }
              // Fetch and delete all receipts
              const rcRes = await api.get('/receipts');
              for (const r of (rcRes.data || [])) {
                try { await api.delete(`/receipts/${r.id}`); } catch {}
              }
              // Fetch and delete all payments
              const payRes = await api.get('/payments');
              for (const p of (payRes.data || [])) {
                try { await api.delete(`/payments/${p.id}`); } catch {}
              }
              // Fetch and delete all expenses
              const expRes = await api.get('/expenses');
              for (const ex of (expRes.data || [])) {
                try { await api.delete(`/expenses/${ex.id}`); } catch {}
              }
              alert('✅ সমস্ত লোন, অ্যাডভান্স এবং ট্রানজাকশন সফলভাবে মুছে ফেলা হয়েছে!');
              window.location.reload();
            } catch (err: any) {
              alert('ডিলিট করতে সমস্যা হয়েছে: ' + (err?.response?.data?.message || err.message));
            } finally {
              setSaving(false);
            }
          }}
          disabled={saving}
          className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 transition disabled:opacity-50">
          {saving ? 'মুছে ফেলা হচ্ছে...' : '🗑️ সমস্ত Loan, Advance ও Transactions মুছে ফেলুন'}
        </button>
      </div>
    </div>
  );
};

export default Settings;
