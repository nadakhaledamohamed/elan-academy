'use client';

import { useLocale } from 'next-intl';

/**
 * Words used only by the admin panel. They live here, not in messages/*.json, so that the public
 * pages do not carry the admin panel's text.
 */
const en = {
  brand: 'Taliah Academy', panel: 'Admin panel', skip: 'Skip to content',
  nav: { overview: 'Overview', bookings: 'Trial requests', messages: 'Messages', orders: 'Orders', plans: 'Plans and prices', users: 'Admin accounts', activity: 'Activity log', account: 'My account', site: 'View website', menu: 'Menu', close: 'Close' },
  role: { owner: 'Owner', admin: 'Admin', finance: 'Finance', content_editor: 'Content editor' } as Record<string, string>,
  login: {
    title: 'Sign in', lead: 'For academy staff only.', email: 'Email', password: 'Password', submit: 'Sign in', working: 'Signing in…',
    code: 'Code from your authenticator app', codeLead: 'Enter the 6-digit code shown in your authenticator app.', useRecovery: 'Use a recovery code instead', useCode: 'Use the app code instead', recovery: 'Recovery code',
    wrong: 'The email or password is wrong, or the account is temporarily locked.', wrongCode: 'That code is not valid. Try the newest code.', rate: 'Too many attempts. Wait a few minutes and try again.',
    unreachable: 'The server is not answering. It may be waking up: wait a minute and try again.', noApi: 'The admin panel needs the API. NEXT_PUBLIC_API_URL is not set for this site.', back: 'Back to the website',
    waking: 'Contacting the server…',
  },
  setup: {
    title: 'Create the first account', lead: 'No admin account exists yet. Create the Owner account using the one-time setup key from the server settings (Admin__ApiKey).',
    key: 'Setup key', name: 'Your name', submit: 'Create Owner account', working: 'Creating…', badKey: 'The setup key is not correct.', off: 'First-account setup is switched off on the server. Set Admin__ApiKey there, then try again.',
    done: 'The Owner account was created. You can sign in now.', exists: 'An account already exists. Sign in instead.', passwordHint: 'At least 10 characters, with a letter and a number.',
  },
  common: {
    search: 'Search', status: 'Status', all: 'All', loading: 'Loading…', retry: 'Try again', error: 'This could not be loaded.', errorServer: 'The server is not answering. It may be waking up.', forbidden: 'Your role does not allow this.',
    empty: 'Nothing here yet.', emptyFiltered: 'Nothing matches these filters.', clear: 'Clear filters', prev: 'Previous', next: 'Next', of: 'of', page: 'Page', results: 'in total', save: 'Save', saving: 'Saving…', cancel: 'Cancel', confirm: 'Confirm',
    close: 'Close', saved: 'Saved.', failed: 'That did not work. Please try again.', rate: 'Too many requests. Wait a moment.', yes: 'Yes', no: 'No', none: '—', details: 'Details', edit: 'Edit', sortBy: 'Sort by', received: 'Received', updated: 'Updated',
    signOut: 'Sign out', sessionEnded: 'Your session has ended. Please sign in again.', copy: 'Copy', copied: 'Copied', perMonth: 'per month', unsaved: 'Checking your session…',
  },
  overview: { title: 'Overview', lead: 'What is waiting for attention.', newBookings: 'New trial requests', newMessages: 'Unread messages', paidOrders: 'Paid orders', reviewOrders: 'Payments under review', open: 'Open', nothing: 'Your role has no sections yet. They arrive with the next stages of the panel.' },
  bookings: {
    title: 'Trial requests', lead: 'Free trial lessons requested on the website.', ref: 'Reference', student: 'Student', course: 'Course', guardian: 'Parent or guardian', age: 'Age group', level: 'Level', goal: 'Goal', days: 'Preferred days', time: 'Preferred time', zone: 'Time zone',
    email: 'Email', whatsapp: 'WhatsApp', language: 'Language', notes: 'Notes from the family', adminNote: 'Staff note', adminNoteHint: 'Only staff see this.', plan: 'Plan', openWhatsapp: 'Open WhatsApp chat', sendEmail: 'Write an email',
    cancelTitle: 'Mark this request as cancelled?', cancelBody: 'The request stays in the list and the change is recorded in the activity log.',
    st: { new: 'New', contacted: 'Contacted', scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled' } as Record<string, string>,
    ageV: { child: 'Child', adult: 'Adult' } as Record<string, string>, levelV: { beginner: 'Beginner', some: 'Some experience', confident: 'Confident' } as Record<string, string>,
    timeV: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' } as Record<string, string>, dayV: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  messages: { title: 'Messages', lead: 'Messages sent from the contact form.', name: 'Name', email: 'Email', message: 'Message', reply: 'Reply by email', noEmail: 'No email address was given.', st: { new: 'New', read: 'Read', archived: 'Archived' } as Record<string, string> },
  orders: {
    title: 'Orders', lead: 'Checkout orders and their payment state. Refunds and reconciliation arrive in the next stage.', ref: 'Reference', student: 'Student', total: 'Total', paid: 'Paid on', items: 'Items', paypalOrder: 'PayPal order', paypalCapture: 'PayPal payment ID',
    lessons: 'lessons a week', minutes: 'min', st: { pending_payment: 'Awaiting payment', payment_review: 'Under review', paid: 'Paid', cancelled: 'Cancelled' } as Record<string, string>,
  },
  plans: {
    title: 'Plans and prices', lead: 'The monthly price of each plan. Checkout always uses these prices from the server.', code: 'Code', perWeek: 'Lessons a week', minutes: 'Minutes', price: 'Monthly price (USD)', active: 'On sale', withdrawn: 'Withdrawn',
    editTitle: 'Change plan', confirmTitle: 'Change this plan?', confirmBody: 'The website and checkout use the new values immediately.', from: 'from', to: 'to', readOnly: 'Your role can see prices but not change them.', badPrice: 'Enter a price from 0 to 10000 with at most two decimals.',
  },
  users: {
    title: 'Admin accounts', lead: 'Who can sign in to this panel, and what each role may do.', add: 'Add account', name: 'Name', email: 'Email', role: 'Role', active: 'Active', inactive: 'Deactivated', locked: 'Locked', twoFactor: 'Two-step sign-in', lastLogin: 'Last sign-in', never: 'Never',
    tempPassword: 'Temporary password', tempHint: 'Give it to them privately. They must choose their own at first sign-in. At least 10 characters, with a letter and a number.', create: 'Create account', editTitle: 'Edit account', reset: 'Reset password', unlock: 'Unlock',
    deactivate: 'Deactivate', activate: 'Reactivate', resetTitle: 'Reset this password?', resetBody: 'They are signed out everywhere and must choose a new password when they next sign in.', newTemp: 'New temporary password',
    deactivateTitle: 'Deactivate this account?', deactivateBody: 'They are signed out at once and cannot sign in until an Owner reactivates the account.', roleTitle: 'Change this role?', roleBody: 'They are signed out and get the new permissions when they sign in again.',
    you: 'you', rolesTitle: 'What each role can do', noPerms: 'Nothing yet. Its sections arrive with the next stages.',
    perm: { 'bookings.read': 'See trial requests', 'bookings.write': 'Update trial requests', 'messages.read': 'See messages', 'messages.write': 'Update messages', 'orders.read': 'See orders', 'catalog.read': 'See plans and prices', 'catalog.write': 'Change plans and prices', 'audit.read': 'See the activity log', 'users.manage': 'Manage admin accounts', 'settings.manage': 'Change settings' } as Record<string, string>,
  },
  activity: {
    title: 'Activity log', lead: 'Every admin action and payment event. Entries cannot be edited or deleted.', when: 'When', who: 'Who', action: 'Action', target: 'Record', changes: 'Changes', ip: 'IP address', type: 'Record type', from: 'From', to: 'To', before: 'Before', after: 'After', noChanges: 'No field changes recorded.',
    types: { admin_user: 'Admin account', trial_booking: 'Trial request', contact_message: 'Message', plan: 'Plan', order: 'Order' } as Record<string, string>,
    actions: {
      'login.succeeded': 'Signed in', 'login.failed': 'Sign-in failed', 'login.recovery_code_used': 'Used a recovery code', logout: 'Signed out', 'session.reuse_detected': 'Session ended: old token reused',
      'user.created': 'Account created', 'user.updated': 'Account changed', 'user.password_changed': 'Password changed', 'user.password_reset': 'Password reset by an Owner', 'user.unlocked': 'Account unlocked',
      'user.two_factor_enabled': 'Two-step sign-in turned on', 'user.two_factor_disabled': 'Two-step sign-in turned off', 'booking.updated': 'Trial request updated', 'message.updated': 'Message updated', 'plan.updated': 'Plan changed',
      'order.payment_completed': 'Payment completed', 'order.payment_under_review': 'Payment under review',
    } as Record<string, string>,
  },
  account: {
    title: 'My account', lead: 'Your password and two-step sign-in.', profile: 'Profile', password: 'Change password', current: 'Current password', next: 'New password', nextHint: 'At least 10 characters, with a letter and a number.', change: 'Change password', changed: 'Password changed. Other devices were signed out.',
    must: 'Choose your own password to continue', mustLead: 'Your password was set by an Owner. Replace it before using the panel.', twoFactor: 'Two-step sign-in', on: 'On', off: 'Off', twoLead: 'Adds a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy) to every sign-in.',
    start: 'Set up two-step sign-in', key: 'Setup key', keyLead: 'In your authenticator app choose “Enter a setup key”, type this key, and pick “time based”. On a phone you can use the button instead.', openApp: 'Open in authenticator app', enterCode: 'Then enter the 6-digit code the app shows', turnOn: 'Turn on',
    codesTitle: 'Save your recovery codes', codesLead: 'Each code signs you in once if you lose your phone. They are shown only now: write them down or keep them somewhere safe.', codesDone: 'I have saved them', disable: 'Turn off', disableLead: 'Enter your password to turn off two-step sign-in.', badCode: 'That code is not valid.',
  },
};

type Text = typeof en;

const ar: Text = {
  brand: 'أكاديمية تالية', panel: 'لوحة الإدارة', skip: 'انتقل إلى المحتوى',
  nav: { overview: 'نظرة عامة', bookings: 'طلبات الحصة التجريبية', messages: 'الرسائل', orders: 'الطلبات', plans: 'الخطط والأسعار', users: 'حسابات الإدارة', activity: 'سجل النشاط', account: 'حسابي', site: 'عرض الموقع', menu: 'القائمة', close: 'إغلاق' },
  role: { owner: 'المالك', admin: 'مدير', finance: 'المالية', content_editor: 'محرّر المحتوى' },
  login: {
    title: 'تسجيل الدخول', lead: 'لفريق الأكاديمية فقط.', email: 'البريد الإلكتروني', password: 'كلمة المرور', submit: 'دخول', working: 'جارٍ الدخول…',
    code: 'الرمز من تطبيق المصادقة', codeLead: 'أدخل الرمز المكوّن من 6 أرقام الظاهر في تطبيق المصادقة.', useRecovery: 'استخدم رمز استرداد بدلاً من ذلك', useCode: 'استخدم رمز التطبيق بدلاً من ذلك', recovery: 'رمز الاسترداد',
    wrong: 'البريد أو كلمة المرور غير صحيحة، أو الحساب مقفل مؤقتاً.', wrongCode: 'الرمز غير صحيح. جرّب أحدث رمز.', rate: 'محاولات كثيرة. انتظر بضع دقائق ثم حاول مجدداً.',
    unreachable: 'الخادم لا يستجيب. قد يكون في طور التشغيل: انتظر دقيقة ثم حاول مجدداً.', noApi: 'لوحة الإدارة تحتاج إلى الخادم. لم يُضبط NEXT_PUBLIC_API_URL لهذا الموقع.', back: 'العودة إلى الموقع',
    waking: 'جارٍ الاتصال بالخادم…',
  },
  setup: {
    title: 'إنشاء الحساب الأول', lead: 'لا يوجد حساب إدارة بعد. أنشئ حساب المالك باستخدام مفتاح الإعداد لمرة واحدة الموجود في إعدادات الخادم (Admin__ApiKey).',
    key: 'مفتاح الإعداد', name: 'اسمك', submit: 'إنشاء حساب المالك', working: 'جارٍ الإنشاء…', badKey: 'مفتاح الإعداد غير صحيح.', off: 'إعداد الحساب الأول متوقف على الخادم. اضبط Admin__ApiKey هناك ثم حاول مجدداً.',
    done: 'تم إنشاء حساب المالك. يمكنك تسجيل الدخول الآن.', exists: 'يوجد حساب بالفعل. سجّل الدخول.', passwordHint: '10 أحرف على الأقل، مع حرف ورقم.',
  },
  common: {
    search: 'بحث', status: 'الحالة', all: 'الكل', loading: 'جارٍ التحميل…', retry: 'حاول مجدداً', error: 'تعذّر التحميل.', errorServer: 'الخادم لا يستجيب. قد يكون في طور التشغيل.', forbidden: 'صلاحياتك لا تسمح بهذا.',
    empty: 'لا يوجد شيء هنا بعد.', emptyFiltered: 'لا شيء يطابق هذه التصفية.', clear: 'مسح التصفية', prev: 'السابق', next: 'التالي', of: 'من', page: 'صفحة', results: 'الإجمالي', save: 'حفظ', saving: 'جارٍ الحفظ…', cancel: 'إلغاء', confirm: 'تأكيد',
    close: 'إغلاق', saved: 'تم الحفظ.', failed: 'لم ينجح ذلك. حاول مجدداً.', rate: 'طلبات كثيرة. انتظر لحظة.', yes: 'نعم', no: 'لا', none: '—', details: 'التفاصيل', edit: 'تعديل', sortBy: 'ترتيب حسب', received: 'تاريخ الاستلام', updated: 'آخر تحديث',
    signOut: 'تسجيل الخروج', sessionEnded: 'انتهت جلستك. سجّل الدخول مجدداً.', copy: 'نسخ', copied: 'تم النسخ', perMonth: 'شهرياً', unsaved: 'جارٍ التحقق من الجلسة…',
  },
  overview: { title: 'نظرة عامة', lead: 'ما ينتظر المتابعة.', newBookings: 'طلبات تجريبية جديدة', newMessages: 'رسائل غير مقروءة', paidOrders: 'طلبات مدفوعة', reviewOrders: 'مدفوعات قيد المراجعة', open: 'فتح', nothing: 'لا توجد أقسام لدورك بعد. ستُضاف مع المراحل القادمة من اللوحة.' },
  bookings: {
    title: 'طلبات الحصة التجريبية', lead: 'الحصص التجريبية المجانية المطلوبة من الموقع.', ref: 'المرجع', student: 'الطالب', course: 'الدورة', guardian: 'وليّ الأمر', age: 'الفئة العمرية', level: 'المستوى', goal: 'الهدف', days: 'الأيام المفضّلة', time: 'الوقت المفضّل', zone: 'المنطقة الزمنية',
    email: 'البريد الإلكتروني', whatsapp: 'واتساب', language: 'اللغة', notes: 'ملاحظات الأسرة', adminNote: 'ملاحظة الفريق', adminNoteHint: 'يراها الفريق فقط.', plan: 'الخطة', openWhatsapp: 'فتح محادثة واتساب', sendEmail: 'كتابة بريد',
    cancelTitle: 'تحديد هذا الطلب كملغى؟', cancelBody: 'يبقى الطلب في القائمة ويُسجَّل التغيير في سجل النشاط.',
    st: { new: 'جديد', contacted: 'تم التواصل', scheduled: 'تم تحديد موعد', completed: 'مكتمل', cancelled: 'ملغى' },
    ageV: { child: 'طفل', adult: 'بالغ' }, levelV: { beginner: 'مبتدئ', some: 'بعض الخبرة', confident: 'متمكّن' },
    timeV: { morning: 'صباحاً', afternoon: 'بعد الظهر', evening: 'مساءً' }, dayV: ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
  },
  messages: { title: 'الرسائل', lead: 'الرسائل المرسلة من نموذج التواصل.', name: 'الاسم', email: 'البريد الإلكتروني', message: 'الرسالة', reply: 'الرد بالبريد', noEmail: 'لم يُذكر بريد إلكتروني.', st: { new: 'جديدة', read: 'مقروءة', archived: 'مؤرشفة' } },
  orders: {
    title: 'الطلبات', lead: 'طلبات الشراء وحالة الدفع. الاسترداد والمطابقة يأتيان في المرحلة القادمة.', ref: 'المرجع', student: 'الطالب', total: 'الإجمالي', paid: 'تاريخ الدفع', items: 'العناصر', paypalOrder: 'طلب PayPal', paypalCapture: 'رقم عملية PayPal',
    lessons: 'حصص أسبوعياً', minutes: 'دقيقة', st: { pending_payment: 'بانتظار الدفع', payment_review: 'قيد المراجعة', paid: 'مدفوع', cancelled: 'ملغى' },
  },
  plans: {
    title: 'الخطط والأسعار', lead: 'السعر الشهري لكل خطة. صفحة الدفع تستخدم دائماً هذه الأسعار من الخادم.', code: 'الرمز', perWeek: 'حصص أسبوعياً', minutes: 'الدقائق', price: 'السعر الشهري (دولار)', active: 'معروضة', withdrawn: 'مسحوبة',
    editTitle: 'تعديل الخطة', confirmTitle: 'تعديل هذه الخطة؟', confirmBody: 'الموقع وصفحة الدفع يستخدمان القيم الجديدة فوراً.', from: 'من', to: 'إلى', readOnly: 'دورك يتيح رؤية الأسعار دون تعديلها.', badPrice: 'أدخل سعراً من 0 إلى 10000 بخانتين عشريتين على الأكثر.',
  },
  users: {
    title: 'حسابات الإدارة', lead: 'من يستطيع الدخول إلى هذه اللوحة وما يتيحه كل دور.', add: 'إضافة حساب', name: 'الاسم', email: 'البريد الإلكتروني', role: 'الدور', active: 'نشط', inactive: 'معطّل', locked: 'مقفل', twoFactor: 'الدخول بخطوتين', lastLogin: 'آخر دخول', never: 'لم يدخل بعد',
    tempPassword: 'كلمة مرور مؤقتة', tempHint: 'سلّمها له على انفراد. سيُطلب منه اختيار كلمته عند أول دخول. 10 أحرف على الأقل، مع حرف ورقم.', create: 'إنشاء الحساب', editTitle: 'تعديل الحساب', reset: 'إعادة تعيين كلمة المرور', unlock: 'فتح القفل',
    deactivate: 'تعطيل', activate: 'إعادة التفعيل', resetTitle: 'إعادة تعيين كلمة المرور؟', resetBody: 'يُسجَّل خروجه من كل الأجهزة ويختار كلمة مرور جديدة عند الدخول التالي.', newTemp: 'كلمة مرور مؤقتة جديدة',
    deactivateTitle: 'تعطيل هذا الحساب؟', deactivateBody: 'يُسجَّل خروجه فوراً ولا يستطيع الدخول حتى يعيد المالك تفعيل الحساب.', roleTitle: 'تغيير هذا الدور؟', roleBody: 'يُسجَّل خروجه ويحصل على الصلاحيات الجديدة عند الدخول مجدداً.',
    you: 'أنت', rolesTitle: 'ما يتيحه كل دور', noPerms: 'لا شيء بعد. أقسامه تأتي مع المراحل القادمة.',
    perm: { 'bookings.read': 'رؤية طلبات الحصة التجريبية', 'bookings.write': 'تحديث طلبات الحصة التجريبية', 'messages.read': 'رؤية الرسائل', 'messages.write': 'تحديث الرسائل', 'orders.read': 'رؤية الطلبات', 'catalog.read': 'رؤية الخطط والأسعار', 'catalog.write': 'تعديل الخطط والأسعار', 'audit.read': 'رؤية سجل النشاط', 'users.manage': 'إدارة حسابات الإدارة', 'settings.manage': 'تغيير الإعدادات' },
  },
  activity: {
    title: 'سجل النشاط', lead: 'كل إجراء إداري وكل حدث دفع. لا يمكن تعديل السجلات أو حذفها.', when: 'الوقت', who: 'المنفّذ', action: 'الإجراء', target: 'السجل', changes: 'التغييرات', ip: 'عنوان IP', type: 'نوع السجل', from: 'من', to: 'إلى', before: 'قبل', after: 'بعد', noChanges: 'لا توجد تغييرات مسجّلة في الحقول.',
    types: { admin_user: 'حساب إدارة', trial_booking: 'طلب تجريبي', contact_message: 'رسالة', plan: 'خطة', order: 'طلب' },
    actions: {
      'login.succeeded': 'تسجيل دخول', 'login.failed': 'فشل تسجيل الدخول', 'login.recovery_code_used': 'استخدام رمز استرداد', logout: 'تسجيل خروج', 'session.reuse_detected': 'إنهاء الجلسة: إعادة استخدام رمز قديم',
      'user.created': 'إنشاء حساب', 'user.updated': 'تعديل حساب', 'user.password_changed': 'تغيير كلمة المرور', 'user.password_reset': 'إعادة تعيين كلمة المرور من المالك', 'user.unlocked': 'فتح قفل الحساب',
      'user.two_factor_enabled': 'تفعيل الدخول بخطوتين', 'user.two_factor_disabled': 'إيقاف الدخول بخطوتين', 'booking.updated': 'تحديث طلب تجريبي', 'message.updated': 'تحديث رسالة', 'plan.updated': 'تعديل خطة',
      'order.payment_completed': 'اكتمال الدفع', 'order.payment_under_review': 'دفع قيد المراجعة',
    },
  },
  account: {
    title: 'حسابي', lead: 'كلمة المرور والدخول بخطوتين.', profile: 'الملف الشخصي', password: 'تغيير كلمة المرور', current: 'كلمة المرور الحالية', next: 'كلمة المرور الجديدة', nextHint: '10 أحرف على الأقل، مع حرف ورقم.', change: 'تغيير كلمة المرور', changed: 'تم تغيير كلمة المرور. سُجّل الخروج من الأجهزة الأخرى.',
    must: 'اختر كلمة مرورك للمتابعة', mustLead: 'كلمة مرورك عيّنها المالك. استبدلها قبل استخدام اللوحة.', twoFactor: 'الدخول بخطوتين', on: 'مفعّل', off: 'متوقف', twoLead: 'يضيف رمزاً من 6 أرقام من تطبيق مصادقة (Google Authenticator أو Microsoft Authenticator أو Authy) إلى كل تسجيل دخول.',
    start: 'إعداد الدخول بخطوتين', key: 'مفتاح الإعداد', keyLead: 'في تطبيق المصادقة اختر «إدخال مفتاح الإعداد»، اكتب هذا المفتاح، واختر «حسب الوقت». على الهاتف يمكنك استخدام الزر بدلاً من ذلك.', openApp: 'فتح في تطبيق المصادقة', enterCode: 'ثم أدخل الرمز المكوّن من 6 أرقام الظاهر في التطبيق', turnOn: 'تفعيل',
    codesTitle: 'احفظ رموز الاسترداد', codesLead: 'كل رمز يتيح دخولاً واحداً إذا فقدت هاتفك. تظهر الآن فقط: اكتبها أو احفظها في مكان آمن.', codesDone: 'حفظتها', disable: 'إيقاف', disableLead: 'أدخل كلمة مرورك لإيقاف الدخول بخطوتين.', badCode: 'الرمز غير صحيح.',
  },
};

export type AdminText = Text;
export function useAdminText(): AdminText {
  return useLocale() === 'ar' ? ar : en;
}

export const COURSE_NAMES: Record<string, { en: string; ar: string }> = {
  foundation: { en: 'Foundation', ar: 'التأسيس' },
  tajweed: { en: 'Quran Recitation and Tajweed', ar: 'التلاوة والتجويد' },
  hifz: { en: 'Quran Memorisation', ar: 'حفظ القرآن' },
  arabic: { en: 'Arabic Language', ar: 'اللغة العربية' },
  'islamic-studies': { en: 'Islamic Studies', ar: 'الدراسات الإسلامية' },
};
