import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { formatBytes } from '../../lib/clientTools';
import {
  SCHEME_FORM_CATEGORIES,
  SchemeFormRecord,
  downloadSchemeForm,
  fetchSchemeForms,
} from '../../lib/schemeFormsStore';
import { useAuth } from '../../contexts/AuthContext';

export function GovtSchemeFormsView() {
  const { trackWork } = useAuth();
  const [forms, setForms] = useState<SchemeFormRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadForms = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return forms.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [forms, search, category]);

  const handleDownload = async (form: SchemeFormRecord) => {
    setDownloadingId(form.id);
    setProgressText('');
    setErrorMsg(null);
    try {
      await downloadSchemeForm(form, setProgressText);
      trackWork('other', `Scheme Form Download: ${form.title}`, 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ফর্মটি ডাউনলোড করা যায়নি।');
    } finally {
      setDownloadingId(null);
      setProgressText('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-green-100 text-green-800 flex items-center justify-center shrink-0">
              <FileDown className="w-5 h-5" />
            </span>
            সরকারি প্রকল্পের ফর্ম
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            প্রয়োজনীয় সব সরকারি প্রকল্পের আবেদনপত্র এক জায়গায় — সরাসরি ক্লিক করে ডাউনলোড ও প্রিন্ট করুন
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ফর্ম খুঁজুন (যেমন: অন্নপূর্ণা)"
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-600"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadForms()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 shrink-0"
            title="রিফ্রেশ করুন"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCategory('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
            category === 'all'
              ? 'bg-green-700 text-white border-green-700 shadow-xs'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50'
          }`}
        >
          সব ফর্ম ({forms.length})
        </button>
        {SCHEME_FORM_CATEGORIES.map((cat) => {
          const count = forms.filter((f) => f.category === cat).length;
          if (count === 0) return null;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                category === cat
                  ? 'bg-green-700 text-white border-green-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Forms Grid */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-green-700" />
          ফর্ম তালিকা লোড হচ্ছে...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <FileText className="w-10 h-10 mx-auto text-slate-300" />
          <div className="text-sm font-semibold text-slate-700">
            {forms.length === 0
              ? 'এখনো কোনো সরকারি প্রকল্পের ফর্ম যোগ করা হয়নি।'
              : 'খোঁজা অনুযায়ী কোনো ফর্ম পাওয়া যায়নি।'}
          </div>
          <p className="text-xs text-slate-500">
            অ্যাডমিন প্যানেল থেকে নতুন ফর্ম আপলোড করলেই এখানে ডাউনলোডের জন্য দেখাবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((form) => {
            const isBusy = downloadingId === form.id;
            const dateLabel = form.createdAt
              ? new Date(form.createdAt).toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : '';
            const isExternalOnly = form.chunkCount <= 0;

            return (
              <div
                key={form.id}
                className="bg-white border border-slate-200 hover:border-green-500 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-green-50 border border-green-200 text-green-800 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-900 text-[10px] font-bold">
                      {form.category}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base font-bold text-slate-900 leading-snug">{form.title}</h3>
                    {form.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{form.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono">
                    {form.fileSize > 0 && <span>{formatBytes(form.fileSize)}</span>}
                    {dateLabel && <span>{dateLabel}</span>}
                    {form.mimeType.includes('pdf') && (
                      <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-bold text-[10px]">
                        PDF
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDownload(form)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-xl transition-colors disabled:bg-slate-300 shadow-xs"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {progressText || 'ডাউনলোড হচ্ছে...'}
                    </>
                  ) : isExternalOnly ? (
                    <>
                      <ExternalLink className="w-4 h-4" />
                      ডাউনলোড করুন
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      ডাউনলোড করুন
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-green-50/70 border border-green-200 rounded-xl px-4 py-3 text-xs text-green-950 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-green-700" />
        <span>
          এই ফর্মগুলো শুধুমাত্র লগইন করা Active সদস্যদের জন্য উপলব্ধ। ফর্ম পূরণের আগে অফিসিয়াল নির্দেশিকা মিলিয়ে নিন।
        </span>
      </div>
    </div>
  );
}
