import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  GOVT_PORTALS,
  PORTAL_CATEGORIES,
  PortalCategoryId,
  PortalLink,
} from '../../data/catalog';
import { apiRequest } from '../../lib/api';
import { scheduleAutoCloudBackup } from '../../lib/cloudVault';
import { useAuth } from '../../contexts/AuthContext';
import { isSafePortalUrl, makeSafeDocId } from '../../lib/types';

export function GovtPortalsView() {
  const { isAdmin } = useAuth();
  const [portals, setPortals] = useState<PortalLink[]>(GOVT_PORTALS);
  const [isCustom, setIsCustom] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | PortalCategoryId>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PortalLink | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ portals: PortalLink[] | null }>('/api/portals');
        if (!active) return;
        if (Array.isArray(res.portals)) {
          setPortals(res.portals);
          setIsCustom(true);
        } else {
          setPortals(GOVT_PORTALS);
          setIsCustom(false);
        }
      } catch {
        // Keep built-in fallback portals if offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistPortals = async (nextList: PortalLink[], okMessage: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ portals: PortalLink[] | null }>('/api/admin/portals', {
        method: 'PUT',
        body: JSON.stringify({ portals: nextList }),
      });
      setPortals(Array.isArray(res.portals) ? res.portals : nextList);
      setIsCustom(true);
      scheduleAutoCloudBackup();
      setFeedback({ kind: 'ok', text: okMessage });
      return true;
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'সেভ করা যায়নি। আবার চেষ্টা করুন।',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const next = portals.filter((p) => p.id !== id);
    setConfirmDeleteId(null);
    await persistPortals(next, 'ওয়েবসাইটটি তালিকা থেকে মুছে ফেলা হয়েছে।');
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    setFeedback(null);
    setConfirmReset(false);
    try {
      await apiRequest('/api/admin/portals', {
        method: 'PUT',
        body: JSON.stringify({ reset: true }),
      });
      setPortals(GOVT_PORTALS);
      setIsCustom(false);
      scheduleAutoCloudBackup();
      setFeedback({ kind: 'ok', text: 'ডিফল্ট সরকারি ওয়েবসাইট তালিকা পুনরায় চালু হয়েছে।' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'রিস্টোর করা যায়নি।',
      });
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return portals.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameBn.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.officialBadge.toLowerCase().includes(q)
      );
    });
  }, [portals, query, category]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">প্রয়োজনীয় সরকারি ওয়েবসাইট ডিরেক্টরি</h1>
          <p className="text-sm text-slate-600 mt-1">
            সব অফিসিয়াল সরকারি পোর্টাল এক জায়গায় · সরাসরি নতুন ট্যাবে খুলবে ({portals.length}টি পোর্টাল)
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="আধার, প্যান, রেশন, জমি..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                নতুন ওয়েবসাইট যোগ
              </button>

              {isCustom && !confirmReset && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  title="ডিফল্ট তালিকা ফিরিয়ে আনুন"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  ডিফল্ট
                </button>
              )}

              {isCustom && confirmReset && (
                <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 text-[11px]">
                  <span className="text-amber-900 font-medium">রিস্টোর করবেন?</span>
                  <button
                    type="button"
                    onClick={() => void handleResetDefaults()}
                    className="px-2 py-0.5 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700"
                  >
                    হ্যাঁ
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-0.5 text-slate-600 hover:text-slate-900"
                  >
                    না
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-2.5 text-xs text-green-950 flex items-center justify-between gap-2">
          <span>
            <strong>অ্যাডমিন এডিট মোড চালু:</strong> আপনি এখান থেকেই যেকোনো সরকারি ওয়েবসাইট যোগ, এডিট বা ডিলিট করতে পারবেন। সব পরিবর্তন সাথে সাথে কাস্টমাররা দেখতে পাবেন।
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`text-xs rounded-xl px-4 py-2.5 border flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-green-50 border-green-300 text-green-900'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-0.5 opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Category filter buttons */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => setCategory('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            category === 'all'
              ? 'bg-green-600 text-white border-green-700'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          সব বিভাগ ({portals.length})
        </button>
        {PORTAL_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setCategory(cat.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              category === cat.id
                ? 'bg-green-600 text-white border-green-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          আপনার খোঁজার সাথে মিলে এমন কোনো পোর্টাল পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="group bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3 hover:border-green-600 transition-colors"
            >
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-mono text-slate-500 truncate">{p.officialBadge}</div>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 group-hover:text-green-800 transition-colors">
                    {p.nameBn}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{p.description}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-medium text-green-700">
                  <span className="truncate">{p.name}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 ml-2" />
                </div>
              </a>

              {isAdmin && (
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-dashed border-slate-200">
                  {confirmDeleteId === p.id ? (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-red-700 font-medium">মুছে ফেলবেন?</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDelete(p.id)}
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
                          setEditing(p);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-green-50 text-green-900 border border-green-200 rounded-md hover:bg-green-100"
                      >
                        <Pencil className="w-3 h-3" />
                        এডিট
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-red-50 text-red-700 border border-red-200 rounded-md hover:bg-red-100"
                      >
                        <Trash2 className="w-3 h-3" />
                        ডিলিট
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-slate-500">
        দ্রষ্টব্য: Internetzone একটি স্বাধীন ডিজিটাল সার্ভিস ও টুলস প্ল্যাটফর্ম। উপরের লিংকগুলো সরাসরি সংশ্লিষ্ট সরকারি ওয়েবসাইটে নিয়ে যায়।
      </p>

      {modalOpen && (
        <PortalFormModal
          editing={editing}
          saving={saving}
          onClose={() => setModalOpen(false)}
          onSave={async (portalData) => {
            const next = editing
              ? portals.map((item) => (item.id === editing.id ? portalData : item))
              : [portalData, ...portals];
            const ok = await persistPortals(
              next,
              editing ? 'ওয়েবসাইটের তথ্য আপডেট করা হয়েছে।' : 'নতুন ওয়েবসাইট তালিকায় যোগ করা হয়েছে।'
            );
            if (ok) setModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PortalFormModal({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: PortalLink | null;
  saving: boolean;
  onClose: () => void;
  onSave: (portal: PortalLink) => Promise<void>;
}) {
  const [nameBn, setNameBn] = useState(editing?.nameBn || '');
  const [name, setName] = useState(editing?.name || '');
  const [url, setUrl] = useState(editing?.url || '');
  const [category, setCategory] = useState<PortalCategoryId>(editing?.category || 'certificates');
  const [description, setDescription] = useState(editing?.description || '');
  const [officialBadge, setOfficialBadge] = useState(editing?.officialBadge || '');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanNameBn = nameBn.trim();
    const cleanUrl = url.trim();
    if (!cleanNameBn) {
      setErrorMsg('বাংলা নাম লিখুন।');
      return;
    }
    if (!isSafePortalUrl(cleanUrl)) {
      setErrorMsg('সঠিক ওয়েবসাইট লিংক দিন (https://... বা http://...)।');
      return;
    }

    let badge = officialBadge.trim();
    if (!badge) {
      try {
        badge = new URL(cleanUrl).hostname;
      } catch {
        badge = cleanUrl.replace(/^https?:\/\//, '').split('/')[0];
      }
    }

    await onSave({
      id: editing?.id || makeSafeDocId('portal'),
      nameBn: cleanNameBn,
      name: name.trim() || cleanNameBn,
      url: cleanUrl,
      category,
      description: description.trim(),
      officialBadge: badge,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-green-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            {editing ? 'ওয়েবসাইট এডিট করুন' : 'নতুন সরকারি ওয়েবসাইট যোগ করুন'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">বাংলা নাম *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
              placeholder="যেমন: লক্ষ্মীর ভাণ্ডার পোর্টাল"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ইংরেজি নাম (ঐচ্ছিক)</label>
              <input
                type="text"
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Lakshmir Bhandar"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">বিভাগ</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PortalCategoryId)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              >
                {PORTAL_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">ওয়েবসাইট লিংক (URL) *</label>
            <input
              type="url"
              required
              maxLength={300}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.gov.in/"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">সংক্ষিপ্ত বিবরণ</label>
            <textarea
              rows={2}
              maxLength={260}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="এই ওয়েবসাইটে কী কী কাজ হয়..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ডোমেইন ব্যাজ (খালি রাখলে লিংক থেকে অটো নেবে)
            </label>
            <input
              type="text"
              maxLength={80}
              value={officialBadge}
              onChange={(e) => setOfficialBadge(e.target.value)}
              placeholder="example.gov.in"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {errorMsg}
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
            disabled={saving}
            className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            {saving ? 'সেভ হচ্ছে...' : editing ? 'আপডেট করুন' : 'তালিকায় যোগ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}
