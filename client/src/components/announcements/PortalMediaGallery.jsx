import React, { useRef, useState } from 'react';
import {
  Image as ImageIcon, Video, FileText, Paperclip, UploadCloud, Camera,
  X, Download, ExternalLink, Maximize2, Loader2, Film,
} from 'lucide-react';
import api from '../../api/axios';
import {
  normalizeFileUrl,
  isImageDocument,
  isVideoDocument,
  isPdfDocument,
  formatFileSize,
  getFileNameFromUrl,
} from '../../utils/fileUrl';

function getFileExtLabel(name = '', mime = '') {
  const m = String(name).match(/\.([a-z0-9]+)$/i);
  if (m) return m[1].toUpperCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('video')) return 'VIDEO';
  if (mime.includes('image')) return 'IMG';
  return 'FILE';
}

export function PortalMediaUploader({
  attachments = [],
  onChange,
  disabled = false,
}) {
  const anyFileRef = useRef(null);
  const photoRef = useRef(null);
  const videoRef = useRef(null);
  const cameraRef = useRef(null);

  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const uploadFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      Array.from(fileList).forEach((f) => formData.append('files', f));
      const res = await api.post('/upload/media', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (Array.isArray(res.data?.files)) {
        onChange([...attachments, ...res.data.files]);
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || 'Upload failed. Max 50 MB per file.');
    } finally {
      setUploading(false);
      [anyFileRef, photoRef, videoRef, cameraRef].forEach((r) => {
        if (r.current) r.current.value = '';
      });
    }
  };

  const removeAt = (idx) => {
    onChange(attachments.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2.5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (!disabled && !uploading) uploadFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed px-4 py-4 text-center transition ${
          dragOver
            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
            : 'border-ink-200 dark:border-[#1e3a73] bg-ink-50/50 dark:bg-[#050e24] hover:border-blue-400'
        }`}
      >
        {uploading ? (
          <div className="flex items-center justify-center gap-2 py-2 text-xs font-bold text-blue-600 dark:text-blue-300">
            <Loader2 size={18} className="animate-spin" />
            <span>Uploading media to persistent storage…</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-col items-center gap-1">
              <UploadCloud size={22} className="text-blue-500" />
              <p className="text-xs font-bold text-ink-800 dark:text-slate-200">
                Attach Photos, Videos, or Documents
              </p>
              <p className="text-[11px] text-ink-400">
                Drag &amp; drop or choose below · JPG, PNG, MP4, WEBM, MOV, PDF, Word, Excel (up to 50 MB)
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={disabled}
                onClick={() => photoRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition"
              >
                <ImageIcon size={13} /> Add Photo
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => videoRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition"
              >
                <Video size={13} /> Add Video
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => anyFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition"
              >
                <Paperclip size={13} /> Attach File / PDF
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => cameraRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0d1c45] px-3 py-1.5 text-xs font-semibold text-ink-700 dark:text-slate-200 hover:bg-ink-100 transition"
              >
                <Camera size={13} /> Camera
              </button>
            </div>
          </div>
        )}

        <input
          ref={photoRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
        <input
          ref={videoRef}
          type="file"
          multiple
          accept="video/mp4,video/webm,video/quicktime,video/ogg,video/*"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
        <input
          ref={anyFileRef}
          type="file"
          multiple
          accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.zip"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => uploadFiles(e.target.files)}
        />
      </div>

      {uploadError && (
        <p className="text-xs font-semibold text-rose-600">{uploadError}</p>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att, idx) => {
            const url = normalizeFileUrl(att.url || '');
            const isImg = isImageDocument(url, att.mimeType);
            const isVid = isVideoDocument(url, att.mimeType);
            const name = att.name || getFileNameFromUrl(url, `File-${idx + 1}`);
            return (
              <div
                key={`${att.url}-${idx}`}
                className="group relative flex items-center gap-2 rounded-xl border border-ink-200 dark:border-[#1e3a73] bg-white dark:bg-[#0b183d] px-2.5 py-1.5 text-xs shadow-2xs max-w-[240px]"
              >
                {isImg ? (
                  <img src={url} alt={name} className="h-8 w-8 rounded-lg object-cover shrink-0" />
                ) : isVid ? (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                    <Film size={15} />
                  </span>
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                    <FileText size={15} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-800 dark:text-slate-100">{name}</p>
                  <p className="text-[10px] text-ink-400">{formatFileSize(att.size) || getFileExtLabel(name, att.mimeType)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeAt(idx)}
                  className="rounded-full p-1 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Remove attachment"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PortalMediaGallery({ attachments = [], compact = false }) {
  const [lightboxImg, setLightboxImg] = useState(null);

  if (!Array.isArray(attachments) || attachments.length === 0) return null;

  const images = [];
  const videos = [];
  const files = [];

  attachments.forEach((att, idx) => {
    const safeUrl = normalizeFileUrl(att?.url || '');
    if (!safeUrl) return;
    const item = {
      ...att,
      safeUrl,
      displayName: att.name || getFileNameFromUrl(safeUrl, `Attachment-${idx + 1}`),
    };
    if (isImageDocument(safeUrl, att.mimeType)) images.push(item);
    else if (isVideoDocument(safeUrl, att.mimeType)) videos.push(item);
    else files.push(item);
  });

  return (
    <div className="space-y-2.5 pt-1">
      {/* Photo Grid */}
      {images.length > 0 && (
        <div
          className={`grid gap-2 ${
            images.length === 1
              ? 'grid-cols-1 max-w-md'
              : images.length === 2
                ? 'grid-cols-2 max-w-xl'
                : 'grid-cols-2 sm:grid-cols-3'
          }`}
        >
          {images.map((img, i) => (
            <button
              key={`${img.safeUrl}-${i}`}
              type="button"
              onClick={() => setLightboxImg(img)}
              className={`group relative overflow-hidden rounded-xl border border-black/10 dark:border-white/15 bg-black/5 text-left ${
                compact ? 'h-28' : images.length === 1 ? 'h-56' : 'h-36'
              }`}
            >
              <img
                src={img.safeUrl}
                alt={img.displayName}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                loading="lazy"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-end justify-between p-2 text-[11px] font-semibold text-white">
                <span className="truncate pr-2">{img.displayName}</span>
                <Maximize2 size={13} className="shrink-0" />
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Video Players */}
      {videos.length > 0 && (
        <div className={`grid gap-2.5 ${videos.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-xl'}`}>
          {videos.map((vid, i) => (
            <div
              key={`${vid.safeUrl}-${i}`}
              className="overflow-hidden rounded-2xl border border-violet-200/80 dark:border-violet-500/35 bg-slate-950 shadow-sm"
            >
              <video
                controls
                preload="metadata"
                playsInline
                src={vid.safeUrl}
                className={`w-full bg-black ${compact ? 'max-h-48' : 'max-h-72'}`}
              />
              <div className="flex items-center justify-between gap-2 bg-slate-900/95 px-3 py-1.5 text-[11px] text-slate-200">
                <span className="inline-flex items-center gap-1.5 truncate font-semibold">
                  <Film size={12} className="text-violet-400 shrink-0" />
                  <span className="truncate">{vid.displayName}</span>
                </span>
                <a
                  href={vid.safeUrl}
                  download={vid.displayName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 shrink-0 text-violet-300 hover:text-white font-semibold"
                >
                  <Download size={12} /> Save
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Documents / PDFs / Spreadsheets / Archives */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => {
            const isPdf = isPdfDocument(f.safeUrl, f.mimeType);
            const ext = getFileExtLabel(f.displayName, f.mimeType);
            return (
              <div
                key={`${f.safeUrl}-${i}`}
                className="flex items-center gap-2.5 rounded-xl border border-ink-200/80 dark:border-[#1e3a73] bg-white/90 dark:bg-[#091638] px-3 py-2 text-xs shadow-2xs max-w-full sm:max-w-xs"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-black ${
                    isPdf
                      ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                  }`}
                >
                  {ext.slice(0, 4)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink-800 dark:text-slate-100">{f.displayName}</p>
                  {f.size > 0 && (
                    <p className="text-[10px] text-ink-400">{formatFileSize(f.size)}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={f.safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-white/10"
                    title="Open file"
                  >
                    <ExternalLink size={13} />
                  </a>
                  <a
                    href={f.safeUrl}
                    download={f.displayName}
                    className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-white/10"
                    title="Download file"
                  >
                    <Download size={13} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex w-full items-center justify-between text-white text-xs">
              <span className="truncate font-bold">{lightboxImg.displayName}</span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImg.safeUrl}
                  download={lightboxImg.displayName}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 font-semibold"
                >
                  <Download size={13} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImg(null)}
                  className="rounded-lg bg-white/15 hover:bg-white/25 p-1.5"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <img
              src={lightboxImg.safeUrl}
              alt={lightboxImg.displayName}
              className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
