import React, { useEffect, useState } from 'react';
import {
  Check,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { scheduleAutoCloudBackup } from '../lib/cloudVault';
import { CONTACT_PHONE } from '../lib/firebase';
import {
  HomeAdBanner,
  HomeAdTheme,
  isSafeAdImageUrl,
  isSafeBannerUrl,
  makeSafeDocId,
} from '../lib/types';
import { AD_THEME_STYLES, HomeAdBannerSlide } from './HomeAdBannerCarousel';

async function compressAdImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('সঠিক JPG/PNG/WebP ছবি দিন।'));
    el.src = dataUrl;
  });

  const maxW = 1400;
  const maxH = 900;
  const scale = Math.min(1, maxW / img.width, maxH / img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ছবি প্রসেস করা যায়নি।');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let quality = 0.78;
  let out = canvas.toDataURL('image/jpeg', quality);
  while (out.length > 380_000 && quality > 0.4) {
    quality -= 0.1;
    out = canvas.toDataURL('image/jpeg', quality);
  }
  if (out.length > 440_000) {
    throw new Error('ছবিটি অনেক বড়। ছোট আকারের ব্যানার ছবি ব্যবহার করুন।');
  }
  return out;
}

export function HomeAdBannerManager() {
  const [ads, setAds] = useState<HomeAdBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HomeAdBanner | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ ads: HomeAdBanner[] }>('/api/ads');
        if (active && Array.isArray(res.ads)) setAds(res.ads);
      } catch {
        // Ignore transient fetch error
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistAds = async (nextAds: HomeAdBanner[], okText: string) => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ ads: HomeAdBanner[] }>('/api/admin/ads', {
        method: 'PUT',
        body: JSON.stringify({ ads: nextAds }),
      });
      const updated = Array.isArray(res.ads) ? res.ads : nextAds;
      setAds(updated);
      window.dispatchEvent(new CustomEvent('iz-ads-updated', { detail: updated }));
      scheduleAutoCloudBackup();
      setStatusMsg({ kind: 'ok', text: okText });
      return true;
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'অ্যাড ব্যানার সেভ করা যায়নি।',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-green-200 rounded-xl p-6 max-w-3xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">হোম পেজ অ্যাড ব্যানার (সামনের বিজ্ঞাপন)</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            হোম স্ক্রিনের একদম উপরে ছবিসহ বা টেক্সটসহ প্রোমোশনাল অ্যাড ব্যানার ও অফার স্লাইডার যোগ করুন (সর্বোচ্চ ১০টি)।
          </p>
        </div>

        <button
          type="button"
          disabled={saving || ads.length >= 10}
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          নতুন অ্যাড ব্যানার
        </button>
      </div>

      {statusMsg && (
        <div
          className={`text-xs rounded-lg px-3 py-2 border flex items-center justify-between gap-2 ${
            statusMsg.kind === 'ok'
              ? 'text-green-900 bg-green-50 border-green-300'
              : 'text-red-700 bg-red-50 border-red-200'
          }`}
        >
          <span>{statusMsg.text}</span>
          <button type="button" onClick={() => setStatusMsg(null)} className="p-0.5 opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-500 py-4 text-center">অ্যাড ব্যানার লোড হচ্ছে...</div>
      ) : ads.length === 0 ? (
        <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
          এখনও কোনো হোম পেজ অ্যাড ব্যানার যোগ করা হয়নি। উপরের <strong>“নতুন অ্যাড ব্যানার”</strong> বাটনে ক্লিক করে প্রথম বিজ্ঞাপন যোগ করুন।
        </div>
      ) : (
        <div className="space-y-4">
          {ads.map((ad) => (
            <div key={ad.id} className="border border-slate-200 rounded-xl p-3 space-y-3 bg-slate-50/40">
              <HomeAdBannerSlide ad={ad} compact />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={saving}
                    checked={ad.enabled}
                    onChange={(e) => {
                      const next = ads.map((a) =>
                        a.id === ad.id ? { ...a, enabled: e.target.checked } : a
                      );
                      void persistAds(
                        next,
                        e.target.checked ? 'অ্যাড ব্যানার চালু করা হয়েছে!' : 'অ্যাড ব্যানার বন্ধ রাখা হয়েছে।'
                      );
                    }}
                    className="w-4 h-4 accent-green-600"
                  />
                  <span>{ad.enabled ? 'হোম পেজে দেখাচ্ছে' : 'লুকানো আছে'}</span>
                </label>

                <div className="flex items-center gap-1.5">
                  {confirmDeleteId === ad.id ? (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-red-700 font-medium">মুছে ফেলবেন?</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void persistAds(
                            ads.filter((a) => a.id !== ad.id),
                            'অ্যাড ব্যানার মুছে ফেলা হয়েছে।'
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-red-600 text-white rounded font-semibold hover:bg-red-700"
                      >
                        <Check className="w-3 h-3" />
                        হ্যাঁ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 bg-slate-100 text-slate-700 rounded hover:bg-slate-200"
                      >
                        বাতিল
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(ad);
                          setFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-green-300 text-green-900 rounded-md hover:bg-green-50"
                      >
                        <Pencil className="w-3 h-3" />
                        এডিট
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(ad.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white border border-red-200 text-red-700 rounded-md hover:bg-red-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        ডিলিট
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {formOpen && (
        <AdBannerFormModal
          editing={editing}
          saving={saving}
          onClose={() => setFormOpen(false)}
          onSave={async (adData) => {
            const next = editing
              ? ads.map((a) => (a.id === editing.id ? adData : a))
              : [adData, ...ads];
            const ok = await persistAds(
              next,
              editing ? 'অ্যাড ব্যানার আপডেট করা হয়েছে!' : 'নতুন অ্যাড ব্যানার হোম পেজে যোগ হয়েছে!'
            );
            if (ok) setFormOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AdBannerFormModal({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: HomeAdBanner | null;
  saving: boolean;
  onClose: () => void;
  onSave: (ad: HomeAdBanner) => Promise<void>;
}) {
  const [title, setTitle] = useState(editing?.title || '');
  const [subtitle, setSubtitle] = useState(editing?.subtitle || '');
  const [imageUrl, setImageUrl] = useState(editing?.imageUrl || '');
  const [ctaLabel, setCtaLabel] = useState(editing?.ctaLabel || '');
  const [ctaUrl, setCtaUrl] = useState(editing?.ctaUrl || '');
  const [theme, setTheme] = useState<HomeAdTheme>(editing?.theme || 'lime');
  const [enabled, setEnabled] = useState(editing?.enabled ?? true);
  const [uploading, setUploading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrMsg('');
    setUploading(true);
    try {
      const compressed = await compressAdImage(file);
      setImageUrl(compressed);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');

    if (!title.trim() && !imageUrl.trim()) {
      setErrMsg('অন্তত শিরোনাম অথবা একটি ব্যানার ছবি দিন।');
      return;
    }
    if (!isSafeBannerUrl(ctaUrl)) {
      setErrMsg('সঠিক বাটন লিংক দিন (https://..., http://..., tel:... অথবা mailto:...)।');
      return;
    }
    if (!isSafeAdImageUrl(imageUrl)) {
      setErrMsg('সঠিক ছবির লিংক দিন অথবা JPG/PNG/WebP ছবি আপলোড করুন।');
      return;
    }

    await onSave({
      id: editing?.id || makeSafeDocId('ad'),
      enabled,
      title: title.trim(),
      subtitle: subtitle.trim(),
      imageUrl: imageUrl.trim(),
      ctaLabel: ctaLabel.trim(),
      ctaUrl: ctaUrl.trim(),
      theme,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-green-200 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-xl my-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            {editing ? 'অ্যাড ব্যানার এডিট করুন' : 'নতুন হোম পেজ অ্যাড ব্যানার'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">লাইভ প্রিভিউ:</div>
          <HomeAdBannerSlide
            compact
            ad={{
              id: 'preview',
              enabled,
              title: title.trim() || (imageUrl ? '' : 'এখানে আপনার বিজ্ঞাপনের শিরোনাম দেখাবে'),
              subtitle: subtitle.trim(),
              imageUrl: imageUrl.trim(),
              ctaLabel: ctaLabel.trim(),
              ctaUrl: ctaUrl.trim(),
              theme,
            }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">বিজ্ঞাপনের শিরোনাম</label>
            <input
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: বিশেষ অফার! নতুন কাস্টমারদের জন্য PVC কার্ড প্রিন্ট"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">বিস্তারিত লেখা (ঐচ্ছিক)</label>
            <textarea
              rows={2}
              maxLength={240}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="অফার বা বিজ্ঞাপনের সংক্ষিপ্ত বিবরণ..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-none"
            />
          </div>

          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-700">ব্যানার ছবি (আপলোড বা লিংক)</label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-green-50 border border-green-300 text-green-900 rounded-lg cursor-pointer hover:bg-green-100">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploading ? 'প্রসেস হচ্ছে...' : 'ছবি আপলোড করুন'}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImagePick} className="hidden" />
              </label>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={imageUrl.startsWith('data:image/') ? '' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={
                  imageUrl.startsWith('data:image/')
                    ? 'ছবি আপলোড হয়েছে (বদলাতে নতুন লিংক দিন বা মুছে দিন)'
                    : 'অথবা ছবির লিংক দিন: https://...'
                }
                className="flex-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="px-2.5 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                >
                  ছবি বাদ দিন
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">বাটন লেখা (ঐচ্ছিক)</label>
            <input
              type="text"
              maxLength={40}
              value={ctaLabel}
              onChange={(e) => setCtaLabel(e.target.value)}
              placeholder="যেমন: যোগাযোগ করুন"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">বাটন লিংক (ঐচ্ছিক)</label>
            <input
              type="text"
              maxLength={250}
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              placeholder={`tel:${CONTACT_PHONE} বা https://...`}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">রঙ / থিম</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['lime', 'blue', 'amber', 'slate'] as HomeAdTheme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    theme === t
                      ? 'border-green-600 bg-green-50 text-green-950 font-semibold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {AD_THEME_STYLES[t].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 accent-green-600"
          />
          <span>সেভ করার পর হোম পেজে চালু রাখুন</span>
        </label>

        {errMsg && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errMsg}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            বাতিল
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            {saving ? 'সেভ হচ্ছে...' : editing ? 'আপডেট করুন' : 'ব্যানার যোগ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}
