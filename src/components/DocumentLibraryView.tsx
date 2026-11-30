import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../api';
import {
  DocumentChunkPreview,
  DocumentRecord,
  StructuredSummaryPayload,
} from '../types';
import { SummaryExportModal } from './SummaryExportModal';

interface DocumentLibraryViewProps {
  documents: DocumentRecord[];
  onRefresh: () => Promise<void>;
  onLoadSample: () => Promise<void>;
  sampleLoading: boolean;
  onProgressUpdated?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentLibraryView: React.FC<DocumentLibraryViewProps> = ({
  documents,
  onRefresh,
  onLoadSample,
  sampleLoading,
  onProgressUpdated,
}) => {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadLog, setUploadLog] = useState<
    Array<{ filename: string; status: string; message: string }>
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [previewChunks, setPreviewChunks] = useState<DocumentChunkPreview[]>([]);
  const [previewTab, setPreviewTab] = useState<'text' | 'chunks'>('text');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryTitle, setSummaryTitle] = useState('');
  const [summaryData, setSummaryData] = useState<StructuredSummaryPayload | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryXp, setSummaryXp] = useState<number | undefined>(undefined);
  const [summaryDocId, setSummaryDocId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setErrorMsg(null);
    setUploadLog([]);
    try {
      const res = await api.uploadDocuments(Array.from(files));
      setUploadLog(res.results);
      await onRefresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handlePreview = async (doc: DocumentRecord) => {
    setPreviewDoc(doc);
    setPreviewTab('text');
    setLoadingPreview(true);
    try {
      const res = await api.previewDocument(doc.id);
      setPreviewText(res.previewText);
      setPreviewChunks(res.chunks);
    } catch (e) {
      setPreviewText(
        e instanceof Error ? e.message : 'Failed to extract preview text.'
      );
      setPreviewChunks([]);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleReindex = async (id: string) => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      await api.reindexDocument(id);
      await onRefresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Re-index failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      await api.deleteDocument(id);
      await onRefresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSummarize = async (doc: DocumentRecord) => {
    setSummaryOpen(true);
    setSummaryTitle(doc.original_filename);
    setSummaryDocId(doc.id);
    setSummaryData(null);
    setSummaryError(null);
    setSummaryXp(undefined);
    setSummaryLoading(true);
    try {
      const res = await api.summarizeDocument(doc.id);
      setSummaryData(res.summary);
      if (res.xpResult?.xpAwarded) {
        setSummaryXp(res.xpResult.xpAwarded);
        onProgressUpdated?.();
      }
    } catch (e) {
      setSummaryError(e instanceof Error ? e.message : 'Failed to summarize document.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const filteredDocs = documents.filter((d) =>
    d.original_filename.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Drag and Drop Upload Panel */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging
            ? 'border-[#7C3AED] bg-[#7C3AED]/10'
            : 'border-slate-300 dark:border-[#2B2347] bg-white dark:bg-[#0E0C17]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <UploadCloud className="w-10 h-10 text-[#7C3AED] dark:text-[#A78BFA] mx-auto mb-3" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Upload Course Materials &amp; Notes
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto">
          Drag and drop lecture notes, PDF textbooks (including scanned OCR PDFs), slides, or handwritten note images. Supported formats: PDF, DOCX, PPTX, TXT, Markdown, PNG, JPG, WEBP (max 25 MB, SHA-256 duplicate protection).
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="px-4 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            {uploading ? 'Parsing & Generating Embeddings...' : 'Select Files to Upload'}
          </button>
          <button
            type="button"
            disabled={sampleLoading}
            onClick={onLoadSample}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-white dark:bg-[#141122] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B1630] transition-colors cursor-pointer disabled:opacity-60"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {sampleLoading ? 'Indexing Sample Pack...' : 'Load Sample OS & DBMS Notes'}
          </button>
        </div>

        {uploadLog.length > 0 && (
          <div className="mt-5 max-w-xl mx-auto text-left divide-y divide-slate-100 dark:divide-[#1E1833] rounded-lg border border-slate-200 dark:border-[#241E3A] bg-slate-50 dark:bg-[#0A0812] px-4 py-2">
            {uploadLog.map((item, idx) => (
              <div key={idx} className="py-2 flex items-start justify-between gap-3 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  {item.filename}
                </span>
                <span
                  className={
                    item.status === 'indexed'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : item.status === 'duplicate'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                  }
                >
                  {item.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Document Table */}
      <section className="rounded-xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#241E3A] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Indexed Documents ({documents.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Deleting a document permanently removes its SQLite chunks, embeddings, and stored file.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter documents..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B2347] bg-slate-50 dark:bg-[#141122] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
            />
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center">
            <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {documents.length === 0
                ? 'No documents uploaded yet.'
                : 'No documents match your filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#241E3A] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-4">Format</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Pages</th>
                  <th className="py-3 px-4 text-right">Chunks</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E1833] text-xs">
                {filteredDocs.map((doc) => (
                  <tr
                    key={doc.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#141122] transition-colors"
                  >
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {doc.original_filename}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                        Uploaded {new Date(doc.upload_timestamp).toLocaleString()} · SHA-256:{' '}
                        {doc.file_hash.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {doc.file_type.toUpperCase()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {formatBytes(doc.file_size)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {doc.total_pages}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {doc.total_chunks}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {doc.processing_status === 'indexed' ? 'Indexed' : doc.processing_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSummarize(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#7C3AED]/40 bg-[#7C3AED]/10 hover:bg-[#7C3AED]/20 text-[#7C3AED] dark:text-[#C4B5FD] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Summarize
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreview(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2B2347] hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview
                        </button>
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => handleReindex(doc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-[#2B2347] hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Re-index
                        </button>
                        <button
                          type="button"
                          disabled={busyId === doc.id}
                          onClick={() => handleDelete(doc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Extracted Text & Chunk Inspector Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] rounded-2xl border border-slate-200 dark:border-[#241E3A] bg-white dark:bg-[#0E0C17] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#241E3A] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {previewDoc.original_filename}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {previewDoc.total_pages} pages · {previewDoc.total_chunks} indexed chunks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1B1630] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-[#241E3A] flex items-center gap-2 bg-slate-50 dark:bg-[#0A0812]">
              <button
                type="button"
                onClick={() => setPreviewTab('text')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  previewTab === 'text'
                    ? 'bg-white dark:bg-[#1B1630] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Extracted Page Text
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('chunks')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  previewTab === 'chunks'
                    ? 'bg-white dark:bg-[#1B1630] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Indexed Chunks ({previewChunks.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {loadingPreview ? (
                <div className="h-40 rounded-lg bg-slate-100 dark:bg-[#141122] animate-pulse" />
              ) : previewTab === 'text' ? (
                <pre className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
                  {previewText}
                </pre>
              ) : (
                <div className="space-y-3">
                  {previewChunks.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-lg border border-slate-200 dark:border-[#241E3A] p-3.5 bg-slate-50/70 dark:bg-[#141122]"
                    >
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mb-1.5 tabular-nums">
                        Chunk #{ch.chunk_index + 1} · Page {ch.page_number} · Section:{' '}
                        {ch.section_name} · {ch.chunk_text.length} chars
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {ch.chunk_text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <SummaryExportModal
        open={summaryOpen}
        title={summaryTitle}
        summary={summaryData}
        loading={summaryLoading}
        error={summaryError}
        xpAwarded={summaryXp}
        sourceType="document_summary"
        sourceId={summaryDocId}
        onClose={() => setSummaryOpen(false)}
        onSavedToNotes={() => onProgressUpdated?.()}
      />
    </div>
  );
};
