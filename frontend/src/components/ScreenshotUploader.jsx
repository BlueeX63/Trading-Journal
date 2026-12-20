import { useRef, useState } from 'react';
import { Upload, Trash2, RefreshCw, Image as ImageIcon, Maximize2, X } from 'lucide-react';
import { SCREENSHOT_CATEGORIES } from '../utils/format.js';
import { apiRequest } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';

export default function ScreenshotUploader({
  tradeId = null,
  screenshots = [],
  pendingFiles = [],
  onPendingChange = null,
  onUploaded = null,
  onDeleted = null,
  readOnly = false,
}) {
  const { notify } = useApp();
  const [selectedCategory, setSelectedCategory] = useState('before_entry');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);
  const [replacingId, setReplacingId] = useState(null);

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    e.target.value = '';

    // Before trade is created, queue locally with object URL preview
    if (!tradeId && onPendingChange) {
      const additions = files.map((file) => ({
        tempId: `${Date.now()}-${Math.random()}`,
        file,
        category: selectedCategory,
        caption,
        previewUrl: URL.createObjectURL(file),
      }));
      onPendingChange([...pendingFiles, ...additions]);
      setCaption('');
      return;
    }

    setUploading(true);
    try {
      for (const file of files) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', selectedCategory);
        if (caption) fd.append('caption', caption);
        const res = await apiRequest(`/api/trades/${tradeId}/screenshots`, {
          method: 'POST',
          body: fd,
        });
        onUploaded?.(res.data);
      }
      setCaption('');
      notify('Screenshot uploaded');
    } catch (err) {
      notify(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !replacingId || !tradeId) return;
    setUploading(true);
    try {
      const existing = screenshots.find((s) => s.id === replacingId);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', existing?.category || 'entry');
      if (existing?.caption) fd.append('caption', existing.caption);
      const res = await apiRequest(`/api/trades/${tradeId}/screenshots/${replacingId}`, {
        method: 'PUT',
        body: fd,
      });
      onUploaded?.(res.data, replacingId);
      notify('Screenshot replaced');
    } catch (err) {
      notify(err.message || 'Replace failed', 'error');
    } finally {
      setUploading(false);
      setReplacingId(null);
    }
  };

  const handleDelete = async (shot) => {
    if (!tradeId) return;
    try {
      await apiRequest(`/api/trades/${tradeId}/screenshots/${shot.id}`, { method: 'DELETE' });
      onDeleted?.(shot.id);
      notify('Screenshot removed');
    } catch (err) {
      notify(err.message || 'Delete failed', 'error');
    }
  };

  const removePending = (tempId) => {
    if (!onPendingChange) return;
    const item = pendingFiles.find((p) => p.tempId === tempId);
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    onPendingChange(pendingFiles.filter((p) => p.tempId !== tempId));
  };

  const allItems = [
    ...screenshots.map((s) => ({ ...s, isPending: false, displayUrl: s.url })),
    ...pendingFiles.map((p) => ({
      id: p.tempId,
      category: p.category,
      caption: p.caption,
      original_filename: p.file.name,
      isPending: true,
      displayUrl: p.previewUrl,
    })),
  ];

  const catLabel = (key) => SCREENSHOT_CATEGORIES.find((c) => c.key === key)?.label || key;

  return (
    <div className="space-y-4">
      {!readOnly && (
        <div className="border border-line bg-surface/60 p-3 rounded-xs flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="w-full sm:w-44">
            <label className="ej-label">Category</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="ej-select"
            >
              {SCREENSHOT_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="ej-label">Caption (optional)</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="e.g. M5 CHoCH confirmation after London sweep"
              className="ej-input"
            />
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            onChange={handleFileSelect}
            className="hidden"
          />
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleReplaceSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="ej-btn-secondary shrink-0 h-[32px]"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? 'Uploading…' : 'Upload Chart'}</span>
          </button>
        </div>
      )}

      {allItems.length === 0 ? (
        <div className="border border-dashed border-line py-7 flex flex-col items-center justify-center text-muted text-[12px] rounded-xs">
          <ImageIcon className="w-4 h-4 mb-1.5 opacity-60" />
          <span>No screenshots attached</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {allItems.map((item) => (
            <div
              key={item.id}
              className="group border border-line bg-surface rounded-xs overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-bg overflow-hidden">
                <img
                  src={item.displayUrl}
                  alt={item.caption || catLabel(item.category)}
                  className="w-full h-full object-cover cursor-pointer"
                  onClick={() => setLightbox(item)}
                />
                <div className="absolute top-2 left-2 bg-bg/85 border border-line px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-ink">
                  {catLabel(item.category)}
                  {item.isPending ? ' · Pending' : ''}
                </div>
                <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setLightbox(item)}
                    className="p-1 bg-bg/85 border border-line text-ink hover:border-gold rounded-xs"
                    title="View fullscreen"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>
                  {!readOnly && !item.isPending && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingId(item.id);
                        replaceInputRef.current?.click();
                      }}
                      className="p-1 bg-bg/85 border border-line text-ink hover:border-gold rounded-xs"
                      title="Replace image"
                    >
                      <RefreshCw className="w-3 h-3" />
                    </button>
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => (item.isPending ? removePending(item.id) : handleDelete(item))}
                      className="p-1 bg-bg/85 border border-line text-loss hover:bg-loss/20 rounded-xs"
                      title="Delete screenshot"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              {(item.caption || item.original_filename) && (
                <div className="px-2.5 py-1.5 border-t border-line/70 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-ink truncate">{item.caption || item.original_filename}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="max-w-5xl w-full bg-surface border border-line rounded-xs overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-line">
              <div className="flex items-center gap-2 text-[12px]">
                <span className="font-mono uppercase text-gold text-[10.5px]">
                  {catLabel(lightbox.category)}
                </span>
                <span className="text-ink">{lightbox.caption || lightbox.original_filename}</span>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="text-muted hover:text-ink p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-bg p-2 flex items-center justify-center max-h-[82vh] overflow-auto">
              <img
                src={lightbox.displayUrl}
                alt={lightbox.caption || 'Trade screenshot'}
                className="max-h-[78vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
