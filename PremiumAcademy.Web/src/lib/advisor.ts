import type { CourseSlug } from '@/content/site';

/**
 * The advisor's built-in knowledge engine. It needs no server: it recognises what a visitor is
 * asking about (in English or Arabic) and which courses their words point to. When a chat API is
 * configured (NEXT_PUBLIC_CHAT_API_URL) this is still used for course suggestions and as the fallback.
 */
export type Intent =
  | 'greeting' | 'thanks' | 'courses' | 'pricing' | 'schedule' | 'enroll' | 'trial' | 'method'
  | 'tutor' | 'contact' | 'payment' | 'policy' | 'device' | 'age' | 'advisor' | 'fallback';

/** Lower-case, strip Arabic diacritics and unify letter variants so matching is forgiving. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s$]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Order matters: the first intent with a matching keyword wins, so specific topics come before general ones.
const intents: Array<[Intent, string[]]> = [
  ['advisor', ['recommend', 'which course', 'what course', 'not sure', 'suit', 'right course', 'best course', 'path', 'where do i start', 'where to start', 'اقترح', 'اي دوره', 'انسب', 'مناسب', 'مسار', 'من اين ابدا', 'لا اعرف', 'محتار']],
  ['policy', ['refund', 'cancel', 'reschedul', 'money back', 'miss a', 'missed', 'postpone', 'استرداد', 'استرجاع', 'الغاء', 'تاجيل', 'تغيير الموعد', 'تغيير موعد', 'غياب']],
  ['payment', ['paypal', 'pay ', 'payment', 'card', 'visa', 'invoice', 'الدفع', 'ادفع', 'بطاقه', 'فيزا', 'بايبال', 'فاتوره']],
  ['pricing', ['price', 'pricing', 'cost', 'fee', 'how much', 'plan', 'cheap', 'expens', 'discount', '$', 'سعر', 'اسعار', 'رسوم', 'تكلفه', 'كم يكلف', 'بكم', 'خطه', 'خطط', 'خصم', 'اشتراك']],
  ['trial', ['trial', 'free lesson', 'free class', 'try', 'demo', 'تجريبي', 'تجربه', 'مجاني', 'مجانا']],
  ['enroll', ['enrol', 'enroll', 'register', 'sign up', 'signup', 'book', 'join', 'how do i start', 'get started', 'apply', 'تسجيل', 'اسجل', 'سجل', 'احجز', 'حجز', 'انضم', 'كيف ابدا', 'التحاق']],
  ['schedule', ['schedule', 'time', 'timing', 'when', 'day', 'weekend', 'zone', 'hour', 'how long', 'duration', 'minutes', 'موعد', 'مواعيد', 'وقت', 'اوقات', 'متي', 'ايام', 'توقيت', 'مده', 'دقيقه', 'ساعه']],
  ['tutor', ['tutor', 'teacher', 'who teaches', 'female', 'sister', 'instructor', 'qualif', 'ijaza', 'معلمه', 'معلم', 'مدرسه', 'مدرس', 'استاذه', 'من يدرس', 'مؤهل', 'اجازه']],
  ['method', ['method', 'how do you teach', 'approach', 'how it works', 'how does it work', 'curriculum', 'progress', 'report', 'homework', 'منهج', 'طريقه', 'اسلوب', 'كيف تدرس', 'كيف تعمل', 'تقدم', 'واجب', 'تقرير']],
  ['device', ['device', 'laptop', 'phone', 'tablet', 'internet', 'zoom', 'platform', 'camera', 'app', 'جهاز', 'حاسوب', 'هاتف', 'جوال', 'انترنت', 'زوم', 'منصه', 'كاميرا', 'تطبيق']],
  ['age', ['age', 'child', 'kid', 'adult', 'son', 'daughter', 'beginner', 'years old', 'عمر', 'طفل', 'اطفال', 'ابني', 'ابنتي', 'كبار', 'بالغ', 'مبتدئ']],
  ['contact', ['contact', 'whatsapp', 'email', 'call', 'phone number', 'support', 'reach', 'talk to', 'human', 'تواصل', 'واتساب', 'واتس', 'بريد', 'ايميل', 'اتصال', 'رقم', 'دعم', 'موظف']],
  ['courses', ['course', 'class', 'subject', 'program', 'teach', 'learn', 'offer', 'دوره', 'دورات', 'ماده', 'مواد', 'برنامج', 'برامج', 'تدرسون', 'تعلم', 'تقدمون']],
  ['thanks', ['thank', 'thanks', 'jazak', 'appreciate', 'شكرا', 'جزاك', 'جزاكم', 'بارك الله']],
  ['greeting', ['hello', 'hi ', 'hey', 'salam', 'assalam', 'good morning', 'good evening', 'السلام', 'سلام', 'مرحبا', 'اهلا', 'صباح', 'مساء']],
];

const courseWords: Array<[CourseSlug, string[]]> = [
  ['hifz', ['memori', 'hifz', 'hifdh', 'hafiz', 'hafidh', 'by heart', 'حفظ', 'تحفيظ', 'حافظ', 'احفظ']],
  ['tajweed', ['tajweed', 'tajwid', 'recit', 'pronunc', 'makharij', 'تجويد', 'تلاوه', 'ترتيل', 'مخارج', 'نطق']],
  ['foundation', ['foundation', 'alphabet', 'letters', 'from zero', 'from scratch', 'noorani', 'qaida', 'cannot read', 'can t read', 'learn to read', 'تاسيس', 'الحروف', 'حروف', 'من الصفر', 'نورانيه', 'قاعده', 'لا يقرا', 'لا اقرا']],
  ['arabic', ['arabic', 'grammar', 'vocabulary', 'conversation', 'speak', 'nahw', 'عربيه', 'العربيه', 'نحو', 'مفردات', 'محادثه', 'لغه']],
  ['islamic-studies', ['islamic studies', 'aqidah', 'aqeedah', 'fiqh', 'seerah', 'sirah', 'hadith', 'tafsir', 'tafseer', 'belief', 'manners', 'new muslim', 'revert', 'دراسات', 'عقيده', 'فقه', 'سيره', 'حديث', 'تفسير', 'اداب', 'مسلم جديد']],
];

// Short English words must match as whole words ("hi" must not fire inside "this"); Arabic words may carry prefixes, so they match anywhere.
const has = (text: string, words: string[]) =>
  words.some((w) => (` ${text} `).includes(/^[a-z ]+$/.test(w) && w.trim().length <= 3 ? ` ${w.trim()} ` : w));

export function detect(raw: string): { intent: Intent; courses: CourseSlug[] } {
  const text = normalise(raw);
  const found = courseWords.filter(([, words]) => has(text, words)).map(([slug]) => slug);
  const hit = intents.find(([, words]) => has(text, words));
  // A message that only names a subject ("I want to memorise") is a question about that course.
  // The same holds when the only other signal is general ("my daughter wants to memorise").
  const general: Intent[] = ['age', 'greeting', 'fallback'];
  const intent: Intent = found.length && (!hit || general.includes(hit[0])) ? 'courses' : hit ? hit[0] : 'fallback';
  return { intent, courses: found };
}

export type Who = 'child' | 'adult';
export type Level = 'beginner' | 'some' | 'confident';
export type Goal = 'read' | 'recite' | 'memorise' | 'arabic' | 'understand';

/** Learning-path rule: reading comes before recitation, recitation before memorisation. */
export function recommend(level: Level, goal: Goal): CourseSlug[] {
  if (goal === 'arabic') return ['arabic'];
  if (goal === 'understand') return level === 'beginner' ? ['islamic-studies', 'foundation'] : ['islamic-studies'];
  if (level === 'beginner') return goal === 'memorise' ? ['foundation', 'hifz'] : ['foundation', 'tajweed'];
  if (level === 'some') return goal === 'read' ? ['foundation', 'tajweed'] : goal === 'memorise' ? ['tajweed', 'hifz'] : ['tajweed'];
  return goal === 'memorise' ? ['hifz', 'tajweed'] : ['tajweed'];
}
