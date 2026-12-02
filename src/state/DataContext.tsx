import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { loadJSON, saveJSON } from '../lib/storage'
import { makeId } from '../lib/id'
import { scheduleBackgroundSync } from '../lib/autoSync'
import { computeZakatStatus, getGoldPricePerGram } from '../lib/zakat'
import { daysInMonth, MIN_DAYS_ELAPSED_FOR_PROJECTION, projectedMonthEndPct } from '../lib/budgetPace'
import { getLastBackupExportedAt, getOrInitFirstSeenAt } from '../lib/backup'
import { getProfile, saveProfile, type UserProfile } from '../lib/profile'
import { computeOilChangeStatus } from '../lib/vehicleMaintenance'
import { formatMoney } from '../lib/format'
import { localIso } from '../lib/homeFeed'
import { reconcileDiff } from '../lib/reconcile'
import { monthLedger, type MonthLedger } from '../lib/monthLedger'
import { BUSINESS_NAME, BUSINESS_SOURCE_ID, clientSchedule, daysBetween, daysWord } from '../lib/business'
import { findLogTransaction } from '../lib/vehicleLog'
import { DEFAULT_TRIP_SETTINGS, DEFAULT_WORK_DAYS, ensureDefaultPlaces, finishJourney, HOME_PLACE_ID, isLegacyActive, migrateLegacyActive, migrateLegacyLogs, WORK_PLACE_ID } from '../lib/trips'
import type {
  Account,
  BillingCycle,
  Category,
  CategoryKind,
  Commitment,
  CommitmentIntervalUnit,
  CommitmentStatus,
  Contribution,
  FuelLog,
  IncomeSource,
  LoanDirection,
  LoanTransaction,
  OilChangeLog,
  Person,
  Reconciliation,
  RecurringStatus,
  RecurringTransaction,
  SalaryAdvance,
  SalaryViolationDeduction,
  StoreDebt,
  StoreDebtPayment,
  Subscription,
  SubscriptionStatus,
  Transaction,
  TransactionType,
  ZakatPayment,
  BusinessClient,
  BusinessClientKind,
  BusinessClientStatus,
  ActiveJourney,
  JourneyMode,
  LegacyTripLog,
  TripJourney,
  TripStop,
  TripPlace,
  TripPlaceIcon,
  TripSettings,
} from '../types'

const ACCOUNTS_KEY = 'qbnomia.accounts'
const PEOPLE_KEY = 'qbnomia.people'
const LOANS_KEY = 'qbnomia.loanTransactions'
const CATEGORIES_KEY = 'qbnomia.categories'
const INCOME_SOURCES_KEY = 'qbnomia.incomeSources'
const TRANSACTIONS_KEY = 'qbnomia.transactions'
const SUBSCRIPTIONS_KEY = 'qbnomia.subscriptions'
const COMMITMENTS_KEY = 'qbnomia.commitments'
const RECURRING_KEY = 'qbnomia.recurringTransactions'
const MONTHLY_BUDGET_KEY = 'qbnomia.monthlyBudgetLimit'
const ZAKAT_PAYMENTS_KEY = 'qbnomia.zakatPayments'
const VEHICLE_ODOMETER_KEY = 'qbnomia.vehicle.odometerKm'
const VEHICLE_OIL_INTERVAL_KEY = 'qbnomia.vehicle.oilIntervalKm'
const VEHICLE_OIL_BASELINE_KEY = 'qbnomia.vehicle.oilBaselineKm'
const OIL_CHANGES_KEY = 'qbnomia.vehicle.oilChanges'
const DEFAULT_OIL_INTERVAL_KM = 5000
const FUEL_TANK_CAPACITY_KEY = 'qbnomia.vehicle.fuelTankCapacityL'
const FUEL_LOGS_KEY = 'qbnomia.vehicle.fuelLogs'
const SALARY_ADVANCES_KEY = 'qbnomia.salaryAdvances'
/** مصدر الدخل المخصَّص لتسجيل السلفة نفسها لحظة استلامها — منفصل عن مصدر "راتب" الأصلي حتى ما نخلط بين الاثنين عند البحث عن حركة راتب لتسوية السلفة منها. */
const SALARY_ADVANCE_SOURCE_ID = 'src-salary-advance'
export const SALARY_INCOME_SOURCE_ID = 'src-salary'
const SALARY_VIOLATIONS_KEY = 'qbnomia.salaryViolations'
const STORE_DEBTS_KEY = 'qbnomia.storeDebts'
const STORE_DEBT_PAYMENTS_KEY = 'qbnomia.storeDebtPayments'
const CONTRIBUTIONS_KEY = 'qbnomia.contributions'
const RECONCILIATIONS_KEY = 'qbnomia.reconciliations'
const BUSINESS_CLIENTS_KEY = 'qbnomia.businessClients'
const TRIP_PLACES_KEY = 'qbnomia.trips.places'
/** شكل ما قبل 6.0.0 — يُقرأ مرة للتحويل ثم يُمسح. */
const LEGACY_TRIP_LOGS_KEY = 'qbnomia.trips.logs'
const TRIP_JOURNEYS_KEY = 'qbnomia.trips.journeys'
const TRIP_SETTINGS_KEY = 'qbnomia.trips.settings'
/** المشوار الجاري — على هذا الجهاز فقط (ما يدخل النسخة الاحتياطية)، ويبقى لو انقفل التطبيق. */
const ACTIVE_TRIP_KEY = 'qbnomia.trips.active'
/** فئة مخصَّصة لحركات سداد ديون المتاجر — نفس مبدأ REQUIRED_DEFAULT_CATEGORIES. */
const STORE_DEBT_CATEGORY_ID = 'cat-store-debt'

// لا حسابات ولا أشخاص ولا حركات افتراضية — المستخدم يبنيها بنفسه من الصفر.
function seedAccounts(): Account[] {
  return []
}

function seedPeople(): Person[] {
  return []
}

function seedLoans(): LoanTransaction[] {
  return []
}

// فئات لازم تكون موجودة دائمًا — حتى لمستخدم أنشأ حسابه قبل إضافتها للكود.
// بدون هذا، حركة مربوطة بـ categoryId زي 'cat-fuel' تظل بلا تصنيف ظاهر لأي
// مستخدم قديم، لأن الفئة نفسها غير موجودة أصلًا بقائمته (seedCategories
// تُستخدم فقط أول مرة يُفتح فيها التطبيق ولا تُعاد على مستخدم عنده بيانات).
const REQUIRED_DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-vehicle', name: 'صيانة السيارة', kind: 'expense' },
  { id: 'cat-fuel', name: 'وقود السيارة', kind: 'expense' },
  { id: STORE_DEBT_CATEGORY_ID, name: 'سداد ديون', kind: 'expense' },
  // هاتين الفئتين تُستخدمان داخليًا لحركات الاشتراكات والالتزامات
  // التلقائية (logSubscriptionPayment/logCommitmentRenewal) بمعرّف ثابت —
  // لازم تبقيان موجودتين دائمًا، وإلا صارت تلك الحركات "بلا فئة" فجأة لو
  // المستخدم حذفهما من شاشة الفئات.
  { id: 'cat-subscriptions', name: 'اشتراكات', kind: 'expense' },
  { id: 'cat-commitments', name: 'التزامات', kind: 'expense' },
]
const REQUIRED_CATEGORY_IDS = new Set(REQUIRED_DEFAULT_CATEGORIES.map((c) => c.id))
/** يمنع حذف فئة يعتمد عليها التطبيق داخليًا لحركات تلقائية بمعرّف ثابت — حذفها يجعل تلك الحركات "بلا فئة". */
export function isProtectedCategory(id: string): boolean {
  return REQUIRED_CATEGORY_IDS.has(id)
}

// الفئات ومصادر الدخل مجرد تسميات تنظيمية جاهزة (مو بيانات مالية وهمية) فتبقى كنقطة انطلاق مفيدة.
function seedCategories(): Category[] {
  return [
    { id: 'cat-food', name: 'مطاعم', kind: 'expense' },
    { id: 'cat-transport', name: 'مواصلات', kind: 'expense' },
    { id: 'cat-bills', name: 'فواتير', kind: 'expense' },
    { id: 'cat-shopping', name: 'تسوق', kind: 'expense' },
    { id: 'cat-health', name: 'صحة', kind: 'expense' },
    { id: 'cat-fun', name: 'ترفيه', kind: 'expense' },
    ...REQUIRED_DEFAULT_CATEGORIES,
  ]
}

/** يحقن أي فئة أساسية ناقصة من REQUIRED_DEFAULT_CATEGORIES بقائمة فئات مستخدم قديم، بدون المساس بأي فئة أنشأها هو بنفسه. */
function ensureDefaultCategories(categories: Category[]): Category[] {
  const missing = REQUIRED_DEFAULT_CATEGORIES.filter((req) => !categories.some((c) => c.id === req.id))
  return missing.length > 0 ? [...categories, ...missing] : categories
}

/**
 * ترتيب مصفوفة الفئات هو نفسه ترتيب عرضها بكل مكان بالتطبيق (قائمة الفئات،
 * منتقي الفئة بإضافة حركة، ...) — فتحريك فئة هنا يبدّل مكانها مع أقرب فئة
 * من نفس النوع (kind) بدل تبديل عشوائي مع فئة من نوع مختلف قد تقع بينهما.
 */
function moveCategory(categories: Category[], id: string, direction: 'up' | 'down'): Category[] {
  const idx = categories.findIndex((c) => c.id === id)
  if (idx === -1) return categories
  const kind = categories[idx].kind
  const step = direction === 'up' ? -1 : 1
  let swapIdx = idx + step
  while (swapIdx >= 0 && swapIdx < categories.length && categories[swapIdx].kind !== kind) {
    swapIdx += step
  }
  if (swapIdx < 0 || swapIdx >= categories.length) return categories
  const next = [...categories]
  ;[next[idx], next[swapIdx]] = [next[swapIdx], next[idx]]
  return next
}

// مصادر لازم تكون موجودة دائمًا — نفس مبدأ REQUIRED_DEFAULT_CATEGORIES، تُحقن
// تلقائيًا لمستخدم قديم فتح حسابه قبل إضافتها.
const REQUIRED_DEFAULT_INCOME_SOURCES: IncomeSource[] = [{ id: SALARY_ADVANCE_SOURCE_ID, name: 'سلفة راتب' }]

function seedIncomeSources(): IncomeSource[] {
  return [
    { id: SALARY_INCOME_SOURCE_ID, name: 'راتب' },
    ...REQUIRED_DEFAULT_INCOME_SOURCES,
    { id: 'src-freelance', name: 'عمل حر' },
    { id: 'src-gifts', name: 'هدايا' },
    { id: 'src-other', name: 'أخرى' },
  ]
}

function ensureDefaultIncomeSources(sources: IncomeSource[]): IncomeSource[] {
  const missing = REQUIRED_DEFAULT_INCOME_SOURCES.filter((req) => !sources.some((s) => s.id === req.id))
  return missing.length > 0 ? [...sources, ...missing] : sources
}

function seedTransactions(): Transaction[] {
  return []
}

function seedSubscriptions(): Subscription[] {
  return []
}

function seedCommitments(): Commitment[] {
  return []
}

function seedRecurringTransactions(): RecurringTransaction[] {
  return []
}

/** يحسب موعد الاستحقاق التالي بإضافة (intervalCount × intervalUnit) على التاريخ المُعطى. */
function advanceByInterval(iso: string, unit: CommitmentIntervalUnit, count: number): string {
  const d = new Date(iso)
  if (unit === 'day') d.setDate(d.getDate() + count)
  else if (unit === 'week') d.setDate(d.getDate() + count * 7)
  else if (unit === 'month') d.setMonth(d.getMonth() + count)
  else d.setFullYear(d.getFullYear() + count)
  return d.toISOString().slice(0, 10)
}

interface AddPersonInput {
  name: string
  phone?: string
  note?: string
  isContributor?: boolean
}

export interface LoanExpenseInput {
  personId: string
  amount: number
  date: string
  categoryId: string
  note?: string
  /** موعد إرجاع السلفة (اختياري). */
  dueDate?: string
}

export interface ContributionInput {
  personId: string
  amount: number
  date: string
  categoryId?: string
  note?: string
}

/**
 * اعتماد مطابقة حساب. لو فيه فرق:
 *  - adjust: تسوية تعدّل الرصيد مباشرة.
 *  - expense/income: حركة منسية بالفرق (فئة المصروف أو مصدر الدخل).
 */
export interface ReconcileInput {
  accountId: string
  actualBalance: number
  resolution: 'adjust' | 'expense' | 'income'
  categoryId?: string
  incomeSourceId?: string
  note?: string
}

interface AddLoanInput {
  personId: string
  direction: LoanDirection
  amount: number
  accountId: string
  date: string
  dueDate?: string
  note?: string
}

interface AddCategoryInput {
  name: string
  kind: CategoryKind
  budgetLimit?: number
  icon?: string
}

interface AddIncomeSourceInput {
  name: string
}

interface AddTransactionInput {
  type: TransactionType
  amount: number
  date: string
  accountId: string
  categoryId?: string
  incomeSourceId?: string
  transferToAccountId?: string
  note?: string
  /** خصم مخالفة عمل يُطبَّق فورًا على حركة راتب جديدة — يُتجاهَل لأي نوع/مصدر حركة غير "دخل براتب". */
  violationDeductionAmount?: number
}

interface AddSubscriptionInput {
  name: string
  provider?: string
  cost: number
  billingCycle: BillingCycle
  nextRenewalDate: string
  accountId: string
}

interface AddCommitmentInput {
  name: string
  note?: string
  cost?: number
  accountId?: string
  intervalUnit: CommitmentIntervalUnit
  intervalCount: number
  nextDueDate: string
}

interface AddRecurringInput {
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
  note?: string
}

interface ConfirmRecurringInput {
  amount: number
  date: string
  note?: string
}

interface AddAccountInput {
  name: string
  type: Account['type']
  balance: number
  goalAmount?: number
  goalLabel?: string
  goalTargetDate?: string
  zakatHawlStartDate?: string
}

export interface ActivityItem {
  id: string
  date: string
  /** contribution: مصروف دفعه شخص آخر — amount = 0 دائمًا (لا يدخل في أي مجموع)، والمبلغ الفعلي في paidAmount. */
  /** adjustment: تسوية مطابقة — تغيّر رصيد الحساب فقط، ولا تدخل الدخل والمصروف ولا الصافي (مثل التحويل). */
  kind: 'expense' | 'income' | 'transfer' | 'loan-given' | 'loan-received' | 'contribution' | 'adjustment'
  title: string
  subtitle: string
  amount: number
  color: string
  accountIds: string[]
  /** فئة المصروف — لعرض أيقونة الفئة ولونها بقوائم الحركات. */
  categoryId?: string
  personId?: string
  note?: string
  createdAt?: string
  /** مبلغ المساهمة (للعرض فقط). */
  paidAmount?: number
}

/** يختم وقت الإنشاء على العناصر الجديدة فقط (اللي ما كانت بالقائمة السابقة) — مصدر واحد بدل تكراره بكل دالة إضافة. */
function stampNew<T extends { id: string; createdAt?: string }>(prev: T[], next: T[]): T[] {
  const prevIds = new Set(prev.map((x) => x.id))
  const now = new Date().toISOString()
  return next.map((x) => (x.createdAt || prevIds.has(x.id) ? x : { ...x, createdAt: now }))
}

/** الأحدث أولًا: بالتاريخ، ثم بوقت الإنشاء بين حركات نفس اليوم (الحركات القديمة بلا وقت تنزل تحت). التساوي يرجّع 0 فيحافظ الفرز المستقر على ترتيب الإدخال. */
export function compareActivityDesc(a: Pick<ActivityItem, 'date' | 'createdAt'>, b: Pick<ActivityItem, 'date' | 'createdAt'>): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1
  const ca = a.createdAt ?? ''
  const cb = b.createdAt ?? ''
  return ca === cb ? 0 : ca < cb ? 1 : -1
}

export interface AppNotification {
  id: string
  kind: 'subscription' | 'commitment' | 'budget' | 'loan' | 'recurring' | 'zakat' | 'backup' | 'vehicle' | 'salary-advance' | 'store-debt' | 'business'
  severity: 'critical' | 'warning'
  title: string
  message: string
  color: string
  to: string
  /** لو محددة، تُستخدم بدل id عند إرسال إشعار الجهاز — تتيح تكرار الإشعار يوميًا (حتى حد معين) بدل مرة واحدة فقط. */
  deviceNotifyId?: string
}

interface DataContextValue {
  accounts: Account[]
  people: Person[]
  loanTransactions: LoanTransaction[]
  categories: Category[]
  incomeSources: IncomeSource[]
  transactions: Transaction[]
  subscriptions: Subscription[]
  commitments: Commitment[]
  recurringTransactions: RecurringTransaction[]
  zakatPayments: ZakatPayment[]
  logZakatPayment: (accountId: string, amount: number) => void
  vehicleOdometerKm: number | null
  setVehicleOdometerKm: (km: number) => void
  vehicleOilIntervalKm: number
  setVehicleOilIntervalKm: (km: number) => void
  vehicleOilBaselineKm: number | null
  oilChanges: OilChangeLog[]
  logOilChange: (input: OilChangeInput) => void
  updateOilChange: (id: string, input: OilChangeInput) => void
  /** يحذف تغيير الزيت وحركته المالية (يرجّع الرصيد) — يرجّع ما يلزم للتراجع. */
  deleteOilChange: (id: string) => VehicleLogRemoval | null
  fuelTankCapacityL: number | null
  setFuelTankCapacityL: (liters: number) => void
  fuelLogs: FuelLog[]
  logFuel: (input: FuelLogInput) => void
  updateFuelLog: (id: string, input: FuelLogInput) => void
  /** يحذف التعبئة وحركتها المالية أو مساهمتها — يرجّع ما يلزم للتراجع. */
  deleteFuelLog: (id: string) => VehicleLogRemoval | null
  restoreVehicleLog: (removal: VehicleLogRemoval) => void
  salaryAdvances: SalaryAdvance[]
  logSalaryAdvance: (input: { amount: number; accountId: string }) => void
  updateSalaryAdvance: (id: string, input: { amount: number; accountId: string }) => void
  deleteSalaryAdvance: (id: string) => void
  salaryViolations: SalaryViolationDeduction[]
  updateSalaryViolation: (id: string, input: { amount: number; note?: string }) => void
  deleteSalaryViolation: (id: string) => void
  storeDebts: StoreDebt[]
  storeDebtPayments: StoreDebtPayment[]
  /** عملاء «برمجيات QB» — التحصيل حركات دخل تحمل clientId (lib/business). */
  businessClients: BusinessClient[]
  addBusinessClient: (input: BusinessClientInput) => string
  /** تعديل العميل؛ تغيير القيمة أو الدورة أو الموعد يعيد ضبط أساس الجدول. */
  updateBusinessClient: (id: string, input: BusinessClientInput) => void
  setBusinessClientStatus: (id: string, status: BusinessClientStatus) => void
  deleteBusinessClient: (id: string) => void
  restoreBusinessClient: (client: BusinessClient) => void
  /** تحصيل من عميل: حركة دخل بمصدر النشاط في الحساب المختار. */
  collectClientPayment: (input: { clientId: string; amount: number; accountId: string; date: string; note?: string }) => void
  contributions: Contribution[]
  /** أماكن خريطة المشاوير — المنزل والعمل دائمًا موجودين. */
  tripPlaces: TripPlace[]
  addTripPlace: (input: { name: string; icon: TripPlaceIcon; x: number; y: number; isWork?: boolean; workDays?: number }) => string
  updateTripPlace: (id: string, patch: { name?: string; icon?: TripPlaceIcon; x?: number; y?: number; isWork?: boolean; workDays?: number }) => void
  /** يشيل المكان من الخريطة (المنزل والعمل ما ينحذفون). له مشاوير؟ يُؤرشف حتى يبقى اسمه بالسجل. يرجّع ما يلزم للتراجع. */
  deleteTripPlace: (id: string) => TripPlaceRemoval | null
  restoreTripPlace: (removal: TripPlaceRemoval) => void
  /** المشاوير المكتملة — كل محطتين متتاليتين جزء بسجل مساره (lib/trips). */
  tripJourneys: TripJourney[]
  tripSettings: TripSettings
  updateTripSettings: (patch: Partial<TripSettings>) => void
  activeJourney: ActiveJourney | null
  /** يبدأ مشوار بقراءة العداد الأولى (ويحدّث عداد السيارة). */
  startJourney: (input: { mode: JourneyMode; placeId: string; viaPlaceId?: string; odometerKm: number }) => void
  /** وصول لمكان: بمحطات تُضاف محطة، وبالسريع الرجوع ينهي المشوار ويرجّع سجله. */
  arriveAt: (placeId: string, odometerKm: number) => TripJourney | null
  /** ينهي مشوار بمحطات (محطتين على الأقل). */
  finishActiveJourney: () => TripJourney | null
  cancelJourney: () => void
  /** تعديل المشوار (لو اخترت مكان غلط): الأجزاء تنتقل لمساراتها تلقائيًا. */
  updateJourney: (id: string, patch: { stops?: TripStop[]; viaPlaceId?: string }) => void
  setLegExcluded: (journeyId: string, legIndex: number, excluded: boolean) => void
  deleteJourney: (id: string) => TripJourney | null
  restoreJourney: (journey: TripJourney) => void
  reconciliations: Reconciliation[]
  /** يعتمد مطابقة حساب ويرجّع سجلها — بدون فرق يحفظ التاريخ فقط. */
  reconcileAccount: (input: ReconcileInput) => Reconciliation | null
  /** يحذف سجل مطابقة — التسوية يُعكس أثرها على الرصيد. */
  deleteReconciliation: (id: string) => void
  /** إرجاع سجل مطابقة محذوف كما كان (للتراجع) مع إعادة أثر التسوية. */
  restoreReconciliation: (rec: Reconciliation) => void
  addContribution: (input: ContributionInput) => Contribution
  /** مصروف بسلفة من شخص: سلفة «استلمت منه» + مصروف بنفس المبلغ مربوطان، بدون أي أثر على الأرصدة. */
  addLoanFundedExpense: (input: LoanExpenseInput) => void
  updateLoanFundedExpense: (expenseId: string, input: LoanExpenseInput) => void
  updateContribution: (id: string, input: ContributionInput) => void
  deleteContribution: (id: string) => void
  setPersonContributor: (id: string, isContributor: boolean) => void
  addStoreDebt: (input: { storeName: string; amount: number; date: string; dueDate?: string; note?: string }) => StoreDebt
  updateStoreDebt: (id: string, input: { storeName: string; amount: number; date: string; dueDate?: string; note?: string }) => void
  deleteStoreDebt: (id: string) => void
  addStoreDebtPayment: (input: { debtId: string; amount: number; date: string; accountId: string }) => void
  deleteStoreDebtPayment: (id: string) => void
  notifications: AppNotification[]
  monthlyBudgetLimit: number | null
  setMonthlyBudgetLimit: (limit: number | null) => void
  totalBalance: number
  /** مجموع أرصدة الحسابات المختارة فقط لـ"إجمالي رصيدك" بالرئيسية (includeInTotal). */
  homeTotalBalance: number
  availableBalance: number
  totalMonthlySubscriptions: number
  addSubscription: (input: AddSubscriptionInput) => Subscription
  updateSubscription: (id: string, input: AddSubscriptionInput) => void
  deleteSubscription: (id: string) => void
  setSubscriptionStatus: (id: string, status: SubscriptionStatus) => void
  logSubscriptionPayment: (id: string) => void
  addCommitment: (input: AddCommitmentInput) => Commitment
  updateCommitment: (id: string, input: AddCommitmentInput) => void
  deleteCommitment: (id: string) => void
  setCommitmentStatus: (id: string, status: CommitmentStatus) => void
  logCommitmentRenewal: (id: string) => void
  addRecurringTransaction: (input: AddRecurringInput) => RecurringTransaction
  updateRecurringTransaction: (id: string, input: AddRecurringInput) => void
  deleteRecurringTransaction: (id: string) => void
  setRecurringStatus: (id: string, status: RecurringStatus) => void
  confirmRecurringTransaction: (id: string, input: ConfirmRecurringInput) => void
  addAccount: (input: AddAccountInput) => Account
  updateAccount: (id: string, input: AddAccountInput) => void
  deleteAccount: (id: string) => void
  setAccountShowOnHome: (id: string, showOnHome: boolean) => void
  /** يحدد دفعة واحدة أي الحسابات تدخل بإجمالي الرئيسية — كل حساب خارج القائمة يُستثنى. */
  setAccountsIncludedInTotal: (ids: string[]) => void
  addPerson: (input: AddPersonInput) => Person
  updatePerson: (id: string, input: AddPersonInput) => void
  deletePerson: (id: string) => void
  addLoanTransaction: (input: AddLoanInput) => void
  updateLoanTransaction: (id: string, input: AddLoanInput) => void
  deleteLoanTransaction: (id: string) => void
  personBalance: (personId: string) => number
  personTransactions: (personId: string) => LoanTransaction[]
  totalOwedToMe: number
  totalIOwe: number
  addCategory: (input: AddCategoryInput) => Category
  updateCategory: (id: string, input: AddCategoryInput) => void
  deleteCategory: (id: string) => void
  moveCategoryUp: (id: string) => void
  moveCategoryDown: (id: string) => void
  addIncomeSource: (input: AddIncomeSourceInput) => IncomeSource
  updateIncomeSource: (id: string, input: AddIncomeSourceInput) => void
  deleteIncomeSource: (id: string) => void
  addTransaction: (input: AddTransactionInput) => void
  updateTransaction: (id: string, input: AddTransactionInput) => void
  deleteTransaction: (id: string) => void
  /** حذف عدة حركات دفعة واحدة (تحديد متعدد) — يرجّع الحركات المحذوفة لإمكانية التراجع. */
  deleteTransactions: (ids: string[]) => Transaction[]
  /** إرجاع حركات محذوفة كما كانت (نفس المعرّفات) — للتراجع عن الحذف الجماعي. */
  restoreTransactions: (txns: Transaction[]) => void
  /** تغيير فئة عدة مصاريف دفعة واحدة. */
  setTransactionsCategory: (ids: string[], categoryId: string) => void
  categorySpentThisMonth: (categoryId: string) => number
  recentActivity: (limit?: number) => ActivityItem[]
  accountActivity: (accountId: string, limit?: number) => ActivityItem[]
  monthTotals: () => { income: number; expense: number }
  /** كشف الشهر الحالي (lib/monthLedger): `spent` = مصروف الحسابات اليومية — الصافي والسقف عليه؛ الصرف من المدخرات منفصل. */
  monthLedgerNow: () => MonthLedger
  monthlyTrend: (months?: number) => { label: string; income: number; expense: number }[]
  financialHealthScore: () => number | null
  exportSnapshot: () => DataSnapshot
  importSnapshot: (snapshot: DataSnapshot) => void
}

export interface OilChangeInput {
  odometerKm: number
  cost?: number
  accountId?: string
  /** افتراضيًا اليوم. */
  date?: string
}

export interface FuelLogInput {
  odometerKm: number
  liters: number
  isFullTank: boolean
  cost?: number
  accountId?: string
  paidByPersonId?: string
  date?: string
}

/** ما يُحذف مع عملية السيارة — لإرجاعها كما كانت بالتراجع. */
export type VehicleLogRemoval =
  | { kind: 'fuel'; log: FuelLog; transaction?: Transaction; contribution?: Contribution }
  | { kind: 'oil'; log: OilChangeLog; transaction?: Transaction; baselineKm: number | null }

export interface BusinessClientInput {
  name: string
  kind: BusinessClientKind
  phone?: string
  service: string
  amount: number
  cycleMonths: number
  /** موعد التجديد القادم. */
  nextDueDate: string
}

export interface TripPlaceRemoval {
  place: TripPlace
  index: number
  archived: boolean
}

export interface DataSnapshot {
  accounts: Account[]
  people: Person[]
  loanTransactions: LoanTransaction[]
  categories: Category[]
  incomeSources: IncomeSource[]
  transactions: Transaction[]
  subscriptions: Subscription[]
  commitments?: Commitment[]
  recurringTransactions?: RecurringTransaction[]
  monthlyBudgetLimit?: number | null
  zakatPayments?: ZakatPayment[]
  vehicleOdometerKm?: number | null
  vehicleOilIntervalKm?: number
  vehicleOilBaselineKm?: number | null
  oilChanges?: OilChangeLog[]
  fuelTankCapacityL?: number | null
  fuelLogs?: FuelLog[]
  salaryAdvances?: SalaryAdvance[]
  salaryViolations?: SalaryViolationDeduction[]
  storeDebts?: StoreDebt[]
  storeDebtPayments?: StoreDebtPayment[]
  businessClients?: BusinessClient[]
  contributions?: Contribution[]
  reconciliations?: Reconciliation[]
  tripPlaces?: TripPlace[]
  tripJourneys?: TripJourney[]
  /** نسخ ما قبل 6.0.0 — تتحوّل لمشاوير عند الاستيراد. */
  tripLogs?: LegacyTripLog[]
  tripSettings?: TripSettings & { workDaysPerWeek?: number }
  /** الملف الشخصي (الاسم، المخاطبة، تاريخ الميلاد...) — محفوظ خارج حالة البيانات (lib/profile). */
  profile?: UserProfile | null
}

const DataContext = createContext<DataContextValue | null>(null)

/** مصروف عملية السيارة (زيت أو وقود دفعته أنت) — يرجّع السجل مربوطًا بحركته. */
function addVehicleExpense<T extends FuelLog | OilChangeLog>(log: T, categoryId: string, note: string, txns: Transaction[], accs: Account[]) {
  if (!log.cost || !log.accountId) return { log, transactions: txns, accounts: accs }
  const txn: Transaction = { id: makeId(), type: 'expense', amount: log.cost, date: log.date, accountId: log.accountId, categoryId, note, createdAt: new Date().toISOString() }
  return { log: { ...log, transactionId: txn.id }, transactions: [txn, ...txns], accounts: withTransactionEffect(accs, txn, 1) }
}

/** يشيل حركة العملية ويرجّع أثرها على الرصيد (السجلات القديمة بالمطابقة — findLogTransaction). */
function removeVehicleExpense(log: FuelLog | OilChangeLog, categoryId: string, txns: Transaction[], accs: Account[]) {
  const transaction = findLogTransaction(log, categoryId, txns)
  if (!transaction) return { transactions: txns, accounts: accs, transaction: undefined }
  return { transactions: txns.filter((t) => t.id !== transaction.id), accounts: withTransactionEffect(accs, transaction, -1), transaction }
}

/** أثر تعبئة الوقود: مصروف من حسابك، أو مساهمة لو دفعها غيرك (بدون أثر على الرصيد). */
function addFuelEffects(base: FuelLog, input: FuelLogInput, txns: Transaction[], accs: Account[], contribs: Contribution[]) {
  const paidByOther = !!input.paidByPersonId
  const log: FuelLog = { ...base, accountId: paidByOther ? undefined : input.accountId, paidByPersonId: input.paidByPersonId }
  if (paidByOther) {
    if (!input.cost) return { log, transactions: txns, accounts: accs, contributions: contribs }
    const c: Contribution = { id: makeId(), personId: input.paidByPersonId!, amount: input.cost, date: log.date, categoryId: 'cat-fuel', note: 'تعبئة وقود', createdAt: new Date().toISOString(), fuelLogId: log.id }
    return { log, transactions: txns, accounts: accs, contributions: [c, ...contribs] }
  }
  const fx = addVehicleExpense(log, 'cat-fuel', 'تعبئة وقود', txns, accs)
  return { ...fx, contributions: contribs }
}

function removeFuelEffects(log: FuelLog, txns: Transaction[], accs: Account[], contribs: Contribution[]) {
  const contribution = contribs.find((c) => c.fuelLogId === log.id)
  const removed = removeVehicleExpense(log, 'cat-fuel', txns, accs)
  return { ...removed, contributions: contribution ? contribs.filter((c) => c.id !== contribution.id) : contribs, contribution }
}

/** يطبّق أثر حركة مالية (مصروف/دخل/تحويل) على أرصدة الحسابات — multiplier=-1 يعكس نفس الأثر (لحذف أو تعديل حركة قائمة). */
function withTransactionEffect(accs: Account[], txn: Transaction, multiplier: 1 | -1): Account[] {
  if (txn.type === 'expense') {
    return accs.map((a) => (a.id === txn.accountId ? { ...a, balance: a.balance - multiplier * txn.amount } : a))
  }
  if (txn.type === 'income') {
    return accs.map((a) => (a.id === txn.accountId ? { ...a, balance: a.balance + multiplier * txn.amount } : a))
  }
  if (txn.type === 'transfer' && txn.transferToAccountId) {
    return accs.map((a) => {
      if (a.id === txn.accountId) return { ...a, balance: a.balance - multiplier * txn.amount }
      if (a.id === txn.transferToAccountId) return { ...a, balance: a.balance + multiplier * txn.amount }
      return a
    })
  }
  return accs
}

/** يطبّق أثر حركة سلفة على رصيد الحساب المرتبط بها — نفس مبدأ withTransactionEffect. */
function withLoanEffect(accs: Account[], txn: LoanTransaction, multiplier: 1 | -1): Account[] {
  const delta = txn.direction === 'given' ? -txn.amount : txn.amount
  return accs.map((a) => (a.id === txn.accountId ? { ...a, balance: a.balance + multiplier * delta } : a))
}

/**
 * تخصم أي سلف رواتب غير مسدَّدة (الأقدم أولًا) من أول حركة دخل "راتب" جديدة —
 * تلقائيًا وبدون تدخّل المستخدم. سلفة تُخصم بالكامل فقط لو غطّاها المبلغ
 * المتبقي من حركة الراتب (بدون تسديد جزئي لسلفة واحدة)، فلو كان مجموع السلف
 * القائمة أكبر من الراتب نفسه، تفضل أقدم سلفة غير مغطاة قائمة للمرة القادمة.
 * يرجّع صافي المبلغ بعد الخصم (المخزَّن فعليًا بالحركة) + قائمة السلف
 * المحدَّثة + ملاحظة توضيحية لو صار خصم فعلي.
 */
function settleSalaryAdvances(
  grossAmount: number,
  advances: SalaryAdvance[],
  txnId: string,
  date: string,
): { netAmount: number; updatedAdvances: SalaryAdvance[]; deductionNote: string | null } {
  const unsettled = [...advances].filter((a) => !a.settled).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  let budget = grossAmount
  let totalDeducted = 0
  const settledIds = new Set<string>()
  for (const adv of unsettled) {
    if (adv.amount > budget) break
    budget -= adv.amount
    totalDeducted += adv.amount
    settledIds.add(adv.id)
  }
  if (settledIds.size === 0) return { netAmount: grossAmount, updatedAdvances: advances, deductionNote: null }
  const updatedAdvances = advances.map((a) => (settledIds.has(a.id) ? { ...a, settled: true, settledDate: date, settledTransactionId: txnId } : a))
  const deductionNote = `صافي بعد خصم سلفة راتب سابقة ${formatMoney(totalDeducted)} من إجمالي ${formatMoney(grossAmount)}`
  return { netAmount: grossAmount - totalDeducted, updatedAdvances, deductionNote }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>(() => loadJSON(ACCOUNTS_KEY, seedAccounts()))
  const [people, setPeople] = useState<Person[]>(() => loadJSON(PEOPLE_KEY, seedPeople()))
  const [loanTransactions, setLoanTransactions] = useState<LoanTransaction[]>(() =>
    loadJSON(LOANS_KEY, seedLoans()),
  )
  const [categories, setCategories] = useState<Category[]>(() => {
    const loaded = loadJSON<Category[]>(CATEGORIES_KEY, seedCategories())
    const withDefaults = ensureDefaultCategories(loaded)
    if (withDefaults !== loaded) saveJSON(CATEGORIES_KEY, withDefaults)
    return withDefaults
  })
  const [incomeSources, setIncomeSources] = useState<IncomeSource[]>(() => {
    const loaded = loadJSON<IncomeSource[]>(INCOME_SOURCES_KEY, seedIncomeSources())
    const withDefaults = ensureDefaultIncomeSources(loaded)
    if (withDefaults !== loaded) saveJSON(INCOME_SOURCES_KEY, withDefaults)
    return withDefaults
  })
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadJSON(TRANSACTIONS_KEY, seedTransactions()),
  )
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(() =>
    loadJSON(SUBSCRIPTIONS_KEY, seedSubscriptions()),
  )
  const [commitments, setCommitments] = useState<Commitment[]>(() =>
    loadJSON(COMMITMENTS_KEY, seedCommitments()),
  )
  const [recurringTransactions, setRecurringTransactions] = useState<RecurringTransaction[]>(() =>
    loadJSON(RECURRING_KEY, seedRecurringTransactions()),
  )
  const [monthlyBudgetLimit, setMonthlyBudgetLimitState] = useState<number | null>(() =>
    loadJSON<number | null>(MONTHLY_BUDGET_KEY, null),
  )
  const [zakatPayments, setZakatPayments] = useState<ZakatPayment[]>(() => loadJSON(ZAKAT_PAYMENTS_KEY, []))
  const [vehicleOdometerKm, setVehicleOdometerKmState] = useState<number | null>(() =>
    loadJSON<number | null>(VEHICLE_ODOMETER_KEY, null),
  )
  const [vehicleOilIntervalKm, setVehicleOilIntervalKmState] = useState<number>(() =>
    loadJSON<number>(VEHICLE_OIL_INTERVAL_KEY, DEFAULT_OIL_INTERVAL_KM),
  )
  const [vehicleOilBaselineKm, setVehicleOilBaselineKm] = useState<number | null>(() =>
    loadJSON<number | null>(VEHICLE_OIL_BASELINE_KEY, null),
  )
  const [oilChanges, setOilChanges] = useState<OilChangeLog[]>(() => loadJSON(OIL_CHANGES_KEY, []))
  const [fuelTankCapacityL, setFuelTankCapacityLState] = useState<number | null>(() =>
    loadJSON<number | null>(FUEL_TANK_CAPACITY_KEY, null),
  )
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>(() => loadJSON(FUEL_LOGS_KEY, []))
  const [salaryAdvances, setSalaryAdvances] = useState<SalaryAdvance[]>(() => loadJSON(SALARY_ADVANCES_KEY, []))
  const [salaryViolations, setSalaryViolations] = useState<SalaryViolationDeduction[]>(() => loadJSON(SALARY_VIOLATIONS_KEY, []))
  const [storeDebts, setStoreDebts] = useState<StoreDebt[]>(() => loadJSON(STORE_DEBTS_KEY, []))
  const [storeDebtPayments, setStoreDebtPayments] = useState<StoreDebtPayment[]>(() => loadJSON(STORE_DEBT_PAYMENTS_KEY, []))
  const [businessClients, setBusinessClients] = useState<BusinessClient[]>(() => loadJSON(BUSINESS_CLIENTS_KEY, []))
  const [contributions, setContributions] = useState<Contribution[]>(() => loadJSON(CONTRIBUTIONS_KEY, []))
  const [reconciliations, setReconciliations] = useState<Reconciliation[]>(() => loadJSON(RECONCILIATIONS_KEY, []))
  // ما قبل 6.0.0: أيام الدوام كانت بالإعدادات ونوع المشوار quick/detailed — تتحوّل هنا مرة وحدة.
  const [legacyTripSettings] = useState(() => loadJSON<Partial<TripSettings> & { workDaysPerWeek?: number; defaultMode?: string }>(TRIP_SETTINGS_KEY, {}))
  const [tripPlaces, setTripPlaces] = useState<TripPlace[]>(() => ensureDefaultPlaces(loadJSON(TRIP_PLACES_KEY, []), legacyTripSettings.workDaysPerWeek))
  const [tripJourneys, setTripJourneys] = useState<TripJourney[]>(() => {
    const saved = loadJSON<TripJourney[] | null>(TRIP_JOURNEYS_KEY, null)
    if (saved) return saved
    const migrated = migrateLegacyLogs(loadJSON<LegacyTripLog[]>(LEGACY_TRIP_LOGS_KEY, []))
    if (migrated.length) saveJSON(TRIP_JOURNEYS_KEY, migrated)
    return migrated
  })
  const [tripSettings, setTripSettings] = useState<TripSettings>(() => ({
    calibrationAfterKm: legacyTripSettings.calibrationAfterKm ?? null,
    defaultMode: legacyTripSettings.defaultMode === 'quick' ? 'quick' : 'stops',
  }))
  const [activeJourney, setActiveJourney] = useState<ActiveJourney | null>(() => {
    const raw = loadJSON<unknown>(ACTIVE_TRIP_KEY, null)
    return isLegacyActive(raw) ? migrateLegacyActive(raw) : (raw as ActiveJourney | null)
  })

  function persistAccounts(next: Account[]) {
    setAccounts(next)
    saveJSON(ACCOUNTS_KEY, next)
  }
  function persistPeople(next: Person[]) {
    setPeople(next)
    saveJSON(PEOPLE_KEY, next)
  }
  // stamp: يختم وقت الإنشاء على العناصر الجديدة — الاستيراد يطفيه حتى تبقى الأوقات المحفوظة كما هي.
  function persistLoans(next: LoanTransaction[], stamp = true) {
    if (stamp) next = stampNew(loanTransactions, next)
    setLoanTransactions(next)
    saveJSON(LOANS_KEY, next)
  }
  function persistCategories(next: Category[]) {
    setCategories(next)
    saveJSON(CATEGORIES_KEY, next)
  }
  function persistIncomeSources(next: IncomeSource[]) {
    setIncomeSources(next)
    saveJSON(INCOME_SOURCES_KEY, next)
  }
  function persistTransactions(next: Transaction[], stamp = true) {
    if (stamp) next = stampNew(transactions, next)
    setTransactions(next)
    saveJSON(TRANSACTIONS_KEY, next)
  }
  function persistSubscriptions(next: Subscription[]) {
    setSubscriptions(next)
    saveJSON(SUBSCRIPTIONS_KEY, next)
  }
  function persistCommitments(next: Commitment[]) {
    setCommitments(next)
    saveJSON(COMMITMENTS_KEY, next)
  }
  function persistRecurringTransactions(next: RecurringTransaction[]) {
    setRecurringTransactions(next)
    saveJSON(RECURRING_KEY, next)
  }
  function persistMonthlyBudgetLimit(next: number | null) {
    setMonthlyBudgetLimitState(next)
    saveJSON(MONTHLY_BUDGET_KEY, next)
  }
  function persistZakatPayments(next: ZakatPayment[]) {
    setZakatPayments(next)
    saveJSON(ZAKAT_PAYMENTS_KEY, next)
  }
  function persistVehicleOdometerKm(next: number | null) {
    setVehicleOdometerKmState(next)
    saveJSON(VEHICLE_ODOMETER_KEY, next)
  }
  function persistVehicleOilIntervalKm(next: number) {
    setVehicleOilIntervalKmState(next)
    saveJSON(VEHICLE_OIL_INTERVAL_KEY, next)
  }
  function persistVehicleOilBaselineKm(next: number | null) {
    setVehicleOilBaselineKm(next)
    saveJSON(VEHICLE_OIL_BASELINE_KEY, next)
  }
  function persistOilChanges(next: OilChangeLog[]) {
    setOilChanges(next)
    saveJSON(OIL_CHANGES_KEY, next)
  }
  function persistFuelTankCapacityL(next: number | null) {
    setFuelTankCapacityLState(next)
    saveJSON(FUEL_TANK_CAPACITY_KEY, next)
  }
  function persistFuelLogs(next: FuelLog[]) {
    setFuelLogs(next)
    saveJSON(FUEL_LOGS_KEY, next)
  }
  function persistSalaryAdvances(next: SalaryAdvance[]) {
    setSalaryAdvances(next)
    saveJSON(SALARY_ADVANCES_KEY, next)
  }
  function persistSalaryViolations(next: SalaryViolationDeduction[]) {
    setSalaryViolations(next)
    saveJSON(SALARY_VIOLATIONS_KEY, next)
  }
  function persistStoreDebts(next: StoreDebt[]) {
    setStoreDebts(next)
    saveJSON(STORE_DEBTS_KEY, next)
  }
  function persistStoreDebtPayments(next: StoreDebtPayment[]) {
    setStoreDebtPayments(next)
    saveJSON(STORE_DEBT_PAYMENTS_KEY, next)
  }
  function persistBusinessClients(next: BusinessClient[]) {
    setBusinessClients(next)
    saveJSON(BUSINESS_CLIENTS_KEY, next)
  }
  function persistContributions(next: Contribution[]) {
    setContributions(next)
    saveJSON(CONTRIBUTIONS_KEY, next)
  }
  function persistReconciliations(next: Reconciliation[]) {
    setReconciliations(next)
    saveJSON(RECONCILIATIONS_KEY, next)
  }
  function persistTripPlaces(next: TripPlace[]) {
    setTripPlaces(next)
    saveJSON(TRIP_PLACES_KEY, next)
  }
  function persistTripJourneys(next: TripJourney[]) {
    setTripJourneys(next)
    saveJSON(TRIP_JOURNEYS_KEY, next)
    localStorage.removeItem(LEGACY_TRIP_LOGS_KEY)
  }
  function persistTripSettings(next: TripSettings) {
    setTripSettings(next)
    saveJSON(TRIP_SETTINGS_KEY, next)
  }
  function persistActiveJourney(next: ActiveJourney | null) {
    setActiveJourney(next)
    if (next) saveJSON(ACTIVE_TRIP_KEY, next)
    else localStorage.removeItem(ACTIVE_TRIP_KEY)
  }

  // يرفع نسخة خلفية تلقائيًا لجوجل شيت بعد أي تعديل حقيقي على البيانات —
  // بلا حاجة لفتح "المزيد" والضغط "رفع" يدويًا. يُستثنى أول تحميل للتطبيق
  // (isFirstRender) وأي استيراد ناتج عن سحب من جوجل شيت نفسه
  // (importSnapshot يضبط skipNextAutoSync) حتى ما نرفع البيانات فورًا
  // للمصدر اللي جبناها منه أصلًا.
  const isFirstRender = useRef(true)
  const skipNextAutoSync = useRef(false)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    if (skipNextAutoSync.current) {
      skipNextAutoSync.current = false
      return
    }
    scheduleBackgroundSync(() => ({
      accounts,
      people,
      loanTransactions,
      categories,
      incomeSources,
      transactions,
      subscriptions,
      commitments,
      recurringTransactions,
      monthlyBudgetLimit,
      zakatPayments,
      vehicleOdometerKm,
      vehicleOilIntervalKm,
      vehicleOilBaselineKm,
      oilChanges,
      fuelTankCapacityL,
      fuelLogs,
      salaryAdvances,
      salaryViolations,
      storeDebts,
      storeDebtPayments,
      businessClients,
      contributions,
      reconciliations,
      tripPlaces,
      tripJourneys,
      tripSettings,
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, people, loanTransactions, categories, incomeSources, transactions, subscriptions, commitments, recurringTransactions, monthlyBudgetLimit, zakatPayments, vehicleOdometerKm, vehicleOilIntervalKm, vehicleOilBaselineKm, oilChanges, fuelTankCapacityL, fuelLogs, salaryAdvances, salaryViolations, storeDebts, storeDebtPayments, businessClients, contributions, reconciliations, tripPlaces, tripJourneys, tripSettings])

  const value = useMemo<DataContextValue>(() => {
    const clientNextDue = (c: BusinessClient) => clientSchedule(c, transactions).nextDueDate
    function personBalance(personId: string): number {
      return loanTransactions
        .filter((t) => t.personId === personId)
        .reduce((sum, t) => sum + (t.direction === 'given' ? t.amount : -t.amount), 0)
    }

    function personTransactions(personId: string): LoanTransaction[] {
      return loanTransactions
        .filter((t) => t.personId === personId)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
    }

    const balances = people.map((p) => personBalance(p.id))
    const totalOwedToMe = balances.filter((b) => b > 0).reduce((s, b) => s + b, 0)
    const totalIOwe = balances.filter((b) => b < 0).reduce((s, b) => s + Math.abs(b), 0)

    function categorySpentThisMonth(categoryId: string): number {
      const now = new Date()
      const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      return transactions
        .filter((t) => t.type === 'expense' && t.categoryId === categoryId && t.date.startsWith(prefix))
        .reduce((s, t) => s + t.amount, 0)
    }

    function monthTotals(): { income: number; expense: number } {
      const now = new Date()
      const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
      const monthTxns = transactions.filter((t) => t.date.startsWith(prefix))
      return {
        income: monthTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
        expense: monthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
      }
    }

    function monthLedgerNow(): MonthLedger {
      const now = new Date()
      return monthLedger({ accounts, transactions, loanTransactions, reconciliations }, `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
    }

    function monthlyTrend(months = 6): { label: string; income: number; expense: number }[] {
      const now = new Date()
      const result: { label: string; income: number; expense: number }[] = []
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const prefix = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        const monthTxns = transactions.filter((t) => t.date.startsWith(prefix))
        result.push({
          label: d.toLocaleDateString('ar-SA-u-ca-gregory', { month: 'short' }),
          income: monthTxns.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
          expense: monthTxns.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        })
      }
      return result
    }

    /**
     * مؤشر الصحة المالية الشهري (0-100): 70% منه نسبة الادخار هذا الشهر
     * (دخل - مصروف / دخل)، و30% منه مدى خفّة عبء الاشتراكات الشهرية من الدخل.
     * لا معنى له بدون دخل مسجّل هذا الشهر فيرجع null.
     */
    function financialHealthScore(): number | null {
      // الصرف من المدخرات (ادخار وطوارئ) ما يُحسب على دخل الشهر.
      const { incomeTotal: income, spent: expense } = monthLedgerNow()
      if (income <= 0) return null
      const savingsRate = (income - expense) / income
      const subscriptionBurden = totalMonthlySubscriptions / income
      const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
      const score = clamp01(savingsRate) * 70 + clamp01(1 - subscriptionBurden) * 30
      return Math.round(score)
    }

    function accountName(id: string): string {
      return accounts.find((a) => a.id === id)?.name ?? ''
    }
    function categoryName(id?: string): string {
      return categories.find((c) => c.id === id)?.name ?? 'بدون فئة'
    }
    function sourceName(id?: string): string {
      return incomeSources.find((s) => s.id === id)?.name ?? 'دخل'
    }
    function personName(id: string): string {
      return people.find((p) => p.id === id)?.name ?? '—'
    }

    function buildActivity(): ActivityItem[] {
      const loanById = new Map(loanTransactions.map((l) => [l.id, l]))
      const fromTxns: ActivityItem[] = transactions.map((t) => {
        if (t.type === 'expense') {
          // مصروف بسلفة: الوصف «بسلفة من فلان» بدل اسم الحساب (لا حساب له).
          const loan = t.loanId ? loanById.get(t.loanId) : undefined
          return {
            id: t.id,
            date: t.date,
            kind: 'expense',
            title: categoryName(t.categoryId),
            subtitle: t.loanId ? `بسلفة من ${loan ? personName(loan.personId) : 'شخص'}` : accountName(t.accountId),
            personId: loan?.personId,
            amount: -t.amount,
            color: 'var(--color-expense)',
            accountIds: [t.accountId],
            categoryId: t.categoryId,
            note: t.note,
            createdAt: t.createdAt,
          }
        }
        if (t.type === 'income') {
          return {
            id: t.id,
            date: t.date,
            kind: 'income',
            title: sourceName(t.incomeSourceId),
            subtitle: accountName(t.accountId),
            amount: t.amount,
            color: 'var(--color-income)',
            accountIds: [t.accountId],
            note: t.note,
            createdAt: t.createdAt,
          }
        }
        return {
          id: t.id,
          date: t.date,
          kind: 'transfer',
          title: 'تحويل بين الحسابات',
          subtitle: `${accountName(t.accountId)} ← ${accountName(t.transferToAccountId ?? '')}`,
          amount: -t.amount,
          color: 'var(--color-transfer)',
          accountIds: [t.accountId, t.transferToAccountId].filter((x): x is string => Boolean(x)),
          note: t.note,
          createdAt: t.createdAt,
        }
      })

      // السلفة المربوطة بمصروف لا تظهر سطرًا منفصلًا — المصروف يمثّلها (حتى لا يتكرر المبلغ).
      const fromLoans: ActivityItem[] = loanTransactions.filter((t) => !t.expenseId).map((t) => ({
        id: t.id,
        date: t.date,
        kind: t.direction === 'given' ? 'loan-given' : 'loan-received',
        title: personName(t.personId),
        subtitle: `${t.direction === 'given' ? 'سلفة أعطيته' : 'سلفة استلمت منه'} · ${accountName(t.accountId)}`,
        amount: t.direction === 'given' ? -t.amount : t.amount,
        color: t.direction === 'given' ? 'var(--color-owed-by)' : 'var(--color-owed-to)',
        accountIds: [t.accountId],
        personId: t.personId,
        note: t.note,
        createdAt: t.createdAt,
      }))

      // حركات السلف بمصفوفة منفصلة، فبدون وقت الإنشاء كانت تنزل دائمًا تحت كل حركات نفس اليوم
      // وتختفي من "آخر الحركات" — compareActivityDesc يرتّب بالتاريخ ثم بوقت الإنشاء.
      // المساهمات: تظهر في القوائم للتذكّر، بمبلغ صفر حتى لا تدخل في أي مجموع أو رصيد.
      const fromContributions: ActivityItem[] = contributions.map((c) => ({
        id: c.id,
        date: c.date,
        kind: 'contribution',
        title: categoryName(c.categoryId),
        subtitle: `دفعها ${personName(c.personId)}`,
        amount: 0,
        paidAmount: c.amount,
        color: 'var(--color-text-2)',
        accountIds: [],
        categoryId: c.categoryId,
        personId: c.personId,
        note: c.note,
        createdAt: c.createdAt,
      }))

      // التسوية: تغيّر رصيد الحساب فقط — تظهر في السجل وتدخل منحنى الرصيد، وتُستثنى من الدخل والمصروف والصافي.
      const fromAdjustments: ActivityItem[] = reconciliations
        .filter((r) => r.resolution === 'adjust')
        .map((r) => ({
          id: r.id,
          date: r.date,
          kind: 'adjustment',
          title: 'تسوية مطابقة',
          subtitle: accountName(r.accountId),
          amount: r.difference,
          color: 'var(--color-text-2)',
          accountIds: [r.accountId],
          note: r.note,
          createdAt: r.createdAt,
        }))

      return [...fromTxns, ...fromLoans, ...fromContributions, ...fromAdjustments].sort(compareActivityDesc)
    }

    function recentActivity(limit = 5): ActivityItem[] {
      return buildActivity().slice(0, limit)
    }

    function accountActivity(accountId: string, limit = 3): ActivityItem[] {
      return buildActivity()
        .filter((item) => item.accountIds.includes(accountId))
        .map((item) => {
          // التحويل يبدو موجب (وارد) لو نعرضه تحت الحساب المستلِم، وسالب (صادر) تحت حساب المصدر
          if (item.kind === 'transfer' && item.accountIds[1] === accountId) {
            return { ...item, amount: Math.abs(item.amount) }
          }
          return item
        })
        .slice(0, limit)
    }

    const totalMonthlySubscriptions = subscriptions
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => sum + (s.billingCycle === 'monthly' ? s.cost : s.cost / 12), 0)

    /**
     * التنبيهات "المهمة" فقط (متأخر/يستحق قريبًا) — نفس عتبات شارات
     * التأخير المعروضة أصلًا بشاشتي الاشتراكات والالتزامات، مو كل عنصر
     * نشط، حتى تبقى القائمة مفيدة وغير مزعجة.
     */
    function buildNotifications(): AppNotification[] {
      const list: AppNotification[] = []
      const today = localIso(new Date())

      function daysUntil(dateStr: string): number {
        const t = new Date()
        t.setHours(0, 0, 0, 0)
        return Math.round((new Date(dateStr).getTime() - t.getTime()) / 86400000)
      }

      for (const s of subscriptions) {
        if (s.status !== 'active') continue
        const days = daysUntil(s.nextRenewalDate)
        if (days < 0) {
          list.push({ id: `sub-${s.id}-${s.nextRenewalDate}`, kind: 'subscription', severity: 'critical', title: s.name, message: 'تجديد الاشتراك متأخر', color: 'var(--color-subscription)', to: '/subscriptions' })
        } else if (days === 0) {
          list.push({ id: `sub-${s.id}-${s.nextRenewalDate}`, kind: 'subscription', severity: 'critical', title: s.name, message: 'يتجدد اليوم', color: 'var(--color-subscription)', to: '/subscriptions' })
        } else if (days <= 3) {
          list.push({ id: `sub-${s.id}-${s.nextRenewalDate}`, kind: 'subscription', severity: 'warning', title: s.name, message: `يتجدد خلال ${days} ${days === 1 ? 'يوم' : 'أيام'}`, color: 'var(--color-subscription)', to: '/subscriptions' })
        }
      }

      // تجديدات عملاء برمجيات QB: دخل متوقع — متأخر = حرج، وخلال 3 أيام = تنبيه.
      for (const bc of businessClients) {
        if (bc.status !== 'active') continue
        const due = clientNextDue(bc)
        const days = daysBetween(today, due)
        const base = { id: `biz-${bc.id}-${due}`, kind: 'business' as const, title: bc.name, color: 'var(--color-income)', to: `/business/${bc.id}` }
        if (days < 0) list.push({ ...base, severity: 'critical', message: `تجديد ${bc.service} متأخر ${daysWord(-days)}` })
        else if (days === 0) list.push({ ...base, severity: 'critical', message: `يتجدد اليوم · ${formatMoney(bc.amount)}` })
        else if (days <= 3) list.push({ ...base, severity: 'warning', message: `يتجدد بعد ${daysWord(days)} · ${formatMoney(bc.amount)}` })
      }

      for (const c of commitments) {
        if (c.status !== 'active') continue
        const days = daysUntil(c.nextDueDate)
        if (days < 0) {
          list.push({ id: `com-${c.id}-${c.nextDueDate}`, kind: 'commitment', severity: 'critical', title: c.name, message: 'تجاوز موعد الاستحقاق', color: 'var(--color-commitment)', to: '/commitments' })
        } else if (days === 0) {
          list.push({ id: `com-${c.id}-${c.nextDueDate}`, kind: 'commitment', severity: 'critical', title: c.name, message: 'يستحق اليوم', color: 'var(--color-commitment)', to: '/commitments' })
        } else if (days <= 7) {
          list.push({ id: `com-${c.id}-${c.nextDueDate}`, kind: 'commitment', severity: 'warning', title: c.name, message: `يستحق خلال ${days} يوم`, color: 'var(--color-commitment)', to: '/commitments' })
        }
      }

      // إسقاط بسيط لتوقّع نهاية الشهر بناءً على معدّل الإنفاق حتى الآن — يحتاج 5 أيام
      // على الأقل ضمن الشهر حتى ما نطلق تحذير مبكر مبالغ فيه من حركة وحدة كبيرة يوم 1-2.
      const now = new Date()
      const daysElapsedInMonth = now.getDate()
      const totalDaysInMonth = daysInMonth(now)

      for (const cat of categories) {
        if (cat.kind !== 'expense' || !cat.budgetLimit) continue
        const spent = categorySpentThisMonth(cat.id)
        const pct = (spent / cat.budgetLimit) * 100
        if (pct >= 100) {
          list.push({ id: `budget-${cat.id}-${today.slice(0, 7)}`, kind: 'budget', severity: 'critical', title: cat.name, message: `تجاوزت الميزانية الشهرية (${Math.round(pct)}%)`, color: 'var(--color-expense)', to: '/categories' })
        } else if (pct >= 80) {
          list.push({ id: `budget-${cat.id}-${today.slice(0, 7)}`, kind: 'budget', severity: 'warning', title: cat.name, message: `قاربت على تجاوز الميزانية (${Math.round(pct)}%)`, color: 'var(--color-subscription)', to: '/categories' })
        } else if (daysElapsedInMonth >= MIN_DAYS_ELAPSED_FOR_PROJECTION) {
          const proj = projectedMonthEndPct(spent, cat.budgetLimit, daysElapsedInMonth, totalDaysInMonth)
          if (proj >= 100) {
            list.push({
              id: `budget-projected-${cat.id}-${today.slice(0, 7)}`,
              kind: 'budget',
              severity: 'warning',
              title: cat.name,
              message: `بمعدلك الحالي راح تتجاوز الميزانية بنهاية الشهر (متوقع ${Math.round(proj)}%)`,
              color: 'var(--color-subscription)',
              to: '/categories',
            })
          }
        }
      }

      for (const r of recurringTransactions) {
        if (r.status !== 'active') continue
        const days = daysUntil(r.nextDueDate)
        if (days <= 0) {
          const daysSince = Math.min(-days, 2)
          list.push({
            id: `rec-${r.id}-${r.nextDueDate}`,
            kind: 'recurring',
            severity: 'critical',
            title: r.name,
            message: days === 0 ? 'حان موعدها — تحتاج تأكيد' : 'متأخرة — تحتاج تأكيد',
            color: 'var(--color-transfer)',
            to: `/recurring/${r.id}/confirm`,
            deviceNotifyId: `rec-${r.id}-${r.nextDueDate}-day${daysSince}`,
          })
        } else if (days <= 2) {
          list.push({
            id: `rec-${r.id}-${r.nextDueDate}`,
            kind: 'recurring',
            severity: 'warning',
            title: r.name,
            message: `موعدها خلال ${days === 1 ? 'يوم' : 'يومين'}`,
            color: 'var(--color-transfer)',
            to: '/recurring',
          })
        }
      }

      for (const p of people) {
        const overdue = loanTransactions.some((t) => t.personId === p.id && t.direction === 'given' && t.dueDate && t.dueDate < today)
        if (overdue) {
          list.push({ id: `loan-${p.id}`, kind: 'loan', severity: 'critical', title: p.name, message: 'متأخر بسداد سلفة', color: 'var(--color-expense)', to: `/loans/${p.id}` })
        }
      }

      for (const debt of storeDebts) {
        if (!debt.dueDate || debt.dueDate >= today) continue
        const paid = storeDebtPayments.filter((p) => p.debtId === debt.id).reduce((s, p) => s + p.amount, 0)
        if (debt.amount - paid > 0) {
          list.push({ id: `store-debt-${debt.id}`, kind: 'store-debt', severity: 'critical', title: debt.storeName, message: 'متأخر بسداد دَين', color: 'var(--color-expense)', to: '/loans?tab=stores' })
        }
      }

      if (monthlyBudgetLimit) {
        const spent = monthLedgerNow().spent
        const pct = (spent / monthlyBudgetLimit) * 100
        if (pct >= 100) {
          list.push({ id: `overall-budget-${today.slice(0, 7)}`, kind: 'budget', severity: 'critical', title: 'الميزانية الإجمالية', message: `تجاوزت الميزانية الشهرية (${Math.round(pct)}%)`, color: 'var(--color-expense)', to: '/categories' })
        } else if (pct >= 80) {
          list.push({ id: `overall-budget-${today.slice(0, 7)}`, kind: 'budget', severity: 'warning', title: 'الميزانية الإجمالية', message: `قاربت على تجاوز الميزانية (${Math.round(pct)}%)`, color: 'var(--color-subscription)', to: '/categories' })
        } else if (daysElapsedInMonth >= MIN_DAYS_ELAPSED_FOR_PROJECTION) {
          const proj = projectedMonthEndPct(spent, monthlyBudgetLimit, daysElapsedInMonth, totalDaysInMonth)
          if (proj >= 100) {
            list.push({
              id: `overall-budget-projected-${today.slice(0, 7)}`,
              kind: 'budget',
              severity: 'warning',
              title: 'الميزانية الإجمالية',
              message: `بمعدلك الحالي راح تتجاوز الميزانية بنهاية الشهر (متوقع ${Math.round(proj)}%)`,
              color: 'var(--color-subscription)',
              to: '/categories',
            })
          }
        }
      }

      // الزكاة: يحتاج سعر ذهب مُدخل يدويًا (شاشة الأهداف) — بدونه ما نقدر نحسب النصاب فنتجاهل الفحص بالكامل.
      const goldPrice = getGoldPricePerGram()
      if (goldPrice) {
        for (const a of accounts) {
          if (a.type !== 'savings' || !a.goalAmount || !a.zakatHawlStartDate) continue
          const z = computeZakatStatus(a.balance, goldPrice, a.zakatHawlStartDate)
          if (z.meetsNisab && z.hawlComplete) {
            list.push({
              id: `zakat-${a.id}-${a.zakatHawlStartDate}`,
              kind: 'zakat',
              severity: 'critical',
              title: a.goalLabel || a.name,
              message: `اكتمل الحول — الزكاة المستحقة ${formatMoney(z.due)}`,
              color: 'var(--color-commitment)',
              to: '/goals',
            })
          }
        }
      }

      // تغيير الزيت: يحتاج عداد حالي وخط أساس (baseline) — بدونهما ما نقدر نحسب الممشى منذ آخر تغيير.
      if (vehicleOdometerKm !== null && vehicleOilBaselineKm !== null) {
        const oil = computeOilChangeStatus(vehicleOdometerKm, vehicleOilBaselineKm, vehicleOilIntervalKm)
        if (oil.overdue) {
          list.push({
            id: `oil-overdue-${vehicleOilBaselineKm}`,
            kind: 'vehicle',
            severity: 'critical',
            title: 'صيانة السيارة',
            message: `تجاوزت ممشى تغيير الزيت الموصى به بـ ${Math.round(-oil.remainingKm)} كم`,
            color: 'var(--color-vehicle)',
            to: '/vehicle',
          })
        } else if (oil.dueSoon) {
          list.push({
            id: `oil-due-soon-${vehicleOilBaselineKm}`,
            kind: 'vehicle',
            severity: 'warning',
            title: 'صيانة السيارة',
            message: `يتبقى ${Math.round(oil.remainingKm)} كم فقط لموعد تغيير الزيت`,
            color: 'var(--color-vehicle)',
            to: '/vehicle',
          })
        }
      }

      // سلفة راتب قائمة — تذكير بس، لأن الخصم نفسه يصير تلقائيًا أول ما تُسجَّل حركة دخل "راتب".
      const outstandingAdvance = salaryAdvances.filter((a) => !a.settled).reduce((sum, a) => sum + a.amount, 0)
      if (outstandingAdvance > 0) {
        list.push({
          id: `salary-advance-outstanding-${Math.round(outstandingAdvance)}`,
          kind: 'salary-advance',
          severity: 'warning',
          title: 'سلفة الراتب',
          message: `عندك سلفة قائمة بقيمة ${formatMoney(outstandingAdvance)} — بتُخصم تلقائيًا من أول دخل براتب`,
          color: 'var(--color-income)',
          to: '/loans?tab=advance',
        })
      }

      // تذكير نسخة احتياطية محلية قديمة — مرجعه أول نسخة صُدِّرت، أو أول مرة شفنا فيها بيانات لو ما صُدِّرت نسخة بعد
      // (عشان ما نزعج مستخدم جديد بأول أسبوع). ما يُرسَل كإشعار جهاز (severity warning) لأنه تذكير غير عاجل.
      if (accounts.length > 0 || transactions.length > 0) {
        const backupBaseline = getLastBackupExportedAt() ?? getOrInitFirstSeenAt()
        const daysSinceBackup = Math.floor((Date.now() - new Date(backupBaseline).getTime()) / 86400000)
        if (daysSinceBackup >= 30) {
          list.push({
            id: `backup-reminder-${Math.floor(daysSinceBackup / 7)}`,
            kind: 'backup',
            severity: 'warning',
            title: 'نسخة احتياطية قديمة',
            message: `مرّ ${daysSinceBackup} يومًا بدون نسخة احتياطية محلية جديدة`,
            color: 'var(--color-text-2)',
            to: '/sync-settings',
          })
        }
      }

      return list.sort((a, b) => (a.severity === 'critical' ? 0 : 1) - (b.severity === 'critical' ? 0 : 1))
    }

    return {
      accounts,
      people,
      loanTransactions,
      categories,
      incomeSources,
      transactions,
      subscriptions,
      commitments,
      recurringTransactions,
      zakatPayments,
      logZakatPayment(accountId: string, amount: number) {
        const account = accounts.find((a) => a.id === accountId)
        if (!account || !account.zakatHawlStartDate) return
        const payment: ZakatPayment = {
          id: makeId(),
          accountId,
          date: localIso(new Date()),
          amount,
          hawlStartDate: account.zakatHawlStartDate,
        }
        persistZakatPayments([payment, ...zakatPayments])
        // دفع الزكاة ينهي هذا الحول ويبدأ حول جديد من تاريخ الدفعة.
        persistAccounts(accounts.map((a) => (a.id === accountId ? { ...a, zakatHawlStartDate: payment.date } : a)))
      },
      vehicleOdometerKm,
      setVehicleOdometerKm: persistVehicleOdometerKm,
      vehicleOilIntervalKm,
      setVehicleOilIntervalKm: persistVehicleOilIntervalKm,
      vehicleOilBaselineKm,
      oilChanges,
      logOilChange(input: OilChangeInput) {
        const log: OilChangeLog = { id: makeId(), date: input.date ?? localIso(new Date()), odometerKm: input.odometerKm, cost: input.cost, accountId: input.accountId }
        const fx = addVehicleExpense(log, 'cat-vehicle', 'تغيير زيت المحرك', transactions, accounts)
        persistOilChanges([fx.log, ...oilChanges])
        // كل تغيير زيت ينهي فترة تتبّع ويبدأ فترة جديدة من عداد السيارة عند هذا التاريخ.
        persistVehicleOdometerKm(Math.max(vehicleOdometerKm ?? 0, input.odometerKm))
        persistVehicleOilBaselineKm(input.odometerKm)
        if (fx.transactions !== transactions) {
          persistTransactions(fx.transactions)
          persistAccounts(fx.accounts)
        }
      },
      updateOilChange(id: string, input: OilChangeInput) {
        const old = oilChanges.find((o) => o.id === id)
        if (!old) return
        const removed = removeVehicleExpense(old, 'cat-vehicle', transactions, accounts)
        const next: OilChangeLog = { ...old, date: input.date ?? old.date, odometerKm: input.odometerKm, cost: input.cost, accountId: input.accountId, transactionId: undefined }
        const fx = addVehicleExpense(next, 'cat-vehicle', 'تغيير زيت المحرك', removed.transactions, removed.accounts)
        const list = oilChanges.map((o) => (o.id === id ? fx.log : o))
        persistOilChanges(list)
        persistTransactions(fx.transactions)
        persistAccounts(fx.accounts)
        // تعديل آخر تغيير زيت يحرّك بداية الفاصل الحالي معه.
        persistVehicleOilBaselineKm(Math.max(...list.map((o) => o.odometerKm)))
      },
      deleteOilChange(id: string) {
        const log = oilChanges.find((o) => o.id === id)
        if (!log) return null
        const removed = removeVehicleExpense(log, 'cat-vehicle', transactions, accounts)
        const list = oilChanges.filter((o) => o.id !== id)
        persistOilChanges(list)
        persistTransactions(removed.transactions)
        persistAccounts(removed.accounts)
        // بداية الفاصل ترجع لآخر تغيير زيت باقٍ (أو تبقى لو ما بقى شيء).
        if (list.length) persistVehicleOilBaselineKm(Math.max(...list.map((o) => o.odometerKm)))
        return { kind: 'oil', log, transaction: removed.transaction, baselineKm: vehicleOilBaselineKm }
      },
      fuelTankCapacityL,
      setFuelTankCapacityL: persistFuelTankCapacityL,
      fuelLogs,
      logFuel(input: FuelLogInput) {
        const base: FuelLog = { id: makeId(), date: input.date ?? localIso(new Date()), odometerKm: input.odometerKm, liters: input.liters, isFullTank: input.isFullTank, cost: input.cost }
        const fx = addFuelEffects(base, input, transactions, accounts, contributions)
        persistFuelLogs([fx.log, ...fuelLogs])
        persistTransactions(fx.transactions)
        persistAccounts(fx.accounts)
        persistContributions(fx.contributions)
        // تعبئة الوقود أكثر تكرارًا من تغيير الزيت، فنحدّث عداد السيارة العام
        // منها أيضًا — يبقي حساب ممشى تغيير الزيت محدَّثًا بدون إدخال منفصل.
        persistVehicleOdometerKm(Math.max(vehicleOdometerKm ?? 0, input.odometerKm))
      },
      updateFuelLog(id: string, input: FuelLogInput) {
        const old = fuelLogs.find((f) => f.id === id)
        if (!old) return
        const removed = removeFuelEffects(old, transactions, accounts, contributions)
        const base: FuelLog = { id: old.id, date: input.date ?? old.date, odometerKm: input.odometerKm, liters: input.liters, isFullTank: input.isFullTank, cost: input.cost }
        const fx = addFuelEffects(base, input, removed.transactions, removed.accounts, removed.contributions)
        persistFuelLogs(fuelLogs.map((f) => (f.id === id ? fx.log : f)))
        persistTransactions(fx.transactions)
        persistAccounts(fx.accounts)
        persistContributions(fx.contributions)
      },
      deleteFuelLog(id: string) {
        const log = fuelLogs.find((f) => f.id === id)
        if (!log) return null
        const removed = removeFuelEffects(log, transactions, accounts, contributions)
        persistFuelLogs(fuelLogs.filter((f) => f.id !== id))
        persistTransactions(removed.transactions)
        persistAccounts(removed.accounts)
        persistContributions(removed.contributions)
        return { kind: 'fuel', log, transaction: removed.transaction, contribution: removed.contribution }
      },
      restoreVehicleLog(removal: VehicleLogRemoval) {
        if (removal.transaction && !transactions.some((t) => t.id === removal.transaction!.id)) {
          persistTransactions([removal.transaction, ...transactions])
          persistAccounts(withTransactionEffect(accounts, removal.transaction, 1))
        }
        if (removal.kind === 'fuel') {
          if (!fuelLogs.some((f) => f.id === removal.log.id)) persistFuelLogs([removal.log, ...fuelLogs])
          if (removal.contribution && !contributions.some((c) => c.id === removal.contribution!.id)) persistContributions([removal.contribution, ...contributions])
        } else {
          if (!oilChanges.some((o) => o.id === removal.log.id)) persistOilChanges([removal.log, ...oilChanges])
          persistVehicleOilBaselineKm(removal.baselineKm)
        }
      },
      salaryAdvances,
      salaryViolations,
      storeDebts,
      storeDebtPayments,
      logSalaryAdvance(input: { amount: number; accountId: string }) {
        const date = localIso(new Date())
        const txnId = makeId()
        const advance: SalaryAdvance = {
          id: makeId(),
          date,
          amount: input.amount,
          accountId: input.accountId,
          transactionId: txnId,
          settled: false,
        }
        persistSalaryAdvances([advance, ...salaryAdvances])
        const txn: Transaction = {
          id: txnId,
          type: 'income',
          amount: input.amount,
          date,
          accountId: input.accountId,
          incomeSourceId: SALARY_ADVANCE_SOURCE_ID,
          note: 'سلفة راتب',
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(accounts.map((a) => (a.id === input.accountId ? { ...a, balance: a.balance + input.amount } : a)))
      },
      // التعديل والحذف مقصوران على سلفة لسا "قائمة" — سلفة مسدَّدة عدّلت
      // فعليًا صافي حركة راتب سابقة (بمبلغ مخصوم مو محفوظ منفصلًا)، فالتراجع
      // عنها بأمان غير ممكن من غير المساس بتلك الحركة.
      updateSalaryAdvance(id: string, input: { amount: number; accountId: string }) {
        const advance = salaryAdvances.find((a) => a.id === id)
        if (!advance || advance.settled || !advance.transactionId) return
        const oldTxn = transactions.find((t) => t.id === advance.transactionId)
        if (!oldTxn) return
        const updatedTxn: Transaction = { ...oldTxn, amount: input.amount, accountId: input.accountId }
        const reverted = withTransactionEffect(accounts, oldTxn, -1)
        persistAccounts(withTransactionEffect(reverted, updatedTxn, 1))
        persistTransactions(transactions.map((t) => (t.id === advance.transactionId ? updatedTxn : t)))
        persistSalaryAdvances(salaryAdvances.map((a) => (a.id === id ? { ...a, amount: input.amount, accountId: input.accountId } : a)))
      },
      deleteSalaryAdvance(id: string) {
        const advance = salaryAdvances.find((a) => a.id === id)
        if (!advance || advance.settled) return
        const txn = advance.transactionId ? transactions.find((t) => t.id === advance.transactionId) : undefined
        if (txn) {
          persistAccounts(withTransactionEffect(accounts, txn, -1))
          persistTransactions(transactions.filter((t) => t.id !== advance.transactionId))
        }
        persistSalaryAdvances(salaryAdvances.filter((a) => a.id !== id))
      },
      // خصم المخالفة مو حركة مستقلة (بخلاف السلفة) — هو مبلغ مطروح من حركة راتب
      // موجودة أصلًا، فتعديله أو حذفه يرجّع نفس المبلغ لتلك الحركة ولرصيد
      // الحساب بدل حذف الحركة نفسها.
      updateSalaryViolation(id: string, input: { amount: number; note?: string }) {
        const violation = salaryViolations.find((v) => v.id === id)
        if (!violation) return
        const txn = transactions.find((t) => t.id === violation.transactionId)
        if (!txn) return
        const delta = input.amount - violation.amount
        const oldFragment = `خصم مخالفة عمل ${formatMoney(violation.amount)}`
        const newFragment = `خصم مخالفة عمل ${formatMoney(input.amount)}`
        const updatedNote =
          txn.note === oldFragment
            ? newFragment
            : txn.note?.endsWith(` — ${oldFragment}`)
              ? txn.note.slice(0, -oldFragment.length) + newFragment
              : txn.note
        const updatedTxn: Transaction = { ...txn, amount: txn.amount - delta, note: updatedNote }
        persistAccounts(accounts.map((a) => (a.id === txn.accountId ? { ...a, balance: a.balance - delta } : a)))
        persistTransactions(transactions.map((t) => (t.id === txn.id ? updatedTxn : t)))
        persistSalaryViolations(salaryViolations.map((v) => (v.id === id ? { ...v, amount: input.amount, note: input.note?.trim() || undefined } : v)))
      },
      deleteSalaryViolation(id: string) {
        const violation = salaryViolations.find((v) => v.id === id)
        if (!violation) return
        const txn = transactions.find((t) => t.id === violation.transactionId)
        if (txn) {
          const fragment = `خصم مخالفة عمل ${formatMoney(violation.amount)}`
          const restoredNote = txn.note === fragment ? undefined : txn.note?.endsWith(` — ${fragment}`) ? txn.note.slice(0, -(` — ${fragment}`).length) : txn.note
          const restoredTxn: Transaction = { ...txn, amount: txn.amount + violation.amount, note: restoredNote }
          persistAccounts(accounts.map((a) => (a.id === txn.accountId ? { ...a, balance: a.balance + violation.amount } : a)))
          persistTransactions(transactions.map((t) => (t.id === txn.id ? restoredTxn : t)))
        }
        persistSalaryViolations(salaryViolations.filter((v) => v.id !== id))
      },
      // أخذ دَين من متجر لا يؤثر على أي رصيد فورًا (ما دُفع شي بعد) — الأثر
      // الفعلي على الرصيد يصير فقط عند تسجيل سداد له (addStoreDebtPayment).
      addStoreDebt(input: { storeName: string; amount: number; date: string; dueDate?: string; note?: string }) {
        const debt: StoreDebt = {
          id: makeId(),
          storeName: input.storeName.trim(),
          amount: input.amount,
          date: input.date,
          dueDate: input.dueDate,
          note: input.note?.trim() || undefined,
        }
        persistStoreDebts([debt, ...storeDebts])
        return debt
      },
      updateStoreDebt(id: string, input: { storeName: string; amount: number; date: string; dueDate?: string; note?: string }) {
        persistStoreDebts(
          storeDebts.map((d) =>
            d.id === id
              ? { ...d, storeName: input.storeName.trim(), amount: input.amount, date: input.date, dueDate: input.dueDate, note: input.note?.trim() || undefined }
              : d,
          ),
        )
      },
      deleteStoreDebt(id: string) {
        const payments = storeDebtPayments.filter((p) => p.debtId === id)
        let nextAccounts = accounts
        let nextTransactions = transactions
        for (const payment of payments) {
          const txn = nextTransactions.find((t) => t.id === payment.transactionId)
          if (txn) {
            nextAccounts = withTransactionEffect(nextAccounts, txn, -1)
            nextTransactions = nextTransactions.filter((t) => t.id !== txn.id)
          }
        }
        if (payments.length > 0) {
          persistAccounts(nextAccounts)
          persistTransactions(nextTransactions)
          persistStoreDebtPayments(storeDebtPayments.filter((p) => p.debtId !== id))
        }
        persistStoreDebts(storeDebts.filter((d) => d.id !== id))
      },
      addStoreDebtPayment(input: { debtId: string; amount: number; date: string; accountId: string }) {
        const debt = storeDebts.find((d) => d.id === input.debtId)
        if (!debt) return
        const txnId = makeId()
        const txn: Transaction = {
          id: txnId,
          type: 'expense',
          amount: input.amount,
          date: input.date,
          accountId: input.accountId,
          categoryId: STORE_DEBT_CATEGORY_ID,
          note: `سداد دَين — ${debt.storeName}`,
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(withTransactionEffect(accounts, txn, 1))
        const payment: StoreDebtPayment = { id: makeId(), debtId: input.debtId, amount: input.amount, date: input.date, accountId: input.accountId, transactionId: txnId }
        persistStoreDebtPayments([payment, ...storeDebtPayments])
      },
      businessClients,
      addBusinessClient(input: BusinessClientInput) {
        const now = new Date().toISOString()
        const client: BusinessClient = {
          id: makeId(),
          name: input.name.trim(),
          kind: input.kind,
          phone: input.phone?.trim() || undefined,
          service: input.service.trim(),
          amount: input.amount,
          cycleMonths: input.cycleMonths,
          baseDueDate: input.nextDueDate,
          baseAt: now,
          status: 'active',
          since: localIso(new Date()),
          createdAt: now,
        }
        persistBusinessClients([...businessClients, client])
        // مصدر دخل النشاط يُنشأ مع أول عميل، حتى يظهر في الدخل والتقارير كمصدر مستقل.
        if (!incomeSources.some((src) => src.id === BUSINESS_SOURCE_ID)) {
          persistIncomeSources([...incomeSources, { id: BUSINESS_SOURCE_ID, name: BUSINESS_NAME }])
        }
        return client.id
      },
      updateBusinessClient(id: string, input: BusinessClientInput) {
        persistBusinessClients(
          businessClients.map((c) => {
            if (c.id !== id) return c
            const next = {
              ...c,
              name: input.name.trim(),
              kind: input.kind,
              phone: input.phone?.trim() || undefined,
              service: input.service.trim(),
              amount: input.amount,
              cycleMonths: input.cycleMonths,
            }
            const current = clientNextDue(c)
            const rebase = c.amount !== input.amount || c.cycleMonths !== input.cycleMonths || current !== input.nextDueDate
            return rebase ? { ...next, baseDueDate: input.nextDueDate, baseAt: new Date().toISOString() } : next
          }),
        )
      },
      setBusinessClientStatus(id: string, status: BusinessClientStatus) {
        persistBusinessClients(businessClients.map((c) => (c.id === id ? { ...c, status } : c)))
      },
      deleteBusinessClient(id: string) {
        // حركات التحصيل تبقى في الحركات والتقارير (دخل حصل فعلًا).
        persistBusinessClients(businessClients.filter((c) => c.id !== id))
      },
      restoreBusinessClient(client: BusinessClient) {
        if (businessClients.some((c) => c.id === client.id)) return
        persistBusinessClients([...businessClients, client])
      },
      collectClientPayment(input: { clientId: string; amount: number; accountId: string; date: string; note?: string }) {
        const client = businessClients.find((c) => c.id === input.clientId)
        if (!client || input.amount <= 0) return
        const txn: Transaction = {
          id: makeId(),
          type: 'income',
          amount: input.amount,
          date: input.date,
          accountId: input.accountId,
          incomeSourceId: BUSINESS_SOURCE_ID,
          note: input.note?.trim() || `${client.service} — ${client.name}`,
          createdAt: new Date().toISOString(),
          clientId: client.id,
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(withTransactionEffect(accounts, txn, 1))
        if (!incomeSources.some((src) => src.id === BUSINESS_SOURCE_ID)) {
          persistIncomeSources([...incomeSources, { id: BUSINESS_SOURCE_ID, name: BUSINESS_NAME }])
        }
      },
      deleteStoreDebtPayment(id: string) {
        const payment = storeDebtPayments.find((p) => p.id === id)
        if (!payment) return
        const txn = transactions.find((t) => t.id === payment.transactionId)
        if (txn) {
          persistAccounts(withTransactionEffect(accounts, txn, -1))
          persistTransactions(transactions.filter((t) => t.id !== txn.id))
        }
        persistStoreDebtPayments(storeDebtPayments.filter((p) => p.id !== id))
      },
      notifications: buildNotifications(),
      monthlyBudgetLimit,
      setMonthlyBudgetLimit: persistMonthlyBudgetLimit,
      totalBalance: accounts.reduce((s, a) => s + a.balance, 0),
      homeTotalBalance: accounts.filter((a) => a.includeInTotal !== false).reduce((s, a) => s + a.balance, 0),
      // ادخار ومحفظة رقمية مو رصيد جاهز للصرف فورًا — تُستثنى من "الرصيد
      // المتاح" بالرئيسية (بخلاف totalBalance اللي يبقى مجموع كل الحسابات
      // فعليًا لشاشة الحسابات نفسها).
      availableBalance: accounts
        .filter((a) => a.type === 'cash' || a.type === 'bank')
        .reduce((s, a) => s + a.balance, 0),
      totalMonthlySubscriptions,
      totalOwedToMe,
      totalIOwe,
      personBalance,
      personTransactions,
      categorySpentThisMonth,
      recentActivity,
      accountActivity,
      monthTotals,
      monthLedgerNow,
      monthlyTrend,
      financialHealthScore,
      addPerson(input: AddPersonInput) {
        const person: Person = {
          id: makeId(),
          name: input.name.trim(),
          phone: input.phone?.trim() || undefined,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
          isContributor: input.isContributor || undefined,
        }
        persistPeople([person, ...people])
        return person
      },
      updatePerson(id: string, input: AddPersonInput) {
        persistPeople(
          people.map((p) =>
            p.id === id
              ? {
                  ...p,
                  name: input.name.trim(),
                  phone: input.phone?.trim() || undefined,
                  note: input.note?.trim() || undefined,
                  isContributor: input.isContributor === undefined ? p.isContributor : input.isContributor || undefined,
                }
              : p,
          ),
        )
      },
      deletePerson(id: string) {
        // حذف الشخص يحذف سجل سلفه معه بالكامل — ويرجّع أثر كل حركة سلفة على رصيد حسابها المرتبط قبل الحذف.
        const theirLoans = loanTransactions.filter((t) => t.personId === id)
        let nextAccounts = accounts
        for (const t of theirLoans) nextAccounts = withLoanEffect(nextAccounts, t, -1)
        persistAccounts(nextAccounts)
        persistLoans(loanTransactions.filter((t) => t.personId !== id))
        // مصاريفهم بسلفة تبقى (صرف حقيقي) لكن بدون ربط بسلفة محذوفة.
        const theirLoanIds = new Set(theirLoans.map((t) => t.id))
        if (transactions.some((t) => t.loanId && theirLoanIds.has(t.loanId))) {
          persistTransactions(transactions.map((t) => (t.loanId && theirLoanIds.has(t.loanId) ? { ...t, loanId: undefined } : t)))
        }
        persistContributions(contributions.filter((c) => c.personId !== id))
        persistPeople(people.filter((p) => p.id !== id))
      },
      setPersonContributor(id: string, isContributor: boolean) {
        persistPeople(people.map((p) => (p.id === id ? { ...p, isContributor: isContributor || undefined } : p)))
      },
      contributions,
      addContribution(input: ContributionInput) {
        const c: Contribution = {
          id: makeId(),
          personId: input.personId,
          amount: input.amount,
          date: input.date,
          categoryId: input.categoryId,
          note: input.note?.trim() || undefined,
          createdAt: new Date().toISOString(),
        }
        persistContributions([c, ...contributions])
        return c
      },
      updateContribution(id: string, input: ContributionInput) {
        persistContributions(
          contributions.map((c) =>
            c.id === id ? { ...c, personId: input.personId, amount: input.amount, date: input.date, categoryId: input.categoryId, note: input.note?.trim() || undefined } : c,
          ),
        )
      },
      deleteContribution(id: string) {
        persistContributions(contributions.filter((c) => c.id !== id))
      },
      tripPlaces,
      addTripPlace(input) {
        const place: TripPlace = { id: makeId(), name: input.name.trim() || 'مكان جديد', icon: input.icon, x: Math.round(input.x * 10) / 10, y: Math.round(input.y * 10) / 10 }
        if (input.isWork) Object.assign(place, { isWork: true, workDays: input.workDays ?? DEFAULT_WORK_DAYS })
        persistTripPlaces([...tripPlaces, place])
        return place.id
      },
      updateTripPlace(id, patch) {
        const clean = { ...patch }
        if (clean.name !== undefined) clean.name = clean.name.trim() || undefined
        if (clean.x !== undefined) clean.x = Math.round(clean.x * 10) / 10
        if (clean.y !== undefined) clean.y = Math.round(clean.y * 10) / 10
        // المنزل ما يكون مكان عمل.
        if (id === HOME_PLACE_ID) delete clean.isWork
        persistTripPlaces(tripPlaces.map((p) => (p.id === id ? { ...p, ...Object.fromEntries(Object.entries(clean).filter(([, v]) => v !== undefined)) } : p)))
      },
      deleteTripPlace(id) {
        if (id === HOME_PLACE_ID || id === WORK_PLACE_ID) return null
        if (activeJourney && (activeJourney.viaPlaceId === id || activeJourney.stops.some((st) => st.placeId === id))) return null
        const index = tripPlaces.findIndex((p) => p.id === id)
        if (index < 0) return null
        const place = tripPlaces[index]
        const used = tripJourneys.some((j) => j.viaPlaceId === id || j.stops.some((st) => st.placeId === id))
        persistTripPlaces(used ? tripPlaces.map((p) => (p.id === id ? { ...p, archived: true } : p)) : tripPlaces.filter((p) => p.id !== id))
        return { place, index, archived: used }
      },
      restoreTripPlace(removal) {
        const { place, index, archived } = removal
        if (archived) persistTripPlaces(tripPlaces.map((p) => (p.id === place.id ? { ...p, archived: undefined } : p)))
        else if (!tripPlaces.some((p) => p.id === place.id)) persistTripPlaces([...tripPlaces.slice(0, index), place, ...tripPlaces.slice(index)])
      },
      tripJourneys,
      tripSettings,
      updateTripSettings(patch) {
        persistTripSettings({ ...tripSettings, ...patch })
      },
      activeJourney,
      startJourney(input) {
        persistActiveJourney({
          mode: input.mode,
          viaPlaceId: input.mode === 'quick' ? input.viaPlaceId : undefined,
          startedAt: new Date().toISOString(),
          stops: [{ placeId: input.placeId, km: input.odometerKm }],
        })
        if (input.mode !== tripSettings.defaultMode) persistTripSettings({ ...tripSettings, defaultMode: input.mode })
        persistVehicleOdometerKm(Math.max(vehicleOdometerKm ?? 0, input.odometerKm))
      },
      arriveAt(placeId, odometerKm) {
        if (!activeJourney) return null
        persistVehicleOdometerKm(Math.max(vehicleOdometerKm ?? 0, odometerKm))
        const next: ActiveJourney = { ...activeJourney, stops: [...activeJourney.stops, { placeId, km: odometerKm }] }
        if (next.mode === 'stops') {
          persistActiveJourney(next)
          return null
        }
        const journey = finishJourney(next, makeId(), localIso(new Date()))
        persistTripJourneys([journey, ...tripJourneys])
        persistActiveJourney(null)
        return journey
      },
      finishActiveJourney() {
        if (!activeJourney || activeJourney.mode !== 'stops' || activeJourney.stops.length < 2) return null
        const journey = finishJourney(activeJourney, makeId(), localIso(new Date()))
        persistTripJourneys([journey, ...tripJourneys])
        persistActiveJourney(null)
        return journey
      },
      cancelJourney() {
        persistActiveJourney(null)
      },
      updateJourney(id, patch) {
        persistTripJourneys(
          tripJourneys.map((j) => {
            if (j.id !== id) return j
            const next = { ...j, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) }
            // عدد الأجزاء تغيّر؟ الاستبعاد القديم ما عاد يطابق.
            if (patch.stops && patch.stops.length !== j.stops.length) next.excludedLegs = undefined
            return next
          }),
        )
        const last = patch.stops?.[patch.stops.length - 1]
        if (last) persistVehicleOdometerKm(Math.max(vehicleOdometerKm ?? 0, last.km))
      },
      setLegExcluded(journeyId, legIndex, excluded) {
        persistTripJourneys(
          tripJourneys.map((j) => {
            if (j.id !== journeyId) return j
            const set = new Set(j.excludedLegs ?? [])
            if (excluded) set.add(legIndex)
            else set.delete(legIndex)
            return { ...j, excludedLegs: set.size ? [...set].sort((a, b) => a - b) : undefined }
          }),
        )
      },
      deleteJourney(id) {
        const journey = tripJourneys.find((j) => j.id === id)
        if (!journey) return null
        persistTripJourneys(tripJourneys.filter((j) => j.id !== id))
        return journey
      },
      restoreJourney(journey) {
        if (tripJourneys.some((j) => j.id === journey.id)) return
        persistTripJourneys([journey, ...tripJourneys].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')))
      },
      reconciliations,
      reconcileAccount(input: ReconcileInput) {
        const account = accounts.find((a) => a.id === input.accountId)
        if (!account) return null
        const difference = reconcileDiff(account.balance, input.actualBalance)
        const date = localIso(new Date())
        const now = new Date().toISOString()
        const note = input.note?.trim() || undefined
        const base = { id: makeId(), accountId: account.id, date, appBalance: account.balance, actualBalance: input.actualBalance, difference, note, createdAt: now }
        let rec: Reconciliation
        if (difference === 0) {
          rec = { ...base, resolution: 'matched' }
        } else if (input.resolution === 'adjust') {
          rec = { ...base, resolution: 'adjust' }
          persistAccounts(accounts.map((a) => (a.id === account.id ? { ...a, balance: input.actualBalance } : a)))
        } else {
          // الحركة المنسية بنوع الفرق نفسه: النقص مصروف، والزيادة دخل.
          const type: TransactionType = difference < 0 ? 'expense' : 'income'
          const txn: Transaction = {
            id: makeId(),
            type,
            amount: Math.abs(difference),
            date,
            accountId: account.id,
            categoryId: type === 'expense' ? input.categoryId : undefined,
            incomeSourceId: type === 'income' ? input.incomeSourceId : undefined,
            note: note ?? 'من المطابقة',
            createdAt: now,
          }
          rec = { ...base, resolution: 'transaction', transactionId: txn.id }
          persistTransactions([txn, ...transactions])
          persistAccounts(withTransactionEffect(accounts, txn, 1))
        }
        persistReconciliations([rec, ...reconciliations])
        return rec
      },
      deleteReconciliation(id: string) {
        const rec = reconciliations.find((r) => r.id === id)
        if (!rec) return
        if (rec.resolution === 'adjust') {
          persistAccounts(accounts.map((a) => (a.id === rec.accountId ? { ...a, balance: a.balance - rec.difference } : a)))
        }
        persistReconciliations(reconciliations.filter((r) => r.id !== id))
      },
      restoreReconciliation(rec: Reconciliation) {
        if (reconciliations.some((r) => r.id === rec.id)) return
        if (rec.resolution === 'adjust') {
          persistAccounts(accounts.map((a) => (a.id === rec.accountId ? { ...a, balance: a.balance + rec.difference } : a)))
        }
        persistReconciliations([rec, ...reconciliations])
      },
      addLoanTransaction(input: AddLoanInput) {
        const txn: LoanTransaction = {
          id: makeId(),
          personId: input.personId,
          direction: input.direction,
          amount: input.amount,
          accountId: input.accountId,
          date: input.date,
          dueDate: input.direction === 'given' ? input.dueDate : undefined,
          note: input.note?.trim() || undefined,
        }
        persistLoans([txn, ...loanTransactions])
        persistAccounts(withLoanEffect(accounts, txn, 1))
      },
      updateLoanTransaction(id: string, input: AddLoanInput) {
        const old = loanTransactions.find((t) => t.id === id)
        if (!old) return
        const updated: LoanTransaction = {
          ...old,
          direction: input.direction,
          amount: input.amount,
          accountId: input.accountId,
          date: input.date,
          dueDate: input.direction === 'given' ? input.dueDate : undefined,
          note: input.note?.trim() || undefined,
        }
        const reverted = withLoanEffect(accounts, old, -1)
        persistAccounts(withLoanEffect(reverted, updated, 1))
        persistLoans(loanTransactions.map((t) => (t.id === id ? updated : t)))
      },
      deleteLoanTransaction(id: string) {
        const txn = loanTransactions.find((t) => t.id === id)
        if (!txn) return
        persistAccounts(withLoanEffect(accounts, txn, -1))
        persistLoans(loanTransactions.filter((t) => t.id !== id))
      },
      addCategory(input: AddCategoryInput) {
        const category: Category = {
          id: makeId(),
          name: input.name.trim(),
          kind: input.kind,
          budgetLimit: input.budgetLimit,
          icon: input.icon,
        }
        persistCategories([...categories, category])
        return category
      },
      updateCategory(id: string, input: AddCategoryInput) {
        persistCategories(
          categories.map((c) => (c.id === id ? { ...c, name: input.name.trim(), kind: input.kind, budgetLimit: input.budgetLimit, icon: input.icon } : c)),
        )
      },
      deleteCategory(id: string) {
        persistCategories(categories.filter((c) => c.id !== id))
      },
      moveCategoryUp(id: string) {
        persistCategories(moveCategory(categories, id, 'up'))
      },
      moveCategoryDown(id: string) {
        persistCategories(moveCategory(categories, id, 'down'))
      },
      addIncomeSource(input: AddIncomeSourceInput) {
        const source: IncomeSource = { id: makeId(), name: input.name.trim() }
        persistIncomeSources([...incomeSources, source])
        return source
      },
      updateIncomeSource(id: string, input: AddIncomeSourceInput) {
        persistIncomeSources(incomeSources.map((s) => (s.id === id ? { ...s, name: input.name.trim() } : s)))
      },
      deleteIncomeSource(id: string) {
        persistIncomeSources(incomeSources.filter((s) => s.id !== id))
      },
      addTransaction(input: AddTransactionInput) {
        const txnId = makeId()
        let amount = input.amount
        let note = input.note?.trim() || undefined
        let newViolation: SalaryViolationDeduction | null = null
        if (input.type === 'income' && input.incomeSourceId === SALARY_INCOME_SOURCE_ID) {
          const settled = settleSalaryAdvances(input.amount, salaryAdvances, txnId, input.date)
          amount = settled.netAmount
          if (settled.deductionNote) {
            note = note ? `${note} — ${settled.deductionNote}` : settled.deductionNote
            persistSalaryAdvances(settled.updatedAdvances)
          }
          if (input.violationDeductionAmount && input.violationDeductionAmount > 0) {
            const violationAmount = Math.min(input.violationDeductionAmount, amount)
            amount -= violationAmount
            const violationNote = `خصم مخالفة عمل ${formatMoney(violationAmount)}`
            note = note ? `${note} — ${violationNote}` : violationNote
            newViolation = { id: makeId(), date: input.date, amount: violationAmount, accountId: input.accountId, transactionId: txnId }
          }
        }
        const txn: Transaction = {
          id: txnId,
          type: input.type,
          amount,
          date: input.date,
          accountId: input.accountId,
          categoryId: input.type === 'expense' ? input.categoryId : undefined,
          incomeSourceId: input.type === 'income' ? input.incomeSourceId : undefined,
          transferToAccountId: input.type === 'transfer' ? input.transferToAccountId : undefined,
          note,
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(withTransactionEffect(accounts, txn, 1))
        if (newViolation) persistSalaryViolations([newViolation, ...salaryViolations])
      },
      updateTransaction(id: string, input: AddTransactionInput) {
        const old = transactions.find((t) => t.id === id)
        if (!old) return
        const updated: Transaction = {
          ...old,
          type: input.type,
          amount: input.amount,
          date: input.date,
          accountId: input.accountId,
          categoryId: input.type === 'expense' ? input.categoryId : undefined,
          incomeSourceId: input.type === 'income' ? input.incomeSourceId : undefined,
          transferToAccountId: input.type === 'transfer' ? input.transferToAccountId : undefined,
          note: input.note?.trim() || undefined,
        }
        const reverted = withTransactionEffect(accounts, old, -1)
        persistAccounts(withTransactionEffect(reverted, updated, 1))
        persistTransactions(transactions.map((t) => (t.id === id ? updated : t)))
      },
      deleteTransaction(id: string) {
        const txn = transactions.find((t) => t.id === id)
        if (!txn) return
        persistAccounts(withTransactionEffect(accounts, txn, -1))
        persistTransactions(transactions.filter((t) => t.id !== id))
        // مصروف بسلفة: تُحذف السلفة المربوطة معه (بلا حساب — لا أثر على الأرصدة).
        if (txn.loanId) persistLoans(loanTransactions.filter((l) => l.id !== txn.loanId))
      },
      addLoanFundedExpense(input: LoanExpenseInput) {
        const expenseId = makeId()
        const loanId = makeId()
        const createdAt = new Date().toISOString()
        const loan: LoanTransaction = {
          id: loanId,
          personId: input.personId,
          direction: 'received',
          amount: input.amount,
          accountId: '',
          date: input.date,
          dueDate: input.dueDate || undefined,
          note: input.note?.trim() || undefined,
          createdAt,
          expenseId,
        }
        const txn: Transaction = {
          id: expenseId,
          type: 'expense',
          amount: input.amount,
          date: input.date,
          accountId: '',
          categoryId: input.categoryId,
          note: input.note?.trim() || undefined,
          createdAt,
          loanId,
        }
        persistLoans([loan, ...loanTransactions])
        persistTransactions([txn, ...transactions])
      },
      updateLoanFundedExpense(expenseId: string, input: LoanExpenseInput) {
        const txn = transactions.find((t) => t.id === expenseId)
        if (!txn?.loanId) return
        const note = input.note?.trim() || undefined
        persistTransactions(transactions.map((t) => (t.id === expenseId ? { ...t, amount: input.amount, date: input.date, categoryId: input.categoryId, note } : t)))
        persistLoans(
          loanTransactions.map((l) =>
            l.id === txn.loanId ? { ...l, personId: input.personId, amount: input.amount, date: input.date, dueDate: input.dueDate || undefined, note } : l,
          ),
        )
      },
      deleteTransactions(ids: string[]) {
        const idSet = new Set(ids)
        const removed = transactions.filter((t) => idSet.has(t.id))
        if (removed.length === 0) return []
        persistAccounts(removed.reduce((accs, txn) => withTransactionEffect(accs, txn, -1), accounts))
        persistTransactions(transactions.filter((t) => !idSet.has(t.id)))
        return removed
      },
      restoreTransactions(txns: Transaction[]) {
        const existing = new Set(transactions.map((t) => t.id))
        const back = txns.filter((t) => !existing.has(t.id))
        if (back.length === 0) return
        persistAccounts(back.reduce((accs, txn) => withTransactionEffect(accs, txn, 1), accounts))
        persistTransactions([...back, ...transactions])
      },
      setTransactionsCategory(ids: string[], categoryId: string) {
        const idSet = new Set(ids)
        persistTransactions(transactions.map((t) => (idSet.has(t.id) && t.type === 'expense' ? { ...t, categoryId } : t)))
      },
      addSubscription(input: AddSubscriptionInput) {
        const sub: Subscription = {
          id: makeId(),
          name: input.name.trim(),
          provider: input.provider?.trim() || undefined,
          cost: input.cost,
          billingCycle: input.billingCycle,
          nextRenewalDate: input.nextRenewalDate,
          accountId: input.accountId,
          status: 'active',
        }
        persistSubscriptions([sub, ...subscriptions])
        return sub
      },
      updateSubscription(id: string, input: AddSubscriptionInput) {
        persistSubscriptions(
          subscriptions.map((s) =>
            s.id === id
              ? {
                  ...s,
                  name: input.name.trim(),
                  provider: input.provider?.trim() || undefined,
                  cost: input.cost,
                  billingCycle: input.billingCycle,
                  nextRenewalDate: input.nextRenewalDate,
                  accountId: input.accountId,
                }
              : s,
          ),
        )
      },
      deleteSubscription(id: string) {
        persistSubscriptions(subscriptions.filter((s) => s.id !== id))
      },
      setSubscriptionStatus(id: string, status: SubscriptionStatus) {
        persistSubscriptions(subscriptions.map((s) => (s.id === id ? { ...s, status } : s)))
      },
      logSubscriptionPayment(id: string) {
        const sub = subscriptions.find((s) => s.id === id)
        if (!sub) return

        const txn: Transaction = {
          id: makeId(),
          type: 'expense',
          amount: sub.cost,
          date: localIso(new Date()),
          accountId: sub.accountId,
          categoryId: 'cat-subscriptions',
          note: sub.name,
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(
          accounts.map((a) => (a.id === sub.accountId ? { ...a, balance: a.balance - sub.cost } : a)),
        )

        const next = new Date(sub.nextRenewalDate)
        if (sub.billingCycle === 'monthly') next.setMonth(next.getMonth() + 1)
        else next.setFullYear(next.getFullYear() + 1)
        persistSubscriptions(
          subscriptions.map((s) =>
            s.id === id ? { ...s, nextRenewalDate: next.toISOString().slice(0, 10) } : s,
          ),
        )
      },
      addCommitment(input: AddCommitmentInput) {
        const commitment: Commitment = {
          id: makeId(),
          name: input.name.trim(),
          note: input.note?.trim() || undefined,
          cost: input.cost && input.cost > 0 ? input.cost : undefined,
          accountId: input.cost && input.cost > 0 ? input.accountId : undefined,
          intervalUnit: input.intervalUnit,
          intervalCount: input.intervalCount,
          nextDueDate: input.nextDueDate,
          status: 'active',
        }
        persistCommitments([commitment, ...commitments])
        return commitment
      },
      updateCommitment(id: string, input: AddCommitmentInput) {
        persistCommitments(
          commitments.map((c) =>
            c.id === id
              ? {
                  ...c,
                  name: input.name.trim(),
                  note: input.note?.trim() || undefined,
                  cost: input.cost && input.cost > 0 ? input.cost : undefined,
                  accountId: input.cost && input.cost > 0 ? input.accountId : undefined,
                  intervalUnit: input.intervalUnit,
                  intervalCount: input.intervalCount,
                  nextDueDate: input.nextDueDate,
                }
              : c,
          ),
        )
      },
      deleteCommitment(id: string) {
        persistCommitments(commitments.filter((c) => c.id !== id))
      },
      setCommitmentStatus(id: string, status: CommitmentStatus) {
        persistCommitments(commitments.map((c) => (c.id === id ? { ...c, status } : c)))
      },
      logCommitmentRenewal(id: string) {
        const commitment = commitments.find((c) => c.id === id)
        if (!commitment) return

        if (commitment.cost && commitment.accountId) {
          const txn: Transaction = {
            id: makeId(),
            type: 'expense',
            amount: commitment.cost,
            date: localIso(new Date()),
            accountId: commitment.accountId,
            categoryId: 'cat-commitments',
            note: commitment.name,
          }
          persistTransactions([txn, ...transactions])
          persistAccounts(
            accounts.map((a) => (a.id === commitment.accountId ? { ...a, balance: a.balance - commitment.cost! } : a)),
          )
        }

        persistCommitments(
          commitments.map((c) =>
            c.id === id ? { ...c, nextDueDate: advanceByInterval(c.nextDueDate, c.intervalUnit, c.intervalCount) } : c,
          ),
        )
      },
      addRecurringTransaction(input: AddRecurringInput) {
        const recurring: RecurringTransaction = {
          id: makeId(),
          name: input.name.trim(),
          type: input.type,
          amount: input.amount,
          accountId: input.accountId,
          categoryId: input.type === 'expense' ? input.categoryId : undefined,
          incomeSourceId: input.type === 'income' ? input.incomeSourceId : undefined,
          transferToAccountId: input.type === 'transfer' ? input.transferToAccountId : undefined,
          intervalUnit: input.intervalUnit,
          intervalCount: input.intervalCount,
          nextDueDate: input.nextDueDate,
          status: 'active',
          note: input.note?.trim() || undefined,
        }
        persistRecurringTransactions([recurring, ...recurringTransactions])
        return recurring
      },
      updateRecurringTransaction(id: string, input: AddRecurringInput) {
        persistRecurringTransactions(
          recurringTransactions.map((r) =>
            r.id === id
              ? {
                  ...r,
                  name: input.name.trim(),
                  type: input.type,
                  amount: input.amount,
                  accountId: input.accountId,
                  categoryId: input.type === 'expense' ? input.categoryId : undefined,
                  incomeSourceId: input.type === 'income' ? input.incomeSourceId : undefined,
                  transferToAccountId: input.type === 'transfer' ? input.transferToAccountId : undefined,
                  intervalUnit: input.intervalUnit,
                  intervalCount: input.intervalCount,
                  nextDueDate: input.nextDueDate,
                  note: input.note?.trim() || undefined,
                }
              : r,
          ),
        )
      },
      deleteRecurringTransaction(id: string) {
        persistRecurringTransactions(recurringTransactions.filter((r) => r.id !== id))
      },
      setRecurringStatus(id: string, status: RecurringStatus) {
        persistRecurringTransactions(recurringTransactions.map((r) => (r.id === id ? { ...r, status } : r)))
      },
      confirmRecurringTransaction(id: string, input: ConfirmRecurringInput) {
        const recurring = recurringTransactions.find((r) => r.id === id)
        if (!recurring) return

        const txnId = makeId()
        let amount = input.amount
        let note = input.note?.trim() || recurring.name
        if (recurring.type === 'income' && recurring.incomeSourceId === SALARY_INCOME_SOURCE_ID) {
          const settled = settleSalaryAdvances(input.amount, salaryAdvances, txnId, input.date)
          amount = settled.netAmount
          if (settled.deductionNote) {
            note = `${note} — ${settled.deductionNote}`
            persistSalaryAdvances(settled.updatedAdvances)
          }
        }
        const txn: Transaction = {
          id: txnId,
          type: recurring.type,
          amount,
          date: input.date,
          accountId: recurring.accountId,
          categoryId: recurring.type === 'expense' ? recurring.categoryId : undefined,
          incomeSourceId: recurring.type === 'income' ? recurring.incomeSourceId : undefined,
          transferToAccountId: recurring.type === 'transfer' ? recurring.transferToAccountId : undefined,
          note,
        }
        persistTransactions([txn, ...transactions])
        persistAccounts(withTransactionEffect(accounts, txn, 1))

        persistRecurringTransactions(
          recurringTransactions.map((r) =>
            r.id === id ? { ...r, nextDueDate: advanceByInterval(r.nextDueDate, r.intervalUnit, r.intervalCount) } : r,
          ),
        )
      },
      addAccount(input: AddAccountInput) {
        const account: Account = {
          id: makeId(),
          name: input.name.trim(),
          type: input.type,
          balance: input.balance,
          goalAmount: input.goalAmount,
          goalLabel: input.goalLabel,
          goalTargetDate: input.goalTargetDate,
          zakatHawlStartDate: input.zakatHawlStartDate,
          showOnHome: true,
        }
        persistAccounts([...accounts, account])
        return account
      },
      updateAccount(id: string, input: AddAccountInput) {
        persistAccounts(
          accounts.map((a) =>
            a.id === id
              ? {
                  ...a,
                  name: input.name.trim(),
                  type: input.type,
                  balance: input.balance,
                  goalAmount: input.goalAmount,
                  goalLabel: input.goalLabel,
                  goalTargetDate: input.goalTargetDate,
                  zakatHawlStartDate: input.zakatHawlStartDate,
                }
              : a,
          ),
        )
      },
      deleteAccount(id: string) {
        persistAccounts(accounts.filter((a) => a.id !== id))
        if (reconciliations.some((r) => r.accountId === id)) persistReconciliations(reconciliations.filter((r) => r.accountId !== id))
      },
      setAccountShowOnHome(id: string, showOnHome: boolean) {
        persistAccounts(accounts.map((a) => (a.id === id ? { ...a, showOnHome } : a)))
      },
      setAccountsIncludedInTotal(ids: string[]) {
        const included = new Set(ids)
        persistAccounts(accounts.map((a) => ({ ...a, includeInTotal: included.has(a.id) })))
      },
      exportSnapshot(): DataSnapshot {
        return {
          accounts,
          people,
          loanTransactions,
          categories,
          incomeSources,
          transactions,
          subscriptions,
          commitments,
          recurringTransactions,
          monthlyBudgetLimit,
          zakatPayments,
          vehicleOdometerKm,
          vehicleOilIntervalKm,
          vehicleOilBaselineKm,
          oilChanges,
          fuelTankCapacityL,
          fuelLogs,
          salaryAdvances,
          salaryViolations,
          storeDebts,
          storeDebtPayments,
          businessClients,
          contributions,
          reconciliations,
          tripPlaces,
          tripJourneys,
          tripSettings,
          profile: getProfile(),
        }
      },
      importSnapshot(snapshot: DataSnapshot) {
        skipNextAutoSync.current = true
        persistAccounts(snapshot.accounts ?? [])
        persistPeople(snapshot.people ?? [])
        persistLoans(snapshot.loanTransactions ?? [], false)
        persistCategories(ensureDefaultCategories(snapshot.categories ?? []))
        persistIncomeSources(ensureDefaultIncomeSources(snapshot.incomeSources ?? []))
        persistTransactions(snapshot.transactions ?? [], false)
        persistSubscriptions(snapshot.subscriptions ?? [])
        persistCommitments(snapshot.commitments ?? [])
        persistRecurringTransactions(snapshot.recurringTransactions ?? [])
        persistMonthlyBudgetLimit(snapshot.monthlyBudgetLimit ?? null)
        persistZakatPayments(snapshot.zakatPayments ?? [])
        persistVehicleOdometerKm(snapshot.vehicleOdometerKm ?? null)
        persistVehicleOilIntervalKm(snapshot.vehicleOilIntervalKm ?? DEFAULT_OIL_INTERVAL_KM)
        persistVehicleOilBaselineKm(snapshot.vehicleOilBaselineKm ?? null)
        persistOilChanges(snapshot.oilChanges ?? [])
        persistFuelTankCapacityL(snapshot.fuelTankCapacityL ?? null)
        persistFuelLogs(snapshot.fuelLogs ?? [])
        persistSalaryAdvances(snapshot.salaryAdvances ?? [])
        persistSalaryViolations(snapshot.salaryViolations ?? [])
        persistStoreDebts(snapshot.storeDebts ?? [])
        persistStoreDebtPayments(snapshot.storeDebtPayments ?? [])
        persistBusinessClients(snapshot.businessClients ?? [])
        persistContributions(snapshot.contributions ?? [])
        persistReconciliations(snapshot.reconciliations ?? [])
        persistTripPlaces(ensureDefaultPlaces(snapshot.tripPlaces ?? [], snapshot.tripSettings?.workDaysPerWeek))
        persistTripJourneys(snapshot.tripJourneys ?? migrateLegacyLogs(snapshot.tripLogs ?? []))
        persistTripSettings({
          ...DEFAULT_TRIP_SETTINGS,
          calibrationAfterKm: snapshot.tripSettings?.calibrationAfterKm ?? null,
          defaultMode: (snapshot.tripSettings?.defaultMode as string) === 'quick' ? 'quick' : 'stops',
        })
        // نسخة قديمة بدون ملف شخصي ما تمسح الملف الحالي.
        if (snapshot.profile) saveProfile(snapshot.profile)
      },
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, people, loanTransactions, categories, incomeSources, transactions, subscriptions, commitments, recurringTransactions, monthlyBudgetLimit, zakatPayments, vehicleOdometerKm, vehicleOilIntervalKm, vehicleOilBaselineKm, oilChanges, fuelTankCapacityL, fuelLogs, salaryAdvances, salaryViolations, storeDebts, storeDebtPayments, businessClients, contributions, reconciliations, tripPlaces, tripJourneys, tripSettings, activeJourney])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used within DataProvider')
  return ctx
}
