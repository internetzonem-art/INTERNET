export interface PortalLink {
  id: string;
  name: string;
  nameBn: string;
  description: string;
  url: string;
  category: PortalCategoryId;
  officialBadge: string;
}

export type PortalCategoryId =
  | 'certificates'
  | 'identity'
  | 'ration-welfare'
  | 'land-agri'
  | 'transport'
  | 'jobs'
  | 'utility';

export interface PortalCategory {
  id: PortalCategoryId;
  label: string;
  labelEn: string;
}

export const PORTAL_CATEGORIES: PortalCategory[] = [
  { id: 'certificates', label: 'সার্টিফিকেট ও নাগরিক পরিষেবা', labelEn: 'Certificates & Citizen' },
  { id: 'identity', label: 'আধার, প্যান, ভোটার ও পরিচয়পত্র', labelEn: 'Aadhaar, PAN & Voter' },
  { id: 'ration-welfare', label: 'রেশন কার্ড ও সরকারি প্রকল্প', labelEn: 'Ration & Welfare Schemes' },
  { id: 'land-agri', label: 'জমি, কৃষি ও গ্রামীণ পরিষেবা', labelEn: 'Land & Agriculture' },
  { id: 'transport', label: 'পরিবহন ও ড্রাইভিং লাইসেন্স', labelEn: 'Transport & License' },
  { id: 'jobs', label: 'চাকরি ও পরীক্ষার পোর্টাল', labelEn: 'Jobs & Exams' },
  { id: 'utility', label: 'বিল, গ্যাস, RD ও টেক সার্ভিস', labelEn: 'Utility & Tech' },
];

export const GOVT_PORTALS: PortalLink[] = [
  // Certificates & Citizen Services
  {
    id: 'wb-edistrict',
    name: 'WB e-District',
    nameBn: 'ওয়েস্ট বেঙ্গল ই-ডিস্ট্রিক্ট',
    description: 'ইনকাম, ডমিসাইল, স্থানীয় বাসিন্দা সার্টিফিকেট ও অন্যান্য নাগরিক পরিষেবা।',
    url: 'https://edistrict.wb.gov.in/',
    category: 'certificates',
    officialBadge: 'edistrict.wb.gov.in',
  },
  {
    id: 'caste-cert',
    name: 'Caste Certificate WB',
    nameBn: 'SC / ST / OBC কাস্ট সার্টিফিকেট',
    description: 'নতুন জাতিগত শংসাপত্রের আবেদন ও স্ট্যাটাস চেক।',
    url: 'https://castcertificatewb.gov.in/',
    category: 'certificates',
    officialBadge: 'castcertificatewb.gov.in',
  },
  {
    id: 'birth-death-wb',
    name: 'Janma-Mrityu Tathya WB',
    nameBn: 'জন্ম ও মৃত্যু শংসাপত্র পোর্টাল',
    description: 'অনলাইনে জন্ম ও মৃত্যু সার্টিফিকেট আবেদন, সংশোধন ও ডাউনলোড।',
    url: 'https://janma-mrityutathya.wb.gov.in/',
    category: 'certificates',
    officialBadge: 'janma-mrityutathya.wb.gov.in',
  },
  {
    id: 'wb-registration',
    name: 'WB Registration (Deed)',
    nameBn: 'জমির দলিল ও বিবাহ রেজিস্ট্রেশন',
    description: 'সার্চিং, মার্কেট ভ্যালু, ই-পেমেন্ট ও দলিল রেজিস্ট্রেশন।',
    url: 'https://wbregistration.gov.in/',
    category: 'certificates',
    officialBadge: 'wbregistration.gov.in',
  },
  {
    id: 'gram-panchayat',
    name: 'WB Gram Panchayat Services',
    nameBn: 'গ্রাম পঞ্চায়েত ট্রেড ও পরিষেবা',
    description: 'ট্রেড এনওসি, বিল্ডিং প্ল্যান ও পঞ্চায়েত অনলাইন পরিষেবা।',
    url: 'https://prd.wb.gov.in/',
    category: 'certificates',
    officialBadge: 'prd.wb.gov.in',
  },
  {
    id: 'silpasathi',
    name: 'Silpa Sathi (Trade License)',
    nameBn: 'শিল্পসাথী — ট্রেড লাইসেন্স',
    description: 'পৌরসভা ও ব্যবসায়িক ট্রেড লাইসেন্স ও উদ্যম রেজিস্ট্রেশন সহায়তা।',
    url: 'https://silpasathi.wb.gov.in/',
    category: 'certificates',
    officialBadge: 'silpasathi.wb.gov.in',
  },

  // Identity
  {
    id: 'myaadhaar',
    name: 'myAadhaar (UIDAI)',
    nameBn: 'আধার ডাউনলোড ও আপডেট',
    description: 'e-Aadhaar ডাউনলোড, PVC কার্ড অর্ডার, অ্যাড্রেস আপডেট ও স্ট্যাটাস।',
    url: 'https://myaadhaar.uidai.gov.in/',
    category: 'identity',
    officialBadge: 'myaadhaar.uidai.gov.in',
  },
  {
    id: 'uidai',
    name: 'UIDAI Official Portal',
    nameBn: 'UIDAI মূল পোর্টাল',
    description: 'আধার ভেরিফিকেশন, এনরোলমেন্ট সেন্টার ও আধার-ব্যাংক লিংক চেক।',
    url: 'https://uidai.gov.in/',
    category: 'identity',
    officialBadge: 'uidai.gov.in',
  },
  {
    id: 'eci-voters',
    name: 'ECI Voters Service Portal',
    nameBn: 'নতুন ভোটার কার্ড ও সংশোধন',
    description: 'Form 6, Form 7, Form 8, e-EPIC ডাউনলোড ও ভোটার লিস্ট।',
    url: 'https://voters.eci.gov.in/',
    category: 'identity',
    officialBadge: 'voters.eci.gov.in',
  },
  {
    id: 'ceo-wb',
    name: 'CEO West Bengal Voter List',
    nameBn: 'পশ্চিমবঙ্গ ভোটার তালিকা',
    description: 'বিধানসভা ভিত্তিক ভোটার তালিকা PDF ডাউনলোড ও সার্চ।',
    url: 'https://ceowestbengal.nic.in/',
    category: 'identity',
    officialBadge: 'ceowestbengal.nic.in',
  },
  {
    id: 'nsdl-pan',
    name: 'Protean / NSDL PAN',
    nameBn: 'NSDL প্যান কার্ড পরিষেবা',
    description: 'নতুন প্যান আবেদন, সংশোধন ও e-PAN ডাউনলোড।',
    url: 'https://www.onlineservices.nsdl.com/paam/endUserRegisterContact.html',
    category: 'identity',
    officialBadge: 'nsdl.com',
  },
  {
    id: 'uti-pan',
    name: 'UTIITSL PAN Service',
    nameBn: 'UTI প্যান কার্ড পোর্টাল',
    description: 'UTI প্যান আবেদন, ট্র্যাক স্ট্যাটাস ও e-PAN ডাউনলোড।',
    url: 'https://www.pan.utiitsl.com/',
    category: 'identity',
    officialBadge: 'pan.utiitsl.com',
  },
  {
    id: 'incometax-epan',
    name: 'Instant e-PAN & Link Check',
    nameBn: 'প্যান-আধার লিংক ও ইনস্ট্যান্ট প্যান',
    description: 'Income Tax পোর্টালে প্যান-আধার লিংক স্ট্যাটাস চেক ও Instant e-PAN।',
    url: 'https://www.incometax.gov.in/iec/foportal/',
    category: 'identity',
    officialBadge: 'incometax.gov.in',
  },
  {
    id: 'passport',
    name: 'Passport Seva',
    nameBn: 'পাসপোর্ট সেবা পোর্টাল',
    description: 'নতুন পাসপোর্ট, রিনিউয়াল ও পুলিশ ভেরিফিকেশন অ্যাপয়েন্টমেন্ট।',
    url: 'https://www.passportindia.gov.in/',
    category: 'identity',
    officialBadge: 'passportindia.gov.in',
  },
  {
    id: 'digilocker',
    name: 'DigiLocker',
    nameBn: 'ডিজিলকার ডিজিটাল ডকুমেন্ট',
    description: 'আধার, মাধ্যমিক মার্কশিট, RC, ড্রাইভিং লাইসেন্স ডিজিটালি সংরক্ষণ।',
    url: 'https://www.digilocker.gov.in/',
    category: 'identity',
    officialBadge: 'digilocker.gov.in',
  },
  {
    id: 'umang',
    name: 'UMANG Portal',
    nameBn: 'উমং — এক পোর্টালে সব সরকারি কাজ',
    description: 'PF, EPFO পাসবুক, পেনশন, স্কলারশিপ ও সরকারি পরিষেবা।',
    url: 'https://web.umang.gov.in/',
    category: 'identity',
    officialBadge: 'web.umang.gov.in',
  },

  // Ration & Welfare
  {
    id: 'wb-food',
    name: 'WB Smart PDS (Ration Card)',
    nameBn: 'ডিজিটাল রেশন কার্ড (খাদ্য সাথী)',
    description: 'নতুন আবেদন, নাম সংশোধন, ই-কেওয়াইসি, e-Ration Card ডাউনলোড।',
    url: 'https://food.wb.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'food.wb.gov.in',
  },
  {
    id: 'lakshmir-bhandar',
    name: 'Lakshmir Bhandar Portal',
    nameBn: 'লক্ষ্মীর ভাণ্ডার স্ট্যাটাস চেক',
    description: 'আবেদন নম্বর বা স্বাস্থ্যসাথী নম্বর দিয়ে পেমেন্ট স্ট্যাটাস চেক।',
    url: 'https://socialsecurity.wb.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'socialsecurity.wb.gov.in',
  },
  {
    id: 'swasthya-sathi',
    name: 'Swasthya Sathi WB',
    nameBn: 'স্বাস্থ্য সাথী কার্ড ও হাসপাতাল তালিকা',
    description: 'স্বাস্থ্যসাথী কার্ড স্ট্যাটাস, URN সার্চ ও তালিকাভুক্ত হাসপাতাল।',
    url: 'https://swasthyasathi.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'swasthyasathi.gov.in',
  },
  {
    id: 'svmcm',
    name: 'Swami Vivekananda Scholarship',
    nameBn: 'স্বামী বিবেকানন্দ স্কলারশিপ (SVMCM)',
    description: 'মাধ্যমিক, উচ্চমাধ্যমিক ও কলেজ ছাত্রছাত্রীদের স্কলারশিপ আবেদন।',
    url: 'https://svmcm.wbhed.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'svmcm.wbhed.gov.in',
  },
  {
    id: 'aikyashree',
    name: 'Aikyashree Scholarship',
    nameBn: 'ঐক্যশ্রী স্কলারশিপ (সংখ্যালঘু)',
    description: 'সংখ্যালঘু ছাত্রছাত্রীদের প্রি-ম্যাট্রিক ও পোস্ট-ম্যাট্রিক স্কলারশিপ।',
    url: 'https://wbmdfcscholarship.in/',
    category: 'ration-welfare',
    officialBadge: 'wbmdfcscholarship.in',
  },
  {
    id: 'nsp',
    name: 'National Scholarship Portal',
    nameBn: 'ন্যাশনাল স্কলারশিপ (NSP)',
    description: 'কেন্দ্রীয় সরকারের সব স্কলারশিপ ও OTR রেজিস্ট্রেশন।',
    url: 'https://scholarships.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'scholarships.gov.in',
  },
  {
    id: 'ayushman',
    name: 'Ayushman Bharat PM-JAY',
    nameBn: 'আয়ুষ্মান ভারত কার্ড',
    description: 'যোগ্যতা যাচাই, নতুন কার্ড আবেদন ও e-KYC।',
    url: 'https://beneficiary.nha.gov.in/',
    category: 'ration-welfare',
    officialBadge: 'beneficiary.nha.gov.in',
  },
  {
    id: 'epfo',
    name: 'EPFO Member Portal',
    nameBn: 'PF ব্যালেন্স, KYC ও ক্লেইম',
    description: 'UAN অ্যাক্টিভেশন, পাসবুক ও PF টাকা তোলার আবেদন।',
    url: 'https://unifiedportal-mem.epfindia.gov.in/memberinterface/',
    category: 'ration-welfare',
    officialBadge: 'epfindia.gov.in',
  },

  // Land & Agri
  {
    id: 'banglarbhumi',
    name: 'Banglarbhumi',
    nameBn: 'বাংলার ভূমি — খতিয়ান ও দাগ তথ্য',
    description: 'জমির পরচা, মিউটেশন, কনভার্সন, RS-LR তথ্য ও মৌজা ম্যাপ।',
    url: 'https://banglarbhumi.gov.in/',
    category: 'land-agri',
    officialBadge: 'banglarbhumi.gov.in',
  },
  {
    id: 'krishak-bandhu',
    name: 'Krishak Bandhu',
    nameBn: 'কৃষক বন্ধু স্ট্যাটাস ও তথ্য',
    description: 'ভোটার নম্বর দিয়ে কৃষক বন্ধু পেমেন্ট ও স্ট্যাটাস চেক।',
    url: 'https://krishakbandhu.net/',
    category: 'land-agri',
    officialBadge: 'krishakbandhu.net',
  },
  {
    id: 'pmkisan',
    name: 'PM-KISAN Samman Nidhi',
    nameBn: 'পিএম কিষাণ সম্মান নিধি',
    description: 'e-KYC, নতুন রেজিস্ট্রেশন ও ইনস্টলমেন্ট স্ট্যাটাস চেক।',
    url: 'https://pmkisan.gov.in/',
    category: 'land-agri',
    officialBadge: 'pmkisan.gov.in',
  },
  {
    id: 'wb-agristack',
    name: 'WB Farmer Registry (Farmer ID)',
    nameBn: 'ফার্মার আইডি / এগ্রিস্ট্যাক',
    description: 'কৃষকদের ডিজিটাল ফার্মার আইডি রেজিস্ট্রেশন পোর্টাল।',
    url: 'https://wbfr.agristack.gov.in/',
    category: 'land-agri',
    officialBadge: 'wbfr.agristack.gov.in',
  },
  {
    id: 'employment-bank',
    name: 'WB Employment Bank',
    nameBn: 'যুবশ্রী / এমপ্লয়মেন্ট ব্যাংক',
    description: 'বেকার ভাতা ও কর্মপ্রার্থী রেজিস্ট্রেশন পোর্টাল।',
    url: 'https://employmentbankwb.gov.in/',
    category: 'land-agri',
    officialBadge: 'employmentbankwb.gov.in',
  },

  // Transport
  {
    id: 'parivahan',
    name: 'Parivahan Sewa',
    nameBn: 'পরিবহন সেবা (মোটর ভেহিকল)',
    description: 'যানবাহন রেজিস্ট্রেশন, ফিটনেস, ট্যাক্স ও পারমিট।',
    url: 'https://parivahan.gov.in/',
    category: 'transport',
    officialBadge: 'parivahan.gov.in',
  },
  {
    id: 'sarathi',
    name: 'Sarathi (Driving License)',
    nameBn: 'লার্নার ও ড্রাইভিং লাইসেন্স',
    description: 'নতুন লার্নার, ড্রাইভিং লাইসেন্স রিনিউ ও ঠিকানা পরিবর্তন।',
    url: 'https://sarathi.parivahan.gov.in/',
    category: 'transport',
    officialBadge: 'sarathi.parivahan.gov.in',
  },
  {
    id: 'echallan',
    name: 'e-Challan Traffic Payment',
    nameBn: 'গাড়ির চালান চেক ও পেমেন্ট',
    description: 'গাড়ি নম্বর দিয়ে অনলাইন ট্রাফিক চালান যাচাই।',
    url: 'https://echallan.parivahan.gov.in/',
    category: 'transport',
    officialBadge: 'echallan.parivahan.gov.in',
  },

  // Jobs
  {
    id: 'wbpsc',
    name: 'WBPSC',
    nameBn: 'পশ্চিমবঙ্গ পাবলিক সার্ভিস কমিশন',
    description: 'WBCS, Clerkship, Miscellaneous ও অন্যান্য সরকারি পরীক্ষা।',
    url: 'https://psc.wb.gov.in/',
    category: 'jobs',
    officialBadge: 'psc.wb.gov.in',
  },
  {
    id: 'wbprb',
    name: 'WB Police Recruitment (PRB)',
    nameBn: 'পশ্চিমবঙ্গ পুলিশ নিয়োগ পোর্টাল',
    description: 'কনস্টেবল, লেডি কনস্টেবল, SI আবেদন ও অ্যাডমিট কার্ড।',
    url: 'https://prb.wb.gov.in/',
    category: 'jobs',
    officialBadge: 'prb.wb.gov.in',
  },
  {
    id: 'ssc',
    name: 'SSC Official Portal',
    nameBn: 'স্টাফ সিলেকশন কমিশন (SSC)',
    description: 'GD, CHSL, CGL, MTS OTR ও অনলাইন ফর্ম ফিলাপ।',
    url: 'https://ssc.gov.in/',
    category: 'jobs',
    officialBadge: 'ssc.gov.in',
  },
  {
    id: 'rrb',
    name: 'Railway Recruitment (RRB)',
    nameBn: 'রেলওয়ে নিয়োগ পোর্টাল',
    description: 'NTPC, Group D, ALP, Technician অনলাইন আবেদন।',
    url: 'https://www.rrbapply.gov.in/',
    category: 'jobs',
    officialBadge: 'rrbapply.gov.in',
  },
  {
    id: 'gds',
    name: 'India Post GDS Online',
    nameBn: 'পোস্ট অফিস GDS নিয়োগ',
    description: 'গ্রামীণ ডাক সেবক আবেদন ও মেরিট লিস্ট।',
    url: 'https://indiapostgdsonline.gov.in/',
    category: 'jobs',
    officialBadge: 'indiapostgdsonline.gov.in',
  },

  // Utility & Tech
  {
    id: 'wbsedcl',
    name: 'WBSEDCL Electricity Bill',
    nameBn: 'WBSEDCL বিদ্যুৎ বিল ও নতুন সংযোগ',
    description: 'অনলাইন বিদ্যুৎ বিল পেমেন্ট, রসিদ ডাউনলোড ও নতুন মিটার আবেদন।',
    url: 'https://www.wbsedcl.in/',
    category: 'utility',
    officialBadge: 'wbsedcl.in',
  },
  {
    id: 'npci',
    name: 'NPCI Aadhaar Seeding Status',
    nameBn: 'NPCI ব্যাংক লিংক / DBT চেক',
    description: 'আপনার কোন ব্যাংক অ্যাকাউন্টে সরকারি টাকা (DBT) ঢুকবে তা দেখুন।',
    url: 'https://www.npci.org.in/',
    category: 'utility',
    officialBadge: 'npci.org.in',
  },
  {
    id: 'mantra-rd',
    name: 'Mantra RD Service',
    nameBn: 'Mantra L1 বায়োমেট্রিক RD সার্ভিস',
    description: 'ফিঙ্গারপ্রিন্ট ডিভাইস ড্রাইভার ডাউনলোড ও RD রিনিউয়াল।',
    url: 'https://download.mantratecapp.com/',
    category: 'utility',
    officialBadge: 'mantratecapp.com',
  },
  {
    id: 'indane-gas',
    name: 'MyLPG / Gas Booking',
    nameBn: 'ইন্ডেন / ভারত / HP গ্যাস বুকিং',
    description: 'গ্যাস e-KYC, সাবসিডি স্ট্যাটাস ও অনলাইন সিলিন্ডার বুকিং।',
    url: 'https://www.mylpg.in/',
    category: 'utility',
    officialBadge: 'mylpg.in',
  },
];

export interface FormTemplate {
  id: string;
  code: string;
  title: string;
  department: string;
  summary: string;
  documents: string[];
  officialUrl?: string;
  printableBody: string[];
}

export const FORMS_AND_TEMPLATES: FormTemplate[] = [
  {
    id: 'ration-form-3',
    code: 'Form 3 / 4',
    title: 'নতুন রেশন কার্ড ও নাম সংযোজন ফর্ম চেকলিস্ট',
    department: 'খাদ্য ও সরবরাহ দপ্তর, পশ্চিমবঙ্গ',
    summary: 'পরিবারে নতুন সদস্য (শিশু বা বিবাহিত) যুক্ত করার ফর্ম ও প্রয়োজনীয় নথি।',
    documents: [
      'পরিবারের প্রধানের ডিজিটাল রেশন কার্ডের জেরক্স',
      'নতুন সদস্যের আধার কার্ড (শিশুদের ক্ষেত্রে জন্ম শংসাপত্র)',
      'বিবাহিত মহিলার ক্ষেত্রে বিবাহের প্রমাণ / স্বামী-স্ত্রীর ঠিকানা প্রমাণ',
      'সচল মোবাইল নম্বর (OTP এর জন্য)',
    ],
    officialUrl: 'https://food.wb.gov.in/',
    printableBody: [
      'প্রতি,',
      'মাননীয় খাদ্য পরিদর্শক মহাশয়,',
      'ব্লক / পৌরসভা: ........................................',
      'জেলা: ....................................................',
      '',
      'বিষয়: ডিজিটাল রেশন কার্ডে নতুন সদস্যের নাম সংযোজন / সংশোধন প্রসঙ্গে।',
      '',
      'মহাশয়,',
      'সবিনয় নিবেদন এই যে, আমি ...................................................., পিতা/স্বামী: ...................................................., গ্রাম/পাড়া: ........................................, পোস্ট: ........................................, থানা: ........................................, পিন: .................... — আমাদের পরিবারের রেশন কার্ড নম্বর: ........................................।',
      '',
      'অতএব মহাশয়ের নিকট বিনীত প্রার্থনা, সংযুক্ত নথিপত্র যাচাই করে প্রয়োজনীয় ব্যবস্থা গ্রহণের অনুরোধ জানাচ্ছি।',
      '',
      'সংযুক্ত নথি: আধার কার্ড, জন্ম শংসাপত্র / রেশন কার্ড জেরক্স।',
    ],
  },
  {
    id: 'joy-bangla',
    code: 'Old Age / Widow',
    title: 'জয় বাংলা পেনশন (বার্ধক্য / বিধবা / প্রতিবন্ধী ভাতা)',
    department: 'সমাজ কল্যাণ দপ্তর',
    summary: '৬০ বছরের বেশি বয়সী নাগরিক, বিধবা ও প্রতিবন্ধীদের মাসিক পেনশন আবেদন নির্দেশিকা।',
    documents: [
      '২ কপি রঙিন পাসপোর্ট সাইজ ছবি',
      'আধার কার্ড, ভোটার কার্ড ও রেশন কার্ডের জেরক্স',
      'বয়সের প্রমাণপত্র / জন্ম শংসাপত্র (বার্ধক্য ভাতার ক্ষেত্রে)',
      'স্বামীর মৃত্যু শংসাপত্র (বিধবা ভাতা) / প্রতিবন্ধী সার্টিফিকেট',
      'ব্যাংক পাসবুকের প্রথম পাতার স্পষ্ট জেরক্স (IFSC সহ)',
    ],
    officialUrl: 'https://socialsecurity.wb.gov.in/',
    printableBody: [
      'প্রতি,',
      'মাননীয় সমষ্টি উন্নয়ন আধিকারিক (BDO) মহাশয়,',
      'ব্লক: ........................................, জেলা: ........................................',
      '',
      'বিষয়: বার্ধক্য / বিধবা / প্রতিবন্ধী ভাতা (জয় বাংলা পেনশন) মঞ্জুরির আবেদন।',
      '',
      'মহাশয়,',
      'আমি ...................................................., পিতা/স্বামী: ...................................................., জন্ম তারিখ: ......../......../............, মোবাইল নম্বর: ............................। আমার পরিবারের আর্থিক অবস্থা অত্যন্ত দুর্বল এবং আমি সরকারি পেনশন প্রকল্পের যোগ্য।',
      '',
      'অতএব দয়া করে আমার আবেদনটি অনুমোদন করে বাধিত করবেন।',
    ],
  },
  {
    id: 'income-self',
    code: 'Income / Domicile',
    title: 'আয় ও স্থানীয় বাসিন্দা সার্টিফিকেটের স্ব-ঘোষণাপত্র',
    department: 'BDO / SDO (e-District)',
    summary: 'স্কলারশিপ ও সরকারি চাকরির জন্য ইনকাম ও রেসিডেন্সিয়াল সার্টিফিকেটের আবেদন ফরম্যাট।',
    documents: [
      'গ্রাম পঞ্চায়েত প্রধান বা কাউন্সিলরের ইনকাম সার্টিফিকেট',
      'আবেদনকারীর আধার কার্ড ও ভোটার কার্ড',
      'পাসপোর্ট সাইজ ছবি ও ডিজিটাল সিগনেচার',
      'জমির পরচা / রেশন কার্ড (প্রয়োজনে)',
    ],
    officialUrl: 'https://edistrict.wb.gov.in/',
    printableBody: [
      'স্ব-ঘোষণাপত্র (Self Declaration for Income / Residence)',
      '',
      'আমি শ্রী/শ্রীমতী ...................................................., পিতা/স্বামী: ...................................................., গ্রাম: ........................................, পোস্ট: ........................................, থানা: ........................................, জেলা: ........................................, পিন: ....................।',
      '',
      'আমি সজ্ঞানে ঘোষণা করছি যে, আমার/আমাদের পরিবারের বার্ষিক মোট আয় আনুমানিক ............................ টাকা (কথায়: ............................................................)। উপরোক্ত সকল তথ্য সম্পূর্ণ সত্য।',
      '',
      'তারিখ: ......../......../............',
    ],
  },
  {
    id: 'caste-check',
    code: 'SC / ST / OBC',
    title: 'কাস্ট সার্টিফিকেট (নতুন আবেদন চেকলিস্ট)',
    department: 'অনগ্রসর শ্রেণি কল্যাণ দপ্তর',
    summary: 'ব্লাড রিলেশন বা ১৯৫০ সালের পূর্ববর্তী নথির মাধ্যমে SC/ST/OBC সার্টিফিকেট।',
    documents: [
      'রক্তের সম্পর্কের কারও কাস্ট সার্টিফিকেট (যদি থাকে)',
      'বংশতালিকা (Family Tree — আমাদের ফ্যামিলি ট্রি মেকার থেকে তৈরি করুন)',
      'পিতা ও আবেদনকারীর আধার, ভোটার ও জন্ম শংসাপত্র',
      'জমির দলিল বা পুরাতন খতিয়ান (১৯৫০/১৯৭১ সালের প্রমাণ)',
    ],
    officialUrl: 'https://castcertificatewb.gov.in/',
    printableBody: [
      'কাস্ট সার্টিফিকেট ভেরিফিকেশন কভার নোট',
      '',
      'আবেদনকারীর নাম: ....................................................',
      'পিতার নাম: ....................................................',
      'আবেদন নম্বর (Application No): ....................................................',
      'সম্প্রদায় / সাব-কাস্ট: ....................................................',
      'রক্তের সম্পর্কের সার্টিফিকেট নম্বর: ....................................................',
      'সংযুক্ত নথি: [ ] আধার  [ ] ভোটার  [ ] বংশতালিকা  [ ] মাধ্যমিক অ্যাডমিট  [ ] প্রধানের প্রত্যয়ন',
    ],
  },
  {
    id: 'annapurna',
    code: 'Annapurna / Welfare',
    title: 'অন্নপূর্ণা যোজনা / রেশন ডিলার পরিবর্তন আবেদন',
    department: 'খাদ্য ও সরবরাহ দপ্তর',
    summary: 'রেশন দোকান পরিবর্তন বা রেশন কার্ড সারেন্ডার/ট্রান্সফার করার ফরম্যাট।',
    documents: [
      'বর্তমান ডিজিটাল রেশন কার্ড',
      'আধার কার্ড ও নতুন ঠিকানার প্রমাণ',
      'নতুন রেশন ডিলারের নাম ও FPS কোড',
    ],
    officialUrl: 'https://food.wb.gov.in/',
    printableBody: [
      'প্রতি,',
      'মাননীয় খাদ্য ও সরবরাহ আধিকারিক,',
      '',
      'বিষয়: রেশন দোকান (FPS) পরিবর্তনের আবেদন।',
      '',
      'মহাশয়,',
      'আমি ...................................................., রেশন কার্ড নং: ........................................। বর্তমান ঠিকানা পরিবর্তনের কারণে আমার রেশন কার্ডটি বর্তমান ডিলার (..................................) থেকে নতুন ডিলার (.................................., FPS কোড: ..............) এ স্থানান্তরের অনুরোধ করছি।',
    ],
  },
  {
    id: 'farmer-id',
    code: 'Farmer ID',
    title: 'কৃষক বন্ধু ও ফার্মার আইডি ডকুমেন্ট চেকলিস্ট',
    department: 'কৃষি দপ্তর, পশ্চিমবঙ্গ',
    summary: 'কৃষকদের আর্থিক সহায়তা ও PM-KISAN এর জন্য প্রয়োজনীয় নথির তালিকা।',
    documents: [
      'সাম্প্রতিক কম্পিউটারাইজড জমির পরচা (খতিয়ান)',
      'আধার কার্ড ও ভোটার কার্ড (আধারে মোবাইল লিংক থাকতে হবে)',
      'ব্যাংক পাসবুক (DBT / NPCI সক্রিয়)',
      '১ কপি পাসপোর্ট সাইজ ছবি',
    ],
    officialUrl: 'https://krishakbandhu.net/',
    printableBody: [
      'কৃষি নথি চেকলিস্ট (Krishak Bandhu / PM-KISAN / Farmer ID)',
      '',
      'কৃষকের নাম: ....................................................',
      'মোবাইল নম্বর: ....................................................',
      'খতিয়ান নম্বর: ....................................................  মৌজা ও JL নং: ....................................',
      'ব্যাংকের নাম ও অ্যাকাউন্ট: ....................................................................................',
    ],
  },
];

export interface QuickGuide {
  id: string;
  title: string;
  category: string;
  steps: string[];
}

export const CYBER_CAFE_GUIDES: QuickGuide[] = [
  {
    id: 'eaadhaar-pass',
    title: 'e-Aadhaar PDF পাসওয়ার্ড খোলার নিয়ম',
    category: 'আধার কার্ড',
    steps: [
      'পাসওয়ার্ড হয় মোট ৮ অক্ষরের: নামের প্রথম ৪টি অক্ষর (বড় হাতের ইংরেজি) + জন্ম সাল।',
      'উদাহরণ: নাম যদি ANISUR RAHMAN এবং জন্মসাল 1995 হয়, তাহলে পাসওয়ার্ড হবে ANIS1995।',
      'আমাদের Smart ID Card Crop টুলে সরাসরি পাসওয়ার্ড দিয়ে PDF খুলে PVC কার্ড বানাতে পারবেন — কোনো ফাইল সার্ভারে যায় না।',
    ],
  },
  {
    id: 'pan-aadhaar',
    title: 'প্যান-আধার লিংক স্ট্যাটাস চেক করার নিয়ম',
    category: 'প্যান কার্ড',
    steps: [
      'incometax.gov.in পোর্টালে গিয়ে "Link Aadhaar Status" অপশনে ক্লিক করুন।',
      '১০ অক্ষরের প্যান নম্বর ও ১২ অক্ষরের আধার নম্বর দিন।',
      '"View Link Aadhaar Status" বাটনে ক্লিক করলেই লিংক আছে কিনা দেখা যাবে।',
    ],
  },
  {
    id: 'npci-dbt',
    title: 'ব্যাংকে NPCI / DBT সক্রিয় আছে কিনা দেখা',
    category: 'ব্যাংকিং',
    steps: [
      'myaadhaar.uidai.gov.in এ আধার ও OTP দিয়ে লগইন করুন।',
      '"Bank Seeding Status" অপশনে ক্লিক করুন।',
      'সেখানে দেখাবে কোন ব্যাংকে আপনার Aadhaar Seeding "Active" আছে — স্কলারশিপ ও সরকারি ভাতা সেই অ্যাকাউন্টেই ঢুকবে।',
    ],
  },
  {
    id: 'mantra-rd',
    title: 'Mantra L1 RD Service রিনিউয়াল নির্দেশিকা',
    category: 'টেকনিক্যাল',
    steps: [
      'ডিভাইসের পেছনের Serial Number টি লিখে রাখুন।',
      'Mantra অফিসিয়াল পোর্টাল থেকে সর্বশেষ MFS110 / L1 RD Service ড্রাইভার ইনস্টল করুন।',
      'রিনিউ করার পর ব্রাউজার ও সার্ভিস রিস্টার্ট করে AEPS পোর্টালে টেস্ট করুন।',
    ],
  },
];
