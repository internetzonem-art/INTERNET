import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Minimize2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  compressImageToTargetBytes,
  compressPdfToTargetBytes,
  downloadBlob,
  formatBytes,
  UNIVERSAL_IMAGE_ACCEPT,
} from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';

type SizeUnit = 'KB' | 'MB';
type FileKind = 'image' | 'pdf';

const IMAGE_PRESETS: { label: string; value: number; unit: SizeUnit }[] = [
  { label: '20 KB', value: 20, unit: 'KB' },
  { label: '50 KB', value: 50, unit: 'KB' },
  { label: '100 KB', value: 100, unit: 'KB' },
  { label: '200 KB', value: 200, unit: 'KB' },
  { label: '300 KB', value: 300, unit: 'KB' },
  { label: '500 KB', value: 500, unit: 'KB' },
  { label: '1 MB', value: 1, unit: 'MB' },
  { label: '2 MB', value: 2, unit: 'MB' },
];

const PDF_PRESETS: { label: string; value: number; unit: SizeUnit }[] = [
  { label: '100 KB', value: 100, unit: 'KB' },
  { label: '200 KB', value: 200, unit: 'KB' },
  { label: '300 KB', value: 300, unit: 'KB' },
  { label: '500 KB', value: 500, unit: 'KB' },
  { label: '1 MB', value: 1, unit: 'MB' },
  { label: '2 MB', value: 2, unit: 'MB' },
  { label: '5 MB', value: 5, unit: 'MB' },
];

export function SizeCompressorStudio() {
  const { trackWork } = useAuth();
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [kind, setKind] = useState<FileKind>('image');
  const [targetValue, setTargetValue] = useState<string>('100');
  const [unit, setUnit] = useState<SizeUnit>('KB');
  const [imgFormat, setImgFormat] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');
  const [grayscale, setGrayscale] = useState(false);
  const [exactMatch, setExactMatch] = useState(true);
  const [pdfPassword, setPdfPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ label: string; percent: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [originalPreviewUrl, setOriginalPreviewUrl] = useState('');
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultPreviewUrl, setResultPreviewUrl] = useState('');
  const [resultMeta, setResultMeta] = useState<{
    hitTarget: boolean;
    exactPadded?: boolean;
    dims?: string;
    pages?: number;
    qualityPct?: number;
    alreadySmaller?: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (originalPreviewUrl) URL.revokeObjectURL(originalPreviewUrl);
    };
  }, [originalPreviewUrl]);

  useEffect(() => {
    return () => {
      if (resultPreviewUrl && resultPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(resultPreviewUrl);
      }
    };
  }, [resultPreviewUrl]);

  const targetBytes = useMemo(() => {
    const num = Number(targetValue);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return unit === 'MB' ? Math.round(num * 1024 * 1024) : Math.round(num * 1024);
  }, [targetValue, unit]);

  const conversionHint = useMemo(() => {
    if (targetBytes <= 0) return '';
    if (unit === 'MB') {
      return `= ${(targetBytes / 1024).toFixed(0)} KB`;
    }
    return `= ${(targetBytes / (1024 * 1024)).toFixed(3)} MB`;
  }, [targetBytes, unit]);

  const clearResult = () => {
    setResultBlob(null);
    setResultMeta(null);
    setErrorMsg('');
    setProgress(null);
    setResultPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return '';
    });
  };

  const handleFileChange = (file: File | undefined | null) => {
    if (!file) return;
    clearResult();
    const lowerName = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|avif|gif|tiff|tif|bmp|heic|heif|jxl|ico|tga|svg|eps|ai|cdr|raw|cr2|cr3|nef|arw|dng|orf|rw2|psd|psb|xcf|kra|afphoto)$/i.test(lowerName);
    if (!isPdf && !isImage) {
      setErrorMsg('সঠিক Image (JPG, PNG, WEBP, HEIC, TIFF, RAW, PSD...) অথবা PDF ফাইল আপলোড করুন।');
      return;
    }

    setSourceFile(file);
    setKind(isPdf ? 'pdf' : 'image');
    setPdfPassword('');

    if (originalPreviewUrl) URL.revokeObjectURL(originalPreviewUrl);
    if (isImage) {
      setOriginalPreviewUrl(URL.createObjectURL(file));
      // Pick a helpful default target smaller than original file
      if (file.size > 500 * 1024) {
        setTargetValue('200');
        setUnit('KB');
      } else {
        setTargetValue('100');
        setUnit('KB');
      }
    } else {
      setOriginalPreviewUrl('');
      if (file.size > 2 * 1024 * 1024) {
        setTargetValue('1');
        setUnit('MB');
      } else if (file.size > 500 * 1024) {
        setTargetValue('500');
        setUnit('KB');
      } else {
        setTargetValue('200');
        setUnit('KB');
      }
    }
  };

  const handleCompress = async () => {
    if (!sourceFile) return;
    if (targetBytes < 5 * 1024) {
      setErrorMsg('কমপক্ষে 5 KB বা তার বেশি সাইজ লিখুন।');
      return;
    }

    setBusy(true);
    clearResult();

    try {
      if (kind === 'image') {
        setProgress({ label: 'ছবি কমপ্রেস হচ্ছে...', percent: 45 });
        const res = await compressImageToTargetBytes(sourceFile, targetBytes, {
          mimeType: imgFormat,
          grayscale,
          exactMatch,
        });
        const url = URL.createObjectURL(res.blob);
        setResultBlob(res.blob);
        setResultPreviewUrl(url);
        setResultMeta({
          hitTarget: res.hitTarget,
          exactPadded: res.exactPadded,
          dims: `${res.width} × ${res.height} px`,
          qualityPct: Math.round(res.quality * 100),
          alreadySmaller: sourceFile.size <= targetBytes && !res.exactPadded,
        });
        setProgress({ label: 'সম্পন্ন!', percent: 100 });
        trackWork('passport_photo', `ইমেজ কমপ্রেস (${targetValue} ${unit})`, 1);
      } else {
        const res = await compressPdfToTargetBytes(sourceFile, targetBytes, {
          password: pdfPassword.trim() || undefined,
          grayscale,
          exactMatch,
          onProgress: (label, percent) => setProgress({ label, percent }),
        });
        setResultBlob(res.blob);
        setResultPreviewUrl(res.previewDataUrl);
        setResultMeta({
          hitTarget: res.hitTarget,
          exactPadded: res.exactPadded,
          pages: res.totalPages,
          qualityPct: Math.round(res.qualityUsed * 100),
          alreadySmaller: sourceFile.size <= targetBytes && !res.exactPadded,
        });
        trackWork('pdf_tool', `PDF কমপ্রেস (${targetValue} ${unit})`, 1);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('password')) {
        setErrorMsg('এই PDF-এ পাসওয়ার্ড দেওয়া আছে। সঠিক পাসওয়ার্ড লিখে আবার চেষ্টা করুন।');
      } else {
        setErrorMsg(msg || 'ফাইল কমপ্রেস করা যায়নি। অন্য ফাইল দিয়ে চেষ্টা করুন।');
      }
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!resultBlob || !sourceFile) return;
    const baseName = sourceFile.name.replace(/\.[^.]+$/, '');
    const ext = kind === 'pdf' ? 'pdf' : imgFormat === 'image/webp' ? 'webp' : 'jpg';
    const sizeTag = `${targetValue}${unit.toLowerCase()}`;
    downloadBlob(resultBlob, `${baseName}-compressed-${sizeTag}.${ext}`);
  };

  const savedPct = useMemo(() => {
    if (!sourceFile || !resultBlob || sourceFile.size <= 0) return 0;
    return Math.round(((sourceFile.size - resultBlob.size) / sourceFile.size) * 100);
  }, [sourceFile, resultBlob]);

  const presets = kind === 'pdf' ? PDF_PRESETS : IMAGE_PRESETS;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Image ও PDF সাইজ কমপ্রেসার (KB ↔ MB)
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          যেকোনো ছবি বা PDF ফাইলের সাইজ নিজের পছন্দমতো KB বা MB-তে কমিয়ে নিন · সব প্রসেসিং ব্রাউজারেই হয়
        </p>
      </div>

      {/* Mode Hint Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (sourceFile) return;
            setKind('image');
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
            kind === 'image'
              ? 'bg-green-100 text-green-950 border-green-400'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          ইমেজ কমপ্রেস (JPG / PNG / WebP)
        </button>
        <button
          type="button"
          onClick={() => {
            if (sourceFile) return;
            setKind('pdf');
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors ${
            kind === 'pdf'
              ? 'bg-green-100 text-green-950 border-green-400'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <FileText className="w-4 h-4" />
          PDF কমপ্রেস (KB থেকে MB)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Panel */}
        <div className="lg:col-span-5 bg-white border border-green-200 rounded-2xl p-5 space-y-5 shadow-sm">
          {/* Upload Box */}
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileChange(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col items-center justify-center border-2 border-dashed border-green-300 bg-green-50/40 rounded-xl p-6 cursor-pointer hover:border-green-600 hover:bg-green-50 transition-colors text-center"
          >
            <Upload className="w-7 h-7 text-green-700 mb-2" />
            <span className="text-sm font-semibold text-slate-900">
              {sourceFile ? sourceFile.name : 'Image বা PDF ফাইল সিলেক্ট করুন'}
            </span>
            <span className="text-xs text-slate-600 mt-1">
              {sourceFile
                ? `আসল সাইজ: ${formatBytes(sourceFile.size)} (${kind === 'pdf' ? 'PDF' : 'Image'}) · বদলাতে ক্লিক করুন`
                : 'JPG, PNG, WebP অথবা PDF সাপোর্ট করে · এখানে ড্রপও করতে পারেন'}
            </span>
            <input
              type="file"
              accept={UNIVERSAL_IMAGE_ACCEPT}
              onChange={(e) => {
                handleFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {/* Manual Target Size */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800">
                টার্গেট ফাইল সাইজ (Manual)
              </label>
              {conversionHint && (
                <span className="text-[11px] font-mono text-green-800 font-semibold">
                  {conversionHint}
                </span>
              )}
            </div>

            <div className="flex items-stretch gap-2">
              <input
                type="number"
                min={unit === 'MB' ? '0.05' : '5'}
                step={unit === 'MB' ? '0.1' : '5'}
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                placeholder={unit === 'MB' ? 'যেমন: 0.5 বা 1' : 'যেমন: 50 বা 200'}
                className="flex-1 px-3 py-2.5 text-base font-mono font-bold text-slate-900 border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg shrink-0">
                {(['KB', 'MB'] as SizeUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => {
                      if (u === unit) return;
                      const num = Number(targetValue);
                      if (Number.isFinite(num) && num > 0) {
                        if (u === 'MB') {
                          setTargetValue((num / 1024).toFixed(num < 100 ? 3 : 2).replace(/\.?0+$/, ''));
                        } else {
                          setTargetValue(String(Math.round(num * 1024)));
                        }
                      }
                      setUnit(u);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-md transition-colors ${
                      unit === u
                        ? 'bg-green-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {presets.map((p) => {
                const isSelected = Number(targetValue) === p.value && unit === p.unit;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setTargetValue(String(p.value));
                      setUnit(p.unit);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-green-600 text-white border-green-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-green-500 hover:bg-green-50'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format / Extra Options */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            {kind === 'image' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  আউটপুট ফরম্যাট
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setImgFormat('image/jpeg')}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      imgFormat === 'image/jpeg'
                        ? 'bg-green-50 border-green-600 text-green-950'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    JPG (সরকারি ফর্ম)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgFormat('image/webp')}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                      imgFormat === 'image/webp'
                        ? 'bg-green-50 border-green-600 text-green-950'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    WebP (বেশি ক্লিয়ার)
                  </button>
                </div>
              </div>
            )}

            {kind === 'pdf' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  PDF পাসওয়ার্ড (যদি লক করা থাকে)
                </label>
                <input
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder="ঐচ্ছিক — না থাকলে খালি রাখুন"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-green-600 outline-none"
                />
              </div>
            )}

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-green-200 bg-green-50/40 cursor-pointer hover:bg-green-50">
              <input
                type="checkbox"
                checked={exactMatch}
                onChange={(e) => setExactMatch(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-green-600"
              />
              <div>
                <div className="text-xs font-semibold text-green-950">
                  হুবহু টার্গেট সাইজে মিলান (Exact {unit})
                </div>
                <div className="text-[11px] text-green-900/80 mt-0.5">
                  চালু রাখলে ফাইলটি ঠিক <strong>{targetValue || '?'} {unit}</strong>-এর কাছাকাছি বা হুবহু সমান হবে (JPG ও PDF)।
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-green-50/40">
              <input
                type="checkbox"
                checked={grayscale}
                onChange={(e) => setGrayscale(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-green-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  সাদা-কালো (Grayscale / Scan Look)
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  চালু করলে ডকুমেন্ট ও ফর্মের ফাইল সাইজ আরও দ্রুত কমে এবং লেখা পরিষ্কার থাকে।
                </div>
              </div>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!sourceFile || busy || targetBytes < 5 * 1024}
              onClick={() => void handleCompress()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-green-600 text-white rounded-xl hover:bg-green-700 disabled:bg-slate-300 transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Minimize2 className="w-4 h-4" />
              )}
              {busy ? 'কমপ্রেস হচ্ছে...' : `${targetValue || '?'} ${unit}-এ কমপ্রেস করুন`}
            </button>

            {sourceFile && !busy && (
              <button
                type="button"
                onClick={() => {
                  setSourceFile(null);
                  setOriginalPreviewUrl('');
                  clearResult();
                }}
                aria-label="রিসেট করুন"
                className="p-2.5 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-medium text-green-900">
                <span>{progress.label}</span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="h-2 bg-green-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-600 transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Result & Preview Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-5 min-h-[340px] flex flex-col justify-between">
          {!sourceFile ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-14 px-4 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-green-50 border border-green-200 text-green-700 flex items-center justify-center">
                <Minimize2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                যেকোনো Image বা PDF আপলোড করুন
              </h3>
              <p className="text-xs text-slate-500 max-w-sm">
                সরকারি ফর্ম, স্কলারশিপ বা চাকরির আবেদনের জন্য নির্ধারিত KB বা MB সাইজে (যেমন 20 KB, 50 KB, 100 KB, 500 KB, 1 MB) নিখুঁতভাবে কমপ্রেস করুন।
              </p>
            </div>
          ) : (
            <>
              {/* Comparison Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500 font-medium">আসল সাইজ</div>
                  <div className="text-base sm:text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {formatBytes(sourceFile.size)}
                  </div>
                </div>

                <div
                  className={`border rounded-xl p-3 ${
                    resultBlob
                      ? 'bg-green-50 border-green-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="text-[11px] text-slate-600 font-medium">নতুন সাইজ</div>
                  <div className="text-base sm:text-lg font-bold font-mono text-green-900 mt-0.5">
                    {resultBlob ? formatBytes(resultBlob.size) : '—'}
                  </div>
                  {resultBlob && (
                    <div className="text-[10px] font-mono text-slate-500">
                      {resultBlob.size.toLocaleString('en-IN')} bytes
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[11px] text-slate-500 font-medium">কমেছে (%)</div>
                  <div className="text-base sm:text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {resultBlob
                      ? savedPct > 0
                        ? `-${savedPct}%`
                        : `${savedPct}%`
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Status Banner */}
              {resultBlob && resultMeta && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-xs border flex flex-wrap items-center justify-between gap-2 ${
                    resultMeta.hitTarget
                      ? 'bg-green-50 border-green-300 text-green-950'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className={`w-4 h-4 shrink-0 ${resultMeta.hitTarget ? 'text-green-700' : 'text-amber-700'}`} />
                    <span>
                      {resultMeta.alreadySmaller
                        ? `ফাইলটি আগে থেকেই ${targetValue} ${unit}-এর ছোট! তবুও অপ্টিমাইজড কপি প্রস্তুত।`
                        : resultMeta.hitTarget
                        ? `সফল! ফাইলটি ${targetValue} ${unit}-এর মধ্যে (${formatBytes(resultBlob.size)}) কমপ্রেস হয়েছে।`
                        : `সর্বোচ্চ কমপ্রেস করে ${formatBytes(resultBlob.size)} করা হয়েছে (টার্গেট ${targetValue} ${unit} অনেক ছোট ছিল)।`}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono opacity-80">
                    {resultMeta.dims ? `${resultMeta.dims} · ` : ''}
                    {resultMeta.pages ? `${resultMeta.pages} পেজ · ` : ''}
                    {resultMeta.qualityPct ? `Q${resultMeta.qualityPct}%` : ''}
                  </div>
                </div>
              )}

              {/* Preview Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-center min-h-[220px]">
                {resultPreviewUrl ? (
                  <img
                    src={resultPreviewUrl}
                    alt="Compressed Preview"
                    className="max-h-[340px] w-auto max-w-full rounded-lg border border-slate-200 object-contain bg-white"
                  />
                ) : originalPreviewUrl ? (
                  <img
                    src={originalPreviewUrl}
                    alt="Original Preview"
                    className="max-h-[340px] w-auto max-w-full rounded-lg border border-slate-200 object-contain bg-white"
                  />
                ) : (
                  <div className="text-center space-y-2 py-8">
                    <FileText className="w-12 h-12 text-green-700 mx-auto" />
                    <div className="text-sm font-semibold text-slate-800">{sourceFile.name}</div>
                    <div className="text-xs text-slate-500">
                      কমপ্রেস বাটনে ক্লিক করলে প্রথম পেজের প্রিভিউ এখানে দেখাবে।
                    </div>
                  </div>
                )}
              </div>

              {/* Download Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-500">
                  {resultBlob
                    ? `ডাউনলোডের জন্য প্রস্তুত (${formatBytes(resultBlob.size)})`
                    : 'বাম দিক থেকে টার্গেট সাইজ দিয়ে কমপ্রেস করুন'}
                </div>
                <button
                  type="button"
                  disabled={!resultBlob}
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold bg-green-600 text-white rounded-xl hover:bg-green-700 disabled:bg-slate-300 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  কমপ্রেসড {kind === 'pdf' ? 'PDF' : 'ছবি'} ডাউনলোড করুন
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
