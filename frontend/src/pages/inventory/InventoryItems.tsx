import React, { useEffect, useState, useRef } from 'react';
import api, { API_BASE_URL } from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const emptyForm = (type: 'Stock' | 'Product') => ({
  name: '', description: '', unit: type === 'Stock' ? 'Cft' : 'Pcs',
  category: '', itemType: type,
  costPrice: 0, salePrice: 0, openingStock: 0, minStockLevel: 0,
});

const STOCK_UNITS   = ['Cft', 'Pcs', 'kg', 'ton', 'ft', 'inch', 'meter', 'bundle', 'set', 'box', 'other'];
const PRODUCT_UNITS = ['Pcs', 'set', 'box', 'bundle', 'other'];

const STOCK_CATEGORIES = [
  'Ctg teak wood',
  'Gamari wood',
  'Mehgoni wood',
  'Teak Chamble wood',
  'Tali wood',
  'Dabema/Pip',
  'Okan wood',
  'Azobe Loha wood',
  'Shilkoroi wood',
  'Basralucas wood',
  'Burma teak wood',
  'Chapalish wood',
  'Gorjon wood',
];
const PRODUCT_CATEGORIES = ['Door Frame', 'Door Shutter', 'Cat Door', 'Window Frame', 'Window Shutter', 'Furniture', 'Other'];

interface DeleteInfo {
  id: number;
  name: string;
  totalUsage: number;
  usage: Record<string, number>;
}

const USAGE_LABELS: Record<string, string> = {
  salesInvoice:    'Sales Invoice',
  purchaseInvoice: 'Purchase Invoice',
  salesOrder:      'Sales Order',
  salesQuote:      'Sales Quote',
  deliveryNote:    'Delivery Note',
  purchaseOrder:   'Purchase Order',
  creditNote:      'Credit Note',
  debitNote:       'Debit Note',
  transfer:        'Inventory Transfer',
  productionInput: 'Production Input',
  productionOutput:'Production Output',
};

const InventoryItems: React.FC = () => {
  const [items,     setItems]     = useState<any[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [activeTab, setActiveTab] = useState<'Stock' | 'Product'>('Stock');
  const [modal,     setModal]     = useState(false);
  const [editing,   setEditing]   = useState<any>(null);
  const [form,      setForm]      = useState<any>(emptyForm('Stock'));
  const [deleteId,   setDeleteId]   = useState<number | null>(null);
  const [deleteInfo, setDeleteInfo] = useState<DeleteInfo | null>(null); // used-item modal
  const [forceDeleting, setForceDeleting] = useState(false);
  const [saving,     setSaving]     = useState(false);
  const [search,     setSearch]     = useState('');

  // Attachment view state
  const [viewModal,   setViewModal]   = useState(false);
  const [viewing,     setViewing]     = useState<any>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [lightbox,    setLightbox]    = useState<string | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  // Stock adjustment
  const [adjItem,   setAdjItem]   = useState<any>(null);
  const [adjQty,    setAdjQty]    = useState('');
  const [adjMode,   setAdjMode]   = useState<'set' | 'add' | 'subtract'>('set');
  const [adjSaving, setAdjSaving] = useState(false);

  const load = () => {
    setLoading(true);
    api.get('/inventory')
      .then(r => setItems(r.data))
      .catch(err => console.error('Inventory load error:', err))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const tabItems = items.filter(i => {
    const type = i.itemType || 'Stock';
    const matchTab = type === activeTab;
    const matchSearch = !search ||
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      (i.code || '').includes(search) ||
      (i.category || '').toLowerCase().includes(search.toLowerCase());
    return matchTab && matchSearch;
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(activeTab));
    setModal(true);
  };

  const openEdit = (item: any) => {
    setEditing(item);
    setForm({
      name: item.name, description: item.description || '',
      unit: item.unit, category: item.category || '',
      itemType: item.itemType || 'Stock',
      costPrice: item.costPrice, salePrice: item.salePrice,
      openingStock: item.openingStock, minStockLevel: item.minStockLevel,
    });
    setModal(true);
  };

  const openAdjust = (item: any) => {
    setAdjItem(item); setAdjQty(String(item.currentStock)); setAdjMode('set');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editing) await api.put(`/inventory/${editing.id}`, form);
      else         await api.post('/inventory', form);
      setModal(false); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setSaving(false); }
  };

  const handleAdjust = async () => {
    if (!adjItem || adjQty === '') return;
    setAdjSaving(true);
    try {
      const qty = parseFloat(adjQty);
      let newQty = adjMode === 'set' ? qty : adjMode === 'add' ? adjItem.currentStock + qty : adjItem.currentStock - qty;
      await api.patch(`/inventory/${adjItem.id}/adjust`, { currentStock: newQty });
      setAdjItem(null); load();
    } catch (err: any) { alert(err.response?.data?.message || 'Error'); }
    finally { setAdjSaving(false); }
  };

  const handleAttachmentUpload = async (file: File) => {
    if (!viewing) return;
    setUploadingAttachment(true);
    try {
      const fd = new FormData();
      fd.append('attachment', file);
      const res = await api.post(`/inventory/${viewing.id}/attachment`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setViewing((prev: any) => ({ ...prev, attachmentName: res.data.attachmentName, attachmentPath: res.data.attachmentPath }));
      load();
    } catch (e: any) {
      alert(e.response?.data?.message || 'Upload failed');
    } finally { setUploadingAttachment(false); }
  };

  const handleAttachmentDelete = async () => {
    if (!viewing || !window.confirm('Attachment মুছে ফেলবেন?')) return;
    await api.delete(`/inventory/${viewing.id}/attachment`);
    setViewing((prev: any) => ({ ...prev, attachmentName: null, attachmentPath: null }));
    load();
  };

  const fmt = (n: number) => '৳' + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });

  // Summary counts
  const stockCount   = items.filter(i => (i.itemType || 'Stock') === 'Stock').length;
  const productCount = items.filter(i => (i.itemType || 'Stock') === 'Product').length;
  const lowStock     = items.filter(i => i.currentStock <= i.minStockLevel && i.minStockLevel > 0).length;

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  const units      = activeTab === 'Stock' ? STOCK_UNITS : PRODUCT_UNITS;
  const categories = activeTab === 'Stock' ? STOCK_CATEGORIES : PRODUCT_CATEGORIES;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
          <p className="text-sm text-gray-500 mt-1">কাঁচামাল ও তৈরি পণ্যের হিসাব</p>
        </div>
        <button onClick={openCreate}
          className="flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm font-medium">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/>
          </svg>
          নতুন {activeTab === 'Stock' ? 'Stock Item' : 'Product Item'}
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-orange-200 p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">কাঁচামাল (Stock)</p>
          <p className="text-2xl font-bold text-orange-600">{stockCount}</p>
          <p className="text-xs text-gray-400">items</p>
        </div>
        <div className="bg-white rounded-xl border border-red-200 p-4 text-center">
          <p className="text-xs text-gray-500 mb-1">তৈরি পণ্য (Product)</p>
          <p className="text-2xl font-bold text-red-600">{productCount}</p>
          <p className="text-xs text-gray-400">items</p>
        </div>
        <div className={`bg-white rounded-xl border p-4 text-center ${lowStock > 0 ? 'border-red-200' : 'border-green-200'}`}>
          <p className="text-xs text-gray-500 mb-1">কম Stock</p>
          <p className={`text-2xl font-bold ${lowStock > 0 ? 'text-red-600' : 'text-green-600'}`}>{lowStock}</p>
          <p className="text-xs text-gray-400">low items</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-xl w-fit">
        <button onClick={() => setActiveTab('Stock')}
          className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'Stock' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
          🪵 কাঁচামাল (Stock Items)
          <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'Stock' ? 'bg-orange-100 text-orange-600' : 'bg-gray-200 text-gray-500'}`}>{stockCount}</span>
        </button>
        <button onClick={() => setActiveTab('Product')}
          className={`flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold transition-all ${activeTab === 'Product' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
          🚪 তৈরি পণ্য (Product Items)
          <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'Product' ? 'bg-red-100 text-red-600' : 'bg-gray-200 text-gray-500'}`}>{productCount}</span>
        </button>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
        <input placeholder={`${activeTab === 'Stock' ? 'কাঠের নাম বা code' : 'পণ্যের নাম বা code'} খুঁজুন...`}
          value={search} onChange={e => setSearch(e.target.value)}
          className="w-full max-w-sm px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className={`px-4 py-2.5 border-b flex items-center gap-2 ${activeTab === 'Stock' ? 'bg-orange-50 border-orange-100' : 'bg-red-50 border-red-100'}`}>
          <span className="text-sm font-semibold text-gray-700">
            {activeTab === 'Stock' ? '🪵 কাঁচামাল — Wood ও Raw Materials' : '🚪 তৈরি পণ্য — Door Frame, Shutter ইত্যাদি'}
          </span>
          <span className="text-xs text-gray-400 ml-auto">{tabItems.length}টি item</span>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Code', 'নাম', 'Category', 'Unit', 'Cost Price', 'Sale Price', 'Stock', 'Min Level', 'Status', ''].map(h => (
                <th key={h} className="text-left px-4 py-3 font-semibold text-gray-500 text-xs uppercase whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {tabItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="text-center py-12 text-gray-400">
                  <p className="text-2xl mb-2">{activeTab === 'Stock' ? '🪵' : '🚪'}</p>
                  <p>কোনো {activeTab === 'Stock' ? 'Stock Item' : 'Product Item'} নেই</p>
                  <button onClick={openCreate} className="mt-3 text-red-600 text-sm underline">নতুন যোগ করুন</button>
                </td>
              </tr>
            ) : tabItems.map(item => (
              <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono text-xs text-red-600">{item.code}</td>
                <td className="px-4 py-3 font-medium text-gray-800">{item.name}</td>
                <td className="px-4 py-3">
                  {item.category ? (
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${activeTab === 'Stock' ? 'bg-orange-100 text-orange-700' : 'bg-red-100 text-red-700'}`}>
                      {item.category}
                    </span>
                  ) : <span className="text-gray-400">—</span>}
                </td>
                <td className="px-4 py-3 text-gray-600 font-medium">{item.unit}</td>
                <td className="px-4 py-3">
                  {item.itemType === 'Stock' && (item as any).avgCostPrice !== item.costPrice ? (
                    <div>
                      <span className="font-semibold text-red-700">{fmt((item as any).avgCostPrice)}</span>
                      <p className="text-[10px] text-gray-400">গড় দর (avg)</p>
                    </div>
                  ) : (
                    <span className="text-gray-600">{fmt(item.costPrice)}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600">{fmt(item.salePrice)}</td>
                <td className="px-4 py-3">
                  <span className={`font-bold ${item.currentStock <= 0 ? 'text-red-600' : item.currentStock <= item.minStockLevel ? 'text-orange-500' : 'text-gray-800'}`}>
                    {Number(item.currentStock).toLocaleString()} {item.unit}
                  </span>
                  {item.currentStock <= item.minStockLevel && item.minStockLevel > 0 && (
                    <span className="ml-1 text-xs text-orange-500">⚠ কম</span>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-400 text-xs">{item.minStockLevel} {item.unit}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${item.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {item.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(item)} title="Edit" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                      </svg>
                    </button>
                    <button onClick={() => openAdjust(item)} title="Adjust Stock" className="p-1.5 rounded hover:bg-orange-50 text-gray-400 hover:text-orange-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/>
                      </svg>
                    </button>
                    <button onClick={() => setDeleteId(item.id)} title="Delete" className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                      </svg>
                    </button>
                    <button
                      title={item.attachmentPath ? 'Attachment আছে' : 'Image Attach করুন'}
                      onClick={async () => {
                        const full = await api.get(`/inventory/${item.id}`);
                        setViewing(full.data);
                        setViewModal(true);
                        setTimeout(() => attachInputRef.current?.click(), 400);
                      }}
                      className={`p-1.5 rounded hover:bg-orange-50 ${item.attachmentPath ? 'text-orange-500' : 'text-gray-400 hover:text-orange-500'}`}>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── Add / Edit Modal ── */}
      <Modal isOpen={modal} onClose={() => setModal(false)}
        title={editing ? `Edit — ${editing.name}` : `নতুন ${form.itemType === 'Stock' ? '🪵 Stock Item' : '🚪 Product Item'}`}
        size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Item Type selector (only for new items) */}
          {!editing && (
            <div className="flex gap-2 p-1 bg-gray-100 rounded-lg">
              <button type="button" onClick={() => setForm({...emptyForm('Stock'), ...form, itemType: 'Stock', unit: 'Cft'})}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${form.itemType === 'Stock' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'}`}>
                🪵 Stock Item (কাঁচামাল)
              </button>
              <button type="button" onClick={() => setForm({...emptyForm('Product'), ...form, itemType: 'Product', unit: 'Pcs'})}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${form.itemType === 'Product' ? 'bg-white text-red-600 shadow-sm' : 'text-gray-500'}`}>
                🚪 Product Item (তৈরি পণ্য)
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">নাম *</label>
              <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required
                placeholder={form.itemType === 'Stock' ? 'যেমন: Teak Wood, Chambal Wood' : 'যেমন: Door Frame, Door Shutter'}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Category
                {form.itemType === 'Stock' && (
                  <span className="ml-1 text-xs text-gray-400 font-normal">(list থেকে বেছে নিন বা নিজে লিখুন)</span>
                )}
              </label>
              {form.itemType === 'Stock' ? (
                <>
                  <input
                    list="stock-cat-list"
                    value={form.category}
                    onChange={e => setForm({...form, category: e.target.value})}
                    placeholder="Wood type লিখুন বা list থেকে বেছে নিন..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  <datalist id="stock-cat-list">
                    {STOCK_CATEGORIES.map(c => <option key={c} value={c} />)}
                  </datalist>
                  <p className="mt-1 text-xs text-gray-400">
                    💡 নতুন wood type হলে নাম টাইপ করুন — automatically save হয়ে যাবে
                  </p>
                </>
              ) : (
                <select value={form.category} onChange={e => setForm({...form, category: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                  <option value="">Select...</option>
                  {PRODUCT_CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Unit *</label>
              <select value={form.unit} onChange={e => setForm({...form, unit: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
                {units.map(u => <option key={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cost Price (ক্রয়মূল্য)</label>
              <input type="number" step="0.01" value={form.costPrice}
                onChange={e => setForm({...form, costPrice: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sale Price (বিক্রয়মূল্য)</label>
              <input type="number" step="0.01" value={form.salePrice}
                onChange={e => setForm({...form, salePrice: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            {!editing && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Opening Stock</label>
                <input type="number" step="0.01" value={form.openingStock}
                  onChange={e => setForm({...form, openingStock: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
              </div>
            )}
            {editing && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Current Stock</label>
                <div className="px-3 py-2 border border-gray-200 bg-gray-50 rounded-lg text-sm font-semibold text-gray-700">
                  {Number(editing.currentStock).toLocaleString()} {editing.unit}
                </div>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Minimum Stock Level</label>
              <input type="number" step="0.01" value={form.minStockLevel}
                onChange={e => setForm({...form, minStockLevel: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">বিবরণ</label>
              <input value={form.description} onChange={e => setForm({...form, description: e.target.value})}
                placeholder="ঐচ্ছিক"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" onClick={() => setModal(false)}
              className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving}
              className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Stock Adjustment ── */}
      <Modal isOpen={adjItem !== null} onClose={() => setAdjItem(null)} title="Stock Adjustment" size="sm">
        {adjItem && (
          <div className="space-y-4">
            <div className="bg-gray-50 rounded-lg p-3 text-sm">
              <p className="font-semibold text-gray-800">{adjItem.name}</p>
              <p className="text-gray-500 mt-0.5">Current: <span className="font-bold text-gray-800">{Number(adjItem.currentStock).toLocaleString()} {adjItem.unit}</span></p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[{ value: 'set', label: 'Set to', color: 'blue' }, { value: 'add', label: '+ Add', color: 'green' }, { value: 'subtract', label: '− কমান', color: 'orange' }].map(m => (
                <button key={m.value} type="button" onClick={() => setAdjMode(m.value as any)}
                  className={`py-2 px-2 text-sm rounded-lg border-2 font-medium transition-colors ${adjMode === m.value ? `border-${m.color}-500 bg-${m.color}-50 text-${m.color}-700` : 'border-gray-200 text-gray-500'}`}>
                  {m.label}
                </button>
              ))}
            </div>
            <div>
              <input type="number" step="0.01" value={adjQty} onChange={e => setAdjQty(e.target.value)} autoFocus
                placeholder="Quantity..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500" />
            </div>
            {adjQty !== '' && (
              <div className="bg-red-50 rounded-lg p-3 text-sm text-red-700">
                নতুন stock হবে: <span className="font-bold">
                  {adjMode === 'set' ? parseFloat(adjQty) :
                   adjMode === 'add' ? adjItem.currentStock + parseFloat(adjQty) :
                   adjItem.currentStock - parseFloat(adjQty)} {adjItem.unit}
                </span>
              </div>
            )}
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setAdjItem(null)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg">Cancel</button>
              <button type="button" onClick={handleAdjust} disabled={adjSaving || adjQty === ''}
                className="px-4 py-2 text-sm bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:opacity-50">
                {adjSaving ? 'Saving...' : 'Apply'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Normal delete confirm ── */}
      <ConfirmDialog
        isOpen={deleteId !== null && deleteInfo === null}
        onClose={() => setDeleteId(null)}
        onConfirm={async () => {
          if (!deleteId) return;
          try {
            await api.delete(`/inventory/${deleteId}`);
            setDeleteId(null);
            load();
          } catch (err: any) {
            if (err.response?.status === 409) {
              // Item is in use — show force-delete modal
              const item = items.find(i => i.id === deleteId);
              setDeleteInfo({
                id: deleteId,
                name: item?.name || '',
                totalUsage: err.response.data.totalUsage,
                usage: err.response.data.usage,
              });
            } else {
              alert(err.response?.data?.message || 'Delete করা যায়নি।');
              setDeleteId(null);
            }
          }
        }}
        title="Item মুছুন"
        message="এই item স্থায়ীভাবে মুছে ফেলবেন?"
      />

      {/* ── Force delete modal (item is in use) ── */}
      {deleteInfo && (
        <Modal isOpen={true} onClose={() => { setDeleteInfo(null); setDeleteId(null); }} title="⚠️ Item ব্যবহৃত হয়েছে" size="sm">
          <div className="space-y-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
              <p className="font-semibold mb-1">"{deleteInfo.name}" এখনো {deleteInfo.totalUsage}টি record-এ আছে:</p>
              <ul className="space-y-0.5 mt-2">
                {Object.entries(deleteInfo.usage)
                  .filter(([, count]) => count > 0)
                  .map(([key, count]) => (
                    <li key={key} className="flex justify-between">
                      <span>{USAGE_LABELS[key] || key}</span>
                      <span className="font-bold text-amber-900">{count}টি</span>
                    </li>
                  ))}
              </ul>
            </div>

            <p className="text-sm text-gray-600">
              এই item-টি সব record থেকে মুছে দিয়ে delete করবেন?
              <span className="text-red-600 font-medium"> এই কাজ undo করা যাবে না।</span>
            </p>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => { setDeleteInfo(null); setDeleteId(null); }}
                className="flex-1 px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
                বাতিল করুন
              </button>
              <button
                type="button"
                disabled={forceDeleting}
                onClick={async () => {
                  setForceDeleting(true);
                  try {
                    await api.delete(`/inventory/${deleteInfo.id}?force=true`);
                    setDeleteInfo(null);
                    setDeleteId(null);
                    load();
                  } catch (err: any) {
                    alert(err.response?.data?.message || 'Delete করা যায়নি।');
                  } finally {
                    setForceDeleting(false);
                  }
                }}
                className="flex-1 px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 font-medium">
                {forceDeleting ? 'Deleting...' : '🗑️ Force Delete করুন'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── View Modal ── */}
      <Modal isOpen={viewModal} onClose={() => setViewModal(false)} title={`Item - ${viewing?.name}`} size="lg">
        <div className="space-y-4">
          <div className="bg-gray-50 rounded-lg p-3 text-sm">
            <p className="font-semibold text-gray-800">{viewing?.name}</p>
            <p className="text-gray-500 mt-0.5">Code: {viewing?.code} &nbsp;|&nbsp; Category: {viewing?.category || '—'} &nbsp;|&nbsp; Unit: {viewing?.unit}</p>
          </div>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="flex justify-between"><span className="text-gray-500">Cost Price</span><span>{fmt(viewing?.costPrice || 0)}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Sale Price</span><span>{fmt(viewing?.salePrice || 0)}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Current Stock</span><span className="font-bold text-gray-800">{Number(viewing?.currentStock || 0).toLocaleString()} {viewing?.unit}</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Min Level</span><span>{Number(viewing?.minStockLevel || 0).toLocaleString()} {viewing?.unit}</span></div>
          </div>
          {viewing?.description && <p className="text-sm text-gray-500 border-t pt-3"><span className="font-medium">বিবরণ:</span> {viewing.description}</p>}

          {/* Attachment Section */}
          <div className="border-t pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-gray-700">📎 Image / Attachment</p>
              {!viewing?.attachmentPath && (
                <button
                  onClick={() => attachInputRef.current?.click()}
                  disabled={uploadingAttachment}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">
                  {uploadingAttachment ? 'Uploading…' : '+ Image যোগ করুন'}
                </button>
              )}
              <input ref={attachInputRef} type="file" accept="image/*,application/pdf" className="hidden"
                onChange={e => e.target.files?.[0] && handleAttachmentUpload(e.target.files[0])} />
            </div>

            {viewing?.attachmentPath ? (
              <div className="relative group">
                {viewing.attachmentPath.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                  <div className="relative">
                    <img
                      src={viewing.attachmentPath}
                      alt={viewing.attachmentName}
                      className="w-full max-h-72 object-contain rounded-xl border border-gray-200 cursor-zoom-in bg-gray-50"
                      onClick={() => setLightbox(viewing.attachmentPath)}
                    />
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => window.open(viewing.attachmentPath, '_blank')}
                        className="px-2 py-1 bg-white text-xs text-gray-700 rounded-lg shadow border border-gray-200 hover:bg-gray-50">
                        🔍 বড় দেখুন
                      </button>
                      <button
                        onClick={() => attachInputRef.current?.click()}
                        className="px-2 py-1 bg-white text-xs text-red-600 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                        🔄 Change
                      </button>
                      <button
                        onClick={handleAttachmentDelete}
                        className="px-2 py-1 bg-white text-xs text-red-500 rounded-lg shadow border border-gray-200 hover:bg-red-50">
                        🗑 Delete
                      </button>
                    </div>
                    <p className="text-xs text-gray-400 mt-1 text-center">{viewing.attachmentName}</p>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
                    <span className="text-2xl">📄</span>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-800">{viewing.attachmentName}</p>
                      <p className="text-xs text-gray-400">Document</p>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => window.open(`${API_BASE_URL}${viewing.attachmentPath}`, '_blank')}
                        className="px-2 py-1 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Open</button>
                      <button onClick={handleAttachmentDelete}
                        className="px-2 py-1 text-xs text-red-500 border border-red-200 rounded-lg hover:bg-red-50">Delete</button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div
                onClick={() => attachInputRef.current?.click()}
                className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-red-300 hover:bg-red-50 transition-colors">
                <p className="text-2xl mb-1">🖼️</p>
                <p className="text-sm text-gray-400">Click করুন বা image drag করুন</p>
                <p className="text-xs text-gray-300 mt-1">JPG, PNG, PDF — max 10MB</p>
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] p-4"
          onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Attachment" className="max-w-full max-h-full object-contain rounded-xl shadow-2xl" />
          <button className="absolute top-4 right-4 text-white text-2xl hover:text-gray-300" onClick={() => setLightbox(null)}>✕</button>
        </div>
      )}

    </div>
  );
};

export default InventoryItems;
