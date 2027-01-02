import React from 'react';
import { CONTACT_PHONE } from '../../lib/firebase';

export function PoliciesView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">প্রাইভেসি পলিসি, শর্তাবলি ও ডিসক্লেইমার</h1>
        <p className="text-sm text-slate-600 mt-1">Internetzone · যোগাযোগ: {CONTACT_PHONE}</p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
        <h2 className="text-base font-bold text-slate-900">১. প্রাইভেসি পলিসি (কোনো ফাইল সার্ভারে সেভ হয় না)</h2>
        <p className="text-sm text-slate-700 leading-relaxed">
          Internetzone-এর সমস্ত ফটো, সিগনেচার, PDF, আধার/প্যান/ভোটার কার্ড ক্রপ এবং প্রিন্ট লেআউট টুল ১০০% আপনার ডিভাইসের ব্রাউজারে চলে।
          আপনার কোনো PDF, ছবি বা ব্যক্তিগত ডকুমেন্ট আমাদের সার্ভারে আপলোড, সংরক্ষণ বা তৃতীয় পক্ষের কাছে শেয়ার করা হয় না।
          ব্রাউজার ট্যাব বন্ধ করলেই আপনার প্রসেস করা ফাইল মেমোরি থেকে মুছে যায়।
        </p>
        <p className="text-sm text-slate-700 leading-relaxed">
          ডাটাবেজে শুধুমাত্র ম্যানুয়াল রেজিস্ট্রেশন ও সাবস্ক্রিপশন স্ট্যাটাস পরিচালনার জন্য সাধারণ তথ্য (নাম, ফোন নম্বর, ইমেইল, সেন্টারের নাম ও সাবস্ক্রিপশনের মেয়াদ) সংরক্ষিত থাকে।
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
        <h2 className="text-base font-bold text-slate-900">২. ডিসক্লেইমার (সরকারি পোর্টাল নয়)</h2>
        <p className="text-sm text-slate-700 leading-relaxed">
          Internetzone একটি স্বাধীন ডিজিটাল সার্ভিস সেন্টার ও প্রিন্টিং টুলস প্ল্যাটফর্ম। এটি কোনো সরকারি সংস্থা বা ওয়েবসাইটের সাথে সরাসরি যুক্ত নয়।
          সকল কার্ড ক্রপ ও টেমপ্লেট টুল শুধুমাত্র ইউজারের নিজস্ব ডকুমেন্ট সুন্দরভাবে সাজিয়ে প্রিন্ট করার সুবিধার্থে তৈরি — কোনো সরকারি পরিচয়পত্র ইস্যু বা ভেরিফাই করে না।
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
        <h2 className="text-base font-bold text-slate-900">৩. সাবস্ক্রিপশন ও রিফান্ড নীতি</h2>
        <p className="text-sm text-slate-700 leading-relaxed">
          প্রো টুলসমূহ ব্যবহারের জন্য ৩টি সাবস্ক্রিপশন প্ল্যান রয়েছে: <strong>₹30 (৩০ দিন / ১ মাস)</strong>, <strong>₹150 (৬ মাস / ১৮০ দিন)</strong> এবং <strong>₹250 (১ বছর / ৩৬৫ দিন)</strong>। পেমেন্ট সম্পূর্ণ ম্যানুয়াল (কোনো অটোমেটিক পেমেন্ট গেটওয়ে বা অটো-রিনিউয়াল নেই)।
          পেমেন্ট সংক্রান্ত যেকোনো সহায়তার জন্য সরাসরি যোগাযোগ করুন: <strong className="font-mono">{CONTACT_PHONE}</strong>।
        </p>
      </section>
    </div>
  );
}
