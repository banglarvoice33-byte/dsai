export type GovernmentServiceCategory = "jobs" | "tender" | "business" | "land" | "transport" | "pension" | "education" | "office" | "tax" | "legal" | "healthcare";

export type GovernmentService = {
  id: string;
  title: string;
  agency: string;
  category: GovernmentServiceCategory;
  categoryLabel: string;
  description: string;
  officialUrl: string;
  workflow: "government" | "jobs" | "document";
  preparation: string[];
  boundary: string;
  aliases?: string[];
  guidanceUrl?: string;
  prerequisites?: string[];
  verifiedAt?: string;
};

/**
 * Curated official Bangladesh portals. These links are a navigation directory,
 * not an assertion that DSAI is integrated with or authorized to submit to them.
 * Recheck each portal's notices and requirements before acting.
 */
export const governmentServices: GovernmentService[] = [
  {
    id: "bpsc",
    title: "সরকারি চাকরি ও BPSC আবেদন",
    agency: "বাংলাদেশ সরকারি কর্ম কমিশন / Teletalk",
    category: "jobs",
    categoryLabel: "চাকরি",
    description: "BPSC-এর বিজ্ঞপ্তি, আবেদন, ফি ও প্রবেশপত্রের জন্য সরকারি আবেদন পোর্টাল।",
    officialUrl: "https://bpsc.teletalk.com.bd/",
    workflow: "jobs",
    aliases: ["bpsc","bpsc application","বাংলাদেশ সরকারি কর্ম কমিশন","সরকারি কর্ম কমিশন","বিসিএস আবেদন"],
    preparation: ["সর্বশেষ নিয়োগ বিজ্ঞপ্তি ও পদের যোগ্যতা মিলিয়ে নিন", "শিক্ষাগত সনদ, NID, ছবি ও স্বাক্ষর প্রস্তুত রাখুন", "আবেদনের শেষ সময় ও ফি প্রদানের নির্দেশনা নোট করুন"],
    boundary: "আবেদন ও ফি Teletalk/BPSC পোর্টালেই সম্পন্ন হবে।"
  },
  {
    id: "bcc-recruitment",
    title: "সরকারি সংস্থার e-Recruitment",
    agency: "বাংলাদেশ কম্পিউটার কাউন্সিল (BCC)",
    category: "jobs",
    categoryLabel: "চাকরি",
    description: "BCC ও সংশ্লিষ্ট সংস্থার অনলাইন নিয়োগ বিজ্ঞপ্তি ও আবেদন।",
    officialUrl: "https://erecruitment.bcc.gov.bd/",
    workflow: "jobs",
    aliases: ["bcc recruitment","erecruitment","bcc নিয়োগ","বাংলাদেশ কম্পিউটার কাউন্সিল নিয়োগ"],
    preparation: ["বিজ্ঞপ্তির পদ, গ্রেড ও যোগ্যতা যাচাই করুন", "শিক্ষাগত ও অভিজ্ঞতার প্রমাণপত্র প্রস্তুত রাখুন", "আবেদন ও পরীক্ষার নোটিশের তারিখ সংরক্ষণ করুন"],
    boundary: "এটি সব সরকারি চাকরির একক পোর্টাল নয়; বিজ্ঞপ্তিতে উল্লিখিত পোর্টাল অনুসরণ করুন।"
  },
  {
    id: "egp",
    prerequisites: ["etin"],
    verifiedAt: "2026-12-03",
    title: "সরকারি টেন্ডার ও e-GP",
    agency: "Bangladesh Public Procurement Authority (BPPA)",
    category: "tender",
    categoryLabel: "টেন্ডার",
    description: "সরকারি e-Tender, Annual Procurement Plan, awarded contract ও procurement notice খুঁজুন।",
    officialUrl: "https://www.eprocure.gov.bd/",
    workflow: "government",
    aliases: ["e-gp","egp","সরকারি টেন্ডার","সরকারি দরপত্র","ই-জিপি"],
    preparation: ["Tender ID, Procuring Entity ও deadline নোট করুন", "যোগ্যতা, অভিজ্ঞতা, turnover, TIN/VAT ও লাইসেন্সের শর্ত আলাদা করুন", "Tender document, security ও submission instructions যাচাই করুন"],
    boundary: "দরপত্র জমা, tender security ও চূড়ান্ত submission কেবল e-GP-তে করবেন। DSAI কোনো bid জমা বা অনুমোদন করে না।"
  },
  {
    id: "rjsc",
    title: "কোম্পানি নিবন্ধন ও eBRS",
    agency: "Registrar of Joint Stock Companies and Firms (RJSC)",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "নামের ছাড়পত্র, কোম্পানি নিবন্ধন, আবেদন-অবস্থা ও ফি-সংক্রান্ত সরকারি সেবা।",
    officialUrl: "https://ebrs.rjsc.gov.bd/public/home",
    workflow: "government",
    aliases: ["rjsc","কোম্পানি নিবন্ধন","কোম্পানি রেজিস্ট্রেশন","নামের ছাড়পত্র"],
    preparation: ["প্রতিষ্ঠানের ধরন ও প্রস্তাবিত নাম ঠিক করুন", "পরিচালক/শেয়ারহোল্ডারদের পরিচয় ও সম্মতির নথি প্রস্তুত করুন", "MoA/AoA, ঠিকানা, মূলধন ও ফি-তালিকা যাচাই করুন"],
    boundary: "eBRS-এর সর্বশেষ notice ও eligibility দেখে তারপর আবেদন বা payment করুন।"
  },
  {
    id: "banglabiz",
    title: "BanglaBiz — ব্যবসার অনুমোদন",
    agency: "Invest Bangladesh",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "ব্যবসা শুরু, প্রয়োজনীয় অনুমোদন খোঁজা এবং বিভিন্ন সংস্থার সেবায় যাওয়ার সমন্বিত গেটওয়ে।",
    officialUrl: "https://banglabiz.gov.bd/",
    workflow: "government",
    aliases: ["banglabiz","ব্যবসার অনুমোদন","ব্যবসা শুরু","ব্যবসার লাইসেন্স"],
    preparation: ["ব্যবসার ধরন, অবস্থান ও কার্যক্রম নির্ধারণ করুন", "প্রযোজ্য লাইসেন্স ও অনুমোদনের তালিকা বের করুন", "প্রতিটি সংস্থার নিজস্ব নথি ও ফি যাচাই করুন"],
    boundary: "প্রতিটি অনুমোদনের চূড়ান্ত আবেদন সংশ্লিষ্ট সরকারি সিস্টেমে হবে।"
  },
  {
    id: "invest-bangladesh",
    title: "বিনিয়োগ ও OSS সেবা",
    agency: "Invest Bangladesh",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "বিনিয়োগকারী তথ্য, সেবা নির্দেশনা ও সরকারি One-Stop Service সম্পর্কে জানুন।",
    officialUrl: "https://bidaquickserv.org/",
    workflow: "government",
    aliases: ["invest bangladesh","bida","one stop service","oss বিনিয়োগ","বিনিয়োগ সেবা"],
    preparation: ["বিনিয়োগ প্রকল্প ও খাতের বিবরণ লিখুন", "প্রতিষ্ঠানের নিবন্ধন ও আর্থিক নথি প্রস্তুত করুন", "প্রযোজ্য অনুমোদন ও সময়সীমা সংশ্লিষ্ট OSS-এ যাচাই করুন"],
    boundary: "DSAI কেবল প্রস্তুতি ও নথি সংগঠনে সহায়তা করবে; সরকারি অনুমোদন দেবে না।"
  },
  {
    id: "land-mutation",
    title: "ভূমি নামজারি / e-Mutation",
    agency: "ভূমি মন্ত্রণালয়",
    category: "land",
    categoryLabel: "ভূমি",
    description: "নামজারি আবেদন, আবেদনের অবস্থা ও ভূমি-সংক্রান্ত অনলাইন নির্দেশনা।",
    officialUrl: "https://mutation.land.gov.bd/",
    workflow: "government",
    aliases: ["land mutation","e-mutation","নামজারি","ই-মিউটেশন","ভূমি নামজারি"],
    preparation: ["দলিল, খতিয়ান, দাগ ও জমির পরিমাণ একত্র করুন", "মালিকের নাম ও পরিচয়পত্রের তথ্য মিলিয়ে নিন", "অমিল বা বিরোধ থাকলে আইনজীবী/ভূমি অফিসে যাচাই করুন"],
    boundary: "AI নথির অমিল দেখাতে পারে, কিন্তু মালিকানা নির্ধারণ বা আইনি সিদ্ধান্ত দিতে পারে না।"
  },
  {
    id: "brta",
    title: "ড্রাইভিং লাইসেন্স ও BRTA সেবা",
    agency: "বাংলাদেশ সড়ক পরিবহন কর্তৃপক্ষ (BRTA)",
    category: "transport",
    categoryLabel: "পরিবহন",
    description: "লার্নার, স্মার্ট ড্রাইভিং লাইসেন্স, নবায়ন, ফি ক্যালকুলেটর ও যাচাই।",
    officialUrl: "https://bsp.brta.gov.bd/?lan=en",
    workflow: "government",
    aliases: ["brta","ড্রাইভিং লাইসেন্স","লার্নার লাইসেন্স","স্মার্ট ড্রাইভিং লাইসেন্স"],
    preparation: ["লাইসেন্সের ধরন ও মেয়াদ যাচাই করুন", "NID, ছবি, মেডিকেল/প্রশিক্ষণ নথি প্রস্তুত রাখুন", "ফি ও appointment নির্দেশনা BRTA পোর্টালে মিলিয়ে নিন"],
    boundary: "আবেদন, বায়োমেট্রিক ও payment BRTA-র নিজস্ব ব্যবস্থায় হবে।"
  },
  {
    id: "pension",
    title: "সর্বজনীন পেনশন",
    agency: "জাতীয় পেনশন কর্তৃপক্ষ",
    category: "pension",
    categoryLabel: "পেনশন",
    description: "প্রবাস, প্রগতি, সুরক্ষা ও সমতা স্কিমের সরকারি তথ্য ও নিবন্ধন।",
    officialUrl: "https://upension.gov.bd/",
    workflow: "government",
    aliases: ["universal pension","upension","সর্বজনীন পেনশন","পেনশন স্কিম"],
    preparation: ["আপনার জন্য প্রযোজ্য স্কিম ও যোগ্যতা পড়ুন", "পরিচয়, ব্যাংক/MFS ও যোগাযোগের তথ্য প্রস্তুত করুন", "চাঁদা ও শর্ত সরাসরি সরকারি পোর্টালে যাচাই করুন"],
    boundary: "DSAI আর্থিক পরামর্শ বা সরকারি নিবন্ধন/চাঁদা গ্রহণ করে না।"
  },
  {
    id: "xi-admission",
    title: "একাদশ শ্রেণিতে ভর্তি",
    agency: "শিক্ষা মন্ত্রণালয় / শিক্ষা বোর্ডসমূহ",
    category: "education",
    categoryLabel: "শিক্ষা",
    description: "একাদশ শ্রেণির কেন্দ্রীয় অনলাইন আবেদন, পছন্দক্রম, ফলাফল ও migration notice।",
    officialUrl: "https://xiclassadmission.gov.bd/",
    workflow: "government",
    aliases: ["xi admission","xiclassadmission","একাদশ শ্রেণিতে ভর্তি","একাদশ ভর্তি"],
    preparation: ["SSC/সমমানের ফল ও বোর্ডের তথ্য প্রস্তুত রাখুন", "কলেজের পছন্দক্রম ও আসন/যোগ্যতা যাচাই করুন", "চলতি ধাপের deadline ও confirmation fee নোট করুন"],
    boundary: "আবেদন, পছন্দক্রম ও confirmation fee সরকারি ভর্তি পোর্টালেই সম্পন্ন হবে।"
  },
  {
    id: "dnothi",
    title: "D-Nothi / দাপ্তরিক নথি",
    agency: "সরকারি দপ্তরসমূহ",
    category: "office",
    categoryLabel: "দাপ্তরিক",
    description: "সরকারি দাপ্তরিক নথি ও e-service portal-এ যাওয়ার সরকারি প্রবেশপথ।",
    officialUrl: "https://portal.nothi.gov.bd/index.html",
    workflow: "document",
    aliases: ["d-nothi","dnothi","ডি-নথি","দাপ্তরিক নথি"],
    preparation: ["নথির বিষয়, প্রাপক ও reference number লিখুন", "সংযুক্তির তালিকা ও তারিখ মিলিয়ে নিন", "দাপ্তরিক অনুমোদন ও স্বাক্ষরের নিয়ম অনুসরণ করুন"],
    boundary: "ব্যক্তিগত D-Nothi account বা সরকারি দপ্তরের অনুমতি ছাড়া DSAI কোনো নথি দাখিল করতে পারে না।"
  },

  {
    id: "boesl",
    title: "বিদেশে সরকারি চাকরি ও BOESL আবেদন",
    agency: "Bangladesh Overseas Employment and Services Ltd. (BOESL)",
    category: "jobs",
    categoryLabel: "বিদেশে চাকরি",
    description: "সরকারি overseas recruitment notice, BRMS registration, job application ও আবেদনের status দেখুন।",
    officialUrl: "https://brms.boesl.gov.bd/",
    workflow: "jobs",
    aliases: ["boesl","brms","বিদেশে সরকারি চাকরি","বোয়েসেল"],
    preparation: ["শুধু BOESL-এর সর্বশেষ নিয়োগ বিজ্ঞপ্তি ও job offer যাচাই করুন", "পাসপোর্ট, পরিচয়, দক্ষতা ও অভিজ্ঞতার নথি প্রস্তুত রাখুন", "কোনো দালালকে টাকা দেওয়ার আগে BOESL-এর official notice ও service charge মিলিয়ে নিন"],
    boundary: "BRMS-এ account, application ও status নিজে সম্পন্ন করবেন। DSAI চাকরি, ভিসা বা বিদেশযাত্রার নিশ্চয়তা দেয় না।"
  },
  {
    id: "ibas",
    title: "iBAS++ সরকারি আর্থিক ও পেনশন সেবা",
    agency: "অর্থ বিভাগ, অর্থ মন্ত্রণালয়",
    category: "office",
    categoryLabel: "দাপ্তরিক",
    description: "সরকারি বেতন, পেনশন EFT, A-Challan, challan verification ও অন্যান্য iBAS++ e-Service-এর সরকারি প্রবেশপথ।",
    officialUrl: "https://ibas.finance.gov.bd/portal",
    workflow: "government",
    aliases: ["ibas++","i-bas","আইবাস","a-challan","সরকারি পেনশন eft"],
    preparation: ["আপনি কর্মচারী, পেনশনভোগী নাকি নাগরিক—প্রযোজ্য সেবা নির্ধারণ করুন", "নিজের দপ্তর বা কর্তৃপক্ষের দেওয়া account ও reference তথ্য প্রস্তুত রাখুন", "চালান বা পেনশন সংক্রান্ত তথ্য সরকারি পোর্টালে মিলিয়ে নিন"],
    boundary: "ব্যক্তিগত সরকারি account, বেতন, পেনশন বা চালান পরিবর্তন/অনুমোদন DSAI করতে পারে না।"
  },
  {
    id: "police-clearance",
    title: "অনলাইন পুলিশ ক্লিয়ারেন্স",
    agency: "বাংলাদেশ পুলিশ",
    category: "office",
    categoryLabel: "নাগরিক সেবা",
    description: "পুলিশ ক্লিয়ারেন্স সার্টিফিকেটের online registration, application ও status-এর সরকারি পোর্টাল।",
    officialUrl: "https://pcc.police.gov.bd/",
    workflow: "government",
    aliases: ["police clearance","pcc","পুলিশ ক্লিয়ারেন্স","পুলিশ ক্লিয়ারেন্স"],
    preparation: ["পাসপোর্টের মেয়াদ ও ঠিকানা-সংক্রান্ত শর্ত পড়ুন", "পাসপোর্ট, NID/জন্মনিবন্ধন ও ঠিকানার প্রমাণ প্রস্তুত রাখুন", "চালান/ফি ও আবেদন-সংক্রান্ত সর্বশেষ নির্দেশনা official portal-এ যাচাই করুন"],
    boundary: "পরিচয় যাচাই, আবেদন, ফি ও পুলিশ verification বাংলাদেশ পুলিশের ব্যবস্থাতেই হবে। DSAI clearance certificate ইস্যু করে না।"
  },
  {
    id: "etin",
    title: "e-TIN নিবন্ধন ও TIN সার্টিফিকেট",
    agency: "জাতীয় রাজস্ব বোর্ড (NBR)",
    category: "tax",
    categoryLabel: "কর",
    description: "ব্যক্তি বা প্রতিষ্ঠানের e-TIN নিবন্ধন, TIN তথ্য ও সার্টিফিকেট ব্যবস্থাপনার সরকারি পোর্টাল।",
    officialUrl: "https://secure.incometax.gov.bd/TINHome",
    workflow: "government",
    aliases: ["tin", "e-tin", "etin", "tin certificate", "টিন", "ই-টিন", "টিন সার্টিফিকেট", "টিন নিবন্ধন", "টিন সনদ"],
    guidanceUrl: "https://nbr.gov.bd/faq/income-tax-faq/eng",
    preparation: ["প্রাপ্তবয়স্ক ব্যক্তির ক্ষেত্রে NID অনুযায়ী নাম, বৈধ NID নম্বর ও জন্মতারিখ প্রস্তুত রাখুন", "অপ্রাপ্তবয়স্কের ক্ষেত্রে অভিভাবকের নাম, অভিভাবকের TIN এবং আবেদনকারীর পাসপোর্ট-সাইজ ছবি লাগতে পারে", "বিদেশি বা NID-বিহীন বাংলাদেশির ক্ষেত্রে পাসপোর্ট নম্বর ও ইস্যুর তারিখ, ভিসা নম্বর ও ইস্যুর তারিখ এবং ছবি লাগতে পারে", "কোম্পানির ক্ষেত্রে নিবন্ধিত নাম, নিবন্ধন নম্বর ও নিবন্ধনের তারিখ প্রস্তুত রাখুন; ফার্মের ক্ষেত্রে নিবন্ধনের ধরন অনুযায়ী ফার্ম বা অংশীদারদের তথ্য লাগতে পারে", "সরকারি পোর্টালে নিজের করদাতা-শ্রেণি নির্বাচন করে সর্বশেষ নির্দেশনা অনুসরণ করুন; তথ্য জমা দেওয়ার আগে নিজে মিলিয়ে নিন"],
    boundary: "DSAI সরকারি NBR পোর্টালের বিকল্প নয়। পরিচয় যাচাই, OTP, অ্যাকাউন্ট, আবেদন জমা এবং চূড়ান্ত সার্টিফিকেট ইস্যু NBR পোর্টালেই হবে। DSAI কেবল প্রস্তুতি ও নির্দেশনায় সহায়তা করে।"
  },
  {
    id: "etax",
    title: "e-Tax ও অনলাইন আয়কর রিটার্ন",
    agency: "জাতীয় রাজস্ব বোর্ড (NBR)",
    category: "tax",
    categoryLabel: "কর",
    description: "e-TIN-ভিত্তিক e-Return registration, return preparation, tax payment ও submission-এর সরকারি পোর্টাল।",
    officialUrl: "https://etaxnbr.gov.bd/",
    workflow: "government",
    aliases: ["e-tax return","e-return","etaxnbr","অনলাইন আয়কর রিটার্ন","অনলাইনে আয়কর রিটার্ন","আয়কর রিটার্ন"],
    preparation: ["TIN, আয়, বিনিয়োগ, সম্পদ ও কর-সংক্রান্ত প্রমাণপত্র গুছিয়ে নিন", "প্রযোজ্য করবর্ষ ও রিটার্নের ধরন যাচাই করুন", "চূড়ান্ত হিসাব ও payment-এর আগে NBR নির্দেশনা বা কর-পেশাজীবীর পরামর্শ নিন"],
    boundary: "DSAI খসড়া ও checklist-এ সহায়তা করতে পারে; কর নির্ধারণ, রিটার্ন জমা বা অর্থ প্রদান করে না।"
  },
  {
    id: "e-family-court",
    title: "e-Family Court ও বিচারিক e-Services",
    agency: "বাংলাদেশ বিচার বিভাগ",
    category: "legal",
    categoryLabel: "আদালত",
    description: "e-Family Court, e-Causelist, Case Management System ও বিচারিক e-Service-এ যাওয়ার সরকারি প্রবেশপথ।",
    officialUrl: "https://efamilycourt.judiciary.gov.bd/login",
    workflow: "government",
    aliases: ["e-family court","efamilycourt","পারিবারিক আদালত","ই-ফ্যামিলি কোর্ট"],
    preparation: ["মামলার নম্বর, আদালত, পক্ষের নাম ও তারিখ আলাদা করে লিখুন", "আবেদন, আদেশ ও সংযুক্ত নথি তারিখ অনুযায়ী সাজান", "প্রযোজ্য আদালত ও সেবার availability সরকারি বিচার বিভাগীয় পোর্টালে যাচাই করুন"],
    boundary: "মামলা দায়ের, শুনানি, আইনি পরামর্শ ও বিচারিক সিদ্ধান্ত আদালত/আইনজীবীর মাধ্যমে হবে। DSAI রায় লিখে বা মামলা পরিচালনা করে না।"
  },
  {
    id: "bmu-outpatient",
    title: "হাসপাতাল OPD টিকিট ও অ্যাপয়েন্টমেন্ট",
    agency: "Bangladesh Medical University (BMU)",
    category: "healthcare",
    categoryLabel: "স্বাস্থ্য",
    description: "BMU-এর official website থেকে বহির্বিভাগের online ticket ও appointment নির্দেশনা খুঁজুন।",
    officialUrl: "https://bmu.ac.bd/",
    workflow: "government",
    aliases: ["bmu","opd ticket","hospital appointment","হাসপাতাল অ্যাপয়েন্টমেন্ট","বহির্বিভাগের টিকিট"],
    preparation: ["বিভাগ, চিকিৎসক ও appointment-এর সময় official website-এ যাচাই করুন", "আগের prescription ও প্রয়োজনীয় medical document প্রস্তুত রাখুন", "ticket payment ও print নির্দেশনা হাসপাতালের official system-এ অনুসরণ করুন"],
    boundary: "DSAI চিকিৎসা নির্ণয়, চিকিৎসকের appointment নিশ্চিত বা payment গ্রহণ করে না। জরুরি অবস্থায় সরাসরি জরুরি চিকিৎসা নিন।"
  },
  {
    id: "national-portal",
    title: "জাতীয় তথ্য বাতায়ন — সকল e-Services",
    agency: "বাংলাদেশ জাতীয় তথ্য বাতায়ন",
    category: "office",
    categoryLabel: "দাপ্তরিক",
    description: "বাংলাদেশ জাতীয় তথ্য বাতায়নের সরকারি National Portal Services তালিকা; directory-তে 283টি e-Service entry দেখানো হয়। এটি service directory, 283টি API connector নয়।",
    officialUrl: "https://bangladesh.gov.bd/pages/np-services?page=1&page_size=50",
    workflow: "government",
    aliases: ["national portal","bangladesh.gov.bd","জাতীয় তথ্য বাতায়ন","সরকারি ই-সেবা","সরকারি সেবা খুঁজুন"],
    preparation: ["সেবার নাম ও দায়িত্বপ্রাপ্ত দপ্তর খুঁজুন", "সংশ্লিষ্ট দপ্তরের অফিসিয়াল domain নিশ্চিত করুন", "সর্বশেষ notice, ফি ও প্রয়োজনীয় নথি যাচাই করুন"],
    boundary: "অচেনা third-party link বা অননুমোদিত payment page ব্যবহার করবেন না।"
  },
  {
    id: "mygov",
    title: "মাইগভ — এক ঠিকানায় সরকারি সেবা",
    agency: "বাংলাদেশ সরকারের myGov সেবা প্ল্যাটফর্ম",
    category: "office",
    categoryLabel: "নাগরিক সেবা",
    description: "নাগরিক, ব্যবসায়ী, সরকারি কর্মকর্তা-কর্মচারী ও শিক্ষার্থীদের জন্য G2C, G2B ও G2G সেবার সরকারি one-stop portal।",
    officialUrl: "https://www.mygov.bd/services",
    workflow: "government",
    aliases: ["mygov", "মাইগভ", "মাই গভ", "সরকারি এক ঠিকানার সেবা", "সরকারি সেবা আবেদন"],
    preparation: ["সেবাগ্রহীতার ধরন ও প্রয়োজনীয় সেবা নির্বাচন করুন", "দপ্তরভিত্তিক নির্দেশনা, যোগ্যতা, ফি ও প্রয়োজনীয় নথি যাচাই করুন", "ব্যক্তিগত তথ্য বা পরিচয়পত্র কেবল সরকারি myGov পোর্টালেই দিন"],
    boundary: "DSAI myGov account-এ প্রবেশ, OTP, ফি প্রদান, আবেদন জমা বা সরকারি অনুমোদন করে না।"
  },
  {
    id: "trade-license",
    title: "ট্রেড লাইসেন্স (ই-ট্রেড লাইসেন্স)",
    agency: "স্থানীয় সরকার বিভাগ / সিটি কর্পোরেশন ও পৌরসভা",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "ব্যবসা পরিচালনার জন্য স্থানীয় সংস্থার ট্রেড লাইসেন্স আবেদন ও নবায়নের অনলাইন পোর্টাল।",
    officialUrl: "https://www.etradelicense.gov.bd/URegistration",
    workflow: "government",
    aliases: ["trade license","trade licence","ট্রেড লাইসেন্স","ই-ট্রেড লাইসেন্স"],
    guidanceUrl: "https://nbr.gov.bd/faq/income-tax-faq/eng",
    prerequisites: ["etin"],
    verifiedAt: "2026-12-03",
    preparation: ["ব্যবসার ধরন, প্রতিষ্ঠানের নাম ও ঠিকানা এবং কোন সিটি কর্পোরেশন, পৌরসভা বা ইউনিয়ন পরিষদের আওতায় ব্যবসা, তা ঠিক করুন", "সিটি কর্পোরেশন বা পৌরসভা এলাকায় ট্রেড লাইসেন্স নেওয়া ও নবায়নে আয়কর রিটার্ন দাখিলের প্রমাণ লাগে; তাই e-TIN আগে প্রস্তুত রাখুন", "আবেদনকারীর NID, ছবি ও প্রতিষ্ঠানের ঠিকানার প্রমাণসহ স্থানীয় সংস্থার সর্বশেষ চেকলিস্ট মিলিয়ে নিন"],
    boundary: "সব স্থানীয় সংস্থা এই পোর্টালে অন্তর্ভুক্ত কি না নিশ্চিত নয়; আবেদন, ফি ও লাইসেন্স ইস্যু সংশ্লিষ্ট স্থানীয় সংস্থার প্রক্রিয়াতেই হবে।"
  },
  {
    id: "bin-vat",
    title: "VAT নিবন্ধন (BIN)",
    agency: "জাতীয় রাজস্ব বোর্ড (NBR)",
    category: "tax",
    categoryLabel: "কর",
    description: "VAT আইন-বিধি, ফরম ও eVAT সেবার সরকারি পোর্টাল; BIN নিবন্ধনের তথ্যের প্রধান উৎস।",
    officialUrl: "https://vat.gov.bd/",
    workflow: "government",
    aliases: ["bin","vat","vat registration","ভ্যাট","বিআইএন","ভ্যাট নিবন্ধন"],
    prerequisites: ["etin","trade-license"],
    verifiedAt: "2026-12-03",
    preparation: ["ব্যবসার ধরন, ঠিকানা ও ব্যাংক হিসাবের তথ্য প্রস্তুত রাখুন", "e-TIN ও ট্রেড লাইসেন্স আগে নিশ্চিত করুন; কোন নথি লাগবে তা VAT Online-এর সর্বশেষ নির্দেশনায় মিলিয়ে নিন", "আপনার ব্যবসা VAT নিবন্ধনযোগ্য কি না এবং প্রযোজ্য টার্নওভার-সীমা NBR-এর সর্বশেষ নিয়মে যাচাই করুন"],
    boundary: "BIN আবেদন, যাচাই ও ইস্যু NBR-এর VAT পোর্টালেই হবে। DSAI শুধু প্রস্তুতি ও নির্দেশনায় সহায়তা করে।"
  },
  {
    id: "doe-clearance",
    title: "পরিবেশগত ছাড়পত্র (DoE)",
    agency: "পরিবেশ অধিদপ্তর (DoE)",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "অবস্থানগত ও পরিবেশগত ছাড়পত্র, নবায়ন, ToR ও EIA অনুমোদন এবং ফি পরিশোধের সরকারি পোর্টাল।",
    officialUrl: "https://doe.gov.bd/",
    workflow: "government",
    aliases: ["environment clearance","ecc","পরিবেশ ছাড়পত্র","পরিবেশগত ছাড়পত্র","পরিবেশ অধিদপ্তর"],
    guidanceUrl: "https://nbr.gov.bd/faq/income-tax-faq/eng",
    prerequisites: ["etin"],
    verifiedAt: "2026-12-03",
    preparation: ["শিল্প বা প্রকল্প কোন শ্রেণির (সবুজ, কমলা-ক, কমলা-খ, লাল) তা DoE-র তালিকায় যাচাই করুন", "অবস্থানগত ও পরিবেশগত ছাড়পত্রের ক্রম এবং প্রয়োজনীয় কাগজপত্র DoE-র সর্বশেষ নির্দেশনায় মিলিয়ে নিন", "পরিবেশ ছাড়পত্র নেওয়া ও নবায়নে আয়কর রিটার্ন দাখিলের প্রমাণ লাগে; e-TIN প্রস্তুত রাখুন", "বিনিয়োগ-সংক্রান্ত আবেদন BIDA ওয়ান স্টপ সার্ভিসের মাধ্যমে করার নির্দেশ DoE পাতায় আছে"],
    boundary: "ছাড়পত্রের শ্রেণি, ফি ও প্রয়োজনীয় নথি DoE নির্ধারণ করে; DSAI আবেদন, ফি পরিশোধ বা ছাড়পত্র প্রাপ্তির নিশ্চয়তা দেয় না।"
  },
  {
    id: "fire-noc",
    title: "ফায়ার সার্ভিস NOC ও লাইসেন্স",
    agency: "ফায়ার সার্ভিস ও সিভিল ডিফেন্স অধিদপ্তর",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "প্রস্তাবিত ও বিদ্যমান ভবন বা প্রতিষ্ঠানের জন্য ফায়ার সার্ভিসের অনাপত্তি সনদ (NOC) ও লাইসেন্স-সংক্রান্ত সরকারি তথ্য।",
    officialUrl: "https://fireservice.gov.bd/",
    workflow: "government",
    aliases: ["fire noc","fire license","fire licence","ফায়ার লাইসেন্স","ফায়ার এনওসি","ফায়ার সার্ভিস অনুমোদন"],
    guidanceUrl: "https://nbr.gov.bd/faq/income-tax-faq/eng",
    prerequisites: ["etin"],
    verifiedAt: "2026-12-03",
    preparation: ["ভবন বা প্রতিষ্ঠান প্রস্তাবিত নাকি বিদ্যমান, তা ঠিক করুন; দুই ক্ষেত্রের NOC আলাদা", "ভবনের ব্যবহার, উচ্চতা ও আয়তন অনুযায়ী প্রয়োজনীয় নথি ও অগ্নিনিরাপত্তা-শর্ত ফায়ার সার্ভিসের সর্বশেষ নির্দেশনায় মিলিয়ে নিন", "ফায়ার লাইসেন্স নেওয়া ও নবায়নে আয়কর রিটার্ন দাখিলের প্রমাণ লাগে; e-TIN প্রস্তুত রাখুন", "BIDA ওয়ান স্টপ সার্ভিস পোর্টালে ফায়ার NOC সেবা তালিকাভুক্ত; আপনার ক্ষেত্রে প্রযোজ্য কি না যাচাই করুন"],
    boundary: "NOC-এর শর্ত, পরিদর্শন ও ইস্যু ফায়ার সার্ভিসই নির্ধারণ করে; DSAI আবেদন বা অনুমোদনের নিশ্চয়তা দেয় না।"
  },
  {
    id: "irc-erc",
    title: "আমদানি-রপ্তানি নিবন্ধন (IRC/ERC)",
    agency: "আমদানি ও রপ্তানি প্রধান নিয়ন্ত্রকের দপ্তর (CCI&E)",
    category: "business",
    categoryLabel: "ব্যবসা",
    description: "আমদানিকারক (IRC) ও রপ্তানিকারক (ERC) নিবন্ধন সনদ-সংক্রান্ত সরকারি সেবা ও বিজ্ঞপ্তি।",
    officialUrl: "https://ccie.gov.bd/",
    workflow: "government",
    aliases: ["irc","erc","irc erc","আইআরসি","ইআরসি","আমদানি নিবন্ধন","রপ্তানি নিবন্ধন","আমদানি রপ্তানি নিবন্ধন"],
    guidanceUrl: "https://nbr.gov.bd/faq/income-tax-faq/eng",
    prerequisites: ["etin","trade-license"],
    verifiedAt: "2026-12-03",
    preparation: ["আপনি আমদানিকারক (IRC), রপ্তানিকারক (ERC) নাকি দুটোই, তা ঠিক করুন; শিল্প প্রকল্পের ক্ষেত্রে শিল্প IRC-এর সুপারিশ BIDA-র মাধ্যমে হতে পারে", "e-TIN ও ট্রেড লাইসেন্স আগে প্রস্তুত রাখুন; IRC/ERC নেওয়া ও বহাল রাখতে আয়কর রিটার্ন দাখিলের প্রমাণ লাগে", "প্রয়োজনীয় নথি এবং চেম্বার ও ব্যাংক-সংক্রান্ত শর্ত CCI&E-র সর্বশেষ চেকলিস্টে মিলিয়ে নিন"],
    boundary: "IRC/ERC ইস্যু, নবায়ন ও বিজ্ঞপ্তি CCI&E নির্ধারণ করে; পোর্টালের সাম্প্রতিক নোটিশ সীমিত থাকতে পারে, তাই সংশ্লিষ্ট দপ্তরে যাচাই করুন। DSAI আবেদন বা অনুমোদনের নিশ্চয়তা দেয় না।"
  }
];


const normalizeServiceQuery = (value: string) => value.normalize("NFKC").toLocaleLowerCase().replace(/[–—]/g, "-").replace(/[^\w\u0980-\u09FF-]+/g, " ").trim().replace(/\s+/g, " ");

export function findGovernmentServiceForPrompt(prompt: string): GovernmentService | undefined {
  const query = normalizeServiceQuery(prompt);
  if (!query) return undefined;
  return governmentServices.find(service =>
    (service.aliases ?? []).some(alias => {
      const normalizedAlias = normalizeServiceQuery(alias);
      return normalizedAlias.length >= 2 && (` ${query} `).includes(` ${normalizedAlias} `);
    })
  );
}


/**
 * Enrich a government-service question with curated official context while preserving
 * the user's actual question. The result is sent through the authenticated AI route;
 * this helper must never be rendered as a canned assistant answer.
 */
export function buildGovernmentServiceAssistantPrompt(prompt: string, service: GovernmentService): string {
  const question = prompt.trim();
  if (question.length < 3) throw new Error("সরকারি সেবা সম্পর্কে অন্তত ৩ অক্ষরের প্রশ্ন লিখুন।");
  return [
    question,
    "প্রাসঙ্গিক সরকারি সেবার যাচাইকৃত catalogue context:",
    buildGovernmentServiceGuidance(service),
    [
      "উত্তর দেওয়ার নিয়ম:",
      "- ব্যবহারকারীর নির্দিষ্ট প্রশ্নের উত্তর বাংলায় দিন এবং উপরের সরকারি তথ্য প্রাসঙ্গিকভাবে ব্যবহার করুন।",
      "- সরকারি পোর্টালে প্রকাশিত সর্বশেষ নিয়ম, ফি, যোগ্যতা ও সময়সীমা পরিবর্তিত হতে পারে; catalogue-কে বর্তমান আইনের চূড়ান্ত প্রমাণ হিসেবে দেখাবেন না।",
      "- নিশ্চিত নন এমন তথ্য স্পষ্টভাবে অনিশ্চিত বলুন এবং official portal-এ যাচাই করতে বলুন।",
      "- OTP, password, payment credential বা সম্পূর্ণ পরিচয় নম্বর চাইবেন না।",
      "- ব্যবহারকারীর স্পষ্ট অনুমোদন ও উপযুক্ত সরকারি integration ছাড়া আবেদন, payment, tender submission বা account পরিবর্তন হয়েছে বলে দাবি করবেন না।",
    ].join("\n"),
  ].join("\n\n");
}

export function buildGovernmentServiceGuidance(service: GovernmentService): string {
  const steps = service.preparation.map((item, index) => `${index + 1}. ${item}`).join("\n");
  return [
    `আপনার অনুরোধ অনুযায়ী ${service.title} সেবাটি প্রাসঙ্গিক।`,
    `দায়িত্বপ্রাপ্ত সংস্থা: ${service.agency}`,
    `সরকারি পোর্টাল: ${service.officialUrl}`,
    ...(resolveServicePath(service.id).length > 1 ? [`আগে প্রস্তুত করুন: ${resolveServicePath(service.id).map(item => item.title).join(" → ")}`] : []),
    ...(service.guidanceUrl ? [`NBR-এর সরকারি নির্দেশনা: ${service.guidanceUrl}`] : []),
    "শুরু করার আগে:",
    steps,
    `DSAI-এর সীমা: ${service.boundary}`,
    "সরকারি পোর্টালে দেখানো সর্বশেষ নিয়ম, ফি ও যোগ্যতা অনুসরণ করুন। কোনো OTP বা পাসওয়ার্ড এখানে শেয়ার করবেন না।"
  ].join("\n\n");
}

export function resolveServicePath(targetId: string): GovernmentService[] {
  const byId = new Map(governmentServices.map(service => [service.id, service]));
  const ordered: GovernmentService[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const service = byId.get(id);
    if (!service) return;
    for (const prerequisite of service.prerequisites ?? []) visit(prerequisite);
    ordered.push(service);
  };
  visit(targetId);
  return ordered;
}
