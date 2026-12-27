import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CYBER_CAFE_GUIDES,
  FORMS_AND_TEMPLATES,
  FormTemplate,
  QuickGuide,
} from '../../data/catalog';
import { apiRequest } from '../../lib/api';
import { scheduleAutoCloudBackup } from '../../lib/cloudVault';
import { useAuth } from '../../contexts/AuthContext';
import { isSafePortalUrl, makeSafeDocId } from '../../lib/types';

export function FormsGuidesView() {
  const { isAdmin } = useAuth();
  const [forms, setForms] = useState<FormTemplate[]>(FORMS_AND_TEMPLATES);
  const [guides, setGuides] = useState<QuickGuide[]>(CYBER_CAFE_GUIDES);
  const [customFormsActive, setCustomFormsActive] = useState(false);
  const [customGuidesActive, setCustomGuidesActive] = useState(false);

  const [selectedFormId, setSelectedFormId] = useState<string | null>(
    FORMS_AND_TEMPLATES[0]?.id ?? null
  );
  const [tab, setTab] = useState<'forms' | 'guides'>('forms');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<FormTemplate | null>(null);
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [editingGuide, setEditingGuide] = useState<QuickGuide | null>(null);
  const [confirmDeleteFormId, setConfirmDeleteFormId] = useState<string | null>(null);
  const [confirmDeleteGuideId, setConfirmDeleteGuideId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<'forms' | 'guides' | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{
          forms: FormTemplate[] | null;
          guides: QuickGuide[] | null;
        }>('/api/forms-guides');
        if (!active) return;
        if (Array.isArray(res.forms)) {
          setForms(res.forms);
          setCustomFormsActive(true);
          setSelectedFormId(res.forms[0]?.id ?? null);
        }
        if (Array.isArray(res.guides)) {
          setGuides(res.guides);
          setCustomGuidesActive(true);
        }
      } catch {
        // Keep built-in defaults if offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const selectedForm = forms.find((f) => f.id === selectedFormId) ?? forms[0] ?? null;

  const persistForms = async (nextForms: FormTemplate[], okMsg: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ forms: FormTemplate[] | null }>(
        '/api/admin/forms-guides',
        {
          method: 'PUT',
          body: JSON.stringify({ forms: nextForms }),
        }
      );
      const updated = Array.isArray(res.forms) ? res.forms : nextForms;
      setForms(updated);
      setCustomFormsActive(true);
      if (!updated.some((f) => f.id === selectedFormId)) {
        setSelectedFormId(updated[0]?.id ?? null);
      }
      setFeedback({ kind: 'ok', text: okMsg });
      scheduleAutoCloudBackup();
      return true;
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'সেভ করা যায়নি।',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const persistGuides = async (nextGuides: QuickGuide[], okMsg: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ guides: QuickGuide[] | null }>(
        '/api/admin/forms-guides',
        {
          method: 'PUT',
          body: JSON.stringify({ guides: nextGuides }),
        }
      );
      const updated = Array.isArray(res.guides) ? res.guides : nextGuides;
      setGuides(updated);
      setCustomGuidesActive(true);
      setFeedback({ kind: 'ok', text: okMsg });
      scheduleAutoCloudBackup();
      return true;
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'সেভ করা যায়নি।',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (target: 'forms' | 'guides') => {
    setSaving(true);
    setConfirmReset(null);
    setFeedback(null);
    try {
      await apiRequest('/api/admin/forms-guides', {
        method: 'PUT',
        body: JSON.stringify({ reset: target }),
      });
      if (target === 'forms') {
        setForms(FORMS_AND_TEMPLATES);
        setCustomFormsActive(false);
        setSelectedFormId(FORMS_AND_TEMPLATES[0]?.id ?? null);
        setFeedback({ kind: 'ok', text: 'ডিফল্ট ফর্ম ও চেকলিস্ট পুনরায় চালু হয়েছে।' });
      } else {
        setGuides(CYBER_CAFE_GUIDES);
        setCustomGuidesActive(false);
        setFeedback({ kind: 'ok', text: 'ডিফল্ট গাইড তালিকা পুনরায় চালু হয়েছে।' });
      }
      scheduleAutoCloudBackup();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'রিস্টোর করা যায়নি।',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            ফর্ম ডাউনলোড, চেকলিস্ট ও গাইড
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            রেশন, পেনশন, ইনকাম/ডমিসাইল ও কাস্ট সার্টিফিকেটের প্রয়োজনীয় নথি, প্রিন্টেবল আবেদনপত্র এবং সাইবার ক্যাফে টিপস
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                if (tab === 'forms') {
                  setEditingForm(null);
                  setFormModalOpen(true);
                } else {
                  setEditingGuide(null);
                  setGuideModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {tab === 'forms' ? 'নতুন ফর্ম / চেকলিস্ট' : 'নতুন গাইড যোগ'}
            </button>

            {((tab === 'forms' && customFormsActive) ||
              (tab === 'guides' && customGuidesActive)) &&
              confirmReset !== tab && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmReset(tab)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  ডিফল্ট
                </button>
              )}

            {confirmReset === tab && (
              <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1 text-[11px]">
                <span className="text-amber-900 font-medium">রিস্টোর করবেন?</span>
                <button
                  type="button"
                  onClick={() => void handleReset(tab)}
                  className="px-2 py-0.5 bg-amber-600 text-white rounded font-semibold hover:bg-amber-700"
                >
                  হ্যাঁ
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(null)}
                  className="px-2 py-0.5 text-slate-600 hover:text-slate-900"
                >
                  না
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-2.5 text-xs text-green-950 no-print">
          <strong>অ্যাডমিন এডিট মোড চালু:</strong> আপনি যেকোনো ফর্ম, চেকলিস্ট ও গাইড যোগ, এডিট বা ডিলিট করতে পারবেন।
        </div>
      )}

      {feedback && (
        <div
          className={`text-xs rounded-xl px-4 py-2.5 border flex items-center justify-between gap-2 no-print ${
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

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit no-print">
        <button
          onClick={() => {
            setTab('forms');
            setConfirmReset(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            tab === 'forms' ? 'bg-white text-green-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          প্রিন্টেবল ফর্ম ও চেকলিস্ট ({forms.length})
        </button>
        <button
          onClick={() => {
            setTab('guides');
            setConfirmReset(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            tab === 'guides' ? 'bg-white text-green-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          সাইবার ক্যাফে গাইড ({guides.length})
        </button>
      </div>

      {tab === 'forms' ? (
        forms.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            কোনো ফর্ম বা চেকলিস্ট নেই। অ্যাডমিন হিসেবে নতুন ফর্ম যোগ করুন।
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-3 no-print">
              {forms.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white border rounded-xl p-4 transition-colors space-y-2 ${
                    selectedForm?.id === item.id
                      ? 'border-green-700 bg-green-50/40'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFormId(item.id)}
                    className="w-full text-left space-y-1.5"
                  >
                    <div className="text-[11px] text-slate-500">
                      {item.code} · {item.department}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-600">{item.summary}</div>
                  </button>

                  {isAdmin && (
                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-dashed border-slate-200">
                      {confirmDeleteFormId === item.id ? (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span className="text-red-700 font-medium">মুছে ফেলবেন?</span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setConfirmDeleteFormId(null);
                              void persistForms(
                                forms.filter((f) => f.id !== item.id),
                                'ফর্মটি তালিকা থেকে মুছে ফেলা হয়েছে।'
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-red-600 text-white rounded font-semibold hover:bg-red-700"
                          >
                            <Check className="w-3 h-3" />
                            হ্যাঁ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFormId(null)}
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
                              setEditingForm(item);
                              setFormModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-green-50 text-green-900 border border-green-200 rounded-md hover:bg-green-100"
                          >
                            <Pencil className="w-3 h-3" />
                            এডিট
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFormId(item.id)}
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

            {selectedForm && (
              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">{selectedForm.department}</div>
                      <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                        {selectedForm.title}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingForm(selectedForm);
                            setFormModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-green-50 hover:bg-green-100 text-green-900 border border-green-300 rounded-lg"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          এডিট করুন
                        </button>
                      )}
                      {selectedForm.officialUrl && isSafePortalUrl(selectedForm.officialUrl) && (
                        <a
                          href={selectedForm.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg"
                        >
                          পোর্টাল খুলুন
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        আবেদনপত্র প্রিন্ট
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-4">
                    <h3 className="text-xs font-semibold text-slate-800 mb-2">
                      প্রয়োজনীয় কাগজপত্র (চেকলিস্ট)
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700 list-disc list-inside">
                      {selectedForm.documents.map((docItem, idx) => (
                        <li key={idx}>{docItem}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-8 print-area space-y-3 text-sm text-slate-900 leading-relaxed">
                  {selectedForm.printableBody.map((line, i) => (
                    <p key={i} className={line === '' ? 'h-2' : ''}>
                      {line}
                    </p>
                  ))}
                  <div className="pt-14 flex justify-between text-xs text-slate-700">
                    <span>তারিখ: ......../......../............</span>
                    <span className="border-t border-slate-500 pt-1 w-40 text-center">
                      আবেদনকারীর স্বাক্ষর
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )
      ) : guides.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          কোনো গাইড নেই। অ্যাডমিন হিসেবে নতুন গাইড যোগ করুন।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {guides.map((g) => (
            <div
              key={g.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="text-xs text-slate-500">{g.category}</div>
                <h3 className="text-base font-bold text-slate-900">{g.title}</h3>
                <ol className="space-y-2 text-sm text-slate-700 list-decimal list-inside leading-relaxed">
                  {g.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              </div>

              {isAdmin && (
                <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-dashed border-slate-200">
                  {confirmDeleteGuideId === g.id ? (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-red-700 font-medium">মুছে ফেলবেন?</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setConfirmDeleteGuideId(null);
                          void persistGuides(
                            guides.filter((item) => item.id !== g.id),
                            'গাইডটি মুছে ফেলা হয়েছে।'
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-red-600 text-white rounded font-semibold hover:bg-red-700"
                      >
                        <Check className="w-3 h-3" />
                        হ্যাঁ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGuideId(null)}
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
                          setEditingGuide(g);
                          setGuideModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-green-50 text-green-900 border border-green-200 rounded-md hover:bg-green-100"
                      >
                        <Pencil className="w-3 h-3" />
                        এডিট
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteGuideId(g.id)}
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

      {formModalOpen && (
        <FormEditorModal
          editing={editingForm}
          saving={saving}
          onClose={() => setFormModalOpen(false)}
          onSave={async (data) => {
            const next = editingForm
              ? forms.map((f) => (f.id === editingForm.id ? data : f))
              : [data, ...forms];
            const ok = await persistForms(
              next,
              editingForm ? 'ফর্ম ও চেকলিস্ট আপডেট হয়েছে।' : 'নতুন ফর্ম ও চেকলিস্ট যোগ হয়েছে।'
            );
            if (ok) {
              setSelectedFormId(data.id);
              setFormModalOpen(false);
            }
          }}
        />
      )}

      {guideModalOpen && (
        <GuideEditorModal
          editing={editingGuide}
          saving={saving}
          onClose={() => setGuideModalOpen(false)}
          onSave={async (data) => {
            const next = editingGuide
              ? guides.map((g) => (g.id === editingGuide.id ? data : g))
              : [data, ...guides];
            const ok = await persistGuides(
              next,
              editingGuide ? 'গাইড আপডেট হয়েছে।' : 'নতুন গাইড যোগ হয়েছে।'
            );
            if (ok) setGuideModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function FormEditorModal({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: FormTemplate | null;
  saving: boolean;
  onClose: () => void;
  onSave: (form: FormTemplate) => Promise<void>;
}) {
  const [title, setTitle] = useState(editing?.title || '');
  const [code, setCode] = useState(editing?.code || '');
  const [department, setDepartment] = useState(editing?.department || '');
  const [summary, setSummary] = useState(editing?.summary || '');
  const [officialUrl, setOfficialUrl] = useState(editing?.officialUrl || '');
  const [documentsText, setDocumentsText] = useState(editing?.documents.join('\n') || '');
  const [bodyText, setBodyText] = useState(editing?.printableBody.join('\n') || '');
  const [errMsg, setErrMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (!title.trim()) {
      setErrMsg('ফর্মের শিরোনাম লিখুন।');
      return;
    }
    const cleanUrl = officialUrl.trim();
    if (cleanUrl && !isSafePortalUrl(cleanUrl)) {
      setErrMsg('সঠিক পোর্টাল লিংক দিন (https://... বা http://...)।');
      return;
    }
    await onSave({
      id: editing?.id || makeSafeDocId('form'),
      code: code.trim() || 'Form',
      title: title.trim(),
      department: department.trim() || 'সাধারণ বিভাগ',
      summary: summary.trim(),
      officialUrl: cleanUrl || undefined,
      documents: documentsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
      printableBody: bodyText.split('\n'),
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
            {editing ? 'ফর্ম ও চেকলিস্ট এডিট করুন' : 'নতুন ফর্ম ও চেকলিস্ট যোগ করুন'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">ফর্মের শিরোনাম *</label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: নতুন রেশন কার্ড আবেদন চেকলিস্ট"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">ফর্ম কোড</label>
            <input
              type="text"
              maxLength={60}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Form 3 / 4"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">বিভাগ / দপ্তর</label>
            <input
              type="text"
              maxLength={120}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="খাদ্য ও সরবরাহ দপ্তর"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">সংক্ষিপ্ত বিবরণ</label>
            <input
              type="text"
              maxLength={260}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="এক লাইনে ফর্মের বিবরণ..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ফর্ম ডাউনলোড / অফিসিয়াল পোর্টাল লিংক (ঐচ্ছিক)
            </label>
            <input
              type="url"
              maxLength={300}
              value={officialUrl}
              onChange={(e) => setOfficialUrl(e.target.value)}
              placeholder="https://example.gov.in/form.pdf"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              প্রয়োজনীয় কাগজপত্র / চেকলিস্ট (প্রতি লাইনে একটি)
            </label>
            <textarea
              rows={4}
              value={documentsText}
              onChange={(e) => setDocumentsText(e.target.value)}
              placeholder={'আধার কার্ডের জেরক্স\nপাসপোর্ট সাইজ ছবি\nব্যাংক পাসবুকের প্রথম পাতা'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-y"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              প্রিন্টেবল আবেদনপত্রের লেখা (প্রতি লাইনে একটি প্যারাগ্রাফ)
            </label>
            <textarea
              rows={5}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder={'মাননীয় আধিকারিক,\nবিষয়: নতুন আবেদন প্রসঙ্গে\n\nমহাশয়,'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-y"
            />
          </div>
        </div>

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
            disabled={saving}
            className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            {saving ? 'সেভ হচ্ছে...' : editing ? 'আপডেট করুন' : 'ফর্ম যোগ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}

function GuideEditorModal({
  editing,
  saving,
  onClose,
  onSave,
}: {
  editing: QuickGuide | null;
  saving: boolean;
  onClose: () => void;
  onSave: (guide: QuickGuide) => Promise<void>;
}) {
  const [title, setTitle] = useState(editing?.title || '');
  const [category, setCategory] = useState(editing?.category || '');
  const [stepsText, setStepsText] = useState(editing?.steps.join('\n') || '');
  const [errMsg, setErrMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    if (!title.trim()) {
      setErrMsg('গাইডের শিরোনাম লিখুন।');
      return;
    }
    await onSave({
      id: editing?.id || makeSafeDocId('guide'),
      title: title.trim(),
      category: category.trim() || 'সাধারণ গাইড',
      steps: stepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-green-200 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-xl my-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            {editing ? 'গাইড এডিট করুন' : 'নতুন সাইবার ক্যাফে গাইড যোগ করুন'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">শিরোনাম *</label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: e-Aadhaar PDF পাসওয়ার্ড খোলার নিয়ম"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">বিভাগ</label>
            <input
              type="text"
              maxLength={80}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="যেমন: আধার কার্ড"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              ধাপসমূহ (প্রতি লাইনে একটি ধাপ)
            </label>
            <textarea
              rows={6}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              placeholder={'প্রথম ধাপ লিখুন\nদ্বিতীয় ধাপ লিখুন\nতৃতীয় ধাপ লিখুন'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none resize-y"
            />
          </div>
        </div>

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
            disabled={saving}
            className="px-5 py-2 text-xs font-bold bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-slate-300"
          >
            {saving ? 'সেভ হচ্ছে...' : editing ? 'আপডেট করুন' : 'গাইড যোগ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
}
