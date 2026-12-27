import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Image, Folder, Upload, Plus, Trash2, X, Maximize, Download,
  Image as ImageIcon, FileImage, FileText,
} from 'lucide-react';
import api, { API_BASE_URL } from '../../api/axios';

const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

interface Document {
  id: number;
  name: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  folderId: number | null;
  notes?: string;
  createdAt: string;
}

const fmtSize = (b: number) => b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`;
const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-GB');
const FILE_URL = (fileName: string) => `${API_BASE_URL.replace(/\/api$/, '')}/uploads/documents/${fileName}`;

const isImage = (fileType: string) => fileType.startsWith('image/');
const docIcon = (fileType: string) => {
  if (fileType === 'application/pdf') return <FileText size={32} className="text-red-500" />;
  if (fileType.includes('word') || fileType === 'application/msword') return <FileText size={32} className="text-blue-500" />;
  return <FileImage size={32} className="text-gray-400" />;
};

export default function ImageGallery() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<Document | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents');
      setDocuments(res.data as Document[]);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        alert(`"${file.name}" এটি সাপোর্টেড ফাইল নয়। শুধু ছবি, PDF এবং DOC ফাইল আপলোড করা যাবে।`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        alert(`"${file.name}" খুব বড় (সর্বোচ্চ ১০ MB)`);
        continue;
      }
    }
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (!ALLOWED_TYPES.includes(file.type) || file.size > 10 * 1024 * 1024) continue;
        const fd = new FormData();
        fd.append('file', file);
        fd.append('name', file.name);
        await api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      loadFiles();
    } finally { setUploading(false); }
  };

  const handleDelete = async (doc: Document) => {
    if (!window.confirm(`"${doc.name}" ফাইলটা মুছে ফেলবেন?`)) return;
    await api.delete(`/documents/${doc.id}`);
    setPreview(preview?.id === doc.id ? null : preview);
    loadFiles();
  };

  const handleDownload = (doc: Document) => {
    window.open(`${API_BASE_URL}/documents/${doc.id}/download`, '_blank');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">File Gallery</h1>
          <p className="text-sm text-gray-500 mt-0.5">ছবি, PDF ও ডকুমেন্ট আপলোড, প্রিভিউ ও সংরক্ষণ করুন</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => fileInputRef.current?.click()} disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 text-sm disabled:opacity-50">
            <Upload size={15} /> {uploading ? 'Uploading…' : 'Upload File'}
          </button>
          <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.svg,.pdf,.doc,.docx" multiple className="hidden"
            onChange={e => handleUpload(e.target.files)} />
        </div>
      </div>

      <div
        onDragOver={e => { e.preventDefault(); }}
        onDrop={e => { e.preventDefault(); handleUpload(e.dataTransfer.files); }}
        className="rounded-xl border-2 border-dashed border-gray-200 bg-white p-6 min-h-[400px]">
        {loading && <p className="text-gray-500">লোড হচ্ছে…</p>}

        {!loading && documents.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 text-gray-400">
            <Image size={48} className="mb-3 opacity-30" />
            <p className="text-sm">এখনো কোনো ফাইল নেই</p>
            <p className="text-xs mt-1">Upload বাটনে ক্লিক করে ফাইল যোগ করুন</p>
          </div>
        )}

        {!loading && documents.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {documents.map(doc => (
              <div key={doc.id} className="group relative rounded-xl border border-gray-100 bg-white overflow-hidden hover:shadow-md transition">
                <button
                  onClick={() => setPreview(doc)}
                  className="block aspect-[4/3] w-full relative bg-gray-100">
                  {isImage(doc.fileType) ? (
                    <img
                      src={FILE_URL(doc.fileName)}
                      alt={doc.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      {docIcon(doc.fileType)}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition flex items-center justify-center opacity-0 group-hover:opacity-100">
                    <Maximize size={20} className="text-white" />
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/70 to-transparent">
                    <span className="text-xs text-white truncate">{doc.name}</span>
                  </div>
                </button>
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={(e) => { e.stopPropagation(); handleDownload(doc); }}
                    className="p-1.5 rounded bg-white/90 text-gray-600 hover:bg-red-50 hover:text-red-600" title="Download">
                    <Download size={13} />
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); handleDelete(doc); }}
                    className="p-1.5 rounded bg-white/90 text-gray-600 hover:bg-red-50 hover:text-red-600" title="Delete">
                    <Trash2 size={13} />
                  </button>
                </div>
                <p className="px-2 pt-1 text-xs text-gray-500 truncate">{doc.name}</p>
                <p className="px-2 pb-2 text-xs text-gray-400">{fmtSize(doc.fileSize)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {preview && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
              <h3 className="font-semibold text-gray-800">{preview.name}</h3>
              <button onClick={() => setPreview(null)}><X size={20} className="text-gray-400 hover:text-red-600" /></button>
            </div>
            <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
              {isImage(preview.fileType) ? (
                <img src={FILE_URL(preview.fileName)} alt={preview.name}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg border border-gray-100"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              ) : (
                <div className="flex flex-col items-center justify-center h-full max-h-[70vh]">
                  {docIcon(preview.fileType)}
                  <span className="mt-4 text-sm text-gray-500">{preview.fileType.split('/').pop()?.toUpperCase()}</span>
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-gray-100 bg-gray-50">
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-500">{fmtSize(preview.fileSize)}</span>
                <span className="text-gray-500">{fmtDate(preview.createdAt)}</span>
              </div>
              <div className="flex gap-2 mt-3">
                <button onClick={() => handleDownload(preview)}
                  className="flex items-center gap-2 px-3 py-1.5 border border-gray-300 rounded-lg text-gray-700 text-sm hover:bg-gray-100">
                  <Download size={14} /> Download
                </button>
                <button onClick={() => handleDelete(preview)}
                  className="px-3 py-1.5 rounded-lg text-sm text-red-600 hover:bg-red-50 border border-red-100">
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
