import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  CreditCard,
  Download,
  FileSpreadsheet,
  GitFork,
  Plus,
  Printer,
  Receipt,
  Stamp,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { downloadDataUrl, UNIVERSAL_IMAGE_ACCEPT } from '../../lib/clientTools';
import { useAuth } from '../../contexts/AuthContext';
import { SubscriptionNotice } from '../SubscriptionGate';

type TemplateTab = 'age' | 'resume' | 'family-tree' | 'omr' | 'visiting' | 'stamp' | 'cover' | 'invoice';

export function TemplatesStudio({ onOpenSubscription }: { onOpenSubscription: () => void }) {
  const { hasActiveAccess, trackWork } = useAuth();
  const [tab, setTab] = useState<TemplateTab>('age');

  const requirePro = (fn: () => void) => {
    if (!hasActiveAccess) {
      onOpenSubscription();
      return;
    }
    trackWork('template', `Template (${tab})`);
    fn();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">টেমপ্লেট, কার্ড ও জেনারেটর</h1>
        <p className="text-sm text-slate-600 mt-1">
          রেজুমে, বংশতালিকা, OMR শিট, ভিজিটিং কার্ড, রাবার স্ট্যাম্প, স্কুল কভার পেজ, ক্যাশ মেমো ও বয়স ক্যালকুলেটর
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'age' as const, label: 'বয়স ক্যালকুলেটর', icon: Calendar },
          { id: 'resume' as const, label: 'রেজুমে / বায়োডেটা', icon: UserCheck },
          { id: 'family-tree' as const, label: 'বংশতালিকা', icon: GitFork },
          { id: 'omr' as const, label: 'OMR শিট', icon: FileSpreadsheet },
          { id: 'visiting' as const, label: 'ভিজিটিং কার্ড', icon: CreditCard },
          { id: 'stamp' as const, label: 'রাবার স্ট্যাম্প', icon: Stamp },
          { id: 'cover' as const, label: 'স্কুল কভার পেজ', icon: BookOpen },
          { id: 'invoice' as const, label: 'ক্যাশ মেমো / বিল', icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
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

      {tab === 'age' && <AgeCalculator />}
      {tab === 'resume' && <ResumeBuilder onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'family-tree' && <FamilyTreeMaker onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'omr' && <OmrGenerator onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'visiting' && <VisitingCardMaker onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'stamp' && <RubberStampMaker onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'cover' && <SchoolCoverMaker onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
      {tab === 'invoice' && <CashMemoMaker onRequirePro={requirePro} onOpenSubscription={onOpenSubscription} />}
    </div>
  );
}

/* ---------------- 1. Free Age Calculator ---------------- */
function AgeCalculator() {
  const [dob, setDob] = useState('2000-01-01');
  const [asOf, setAsOf] = useState(() => new Date().toISOString().slice(0, 10));

  const calc = () => {
    const start = new Date(dob);
    const end = new Date(asOf);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return null;

    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();

    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(end.getFullYear(), end.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }

    const totalDays = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const totalWeeks = Math.floor(totalDays / 7);
    const nextBday = new Date(end.getFullYear(), start.getMonth(), start.getDate());
    if (nextBday < end) nextBday.setFullYear(end.getFullYear() + 1);
    const daysToNext = Math.ceil((nextBday.getTime() - end.getTime()) / (1000 * 60 * 60 * 24));

    return { years, months, days, totalDays, totalWeeks, daysToNext };
  };

  const result = calc();

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">জন্ম তারিখ (Date of Birth)</label>
          <input
            type="date"
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">যে তারিখ অনুযায়ী হিসাব</label>
          <input
            type="date"
            value={asOf}
            onChange={(e) => setAsOf(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
          />
        </div>
      </div>

      {result ? (
        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100">
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center">
            <div className="text-3xl font-bold font-mono tabular-nums text-green-800">{result.years}</div>
            <div className="text-xs text-green-900 mt-1">বছর</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
            <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">{result.months}</div>
            <div className="text-xs text-slate-600 mt-1">মাস</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
            <div className="text-3xl font-bold font-mono tabular-nums text-slate-900">{result.days}</div>
            <div className="text-xs text-slate-600 mt-1">দিন</div>
          </div>
          <div className="col-span-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 pt-2">
            <span>মোট দিন: <strong className="font-mono tabular-nums text-slate-900">{result.totalDays.toLocaleString()}</strong></span>
            <span>মোট সপ্তাহ: <strong className="font-mono tabular-nums text-slate-900">{result.totalWeeks.toLocaleString()}</strong></span>
            <span>পরবর্তী জন্মদিন: <strong className="font-mono tabular-nums text-slate-900">{result.daysToNext} দিন পর</strong></span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-red-600">সঠিক জন্ম তারিখ ও লক্ষ্য তারিখ নির্বাচন করুন।</p>
      )}
    </div>
  );
}

/* ---------------- 2. Resume / Biodata Maker ---------------- */
function ResumeBuilder({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [name, setName] = useState('রাহুল দাস');
  const [father, setFather] = useState('শ্যামল দাস');
  const [phone, setPhone] = useState('9876543210');
  const [email, setEmail] = useState('example@gmail.com');
  const [dob, setDob] = useState('15/06/2001');
  const [address, setAddress] = useState('গ্রাম ও পোস্ট: বর্ধমান, পশ্চিমবঙ্গ - 713101');
  const [objective, setObjective] = useState('একটি দায়িত্বশীল প্রতিষ্ঠানে দক্ষতার সাথে কাজ করে নিজের ও প্রতিষ্ঠানের উন্নতিতে অবদান রাখতে চাই।');
  const [education, setEducation] = useState('মাধ্যমিক (WBBSE) - 2017 - 78%\nউচ্চমাধ্যমিক (WBCHSE) - 2019 - 74%\nস্নাতক (B.A.) - 2022 - 68%');
  const [skills, setSkills] = useState('কম্পিউটার বেসিক (MS Office, Excel), বাংলা ও ইংরেজি টাইপিং, অনলাইন ফর্ম ফিলাপ');
  const [photoUrl, setPhotoUrl] = useState('');

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setPhotoUrl(String(reader.result));
    reader.readAsDataURL(f);
  };

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="রেজুমে / বায়োডেটা মেকার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="পুরো নাম" value={name} onChange={setName} />
            <InputField label="পিতার নাম" value={father} onChange={setFather} />
            <InputField label="মোবাইল" value={phone} onChange={setPhone} />
            <InputField label="জন্ম তারিখ" value={dob} onChange={setDob} />
          </div>
          <InputField label="ইমেইল" value={email} onChange={setEmail} />
          <InputField label="ঠিকানা" value={address} onChange={setAddress} />
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">ছবি (ঐচ্ছিক - ব্রাউজারেই থাকবে)</label>
            <input type="file" accept={UNIVERSAL_IMAGE_ACCEPT} onChange={handlePhoto} className="text-xs w-full" />
          </div>
          <TextAreaField label="উদ্দেশ্য (Career Objective)" value={objective} onChange={setObjective} rows={2} />
          <TextAreaField label="শিক্ষাগত যোগ্যতা (প্রতি লাইনে একটি)" value={education} onChange={setEducation} rows={3} />
          <TextAreaField label="দক্ষতা / অভিজ্ঞতা" value={skills} onChange={setSkills} rows={2} />
          <button
            onClick={() => onRequirePro(() => window.print())}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Printer className="w-4 h-4" />
            প্রিন্ট / PDF সেভ করুন
          </button>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 print-area">
          <div className="max-w-[680px] mx-auto space-y-6 text-slate-900">
            <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold">{name || 'নাম'}</h2>
                <p className="text-xs text-slate-600">{address}</p>
                <p className="text-xs text-slate-700 font-mono">
                  {phone} · {email}
                </p>
              </div>
              {photoUrl && (
                <img src={photoUrl} alt="Candidate" className="w-24 h-28 object-cover border border-slate-300" />
              )}
            </div>

            <div className="space-y-1">
              <h3 className="text-xs font-bold text-green-800 pb-1 border-b border-slate-200">ক্যারিয়ার উদ্দেশ্য</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{objective}</p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-green-800 pb-1 border-b border-slate-200">ব্যক্তিগত তথ্য</h3>
              <div className="grid grid-cols-2 gap-y-1.5 text-sm">
                <span className="text-slate-500">পিতার নাম:</span>
                <span>{father}</span>
                <span className="text-slate-500">জন্ম তারিখ:</span>
                <span className="font-mono">{dob}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-green-800 pb-1 border-b border-slate-200">শিক্ষাগত যোগ্যতা</h3>
              <ul className="space-y-1.5 text-sm list-disc list-inside text-slate-800">
                {education.split('\n').filter(Boolean).map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1">
              <h3 className="text-xs font-bold text-green-800 pb-1 border-b border-slate-200">দক্ষতা ও অভিজ্ঞতা</h3>
              <p className="text-sm text-slate-700 leading-relaxed">{skills}</p>
            </div>

            <div className="pt-8 flex items-end justify-between text-xs text-slate-700">
              <div>তারিখ: {new Date().toLocaleDateString('en-IN')}</div>
              <div className="text-center border-t border-slate-500 pt-1 w-40">আবেদনকারীর স্বাক্ষর</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 3. Family Tree Maker (বংশতালিকা) ---------------- */
function FamilyTreeMaker({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [title, setTitle] = useState('বংশতালিকা (Family Tree)');
  const [grandParent, setGrandParent] = useState('স্বর্গীয় হরিপদ মণ্ডল');
  const [parents, setParents] = useState(['রমেশ মণ্ডল', 'সুরেশ মণ্ডল']);
  const [children, setChildren] = useState(['অমিত মণ্ডল (আবেদনকারী)', 'সুজিত মণ্ডল']);
  const [newParent, setNewParent] = useState('');
  const [newChild, setNewChild] = useState('');

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="বংশতালিকা মেকার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <InputField label="শিরোনাম" value={title} onChange={setTitle} />
          <InputField label="মূল পূর্বপুরুষ (দাদু / প্রপিতামহ)" value={grandParent} onChange={setGrandParent} />

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">দ্বিতীয় প্রজন্ম (পিতা / কাকা / জ্যাঠা)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newParent}
                onChange={(e) => setNewParent(e.target.value)}
                placeholder="নাম লিখুন"
                className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
              />
              <button
                onClick={() => {
                  if (newParent.trim()) {
                    setParents((p) => [...p, newParent.trim()]);
                    setNewParent('');
                  }
                }}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              {parents.map((p, i) => (
                <div key={i} className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded">
                  <span>{p}</span>
                  <button onClick={() => setParents((arr) => arr.filter((_, idx) => idx !== i))} className="text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">তৃতীয় প্রজন্ম (সন্তান / আবেদনকারী)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newChild}
                onChange={(e) => setNewChild(e.target.value)}
                placeholder="নাম লিখুন"
                className="flex-1 px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
              />
              <button
                onClick={() => {
                  if (newChild.trim()) {
                    setChildren((c) => [...c, newChild.trim()]);
                    setNewChild('');
                  }
                }}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              {children.map((c, i) => (
                <div key={i} className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded">
                  <span>{c}</span>
                  <button onClick={() => setChildren((arr) => arr.filter((_, idx) => idx !== i))} className="text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => onRequirePro(() => window.print())}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Printer className="w-4 h-4" />
            বংশতালিকা প্রিন্ট / PDF
          </button>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-8 print-area text-center space-y-8">
          <h2 className="text-xl font-bold text-slate-900 pb-3 border-b border-slate-200">{title}</h2>

          <div className="flex flex-col items-center">
            <div className="px-6 py-3 border-2 border-green-800 bg-green-50 rounded-lg font-semibold text-sm text-slate-900">
              {grandParent}
            </div>
            <div className="w-px h-8 bg-slate-400" />
            <div className="flex flex-wrap justify-center gap-4 border-t border-slate-400 pt-6">
              {parents.map((p, i) => (
                <div key={i} className="px-5 py-2.5 border border-slate-700 bg-white rounded-lg text-sm font-medium text-slate-900">
                  {p}
                </div>
              ))}
            </div>
            <div className="w-px h-8 bg-slate-400" />
            <div className="flex flex-wrap justify-center gap-4 border-t border-slate-400 pt-6">
              {children.map((c, i) => (
                <div key={i} className="px-4 py-2 border border-slate-400 bg-slate-50 rounded-lg text-sm text-slate-800">
                  {c}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-12 flex justify-between text-xs text-slate-600 border-t border-slate-100">
            <span>তারিখ: {new Date().toLocaleDateString('en-IN')}</span>
            <span>গ্রাম পঞ্চায়েত / আবেদনকারীর স্বাক্ষর</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 4. OMR Sheet Generator ---------------- */
function OmrGenerator({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [examTitle, setExamTitle] = useState('মক টেস্ট / প্র্যাকটিস OMR শিট');
  const [totalQ, setTotalQ] = useState(50);
  const [optionsCount, setOptionsCount] = useState<4 | 5>(4);
  const labels = optionsCount === 4 ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E'];
  const qs = Array.from({ length: totalQ }, (_, i) => i + 1);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="OMR শিট জেনারেটর" onOpenSubscription={onOpenSubscription} />
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="w-64">
            <InputField label="পরীক্ষার নাম" value={examTitle} onChange={setExamTitle} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">প্রশ্ন সংখ্যা</label>
            <select
              value={totalQ}
              onChange={(e) => setTotalQ(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {[20, 40, 50, 60, 80, 100].map((n) => (
                <option key={n} value={n}>{n} প্রশ্ন</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">অপশন</label>
            <select
              value={optionsCount}
              onChange={(e) => setOptionsCount(Number(e.target.value) as 4 | 5)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value={4}>A - D (৪টি)</option>
              <option value={5}>A - E (৫টি)</option>
            </select>
          </div>
        </div>
        <button
          onClick={() => onRequirePro(() => window.print())}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
        >
          <Printer className="w-4 h-4" />
          OMR প্রিন্ট করুন
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 print-area space-y-5">
        <div className="text-center border-b-2 border-slate-900 pb-3">
          <h2 className="text-lg font-bold text-slate-900">{examTitle}</h2>
          <div className="flex flex-wrap justify-between text-xs text-slate-600 mt-3 gap-3">
            <span>নাম: _____________________________</span>
            <span>রোল নং: __________________</span>
            <span>তারিখ: ______________</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2.5 text-xs">
          {qs.map((q) => (
            <div key={q} className="flex items-center justify-between border-b border-slate-100 pb-1">
              <span className="font-mono tabular-nums font-semibold w-7">{q}.</span>
              <div className="flex items-center gap-1.5">
                {labels.map((l) => (
                  <span
                    key={l}
                    className="w-5 h-5 rounded-full border border-slate-700 inline-flex items-center justify-center text-[10px] font-medium text-slate-700"
                  >
                    {l}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- 5. Visiting Card Maker ---------------- */
function VisitingCardMaker({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [business, setBusiness] = useState('Internetzone Digital Center');
  const [owner, setOwner] = useState('মালিক / অপারেটর');
  const [phone, setPhone] = useState('9354304952');
  const [services, setServices] = useState('আধার · প্যান · ভোটার · রেশন · জেরক্স · পাসপোর্ট ফটো');
  const [address, setAddress] = useState('পশ্চিমবঙ্গ, ভারত');
  const [theme, setTheme] = useState('#14532d');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    c.width = 1050; // 3.5 in @ 300 DPI
    c.height = 600; // 2 in @ 300 DPI

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = theme;
    ctx.fillRect(0, 0, c.width, 190);
    ctx.fillRect(0, c.height - 28, c.width, 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(business, 60, 108);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '26px sans-serif';
    ctx.fillText(services, 60, 156);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(owner, 60, 290);

    ctx.fillStyle = theme;
    ctx.font = 'bold 40px monospace';
    ctx.fillText(`☎ ${phone}`, 60, 385);

    ctx.fillStyle = '#334155';
    ctx.font = '28px sans-serif';
    ctx.fillText(address, 60, 465);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  }, [business, owner, phone, services, address, theme]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="ভিজিটিং কার্ড মেকার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <InputField label="দোকান / ব্যবসার নাম" value={business} onChange={setBusiness} />
          <InputField label="নাম / পদবি" value={owner} onChange={setOwner} />
          <InputField label="ফোন নম্বর" value={phone} onChange={setPhone} />
          <InputField label="পরিষেবার বিবরণ" value={services} onChange={setServices} />
          <InputField label="ঠিকানা" value={address} onChange={setAddress} />
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-700">থিম রঙ:</span>
            {['#14532d', '#0f172a', '#1e3a8a', '#7f1d1d', '#581c87'].map((col) => (
              <button
                key={col}
                onClick={() => setTheme(col)}
                className={`w-6 h-6 rounded-full border-2 ${theme === col ? 'border-slate-900 scale-110' : 'border-transparent'}`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
          <button
            onClick={() =>
              onRequirePro(() => {
                const c = canvasRef.current;
                if (c) downloadDataUrl(c.toDataURL('image/png'), 'internetzone-visiting-card.png');
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Download className="w-4 h-4" />
            ভিজিটিং কার্ড PNG (300 DPI)
          </button>
        </div>
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex items-center justify-center">
          <canvas ref={canvasRef} className="w-full max-w-[600px] border border-slate-200 shadow-sm rounded" />
        </div>
      </div>
    </div>
  );
}

/* ---------------- 6. Rubber Stamp Designer ---------------- */
function RubberStampMaker({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [line1, setLine1] = useState('INTERNETZONE CENTER');
  const [line2, setLine2] = useState('PROPRIETOR');
  const [line3, setLine3] = useState('PH: 9354304952');
  const [shape, setShape] = useState<'rect' | 'circle'>('rect');
  const [ink, setInk] = useState('#1d4ed8');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    c.width = 640;
    c.height = shape === 'rect' ? 280 : 480;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (shape === 'rect') {
      ctx.lineWidth = 8;
      ctx.strokeRect(24, 24, c.width - 48, c.height - 48);
      ctx.lineWidth = 3;
      ctx.strokeRect(38, 38, c.width - 76, c.height - 76);

      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(line1, c.width / 2, 100);
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(line2, c.width / 2, 155);
      ctx.font = '24px monospace';
      ctx.fillText(line3, c.width / 2, 205);
    } else {
      const cx = c.width / 2;
      const cy = c.height / 2;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 195, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 180, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(line1, cx, cy - 55);
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(line2, cx, cy);
      ctx.font = '20px monospace';
      ctx.fillText(line3, cx, cy + 55);
    }
  }, [line1, line2, line3, shape, ink]);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="রাবার স্ট্যাম্প ডিজাইনার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex gap-2">
            <button
              onClick={() => setShape('rect')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg border ${shape === 'rect' ? 'bg-green-600 text-white border-green-700' : 'border-slate-200'}`}
            >
              আয়তাকার
            </button>
            <button
              onClick={() => setShape('circle')}
              className={`flex-1 py-2 text-xs font-medium rounded-lg border ${shape === 'circle' ? 'bg-green-600 text-white border-green-700' : 'border-slate-200'}`}
            >
              গোলাকার
            </button>
          </div>
          <InputField label="উপরের লাইন" value={line1} onChange={setLine1} />
          <InputField label="মাঝের লাইন" value={line2} onChange={setLine2} />
          <InputField label="নিচের লাইন" value={line3} onChange={setLine3} />
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs font-medium text-slate-700">কালির রঙ:</span>
            {['#1d4ed8', '#15803d', '#b91c1c', '#6d28d9', '#0f172a'].map((col) => (
              <button
                key={col}
                onClick={() => setInk(col)}
                className={`w-6 h-6 rounded-full border-2 ${ink === col ? 'border-slate-900' : 'border-transparent'}`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
          <button
            onClick={() =>
              onRequirePro(() => {
                const c = canvasRef.current;
                if (c) downloadDataUrl(c.toDataURL('image/png'), 'internetzone-stamp.png');
              })
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Download className="w-4 h-4" />
            ট্রান্সপারেন্ট PNG ডাউনলোড
          </button>
        </div>
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex items-center justify-center min-h-[300px]">
          <canvas ref={canvasRef} className="max-w-full max-h-[380px]" />
        </div>
      </div>
    </div>
  );
}

/* ---------------- 7. School Project Cover Page ---------------- */
function SchoolCoverMaker({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [school, setSchool] = useState('মডেল হাই স্কুল (উঃ মাঃ)');
  const [subject, setSubject] = useState('বাংলা / পরিবেশ বিজ্ঞান');
  const [topic, setTopic] = useState('পরিবেশ দূষণ ও তার প্রতিকার');
  const [student, setStudent] = useState('অনিমেষ রায়');
  const [cls, setCls] = useState('দশম শ্রেণি (X)');
  const [roll, setRoll] = useState('14');
  const [session, setSession] = useState('2026-2027');

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="স্কুল প্রজেক্ট কভার পেজ" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <InputField label="স্কুল / কলেজের নাম" value={school} onChange={setSchool} />
          <InputField label="বিষয় (Subject)" value={subject} onChange={setSubject} />
          <InputField label="প্রজেক্টের বিষয়বস্তু (Topic)" value={topic} onChange={setTopic} />
          <InputField label="ছাত্র / ছাত্রীর নাম" value={student} onChange={setStudent} />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="শ্রেণি" value={cls} onChange={setCls} />
            <InputField label="রোল নং" value={roll} onChange={setRoll} />
          </div>
          <InputField label="শিক্ষাবর্ষ" value={session} onChange={setSession} />
          <button
            onClick={() => onRequirePro(() => window.print())}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Printer className="w-4 h-4" />
            কভার পেজ প্রিন্ট / PDF
          </button>
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 print-area">
          <div className="border-4 border-double border-green-900 p-10 text-center space-y-8 min-h-[540px] flex flex-col justify-between">
            <div className="space-y-3">
              <h2 className="text-2xl font-bold text-green-900">{school}</h2>
              <p className="text-sm text-slate-600">শিক্ষাবর্ষ: {session}</p>
            </div>
            <div className="space-y-2 py-6 border-y border-green-200">
              <div className="text-xs font-semibold text-green-800 tracking-wide">প্রজেক্ট রিপোর্ট · {subject}</div>
              <h3 className="text-2xl font-bold text-slate-900">{topic}</h3>
            </div>
            <div className="max-w-sm mx-auto w-full text-left text-sm space-y-2 border border-slate-200 rounded-lg p-5">
              <div className="flex justify-between"><span className="text-slate-500">নাম:</span><span className="font-semibold">{student}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">শ্রেণি:</span><span>{cls}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">রোল নং:</span><span className="font-mono">{roll}</span></div>
            </div>
            <div className="flex justify-between text-xs text-slate-600 pt-6">
              <span className="border-t border-slate-500 pt-1 w-36">শিক্ষকের স্বাক্ষর</span>
              <span className="border-t border-slate-500 pt-1 w-36">শিক্ষার্থীর স্বাক্ষর</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- 8. Cash Memo / Invoice Maker ---------------- */
function CashMemoMaker({
  onRequirePro,
  onOpenSubscription,
}: {
  onRequirePro: (fn: () => void) => void;
  onOpenSubscription: () => void;
}) {
  const [shopName, setShopName] = useState('Internetzone Digital Center');
  const [shopPhone, setShopPhone] = useState('9354304952');
  const [customer, setCustomer] = useState('কাস্টমারের নাম');
  const [rows, setRows] = useState([
    { desc: 'অনলাইন ফর্ম ফিলাপ ও প্রিন্ট', qty: 1, rate: 50 },
    { desc: 'পাসপোর্ট ফটো (১২ কপি)', qty: 1, rate: 40 },
  ]);

  const total = rows.reduce((sum, r) => sum + r.qty * r.rate, 0);

  return (
    <div className="space-y-4">
      <SubscriptionNotice toolName="ক্যাশ মেমো / বিল মেকার" onOpenSubscription={onOpenSubscription} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <InputField label="দোকানের নাম" value={shopName} onChange={setShopName} />
          <div className="grid grid-cols-2 gap-3">
            <InputField label="ফোন নম্বর" value={shopPhone} onChange={setShopPhone} />
            <InputField label="কাস্টমারের নাম" value={customer} onChange={setCustomer} />
          </div>
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">কাজ / পণ্যের তালিকা</span>
              <button
                onClick={() => setRows((r) => [...r, { desc: 'নতুন কাজ', qty: 1, rate: 20 }])}
                className="text-xs text-green-700 font-medium hover:underline"
              >
                + লাইন যোগ করুন
              </button>
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  value={r.desc}
                  onChange={(e) => setRows((arr) => arr.map((x, idx) => (idx === i ? { ...x, desc: e.target.value } : x)))}
                  className="col-span-6 px-2 py-1.5 text-xs border border-slate-200 rounded"
                />
                <input
                  type="number"
                  min={1}
                  value={r.qty}
                  onChange={(e) => setRows((arr) => arr.map((x, idx) => (idx === i ? { ...x, qty: Number(e.target.value) } : x)))}
                  className="col-span-2 px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={r.rate}
                  onChange={(e) => setRows((arr) => arr.map((x, idx) => (idx === i ? { ...x, rate: Number(e.target.value) } : x)))}
                  className="col-span-3 px-2 py-1.5 text-xs border border-slate-200 rounded font-mono tabular-nums"
                />
                <button
                  onClick={() => setRows((arr) => arr.filter((_, idx) => idx !== i))}
                  className="col-span-1 text-red-600 flex justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => onRequirePro(() => window.print())}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            <Printer className="w-4 h-4" />
            বিল / রসিদ প্রিন্ট করুন
          </button>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 print-area space-y-6">
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{shopName}</h2>
              <p className="text-xs text-slate-600 font-mono mt-0.5">ফোন: {shopPhone}</p>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div className="font-bold text-slate-900">ক্যাশ মেমো</div>
              <div>তারিখ: {new Date().toLocaleDateString('en-IN')}</div>
            </div>
          </div>

          <div className="text-sm text-slate-800">
            গ্রাহক: <span className="font-semibold">{customer}</span>
          </div>

          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-y border-slate-300 text-xs text-slate-600">
                <th className="text-left py-2">বিবরণ</th>
                <th className="text-right py-2 w-16">সংখ্যা</th>
                <th className="text-right py-2 w-24">দর (₹)</th>
                <th className="text-right py-2 w-24">মোট (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="py-2">{r.desc}</td>
                  <td className="py-2 text-right font-mono tabular-nums">{r.qty}</td>
                  <td className="py-2 text-right font-mono tabular-nums">{r.rate}</td>
                  <td className="py-2 text-right font-mono tabular-nums">{r.qty * r.rate}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-bold">
                <td colSpan={3} className="py-2.5 text-right">সর্বমোট (₹):</td>
                <td className="py-2.5 text-right font-mono tabular-nums">₹{total}</td>
              </tr>
            </tfoot>
          </table>

          <div className="pt-10 flex justify-end text-xs text-slate-700">
            <div className="border-t border-slate-500 pt-1 w-44 text-center">দোকানদারের স্বাক্ষর</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InputField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
      />
    </div>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
      />
    </div>
  );
}
