import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { isCloudAdminConnected } from '../lib/clientStore';
import { formatBytes } from '../lib/clientTools';
import {
  SCHEME_FORM_CATEGORIES,
  SchemeFormRecord,
  deleteSchemeForm,
  downloadSchemeForm,
  fetchSchemeForms,
  updateSchemeFormMeta,
  uploadSchemeForm,
} from '../lib/schemeFormsStore';

export function SchemeFormsManager({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const [forms, setForms] = useState<SchemeFormRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloudReady, setCloudReady] = useState(() => isCloudAdminConnected());

  // Upload form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(SCHEME_FORM_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<string>(SCHEME_FORM_CATEGORIES[0]);
  const [editDesc, setEditDesc] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadForms = useCallback(async () => {
    setLoading(true);
    setCloudReady(isCloudAdminConnected());
    try {
      const list = await fetchSchemeForms();
      setForms(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadForms();
  }, [loadForms]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setProgressMsg('');
    if (!title.trim()) {
      setFeedback({ type: 'err', text: 'ফর্মের নাম দিন (যেমন: অন্নপূর্ণা প্রকল্প ফর্ম)।' });
      return;
    }
    if (!file && !externalUrl.trim()) {
      setFeedback({ type: 'err', text: 'একটি PDF / ছবি ফাইল আপলোড করুন অথবা ডাউনলোড লিংক দিন।' });
      return;
    }

    setUploading(true);
    try {
      await uploadSchemeForm({
        title,
        category,
        description,
        file,
        externalUrl,
        onProgress: setProgressMsg,
      });
      setTitle('');
      setDescription('');
      setFile(null);
      setExternalUrl('');
      setFeedback({ type: 'ok', text: 'ফর্ম সফলভাবে আপলোড হয়েছে! লগইন করা সব ইউজার এখন এটি দেখতে ও ডাউনলোড করতে পারবেন।' });
      await loadForms();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'আপলোড করা যায়নি।' });
    } finally {
      setUploading(false);
      setProgressMsg('');
    }
  };

  const startEdit = (form: SchemeFormRecord) => {
    setEditingId(form.id);
    setEditTitle(form.title);
    setEditCategory(form.category);
    setEditDesc(form.description);
    setEditUrl(form.externalUrl);
    setFeedback(null);
  };

  const saveEdit = async (id: string) => {
    setSavingEdit(true);
    setFeedback(null);
    try {
      await updateSchemeFormMeta(id, {
        title: editTitle,
        category: editCategory,
        description: editDesc,
        externalUrl: editUrl,
      });
      setEditingId(null);
      setFeedback({ type: 'ok', text: 'ফর্মের তথ্য আপডেট হয়েছে।' });
      await loadForms();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'আপডেট করা যায়নি।' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (form: SchemeFormRecord) => {
    setBusyId(form.id);
    setFeedback(null);
    try {
      await deleteSchemeForm(form);
      setForms((prev) => prev.filter((f) => f.id !== form.id));
      setFeedback({ type: 'ok', text: `"${form.title}" ডিলিট করা হয়েছে।` });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'ডিলিট করা যায়নি।' });
    } finally {
      setBusyId(null);
    }
  };

  const handleTestDownload = async (form: SchemeFormRecord) => {
    setBusyId(form.id);
    setFeedback(null);
    try {
      await downloadSchemeForm(form);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'ডাউনলোড করা যায়নি।' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {!cloudReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              <strong>Google ক্লাউড সিঙ্ক চালু নেই।</strong> ফর্ম আপলোড বা ডিলিট করতে আগে Settings ট্যাব থেকে অ্যাডমিন Google অ্যাকাউন্টে সাইন ইন করুন।
            </span>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-3 py-1.5 text-xs font-bold bg-amber-600 text-white rounded-lg hover:bg-amber-700 shrink-0"
            >
              Settings-এ যান
            </button>
          )}
        </div>
      )}

      {/* Upload Form Card */}
      <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-green-100 text-green-800 flex items-center justify-center shrink-0">
            <FileDown className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">নতুন সরকারি প্রকল্পের ফর্ম আপলোড করুন</h3>
            <p className="text-xs text-slate-500">
              নিজের ইচ্ছামতো ফর্মের নাম দিন (যেমন: অন্নপূর্ণা প্রকল্প ফর্ম) এবং PDF/ছবি আপলোড করুন।
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">ফর্মের নাম *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: অন্নপূর্ণা প্রকল্প ফর্ম"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">বিভাগ (Category)</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {SCHEME_FORM_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-slate-700">সংক্ষিপ্ত বিবরণ / নির্দেশিকা (ঐচ্ছিক)</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="যেমন: ২০২৭ নতুন আবেদনপত্র · সাথে আধার, রেশন ও ব্যাংকের পাসবুক লাগবে"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700">ফাইল আপলোড করুন (PDF / JPG / PNG · সর্বোচ্চ ৪ MB)</label>
            <label className="flex items-center justify-center gap-2 border-2 border-dashed border-green-300 bg-green-50/40 hover:bg-green-50 hover:border-green-600 rounded-xl px-4 py-3.5 cursor-pointer transition-colors text-xs">
              <Upload className="w-4 h-4 text-green-700 shrink-0" />
              <span className="truncate font-semibold text-slate-800">
                {file ? `${file.name} (${formatBytes(file.size)})` : 'ফাইল বেছে নিন (PDF / Image)'}
              </span>
              <input
                type="file"
                accept=".pdf,application/pdf,image/*,.doc,.docx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  if (f && !title.trim()) {
                    setTitle(f.name.replace(/\.[^.]+$/, ''));
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5 text-slate-500" />
              অথবা ডাউনলোড লিংক (Google Drive / বড় ফাইলের জন্য)
            </label>
            <input
              type="url"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
              className="w-full px-3 py-3 text-xs border border-slate-300 rounded-xl font-mono"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`text-xs rounded-lg px-3 py-2.5 flex items-start gap-2 border ${
              feedback.type === 'ok'
                ? 'bg-green-50 border-green-200 text-green-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-700" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={uploading || !cloudReady}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:bg-slate-300 shadow-sm"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {uploading ? progressMsg || 'আপলোড হচ্ছে...' : 'ফর্ম আপলোড ও পাবলিশ করুন'}
          </button>
          {file && (
            <button
              type="button"
              onClick={() => setFile(null)}
              className="text-xs text-slate-500 hover:text-red-700 underline"
            >
              বাছাই করা ফাইল বাদ দিন
            </button>
          )}
        </div>
      </form>

      {/* Existing Forms List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <div className="text-sm font-bold text-slate-900">
            আপলোড করা ফর্ম তালিকা ({forms.length}টি)
          </div>
          <button
            type="button"
            onClick={() => void loadForms()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            রিফ্রেশ
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">লোড হচ্ছে...</div>
        ) : forms.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            এখনো কোনো সরকারি প্রকল্পের ফর্ম আপলোড করা হয়নি।
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {forms.map((form) => {
              const isEditing = editingId === form.id;
              const isBusy = busyId === form.id;

              if (isEditing) {
                return (
                  <div key={form.id} className="p-4 bg-green-50/40 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                        placeholder="ফর্মের নাম"
                      />
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {SCHEME_FORM_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                      placeholder="বিবরণ / নির্দেশিকা"
                    />
                    {form.chunkCount === 0 && (
                      <input
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        placeholder="ডাউনলোড লিংক"
                      />
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void saveEdit(form.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-green-700 text-white rounded-lg hover:bg-green-800"
                      >
                        <Check className="w-3.5 h-3.5" />
                        সেভ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg"
                      >
                        <X className="w-3.5 h-3.5" />
                        বাতিল
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={form.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-green-50 border border-green-200 text-green-800 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-slate-900 truncate">{form.title}</div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-900 font-semibold">
                          {form.category}
                        </span>
                        {form.fileSize > 0 && <span className="font-mono">{formatBytes(form.fileSize)}</span>}
                        {form.chunkCount > 0 ? (
                          <span className="text-green-700 font-medium">ক্লাউড ফাইল</span>
                        ) : (
                          <span className="text-blue-700 font-medium inline-flex items-center gap-0.5">
                            <ExternalLink className="w-3 h-3" /> লিংক
                          </span>
                        )}
                      </div>
                      {form.description && (
                        <div className="text-xs text-slate-600 line-clamp-1">{form.description}</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTestDownload(form)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg hover:bg-green-100"
                    >
                      {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      ডাউনলোড
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(form)}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg"
                      title="নাম বা তথ্য এডিট করুন"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(form)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      title="ডিলিট করুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
