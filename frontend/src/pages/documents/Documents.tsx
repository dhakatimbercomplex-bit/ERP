import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Folder, FolderOpen, FileText, FileImage, File, Upload,
  Plus, Trash2, Download, ChevronRight, Home, Edit2, X, Move,
} from 'lucide-react';
import api, { API_BASE_URL } from '../../api/axios';

interface DocFolder { id: number; name: string; parentId: number | null; _count?: { documents: number }; children?: DocFolder[]; }
interface Document  { id: number; name: string; fileName: string; fileType: string; fileSize: number; folderId: number | null; notes?: string; createdAt: string; folder?: { name: string }; }

const fmtSize = (b: number) => b < 1024 ? `${b} B` : b < 1024**2 ? `${(b/1024).toFixed(1)} KB` : `${(b/1024**2).toFixed(1)} MB`;
const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-GB');

function FileIcon({ type, size = 20 }: { type: string; size?: number }) {
  if (type.startsWith('image/')) return <FileImage size={size} className="text-green-500" />;
  if (type === 'application/pdf') return <FileText size={size} className="text-red-500" />;
  if (type.includes('word') || type.includes('document')) return <FileText size={size} className="text-red-500" />;
  if (type.includes('sheet') || type.includes('excel')) return <FileText size={size} className="text-green-600" />;
  return <File size={size} className="text-gray-400" />;
}

export default function Documents() {
  const [folders,      setFolders]      = useState<DocFolder[]>([]);
  const [documents,    setDocuments]    = useState<Document[]>([]);
  const [currentFolder, setCurrentFolder] = useState<number | null | 'root'>(null);
  const [breadcrumb,   setBreadcrumb]   = useState<{ id: number | null; name: string }[]>([{ id: null, name: 'Home' }]);
  const [loading,      setLoading]      = useState(false);
  const [uploading,    setUploading]    = useState(false);

  // modals
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameFolder,  setRenameFolder]  = useState<DocFolder | null>(null);
  const [renameName,    setRenameName]    = useState('');
  const [moveDoc,       setMoveDoc]       = useState<Document | null>(null);
  const [moveFolderId,  setMoveFolderId]  = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, dRes] = await Promise.all([
        api.get('/documents/folders'),
        api.get('/documents', { params: currentFolder === null ? {} : { folderId: currentFolder ?? 'root' } }),
      ]);
      setFolders(fRes.data);
      setDocuments(dRes.data);
    } finally { setLoading(false); }
  }, [currentFolder]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Current folder's subfolders
  const subFolders = folders.filter(f => f.parentId === (currentFolder === null ? null : currentFolder === 'root' ? null : currentFolder));

  const openFolder = (folder: DocFolder) => {
    setCurrentFolder(folder.id);
    setBreadcrumb(prev => [...prev, { id: folder.id, name: folder.name }]);
  };

  const goTo = (idx: number) => {
    const crumb = breadcrumb[idx];
    setBreadcrumb(prev => prev.slice(0, idx + 1));
    setCurrentFolder(crumb.id);
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await api.post('/documents/folders', {
      name: newFolderName.trim(),
      parentId: currentFolder === null ? null : currentFolder,
    });
    setNewFolderName(''); setShowNewFolder(false);
    loadAll();
  };

  const handleRenameFolder = async () => {
    if (!renameFolder || !renameName.trim()) return;
    await api.put(`/documents/folders/${renameFolder.id}`, { name: renameName.trim() });
    setRenameFolder(null); loadAll();
  };

  const handleDeleteFolder = async (f: DocFolder) => {
    if (!window.confirm(`"${f.name}" folder এবং এর সব document মুছে যাবে। নিশ্চিত?`)) return;
    await api.delete(`/documents/folders/${f.id}`);
    loadAll();
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('name', file.name);
        if (currentFolder !== null && currentFolder !== 'root') fd.append('folderId', String(currentFolder));
        await api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      loadAll();
    } finally { setUploading(false); }
  };

  const handleDownload = (doc: Document) => {
    window.open(`${API_BASE_URL}/documents/${doc.id}/download`, '_blank');
  };

  const handleDeleteDoc = async (doc: Document) => {
    if (!window.confirm(`"${doc.name}" মুছে ফেলবেন?`)) return;
    await api.delete(`/documents/${doc.id}`);
    loadAll();
  };

  const handleMove = async () => {
    if (!moveDoc) return;
    await api.put(`/documents/${moveDoc.id}/move`, {
      folderId: moveFolderId === '' ? null : Number(moveFolderId),
    });
    setMoveDoc(null); loadAll();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    handleUpload(e.dataTransfer.files);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Documents</h1>
          <p className="text-sm text-gray-500 mt-0.5">ফাইল ও নথিপত্র সংরক্ষণ করুন</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowNewFolder(true)}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
            <Plus size={15}/> New Folder
          </button>
          <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
            <Upload size={15}/> {uploading ? 'Uploading…' : 'Upload'}
          </button>
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={e => handleUpload(e.target.files)} />
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-1 text-sm text-gray-500 flex-wrap">
        {breadcrumb.map((crumb, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <ChevronRight size={14} className="text-gray-300" />}
            <button
              onClick={() => goTo(idx)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md hover:bg-gray-100 transition-colors ${idx === breadcrumb.length - 1 ? 'text-gray-900 font-semibold' : 'hover:text-gray-700'}`}>
              {idx === 0 && <Home size={13}/>} {crumb.name}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Drop zone + content */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`min-h-64 rounded-xl border-2 border-dashed transition-colors ${dragOver ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-white'} p-5`}>

        {dragOver && (
          <div className="flex flex-col items-center justify-center h-40 text-red-500">
            <Upload size={36} className="mb-2"/>
            <p className="font-medium">এখানে ছেড়ে দিন</p>
          </div>
        )}

        {!dragOver && (
          <>
            {/* Folders */}
            {subFolders.length > 0 && (
              <div className="mb-5">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Folders</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {subFolders.map(f => (
                    <div key={f.id} className="group relative">
                      <div
                        onDoubleClick={() => openFolder(f)}
                        onClick={() => openFolder(f)}
                        className="flex flex-col items-center p-3 rounded-xl hover:bg-amber-50 cursor-pointer transition-colors border border-transparent hover:border-amber-200">
                        <FolderOpen size={40} className="text-amber-400 mb-2"/>
                        <p className="text-xs text-center text-gray-700 font-medium leading-tight line-clamp-2">{f.name}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{f._count?.documents ?? 0} files</p>
                      </div>
                      {/* Actions */}
                      <div className="absolute top-1 right-1 hidden group-hover:flex gap-0.5">
                        <button onClick={e => { e.stopPropagation(); setRenameFolder(f); setRenameName(f.name); }}
                          className="p-1 rounded bg-white shadow text-gray-400 hover:text-red-600"><Edit2 size={11}/></button>
                        <button onClick={e => { e.stopPropagation(); handleDeleteFolder(f); }}
                          className="p-1 rounded bg-white shadow text-gray-400 hover:text-red-600"><Trash2 size={11}/></button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Documents */}
            {documents.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Files ({documents.length})</p>
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100">
                      <tr>
                        {['নাম', 'ধরন', 'সাইজ', 'তারিখ', ''].map(h => (
                          <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {documents.map(doc => (
                        <tr key={doc.id} className="hover:bg-gray-50 group">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <FileIcon type={doc.fileType} size={18}/>
                              <span className="font-medium text-gray-800">{doc.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-gray-400 text-xs">{doc.fileType.split('/')[1]?.toUpperCase() || doc.fileType}</td>
                          <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{fmtSize(doc.fileSize)}</td>
                          <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{fmtDate(doc.createdAt)}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => handleDownload(doc)}
                                className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600" title="Download">
                                <Download size={14}/>
                              </button>
                              <button onClick={() => { setMoveDoc(doc); setMoveFolderId(doc.folderId ? String(doc.folderId) : ''); }}
                                className="p-1.5 rounded-lg hover:bg-yellow-50 text-gray-400 hover:text-yellow-600" title="Move">
                                <Move size={14}/>
                              </button>
                              <button onClick={() => handleDeleteDoc(doc)}
                                className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600" title="Delete">
                                <Trash2 size={14}/>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {subFolders.length === 0 && documents.length === 0 && !loading && (
              <div className="flex flex-col items-center justify-center h-48 text-gray-400">
                <Folder size={44} className="mb-3 opacity-30"/>
                <p className="text-sm">এই folder-এ কিছু নেই</p>
                <p className="text-xs mt-1">File drag করুন বা Upload button ব্যবহার করুন</p>
              </div>
            )}
          </>
        )}
      </div>

      {/* New Folder Modal */}
      {showNewFolder && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-80 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-800">New Folder</h3>
              <button onClick={() => setShowNewFolder(false)}><X size={18} className="text-gray-400"/></button>
            </div>
            <input autoFocus value={newFolderName} onChange={e => setNewFolderName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleCreateFolder()}
              placeholder="Folder নাম লিখুন"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-red-500"/>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowNewFolder(false)} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg">Cancel</button>
              <button onClick={handleCreateFolder} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Create</button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Folder Modal */}
      {renameFolder && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-80 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-800">Folder Rename</h3>
              <button onClick={() => setRenameFolder(null)}><X size={18} className="text-gray-400"/></button>
            </div>
            <input autoFocus value={renameName} onChange={e => setRenameName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleRenameFolder()}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-red-500"/>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setRenameFolder(null)} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg">Cancel</button>
              <button onClick={handleRenameFolder} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Move Document Modal */}
      {moveDoc && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-96 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-800">Move: {moveDoc.name}</h3>
              <button onClick={() => setMoveDoc(null)}><X size={18} className="text-gray-400"/></button>
            </div>
            <select value={moveFolderId} onChange={e => setMoveFolderId(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-red-500">
              <option value="">— Root (কোনো folder নয়) —</option>
              {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setMoveDoc(null)} className="px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-lg">Cancel</button>
              <button onClick={handleMove} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Move</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
