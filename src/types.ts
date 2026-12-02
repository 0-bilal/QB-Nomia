export type AccountType = 'cash' | 'bank' | 'savings' | 'wallet' | 'emergency' | 'coins' | 'fuel' | 'steam'

export interface Account {
  id: string
  name: string
  type: AccountType
  balance: number
  goalAmount?: number
  goalLabel?: string
  goalTargetDate?: string
  /** تاريخ بداية حول الزكاة لهذا الهدف — يُفترض تلقائيًا تاريخ إنشاء الهدف، وقابل للتعديل. */
  zakatHawlStartDate?: string
  /** يتحكم بظهور الحساب برزمة الكروت بالشاشة الرئيسية — undefined تُعامَل كـ true (الحسابات القديمة قبل هذه الميزة تبقى ظاهرة). */
  showOnHome?: boolean
  /** هل يدخل رصيد الحساب في "إجمالي رصيدك" بالرئيسية — undefined تُعامَل كـ true (الحسابات القديمة تبقى محسوبة). */
  includeInTotal?: boolean
}

/** سجل دفعة زكاة مسجَّلة لهدف ادخار — كل دفعة تنهي حول وتبدأ حول جديد (account.zakatHawlStartDate يُصفَّر لتاريخ الدفعة). */
export interface ZakatPayment {
  id: string
  accountId: string
  date: string
  amount: number
  hawlStartDate: string
}

/** سجل تغيير زيت السيارة — كل مرة تنهي فترة وتبدأ حساب فترة جديدة من عداد السيارة عند هذا التاريخ. */
export interface OilChangeLog {
  id: string
  date: string
  odometerKm: number
  cost?: number
  accountId?: string
  /** حركة المصروف المرتبطة (السجلات الجديدة) — للتعديل والحذف. */
  transactionId?: string
}

/** سجل تعبئة وقود — isFullTank يحدد إذا كانت تعبئة لين آخر الخزان (تُستخدم لحساب معدل الاستهلاك) أو تعبئة جزئية (تُسجَّل للتكلفة فقط). */
export interface FuelLog {
  id: string
  date: string
  odometerKm: number
  liters: number
  isFullTank: boolean
  cost?: number
  accountId?: string
  /** دفعها شخص آخر (مساهمة) — التكلفة تُحفظ بدون حركة مالية. */
  paidByPersonId?: string
  /** حركة المصروف المرتبطة (السجلات الجديدة) — للتعديل والحذف. */
  transactionId?: string
}

/** أيقونة مكان على خريطة المشاوير المرسومة. */
export type TripPlaceIcon = 'home' | 'work' | 'gym' | 'people' | 'cart' | 'star' | 'pin'

/** مكان محفوظ على خريطة المشاوير — x وy موضعه على الرسم (0..340 × 0..200) للتوضيح فقط، والمسافة دائمًا من العداد. */
export interface TripPlace {
  id: string
  name: string
  icon: TripPlaceIcon
  x: number
  y: number
  /** محذوف من الخريطة لكن له مشاوير بالسجل — يبقى عشان اسمه يظهر فيها. */
  archived?: boolean
  /** مكان عمل: له بطاقة بتكلفة يوم الدوام والشهر. */
  isWork?: boolean
  /** أيام الدوام فيه بالأسبوع (للتقدير الشهري). */
  workDays?: number
}

/** بمحطات: كل وصول لمكان يقفل جزء بسجل مساره. سريع: قراءتان (خروج ورجوع لنفس المكان) بسجل المسار «ذهاب وعودة». */
export type JourneyMode = 'stops' | 'quick'

/** محطة بالمشوار: المكان وقراءة العداد عند الوصول له (أو عند البداية). */
export interface TripStop {
  placeId: string
  km: number
}

/**
 * مشوار مكتمل — للتقدير فقط، ما يُسجَّل مصروف (البنزين محسوب من التعبئات).
 * كل محطتين متتاليتين = جزء، والجزء ينحسب بسجل المسار بين مكانيه (lib/trips: legsOf).
 */
export interface TripJourney {
  id: string
  date: string
  mode: JourneyMode
  stops: TripStop[]
  /** سريع: المكان اللي رحت له ورجعت (البداية والنهاية نفس المكان). */
  viaPlaceId?: string
  /** أرقام الأجزاء المستبعدة من المتوسط (يوم فيه لفّة إضافية). */
  excludedLegs?: number[]
  createdAt?: string
}

/** مشوار جاري — يُحفظ على الجهاز فورًا، فيبقى لو انقفل التطبيق. */
export interface ActiveJourney {
  mode: JourneyMode
  viaPlaceId?: string
  startedAt: string
  stops: TripStop[]
}

export interface TripSettings {
  defaultMode: JourneyMode
  /** معايرة الاستهلاك بالخزان: تبدأ من أول تعبئة كاملة عدادها أكبر من هذا الرقم — null = غير مفعّلة. */
  calibrationAfterKm?: number | null
}

/** شكل المشاوير قبل 6.0.0 — للتحويل فقط (نسخ احتياطية قديمة وبيانات الجهاز). */
export interface LegacyTripLog {
  id: string
  date: string
  kind: 'work' | 'once'
  mode?: 'quick' | 'detailed'
  fromPlaceId: string
  toPlaceId: string
  startKm: number
  endKm: number
  goKm?: number
  backKm?: number
  excluded?: boolean
  createdAt?: string
}

export interface LegacyActiveTrip {
  kind: 'work' | 'once'
  mode: 'quick' | 'detailed'
  fromPlaceId: string
  toPlaceId: string
  startedAt: string
  readings: number[]
}

/** سلفة راتب — مبلغ يُستلم مقدَّمًا (يُسجَّل كدخل بحسابه فورًا) ويُخصم تلقائيًا من أول حركة دخل "راتب" تُسجَّل بعدها. */
export interface SalaryAdvance {
  id: string
  date: string
  amount: number
  accountId: string
  /** الحركة المالية (دخل) المرتبطة بلحظة استلام السلفة — تُحدَّث أو تُحذف معها لو عُدِّلت السلفة أو حُذفت. */
  transactionId?: string
  settled: boolean
  settledDate?: string
  settledTransactionId?: string
}

/** خصم مخالفة عمل من راتب — يُسجَّل مباشرة وقت إضافة حركة الراتب نفسها (مو مسبقًا زي سلفة الراتب)، فيقل صافي الحركة بمقدار الخصم فورًا. */
export interface SalaryViolationDeduction {
  id: string
  date: string
  amount: number
  accountId: string
  note?: string
  /** حركة الراتب اللي انخصم منها هذا المبلغ — تُحدَّث أو تُحذف معها لو عُدِّل الخصم أو حُذف. */
  transactionId: string
}

/** دَين لمتجر/محل — أخذت سلعة أو خدمة ولسه ما دفعت قيمتها بالكامل. أخذ الدَين نفسه لا يؤثر على أي رصيد؛ فقط سداده لاحقًا (StoreDebtPayment) يُنشئ حركة مصروف فعلية. */
export interface StoreDebt {
  id: string
  storeName: string
  amount: number
  date: string
  dueDate?: string
  note?: string
}

/** سداد (كامل أو جزئي) لدَين متجر — كل سداد له حركة مصروف حقيقية مرتبطة به (transactionId)، تُحدَّث أو تُحذف معه لو عُدِّل السداد أو حُذف. */
export interface StoreDebtPayment {
  id: string
  debtId: string
  amount: number
  date: string
  accountId: string
  transactionId: string
}

export interface Person {
  id: string
  name: string
  phone?: string
  note?: string
  createdAt: string
  /** مساهم: يظهر في قائمة «دفعها عنك شخص» عند اختيار حساب المصروف. undefined = لا. */
  isContributor?: boolean
}

/**
 * مصروف يخصّك لكن دفعه شخص آخر (مثل صديق عبّى بنزين سيارتك) — للتذكّر فقط:
 * لا يُخصم من أي حساب، ولا يدخل في المصاريف أو الميزانيات، وليس دَينًا.
 */
export interface Contribution {
  id: string
  personId: string
  amount: number
  date: string
  categoryId?: string
  note?: string
  createdAt?: string
  /** سجل الوقود المرتبط لو سُجّلت من شاشة السيارة. */
  fuelLogId?: string
}

/**
 * مطابقة حساب: مقارنة رصيد التطبيق بالمبلغ الفعلي.
 *  - matched: لا فرق — يحفظ تاريخ آخر مطابقة فقط.
 *  - adjust: تسوية تعدّل رصيد الحساب بالفرق ولا تدخل الدخل والمصروف.
 *  - transaction: الفرق سُجّل حركة مصروف/دخل منسية (transactionId) — الحركة نفسها هي اللي تغيّر الرصيد.
 */
export type ReconciliationResolution = 'matched' | 'adjust' | 'transaction'

export interface Reconciliation {
  id: string
  accountId: string
  date: string
  /** رصيد التطبيق لحظة المطابقة. */
  appBalance: number
  /** المبلغ الفعلي اللي أدخله المستخدم. */
  actualBalance: number
  /** actualBalance − appBalance: سالب = نقص، موجب = زيادة. */
  difference: number
  resolution: ReconciliationResolution
  transactionId?: string
  note?: string
  createdAt?: string
}

export type LoanDirection = 'given' | 'received'

export interface LoanTransaction {
  id: string
  personId: string
  direction: LoanDirection
  amount: number
  accountId: string
  date: string
  dueDate?: string
  note?: string
  /** وقت إنشاء حركة السلفة (ISO) — يرتّبها مع باقي حركات نفس اليوم بقائمة "آخر الحركات". غائب بالحركات القديمة. */
  createdAt?: string
  /** سلفة صُرفت مباشرة: المصروف المربوط بها (بدون حساب — لا أثر على أي رصيد). */
  expenseId?: string
}

export type CategoryKind = 'expense' | 'income'

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  budgetLimit?: number
  /** مفتاح أيقونة مختارة من CATEGORY_ICON_OPTIONS — اختياري، يعرض أول حرف من الاسم لو ما تحدّدت. */
  icon?: string
}

export interface IncomeSource {
  id: string
  name: string
}

export type TransactionType = 'expense' | 'income' | 'transfer'

export interface Transaction {
  id: string
  type: TransactionType
  amount: number
  date: string
  note?: string
  accountId: string
  categoryId?: string
  incomeSourceId?: string
  transferToAccountId?: string
  /** وقت إنشاء الحركة (ISO) — يرتّب حركات نفس اليوم مع حركات السلف بقائمة "آخر الحركات". غائب بالحركات القديمة. */
  createdAt?: string
  /** مصروف بسلفة من شخص: السلفة المربوطة (accountId فارغ — لا أثر على أي رصيد). */
  loanId?: string
  /** تحصيل اشتراك من عميل في «برمجيات QB» — جدول التجديد يُحسب من هذه الحركات (lib/business). */
  clientId?: string
}

/** عميل في النشاط التجاري (برمجيات QB): خدمة باشتراك دوري. */
export type BusinessClientKind = 'restaurant' | 'store' | 'cafe' | 'services'
export type BusinessClientStatus = 'active' | 'paused'

export interface BusinessClient {
  id: string
  name: string
  kind: BusinessClientKind
  phone?: string
  service: string
  /** قيمة الدورة الواحدة. */
  amount: number
  /** طول الدورة بالأشهر: 1، 3، 6، 12. */
  cycleMonths: number
  /**
   * أساس الجدول: موعد التجديد عند baseAt. الموعد الحالي = الأساس + دورة لكل
   * قيمة دورة كاملة حُصّلت بعده (حركات clientId المنشأة بعد baseAt).
   * يُعاد ضبطه عند تعديل القيمة أو الدورة أو الموعد.
   */
  baseDueDate: string
  baseAt: string
  status: BusinessClientStatus
  since: string
  createdAt: string
}

export type BillingCycle = 'monthly' | 'yearly'
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled'

export interface Subscription {
  id: string
  name: string
  provider?: string
  cost: number
  billingCycle: BillingCycle
  nextRenewalDate: string
  accountId: string
  status: SubscriptionStatus
}

// التزامات دورية غير مالية بالضرورة (تجديد هوية، عقد إيجار، رخصة...) —
// نفس فكرة الاشتراكات لكن بدورة متكررة حرة (كل N يوم/أسبوع/شهر/سنة)
// وتكلفة/حساب اختياريين بدل إجباريين.
export type CommitmentIntervalUnit = 'day' | 'week' | 'month' | 'year'
export type CommitmentStatus = 'active' | 'paused' | 'cancelled'

export interface Commitment {
  id: string
  name: string
  note?: string
  cost?: number
  accountId?: string
  intervalUnit: CommitmentIntervalUnit
  intervalCount: number
  nextDueDate: string
  status: CommitmentStatus
}

// حركات متكررة بمبلغ تقديري (راتب، اشتراك يدوي...) — لا تُنفَّذ تلقائيًا،
// بل تظهر كإشعار يحتاج موافقة/تعديل قبل تسجيلها كحركة فعلية.
export type RecurringStatus = 'active' | 'paused' | 'cancelled'

export interface RecurringTransaction {
  id: string
  name: string
  type: TransactionType
  amount: number
  accountId: string
  categoryId?: string
  incomeSourceId?: string
  transferToAccountId?: string
  intervalUnit: CommitmentIntervalUnit
  intervalCount: number
  nextDueDate: string
  status: RecurringStatus
  note?: string
}
