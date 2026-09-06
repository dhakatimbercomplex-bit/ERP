import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';

interface Branch {
  id: number;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  createdAt: string;
}

const empty = (): Partial<Branch> => ({ code: '', name: '', address: '', phone: '', email: '', isActive: true });

export default function Branches() {
  const { isAdmin } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<Partial<Branch>>(empty());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const res = await api.get('/branches');
      setBranches(res.data);
    } catch { }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => { setEditing(null); setForm(empty()); setError(''); setShowForm(true); };
  const openEdit = (b: Branch) => { setEditing(b); setForm({ ...b }); setError(''); setShowForm(true); };
  const closeForm = () => { setShowForm(false); setEditing(null); setError(''); };

  const save = async () => {
    if (!form.code?.trim() || !form.name?.trim()) { setError('কোড এবং নাম আবশ্যক'); return; }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/branches/${editing.id}`, form);
      } else {
        await api.post('/branches', form);
      }
      closeForm();
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'সংরক্ষণ ব্যর্থ হয়েছে');
    } finally { setSaving(false); }
  };

  const toggleActive = async (b: Branch) => {
    try {
      await api.put(`/branches/${b.id}`, { ...b, isActive: !b.isActive });
      await load();
    } catch { }
  };

  const handleDelete = async (b: Branch) => {
    if (b.id === 1) { alert('Main Branch মুছে ফেলা যাবে না'); return; }
    if (!window.confirm(`"${b.name}" শাখা মুছে ফেলবেন?`)) return;
    try {
      await api.delete(`/branches/${b.id}`);
      await load();
    } catch (err: any) {
      alert(err.response?.data?.message || 'মুছতে পারেনি');
    }
  };

  if (!isAdmin) return (
    <div className="p-8 text-center text-gray-500">শুধুমাত্র ADMIN এই পেজ দেখতে পারবেন।</div>
  );

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">শাখা ব্যবস্থাপনা</h1>
          <p className="text-sm text-gray-500 mt-1">প্রতিটি শাখার আলাদা ডেটা সংরক্ষিত হয়</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Users quick-link */}
          <Link
            to="/users"
            className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 flex items-center gap-2 text-sm font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            User ব্যবস্থাপনা
          </Link>
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-2 text-sm font-medium"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            নতুন শাখা
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['কোড', 'নাম', 'ফোন', 'ইমেইল', 'স্ট্যাটাস', 'কার্যক্রম'].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {branches.map(b => (
                <tr key={b.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-mono font-semibold text-red-700">{b.code}</td>
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-gray-900">{b.name}</div>
                    {b.address && <div className="text-xs text-gray-400">{b.address}</div>}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{b.phone || '—'}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">{b.email || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${b.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {b.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <div className="flex items-center gap-1.5">
                      {/* Edit */}
                      <button
                        onClick={() => openEdit(b)}
                        title="সম্পাদনা করুন"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        সম্পাদনা
                      </button>

                      {/* Toggle active */}
                      <button
                        onClick={() => toggleActive(b)}
                        title={b.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition
                          ${b.isActive
                            ? 'bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100'
                            : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                          }`}
                      >
                        {b.isActive ? (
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

                      {/* Delete (not for main branch) */}
                      {b.id !== 1 && (
                        <button
                          onClick={() => handleDelete(b)}
                          title="মুছে ফেলুন"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 transition"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          মুছুন
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {branches.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">কোন শাখা নেই</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md">
            <div className="p-6 border-b">
              <h2 className="text-lg font-bold text-gray-800">{editing ? 'শাখা সম্পাদনা' : 'নতুন শাখা তৈরি করুন'}</h2>
            </div>
            <div className="p-6 space-y-4">
              {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3">{error}</p>}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">কোড *</label>
                  <input
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                    placeholder="BR-002"
                    value={form.code || ''}
                    onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                    disabled={!!editing}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">নাম *</label>
                  <input
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                    placeholder="শাখার নাম"
                    value={form.name || ''}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">ঠিকানা</label>
                <input
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                  placeholder="শাখার ঠিকানা"
                  value={form.address || ''}
                  onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ফোন</label>
                  <input
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                    placeholder="01XXXXXXXXX"
                    value={form.phone || ''}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">ইমেইল</label>
                  <input
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                    placeholder="branch@example.com"
                    value={form.email || ''}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  />
                </div>
              </div>

              {editing && (
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isActive"
                    checked={form.isActive ?? true}
                    onChange={e => setForm(f => ({ ...f, isActive: e.target.checked }))}
                    className="w-4 h-4"
                  />
                  <label htmlFor="isActive" className="text-sm text-gray-700">সক্রিয়</label>
                </div>
              )}
            </div>
            <div className="p-6 border-t flex justify-end gap-3">
              <button onClick={closeForm} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50">বাতিল</button>
              <button
                onClick={save}
                disabled={saving}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
