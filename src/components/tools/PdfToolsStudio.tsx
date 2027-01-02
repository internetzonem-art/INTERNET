import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Download, FileImage, FilePlus2, FileText, Scissors, Trash2, Upload } from 'lucide-react';
import {
  createZipAndDownload,
  downloadBlob,
  extractPdfPages,
  formatBytes,
  getPdfPageCount,
  imagesToPdfBlob,
  mergePdfFiles,
  renderPdfPagesToImages,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';

type PdfTab = 'img-to-pdf' | 'merge' | 'split' | 'pdf-to-img';

export function PdfToolsStudio({ onOpenSubscription }: { onOpenSubscription: () => void }) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [tab, setTab] = useState<PdfTab>('img-to-pdf');

  const requirePro = (fn: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('pdf_tool', `PDF Tool (${tab})`);
    fn();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">PDF টুলস (১০০% ব্রাউজারে)</h1>
        <p className="text-sm text-slate-600 mt-1">
          কোনো PDF বা ইমেজ সার্ভারে আপলোড হয় না · সব কনভার্সন সরাসরি আপনার ডিভাইসেই সম্পন্ন হয়
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'img-to-pdf' as const, label: 'ইমেজ থেকে PDF', icon: FileImage },
          { id: 'merge' as const, label: 'PDF মার্জ', icon: FilePlus2 },
          { id: 'split' as const, label: 'PDF স্প্লিট / পেজ এক্সট্রাক্ট', icon: Scissors },
          { id: 'pdf-to-img' as const, label: 'PDF থেকে ইমেজ', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-green-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'img-to-pdf' && <ImageToPdfTool />}
      {tab === 'merge' && <PdfMergeTool onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'split' && <PdfSplitTool onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'pdf-to-img' && <PdfToImageTool onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
    </div>
  );
}

/* ---------------- Image to PDF (Free) ---------------- */
function ImageToPdfTool() {
  const [items, setItems] = useState<{ id: string; name: string; dataUrl: string; mime: 'image/png' | 'image/jpeg' }[]>([]);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Fit'>('A4');
  const [landscape, setLandscape] = useState(false);
  const [marginPt, setMarginPt] = useState(20);
  const [busy, setBusy] = useState(false);

  const onFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    selected.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const mime: 'image/png' | 'image/jpeg' = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        setItems((prev) => [
          ...prev,
          { id: `${Date.now()}-${Math.random()}`, name: file.name, dataUrl: String(reader.result), mime },
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const generate = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      const blob = await imagesToPdfBlob(items, { pageSize, landscape, marginPt });
      downloadBlob(blob, 'internetzone-images.pdf');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-7 cursor-pointer hover:border-green-600 hover:bg-green-50/40">
        <Upload className="w-7 h-7 text-green-700 mb-2" />
        <span className="text-sm font-semibold text-slate-900">একাধিক ছবি সিলেক্ট করুন (JPG / PNG)</span>
        <span className="text-xs text-slate-500 mt-1">পেইড প্রো টুল · ক্রম সাজিয়ে একটি PDF ডাউনলোড করুন</span>
        <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} multiple onChange={onFiles} className="hidden" />
      </label>

      {items.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {items.map((item, idx) => (
            <div key={item.id} className="border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-2">
              <img src={item.dataUrl} alt={item.name} className="w-full h-24 object-contain bg-white rounded" />
              <p className="text-[11px] text-slate-700 truncate">{item.name}</p>
              <div className="flex items-center justify-between gap-1">
                <button onClick={() => move(idx, -1)} className="p-1 hover:bg-slate-200 rounded" title="Move up">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => move(idx, 1)} className="p-1 hover:bg-slate-200 rounded" title="Move down">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                  title="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-slate-100">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">পেজ সাইজ</label>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter' | 'Fit')}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
              <option value="Fit">ছবির আসল সাইজ</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">মার্জিন (pt)</label>
            <input
              type="number"
              min={0}
              max={80}
              value={marginPt}
              onChange={(e) => setMarginPt(Number(e.target.value))}
              className="w-24 px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono tabular-nums"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 pb-2.5">
            <input
              type="checkbox"
              checked={landscape}
              onChange={(e) => setLandscape(e.target.checked)}
              className="accent-green-700"
            />
            Landscape
          </label>
        </div>

        <button
          disabled={items.length === 0 || busy}
          onClick={() => void generate()}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
        >
          <Download className="w-4 h-4" />
          {busy ? 'তৈরি হচ্ছে...' : 'PDF ডাউনলোড করুন'}
        </button>
      </div>
    </div>
  );
}

/* ---------------- PDF Merge (Pro) ---------------- */
function PdfMergeTool({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  const handleMerge = () => {
    onRequirePro(async () => {
      if (files.length < 2) return;
      setBusy(true);
      try {
        const blob = await mergePdfFiles(files);
        downloadBlob(blob, 'internetzone-merged.pdf');
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="PDF মার্জ" onOpenSubscription={onOpenSubscription} />
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-7 cursor-pointer hover:border-green-600">
          <FilePlus2 className="w-7 h-7 text-green-700 mb-2" />
          <span className="text-sm font-semibold text-slate-900">একাধিক PDF ফাইল যোগ করুন</span>
          <input
            type="file"
            accept="application/pdf"
            multiple
            onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
            className="hidden"
          />
        </label>

        {files.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {files.map((f, i) => (
              <div key={`${f.name}-${i}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div className="truncate pr-3">
                  <span className="font-mono text-xs text-slate-400 mr-2">{i + 1}.</span>
                  <span className="text-slate-800">{f.name}</span>
                  <span className="text-xs text-slate-500 ml-2 font-mono">{formatBytes(f.size)}</span>
                </div>
                <button
                  onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                  className="text-red-600 hover:bg-red-50 p-1 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            disabled={files.length < 2 || busy}
            onClick={handleMerge}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            <Download className="w-4 h-4" />
            {busy ? 'মার্জ হচ্ছে...' : 'মার্জড PDF ডাউনলোড'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- PDF Split / Extract (Pro) ---------------- */
function PdfSplitTool({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rangeText, setRangeText] = useState('1');
  const [error, setError] = useState('');

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    try {
      const cnt = await getPdfPageCount(f);
      setFile(f);
      setPageCount(cnt);
      setRangeText(cnt > 1 ? `1-${cnt}` : '1');
    } catch {
      setError('PDF টি পড়া যায়নি (পাসওয়ার্ড প্রোটেক্টেড হতে পারে)।');
    }
  };

  const parsePages = (text: string, max: number): number[] => {
    const out = new Set<number>();
    text.split(',').forEach((part) => {
      const clean = part.trim();
      if (!clean) return;
      if (clean.includes('-')) {
        const [a, b] = clean.split('-').map((n) => parseInt(n.trim(), 10));
        if (!isNaN(a) && !isNaN(b)) {
          const start = Math.max(1, Math.min(a, b));
          const end = Math.min(max, Math.max(a, b));
          for (let i = start; i <= end; i++) out.add(i);
        }
      } else {
        const n = parseInt(clean, 10);
        if (!isNaN(n) && n >= 1 && n <= max) out.add(n);
      }
    });
    return Array.from(out).sort((a, b) => a - b);
  };

  const handleExtract = () => {
    onRequirePro(async () => {
      if (!file) return;
      const pages = parsePages(rangeText, pageCount);
      if (pages.length === 0) {
        setError('সঠিক পেজ নম্বর দিন, যেমন: 1, 3-5');
        return;
      }
      const blob = await extractPdfPages(file, pages);
      downloadBlob(blob, `internetzone-pages-${rangeText.replace(/\s+/g, '')}.pdf`);
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="PDF স্প্লিট ও পেজ এক্সট্রাক্ট" onOpenSubscription={onOpenSubscription} />
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-7 cursor-pointer hover:border-green-600">
          <Scissors className="w-7 h-7 text-green-700 mb-2" />
          <span className="text-sm font-semibold text-slate-900">
            {file ? `${file.name} (${pageCount} পেজ)` : 'PDF ফাইল সিলেক্ট করুন'}
          </span>
          <input type="file" accept="application/pdf" onChange={handleUpload} className="hidden" />
        </label>
        {error && <p className="text-xs text-red-600">{error}</p>}

        {file && (
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                কোন পেজগুলো নিতে চান? (মোট {pageCount} পেজ · উদাহরণ: 1, 3-5)
              </label>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <button
              onClick={handleExtract}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              এক্সট্রাক্ট PDF ডাউনলোড
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- PDF to Image / ZIP (Pro) ---------------- */
function PdfToImageTool({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [password, setPassword] = useState('');
  const [pages, setPages] = useState<{ pageNumber: number; dataUrl: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const res = await renderPdfPagesToImages(file, {
        scale: 2.0,
        password: password.trim() || undefined,
        maxPages: 20,
      });
      setPages(res.pages.map((p) => ({ pageNumber: p.pageNumber, dataUrl: p.dataUrl })));
    } catch {
      setError('PDF খোলা যায়নি। পাসওয়ার্ড থাকলে উপরে পাসওয়ার্ড দিয়ে আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const downloadAllZip = () => {
    onRequirePro(async () => {
      const blobs: { name: string; blob: Blob }[] = [];
      for (const p of pages) {
        const res = await fetch(p.dataUrl);
        blobs.push({ name: `page-${p.pageNumber}.png`, blob: await res.blob() });
      }
      await createZipAndDownload(blobs, 'internetzone-pdf-images.zip');
    });
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="PDF থেকে ইমেজ কনভার্টার" onOpenSubscription={onOpenSubscription} />
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">পাসওয়ার্ড (ঐচ্ছিক)</label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="PDF লক থাকলে"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <label className="sm:col-span-2 flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl py-3 px-4 cursor-pointer hover:border-green-600 text-sm font-medium text-slate-800">
            <Upload className="w-4 h-4 text-green-700" />
            {busy ? 'রেন্ডার হচ্ছে...' : 'PDF আপলোড করুন (সর্বোচ্চ ২০ পেজ)'}
            <input type="file" accept="application/pdf" onChange={handleFile} className="hidden" />
          </label>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}

        {pages.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600 font-mono tabular-nums">{pages.length} পেজ প্রস্তুত</span>
              <button
                onClick={downloadAllZip}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
              >
                <Download className="w-3.5 h-3.5" />
                সবগুলো ZIP ডাউনলোড
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {pages.map((p) => (
                <div key={p.pageNumber} className="border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-2">
                  <img src={p.dataUrl} alt={`Page ${p.pageNumber}`} className="w-full h-36 object-contain bg-white rounded" />
                  <button
                    onClick={() =>
                      onRequirePro(async () => {
                        const res = await fetch(p.dataUrl);
                        downloadBlob(await res.blob(), `internetzone-page-${p.pageNumber}.png`);
                      })
                    }
                    className="w-full text-[11px] font-medium py-1 bg-white border border-slate-200 rounded hover:bg-slate-100"
                  >
                    পেজ {p.pageNumber} PNG
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
