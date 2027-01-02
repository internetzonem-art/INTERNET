import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Palette,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  MARRIAGE_CARD_TEMPLATES,
  MarriageCardData,
  MarriageCardFormat,
  MarriageCardTemplate,
  MarriageLanguage,
  MarriageReligion,
  RELIGION_LABELS,
  getPresetMarriageData,
} from '../../lib/marriageCardTemplates';
import {
  exportMarriageCardImage,
  exportMarriageCardPdf,
  renderMarriageCardCanvas,
} from '../../lib/marriageCardRenderer';
import { UNIVERSAL_IMAGE_ACCEPT, downloadBlob, loadImageFromFile } from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';

type EditorTab = 'details' | 'designs' | 'export';

const FORMAT_OPTIONS: { id: MarriageCardFormat; label: string; sizeHint: string }[] = [
  { id: 'a4', label: 'A4 প্রিন্ট', sizeHint: '210 × 297 mm' },
  { id: 'card5x7', label: '5×7 কার্ড', sizeHint: '127 × 178 mm' },
  { id: 'square', label: 'WhatsApp 1:1', sizeHint: '1080 × 1080 px' },
];

export function MarriageCardStudio() {
  const { trackWork } = useAuth();

  const [selectedId, setSelectedId] = useState<string>(MARRIAGE_CARD_TEMPLATES[0].id);
  const [data, setData] = useState<MarriageCardData>(() => getPresetMarriageData('hindu', 'bn'));
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [format, setFormat] = useState<MarriageCardFormat>('a4');
  const [editorTab, setEditorTab] = useState<EditorTab>('details');
  const [galleryFilter, setGalleryFilter] = useState<'all' | MarriageReligion>('all');
  const [pickerFilter, setPickerFilter] = useState<'all' | MarriageReligion>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTemplate = useMemo(
    () => MARRIAGE_CARD_TEMPLATES.find((t) => t.id === selectedId) ?? MARRIAGE_CARD_TEMPLATES[0],
    [selectedId]
  );

  const selectedIndex = useMemo(
    () => MARRIAGE_CARD_TEMPLATES.findIndex((t) => t.id === selectedTemplate.id),
    [selectedTemplate.id]
  );

  const counts = useMemo(() => {
    let hindu = 0;
    let muslim = 0;
    let other = 0;
    for (const t of MARRIAGE_CARD_TEMPLATES) {
      if (t.religion === 'hindu') hindu++;
      else if (t.religion === 'muslim') muslim++;
      else other++;
    }
    return { all: MARRIAGE_CARD_TEMPLATES.length, hindu, muslim, other };
  }, []);

  const filteredGallery = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MARRIAGE_CARD_TEMPLATES.filter((t) => {
      if (galleryFilter !== 'all' && t.religion !== galleryFilter) return false;
      if (!q) return true;
      return (
        t.nameBn.toLowerCase().includes(q) ||
        t.nameEn.toLowerCase().includes(q) ||
        t.subLabelBn.toLowerCase().includes(q)
      );
    });
  }, [galleryFilter, search]);

  const pickerList = useMemo(
    () =>
      MARRIAGE_CARD_TEMPLATES.filter(
        (t) => pickerFilter === 'all' || t.religion === pickerFilter
      ),
    [pickerFilter]
  );

  // Live preview render
  useEffect(() => {
    if (!previewRef.current) return;
    let active = true;
    void (async () => {
      if (!previewRef.current || !active) return;
      await renderMarriageCardCanvas(previewRef.current, selectedTemplate, data, photo, 0.82, format);
    })();
    return () => {
      active = false;
    };
  }, [selectedTemplate, data, photo, format]);

  const updateField = <K extends keyof MarriageCardData>(key: K, val: MarriageCardData[K]) => {
    setData((prev) => ({ ...prev, [key]: val }));
  };

  const applyPreset = (religion: MarriageReligion, lang: MarriageLanguage = data.language) => {
    setData(getPresetMarriageData(religion, lang));
    const firstMatch = MARRIAGE_CARD_TEMPLATES.find((t) => t.religion === religion);
    if (firstMatch && selectedTemplate.religion !== religion) {
      setSelectedId(firstMatch.id);
    }
    setMsg(`নতুন ${RELIGION_LABELS[religion].bn} নমুনা তথ্য লোড হয়েছে।`);
    setErr('');
  };

  const handleSelectTemplate = (t: MarriageCardTemplate, scrollToTop = false) => {
    setSelectedId(t.id);
    if (t.religion !== selectedTemplate.religion) {
      setData(getPresetMarriageData(t.religion, data.language));
    }
    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const stepTemplate = (delta: number) => {
    const len = MARRIAGE_CARD_TEMPLATES.length;
    const nextIdx = (selectedIndex + delta + len) % len;
    setSelectedId(MARRIAGE_CARD_TEMPLATES[nextIdx].id);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    try {
      const img = await loadImageFromFile(file);
      setPhoto(img);
      setMsg('কাপল ফটো কার্ডে যোগ হয়েছে।');
    } catch {
      setErr('ফটো লোড করা যায়নি। অনুগ্রহ করে অন্য ফাইল চেষ্টা করুন।');
    }
  };

  const handleDownloadPdf = async () => {
    setBusy('pdf');
    setErr('');
    setMsg('');
    try {
      const blob = await exportMarriageCardPdf(selectedTemplate, data, photo, format);
      downloadBlob(blob, `marriage-card-${selectedTemplate.id}-${format}.pdf`);
      trackWork('template', `বিয়ের কার্ড PDF (${selectedTemplate.nameEn}, ${format.toUpperCase()})`);
      setMsg('PDF সফলভাবে ডাউনলোড হয়েছে!');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'PDF তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadImage = async (mime: 'image/png' | 'image/jpeg') => {
    const key = mime === 'image/png' ? 'png' : 'jpg';
    setBusy(key);
    setErr('');
    setMsg('');
    try {
      const blob = await exportMarriageCardImage(selectedTemplate, data, photo, mime, format);
      downloadBlob(blob, `marriage-card-${selectedTemplate.id}-${format}.${key}`);
      trackWork('template', `বিয়ের কার্ড ${key.toUpperCase()} (${selectedTemplate.nameEn})`);
      setMsg(`${key.toUpperCase()} সফলভাবে ডাউনলোড হয়েছে!`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'ইমেজ তৈরি করা যায়নি।');
    } finally {
      setBusy(null);
    }
  };

  const handleReset = () => {
    setData(getPresetMarriageData(selectedTemplate.religion, 'bn'));
    setPhoto(null);
    if (photoInputRef.current) photoInputRef.current.value = '';
    setMsg('তথ্য রিসেট করা হয়েছে।');
    setErr('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
            বিয়ের কার্ড মেকার · Marriage Card Maker
          </h1>
          <p className="text-sm text-slate-600">
            <span className="tabular-nums">{counts.all}</span>টি মৌলিক ডিজাইন ·{' '}
            <span className="tabular-nums">{counts.hindu}</span> হিন্দু ·{' '}
            <span className="tabular-nums">{counts.muslim}</span> মুসলিম ·{' '}
            <span className="tabular-nums">{counts.other}</span> অন্যান্য · বাংলা ও English · A4, 5×7 ও WhatsApp
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          রিসেট করুন
        </button>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Editor Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Segmented Editor Tabs */}
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ['details', 'তথ্য লিখুন'],
                  ['designs', `ডিজাইন (${counts.all})`],
                  ['export', 'ডাউনলোড'],
                ] as [EditorTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorTab(id)}
                  className={`px-2 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    editorTab === id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4 max-h-[78vh] overflow-y-auto">
            {editorTab === 'details' && (
              <>
                {/* Religion Preset Switcher */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    ধর্মীয় নমুনা ও লেখা লোড করুন
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['hindu', 'muslim', 'other'] as MarriageReligion[]).map((rel) => (
                      <button
                        key={rel}
                        type="button"
                        onClick={() => applyPreset(rel)}
                        className={`px-2 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                          selectedTemplate.religion === rel
                            ? 'bg-green-700 text-white border-green-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-green-50'
                        }`}
                      >
                        {RELIGION_LABELS[rel].bn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Language & Couple Order */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">ভাষা</label>
                    <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg">
                      {(
                        [
                          ['bn', 'বাংলা'],
                          ['en', 'EN'],
                          ['both', 'উভয়'],
                        ] as [MarriageLanguage, string][]
                      ).map(([lng, lbl]) => (
                        <button
                          key={lng}
                          type="button"
                          onClick={() => setData(getPresetMarriageData(selectedTemplate.religion, lng))}
                          className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors ${
                            data.language === lng
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">নামের ক্রম</label>
                    <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => updateField('coupleOrder', 'bride-first')}
                        className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                          data.coupleOrder === 'bride-first'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        কনে আগে
                      </button>
                      <button
                        type="button"
                        onClick={() => updateField('coupleOrder', 'groom-first')}
                        className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                          data.coupleOrder === 'groom-first'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        বর আগে
                      </button>
                    </div>
                  </div>
                </div>

                {/* Couple Photo Upload (Optional) */}
                <div className="flex items-center justify-between gap-2 py-2.5 border-y border-slate-100">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800">কাপল ছবি (ঐচ্ছিক)</div>
                    <div className="text-[11px] text-slate-500">দিলে কার্ডের মাঝখানে বৃত্তাকার ফ্রেমে বসবে</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5 text-green-700" />
                      {photo ? 'বদলান' : 'ছবি দিন'}
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept={UNIVERSAL_IMAGE_ACCEPT}
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    {photo && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhoto(null);
                          if (photoInputRef.current) photoInputRef.current.value = '';
                        }}
                        aria-label="ছবি সরান"
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Heading Fields */}
                <div className="space-y-3">
                  <TextInput
                    label="মঙ্গলবাণী / দোয়া / Invocation"
                    value={data.invocation}
                    onChange={(v) => updateField('invocation', v)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <TextInput
                      label="মূল শিরোনাম"
                      value={data.headline}
                      onChange={(v) => updateField('headline', v)}
                    />
                    <TextInput
                      label="উপ-শিরোনাম"
                      value={data.subHeadline}
                      onChange={(v) => updateField('subHeadline', v)}
                    />
                  </div>
                </div>

                {/* Bride Fields */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">কনের তথ্য / Bride Details</div>
                  <TextInput
                    label="কনের নাম"
                    value={data.brideName}
                    onChange={(v) => updateField('brideName', v)}
                  />
                  <TextInput
                    label="পিতা ও মাতার নাম"
                    value={data.brideParents}
                    onChange={(v) => updateField('brideParents', v)}
                  />
                  <TextInput
                    label="ঠিকানা"
                    value={data.brideAddress}
                    onChange={(v) => updateField('brideAddress', v)}
                  />
                </div>

                {/* Groom Fields */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">বরের তথ্য / Groom Details</div>
                  <TextInput
                    label="বরের নাম"
                    value={data.groomName}
                    onChange={(v) => updateField('groomName', v)}
                  />
                  <TextInput
                    label="পিতা ও মাতার নাম"
                    value={data.groomParents}
                    onChange={(v) => updateField('groomParents', v)}
                  />
                  <TextInput
                    label="ঠিকানা"
                    value={data.groomAddress}
                    onChange={(v) => updateField('groomAddress', v)}
                  />
                </div>

                {/* Event Fields */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">অনুষ্ঠানের সময়সূচি</div>
                  <TextInput
                    label="প্রথম অনুষ্ঠানের নাম"
                    value={data.eventTitle}
                    onChange={(v) => updateField('eventTitle', v)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <TextInput
                      label="তারিখ ও বার"
                      value={data.eventDate}
                      onChange={(v) => updateField('eventDate', v)}
                    />
                    <TextInput
                      label="সময়"
                      value={data.eventTime}
                      onChange={(v) => updateField('eventTime', v)}
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={data.showSecondEvent}
                      onChange={(e) => updateField('showSecondEvent', e.target.checked)}
                      className="rounded border-slate-300 text-green-700 focus:ring-green-600"
                    />
                    দ্বিতীয় অনুষ্ঠান দেখান (বৌভাত / ওয়ালিমা / রিসেপশন)
                  </label>

                  {data.showSecondEvent && (
                    <div className="space-y-2.5 pt-1">
                      <TextInput
                        label="দ্বিতীয় অনুষ্ঠানের নাম"
                        value={data.secondEventTitle}
                        onChange={(v) => updateField('secondEventTitle', v)}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <TextInput
                          label="তারিখ ও বার"
                          value={data.secondEventDate}
                          onChange={(v) => updateField('secondEventDate', v)}
                        />
                        <TextInput
                          label="সময়"
                          value={data.secondEventTime}
                          onChange={(v) => updateField('secondEventTime', v)}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Venue, Message & RSVP */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800">স্থান ও নিবেদক</div>
                  <TextInput
                    label="অনুষ্ঠানস্থলের নাম"
                    value={data.venueName}
                    onChange={(v) => updateField('venueName', v)}
                  />
                  <TextInput
                    label="পূর্ণ ঠিকানা"
                    value={data.venueAddress}
                    onChange={(v) => updateField('venueAddress', v)}
                  />
                  <TextInput
                    label="শুভেচ্ছা / অনুরোধ বার্তা"
                    value={data.message}
                    onChange={(v) => updateField('message', v)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <TextInput
                      label="নিবেদক শিরোনাম"
                      value={data.rsvpTitle}
                      onChange={(v) => updateField('rsvpTitle', v)}
                    />
                    <TextInput
                      label="ফোন নম্বর"
                      value={data.rsvpPhone}
                      onChange={(v) => updateField('rsvpPhone', v)}
                    />
                  </div>
                  <TextInput
                    label="পরিবার / নিবেদকের নাম"
                    value={data.rsvpName}
                    onChange={(v) => updateField('rsvpName', v)}
                  />
                </div>
              </>
            )}

            {editorTab === 'designs' && (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['all', 'hindu', 'muslim', 'other'] as ('all' | MarriageReligion)[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setPickerFilter(f)}
                      className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        pickerFilter === f
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f === 'all' ? 'সব' : RELIGION_LABELS[f].en} ({counts[f]})
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {pickerList.map((t) => {
                    const active = t.id === selectedTemplate.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTemplate(t)}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          active
                            ? 'border-green-700 bg-green-50'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-4 h-4 rounded shrink-0 border border-black/10"
                            style={{
                              background: `linear-gradient(135deg, ${t.bg1} 45%, ${t.secondary} 100%)`,
                            }}
                          />
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {t.nameBn}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {t.nameEn} · {RELIGION_LABELS[t.religion].en}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {editorTab === 'export' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">কার্ডের মাপ ও ফরম্যাট</label>
                  <div className="space-y-1.5">
                    {FORMAT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFormat(opt.id)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg border transition-colors ${
                          format === opt.id
                            ? 'border-green-700 bg-green-50 text-green-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-semibold">{opt.label}</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500">
                          {opt.sizeHint}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleDownloadPdf()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:bg-slate-300"
                  >
                    {busy === 'pdf' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                    প্রিন্ট-রেডি PDF ডাউনলোড
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleDownloadImage('image/png')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busy === 'png' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      PNG ডাউনলোড
                    </button>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleDownloadImage('image/jpeg')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      {busy === 'jpg' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      JPG (WhatsApp)
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
                  সব ডিজাইন ও লেখা আপনার ব্রাউজারেই তৈরি হয়—কোনো ছবি বা ব্যক্তিগত তথ্য সার্ভারে আপলোড হয় না। প্রিন্ট করার সময় Scale 100% রাখুন।
                </p>
              </div>
            )}

            {msg && (
              <div className="text-xs text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                {msg}
              </div>
            )}
            {err && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {err}
              </div>
            )}
          </div>
        </div>

        {/* Right Live Preview Panel */}
        <div className="lg:col-span-7 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">
                {selectedTemplate.nameBn} · {selectedTemplate.nameEn}
              </div>
              <div className="text-xs text-slate-500">
                {RELIGION_LABELS[selectedTemplate.religion].bn} · {selectedTemplate.subLabelBn} ·{' '}
                <span className="font-mono tabular-nums">
                  {selectedIndex + 1}/{counts.all}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => stepTemplate(-1)}
                aria-label="আগের ডিজাইন"
                className="p-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepTemplate(1)}
                aria-label="পরের ডিজাইন"
                className="p-2 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    format === opt.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-green-700 text-white rounded-lg hover:bg-green-800 disabled:bg-slate-300 whitespace-nowrap"
              >
                {busy === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                PDF
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDownloadImage('image/png')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                PNG
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleDownloadImage('image/jpeg')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                JPG
              </button>
            </div>
          </div>

          <div className="bg-slate-100 rounded-xl p-3 sm:p-4 flex items-center justify-center">
            <canvas
              ref={previewRef}
              className={`w-full h-auto rounded-lg shadow-md border border-slate-200 ${
                format === 'square' ? 'max-w-[520px]' : 'max-w-[500px]'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Full 50-Template Gallery */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-green-700 shrink-0" />
            <h2 className="text-base font-bold text-slate-900">
              সব মৌলিক ডিজাইন গ্যালারি ({counts.all})
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(['all', 'hindu', 'muslim', 'other'] as ('all' | MarriageReligion)[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGalleryFilter(f)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    galleryFilter === f
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {RELIGION_LABELS[f].bn} ({counts[f]})
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ডিজাইন খুঁজুন..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-green-600"
              />
            </div>
          </div>
        </div>

        {filteredGallery.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            কোনো ডিজাইন পাওয়া যায়নি। অন্য নাম লিখে খুঁজুন।
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredGallery.map((tpl) => (
              <TemplateThumbCard
                key={tpl.id}
                template={tpl}
                selected={tpl.id === selectedTemplate.id}
                onSelect={() => handleSelectTemplate(tpl, true)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TemplateThumbCard({
  template,
  selected,
  onSelect,
}: {
  template: MarriageCardTemplate;
  selected: boolean;
  onSelect: () => void;
}) {
  const wrapRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '220px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !canvasRef.current) return;
    const sample = getPresetMarriageData(template.religion, 'bn');
    void renderMarriageCardCanvas(canvasRef.current, template, sample, null, 0.28, 'a4');
  }, [visible, template]);

  return (
    <button
      ref={wrapRef}
      type="button"
      onClick={onSelect}
      className={`text-left rounded-xl border overflow-hidden bg-white transition-colors flex flex-col ${
        selected
          ? 'border-green-700 ring-2 ring-green-600/25'
          : 'border-slate-200 hover:border-green-500'
      }`}
    >
      <div className="p-2 bg-slate-100 aspect-[1/1.414] flex items-center justify-center">
        {visible ? (
          <canvas
            ref={canvasRef}
            className="w-full h-full object-contain rounded shadow-sm block"
          />
        ) : (
          <div
            className="w-full h-full rounded"
            style={{
              background: `linear-gradient(135deg, ${template.bg1} 0%, ${template.bg2} 100%)`,
            }}
          />
        )}
      </div>
      <div className="px-2.5 py-2 border-t border-slate-100 space-y-0.5">
        <div className="text-xs font-semibold text-slate-900 truncate">{template.nameBn}</div>
        <div className="text-[11px] text-slate-500 truncate">
          {template.nameEn} · {RELIGION_LABELS[template.religion].en}
        </div>
      </div>
    </button>
  );
}

function TextInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-green-600"
      />
    </div>
  );
}
