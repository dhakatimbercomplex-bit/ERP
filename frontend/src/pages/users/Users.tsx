import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';

interface Branch { id: number; code: string; name: string; }
interface UserItem {
  id: number; name: string; email: string; role: string;
  isActive: boolean; branchId?: number | null;
  branch?: Branch | null;
  branches?: Branch[];
  createdAt: string;
}

const ROLES = ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'VIEWER'];

const roleBadgeClass: Record<string, string> = {
  ADMIN:      'bg-purple-100 text-purple-700 border-purple-200',
  MANAGER:    'bg-red-100   text-red-700   border-red-200',
  ACCOUNTANT: 'bg-green-100  text-green-700  border-green-200',
  VIEWER:     'bg-gray-100   text-gray-600   border-gray-200',
};

const emptyForm = () => ({
  name: '', email: '', password: '', role: 'ACCOUNTANT',
  branchIds: [] as number[],
  isActive: true,
});

export default function Users() {
  const { isAdmin, user: me } = useAuth();
  const [users, setUsers]       = useState<UserItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading]   = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing]   = useState<UserItem | null>(null);
  const [form, setForm]         = useState(emptyForm());
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState('');
  const [search, setSearch]     = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const [u, b] = await Promise.all([api.get('/auth/users'), api.get('/branches')]);
      setUsers(u.data);
      setBranches(b.data);
    } catch { }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setError('');
    setShowForm(true);
  };

  const openEdit = (u: UserItem) => {
    setEditing(u);
    // Collect all branch ids: from branches array or legacy branchId
    const ids = u.branches && u.branches.length > 0
      ? u.branches.map(b => b.id)
      : u.branchId ? [u.branchId] : [];
    setForm({
      name: u.name, email: u.email, password: '',
      role: u.role, branchIds: ids, isActive: u.isActive,
    });
    setError('');
    setShowForm(true);
  };

  const closeForm = () => { setShowForm(false); setEditing(null); setError(''); };

  const toggleBranch = (id: number) => {
    setForm(f => ({
      ...f,
      branchIds: f.branchIds.includes(id)
        ? f.branchIds.filter(x => x !== id)
        : [...f.branchIds, id],
    }));
  };

  const save = async () => {
    if (!form.name.trim() || !form.email.trim()) { setError('নাম ও ইমেইল আবশ্যক'); return; }
    if (!editing && !form.password.trim()) { setError('পাসওয়ার্ড আবশ্যক'); return; }

    setSaving(true);
    try {
      const payload: any = {
        name:      form.name,
        email:     form.email,
        role:      form.role,
        branchIds: form.role === 'ADMIN' ? [] : form.branchIds,
        isActive:  form.isActive,
      };
      if (!editing) payload.password = form.password;
      if (editing)  await api.put(`/auth/users/${editing.id}`, payload);
      else          await api.post('/auth/register', payload);

      closeForm();
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'সংরক্ষণ ব্যর্থ হয়েছে');
    } finally { setSaving(false); }
  };

  const toggleActive = async (u: UserItem) => {
    try {
      await api.put(`/auth/users/${u.id}`, { isActive: !u.isActive });
      await load();
    } catch { }
  };

  if (!isAdmin) return (
    <div className="p-8 text-center text-gray-500">শুধুমাত্র ADMIN এই পেজ দেখতে পারবেন।</div>
  );

  const q = search.toLowerCase().trim();
  const filtered = users.filter(u =>
    !q ||
    u.name.toLowerCase().includes(q) ||
    u.email.toLowerCase().includes(q) ||
    u.role.toLowerCase().includes(q) ||
    (u.branches || []).some(b => b.name.toLowerCase().includes(q)) ||
    (u.branch?.name || '').toLowerCase().includes(q)
  );

  // Helper: get display branches for a user
  const getUserBranches = (u: UserItem): Branch[] => {
    if (u.branches && u.branches.length > 0) return u.branches;
    if (u.branch) return [u.branch];
    return [];
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">User ব্যবস্থাপনা</h1>
          <p className="text-sm text-gray-500 mt-1">প্রতিটি user-কে এক বা একাধিক শাখা assign করুন</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/branches"
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-2 text-sm font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
            শাখা ব্যবস্থাপনা
          </Link>
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-2 text-sm font-medium shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            + নতুন User
          </button>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {ROLES.map(role => {
          const count = users.filter(u => u.role === role).length;
          return (
            <div key={role} className={`rounded-xl border p-4 ${roleBadgeClass[role]}`}>
              <p className="text-2xl font-bold">{count}</p>
              <p className="text-xs font-semibold mt-0.5 uppercase tracking-wide">{role}</p>
            </div>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative mb-4 max-w-sm">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
        </svg>
        <input
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
          placeholder="নাম, ইমেইল বা ভূমিকা দিয়ে খুঁজুন…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">✕</button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-100">
            <thead className="bg-gray-50">
              <tr>
                {['নাম', 'ইমেইল', 'ভূমিকা', 'শাখা', 'স্ট্যাটাস', 'যোগ দেওয়ার তারিখ', 'কার্যক্রম'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map(u => {
                const userBranches = getUserBranches(u);
                return (
                  <tr key={u.id} className={`hover:bg-gray-50 transition-colors ${!u.isActive ? 'opacity-60' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-red-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                          {u.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-800">{u.name}</p>
                          {u.id === me?.id && (
                            <p className="text-xs text-red-600 font-medium">আপনি</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{u.email}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${roleBadgeClass[u.role] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {u.role === 'ADMIN' ? (
                        <span className="text-xs text-purple-600 font-medium bg-purple-50 px-2 py-0.5 rounded">সকল শাখা</span>
                      ) : userBranches.length === 0 ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : userBranches.length === 1 ? (
                        <span className="inline-flex items-center gap-1 text-sm text-gray-700">
                          <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                          {userBranches[0].name}
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {userBranches.slice(0, 2).map(b => (
                            <span key={b.id} className="inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 text-red-700 text-xs font-medium border border-red-100">
                              {b.name}
                            </span>
                          ))}
                          {userBranches.length > 2 && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-xs font-medium">
                              +{userBranches.length - 2}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? 'bg-green-500' : 'bg-red-500'}`} />
                        {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-400">
                      {new Date(u.createdAt).toLocaleDateString('bn-BD')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          title="সম্পাদনা করুন"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                          সম্পাদনা
                        </button>
                        {u.id !== me?.id && (
                          <button
                            onClick={() => toggleActive(u)}
                            title={u.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition
                              ${u.isActive
                                ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                                : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                              }`}
                          >
                            {u.isActive ? (
                              <>
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                বন্ধ
                              </>
                            ) : (
                              <>
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                চালু
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-gray-400">
                    {search ? `"${search}" এর জন্য কোন user পাওয়া যায়নি` : 'কোন user নেই'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Form Modal ── */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">

            {/* Modal Header */}
            <div className="p-6 border-b flex items-center gap-3 flex-shrink-0">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-800">{editing ? 'User সম্পাদনা' : 'নতুন User তৈরি করুন'}</h2>
                <p className="text-xs text-gray-500">{editing ? `${editing.email}` : 'নতুন user-এর তথ্য পূরণ করুন'}</p>
              </div>
            </div>

            {/* Modal Body — scrollable */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {error && (
                <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">পূর্ণ নাম <span className="text-red-500">*</span></label>
                <input
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  placeholder="যেমন: করিম সাহেব"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ইমেইল ঠিকানা <span className="text-red-500">*</span></label>
                <input
                  type="email"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  placeholder="example@company.com"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  disabled={!!editing}
                />
                {editing && <p className="text-xs text-gray-400 mt-1">ইমেইল পরিবর্তন করা যাবে না</p>}
              </div>

              {!editing && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">পাসওয়ার্ড <span className="text-red-500">*</span></label>
                  <input
                    type="password"
                    className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                    placeholder="কমপক্ষে ৬ অক্ষর"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  />
                </div>
              )}

              {/* Role */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ভূমিকা (Role)</label>
                <select
                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  value={form.role}
                  onChange={e => setForm(f => ({ ...f, role: e.target.value, branchIds: [] }))}
                >
                  {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>

              {/* Branch multi-select checkboxes */}
              {form.role !== 'ADMIN' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    শাখা assign করুন
                    {form.branchIds.length > 0 && (
                      <span className="ml-2 text-xs text-red-600 font-semibold bg-red-50 px-1.5 py-0.5 rounded">
                        {form.branchIds.length}টি নির্বাচিত
                      </span>
                    )}
                  </label>
                  <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-48 overflow-y-auto">
                    {branches.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-gray-400">কোন শাখা নেই</p>
                    ) : (
                      branches.map(b => {
                        const checked = form.branchIds.includes(b.id);
                        return (
                          <label
                            key={b.id}
                            className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors hover:bg-gray-50 ${checked ? 'bg-red-50' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleBranch(b.id)}
                              className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                            />
                            <div className="flex-1">
                              <span className="text-sm font-medium text-gray-800">{b.name}</span>
                              <span className="ml-2 text-xs text-gray-400 font-mono">{b.code}</span>
                            </div>
                            {checked && (
                              <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                              </svg>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                  {form.branchIds.length === 0 && (
                    <p className="text-xs text-orange-500 mt-1">
                      শাখা নির্বাচন না করলে Main Branch হবে
                    </p>
                  )}
                  {form.branchIds.length > 1 && (
                    <p className="text-xs text-red-600 mt-1">
                      এই user {form.branchIds.length}টি শাখার ডেটা দেখতে ও কাজ করতে পারবেন
                    </p>
                  )}
                </div>
              )}

              {form.role === 'ADMIN' && (
                <div className="flex items-center gap-2 px-3 py-2.5 bg-purple-50 border border-purple-100 rounded-lg text-sm text-purple-700">
                  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  ADMIN সব শাখার সব ডেটা দেখতে ও পরিবর্তন করতে পারবেন
                </div>
              )}

              {editing && (
                <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={form.isActive}
                      onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                    />
                    <div className="w-10 h-5 bg-gray-200 peer-focus:ring-2 peer-focus:ring-red-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:bg-red-600 after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all"></div>
                  </label>
                  <span className="text-sm text-gray-700">
                    {form.isActive ? 'User সক্রিয় আছেন' : 'User নিষ্ক্রিয় করা হয়েছে'}
                  </span>
                </div>
              )}

              {/* Role permissions info */}
              <div className="p-3 bg-red-50 rounded-lg text-xs text-red-700 space-y-1">
                <p className="font-semibold">ভূমিকার বিবরণ:</p>
                <p>🔑 <strong>ADMIN</strong> — সব শাখার সব ডেটা দেখা ও পরিবর্তন করতে পারবেন</p>
                <p>📋 <strong>MANAGER</strong> — assign করা শাখার সব কাজ করতে পারবেন</p>
                <p>📝 <strong>ACCOUNTANT</strong> — assign করা শাখার হিসাব-নিকাশ করতে পারবেন</p>
                <p>👁️ <strong>VIEWER</strong> — শুধু দেখতে পারবেন, পরিবর্তন করতে পারবেন না</p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t flex justify-end gap-3 flex-shrink-0">
              <button
                onClick={closeForm}
                className="px-5 py-2.5 border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                বাতিল
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="px-5 py-2.5 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
              >
                {saving && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {saving ? 'সংরক্ষণ হচ্ছে…' : (editing ? 'আপডেট করুন' : 'User তৈরি করুন')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
