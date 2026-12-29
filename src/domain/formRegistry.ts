/**
 * Department forms registry — source of truth for the Arabic paper forms
 * transcribed from "الدورة المستندية لنظام المخازن" (Panorama Beverages Co. –
 * Water Factory): cover F-00, forms F-01..F-18, four document cycles and the
 * five fixed rules. Everything is plain data so it can be unit-tested and
 * rendered by FormSheet without a network or DOM.
 */
import type {
  ChoiceOption,
  ColumnDef,
  DepartmentDef,
  DeptId,
  FormDef,
  FormFieldDef,
  SignatureDef,
  Tone,
} from './forms.ts';

const f = (
  key: string,
  label: string,
  extra: Partial<FormFieldDef> = {}
): FormFieldDef => ({ key, label, ...extra });

const col = (
  key: string,
  label: string,
  width: string,
  extra: Partial<ColumnDef> = {}
): ColumnDef => ({ key, label, width, ...extra });

const s = (role: string, dept?: DeptId): SignatureDef =>
  ({ role, ...(dept ? { dept } : {}) });

const opt = (value: string, label: string, tone?: Tone): ChoiceOption =>
  ({ value, label, ...(tone ? { tone } : {}) });

/** The date field used on most vouchers: Cairo-local DD/MM/YYYY, prefilled for new documents. */
const dateField = (key = 'date', label = 'التاريخ'): FormFieldDef =>
  f(key, label, { type: 'date', prefillToday: true });

/* -------------------------------------------------------------------------- */
/*  Departments                                                               */
/* -------------------------------------------------------------------------- */

export const DEPARTMENTS: DepartmentDef[] = [
  {
    id: 'quality',
    ar: 'إدارة الجودة',
    en: 'Quality Assurance',
    tagline: 'الإفراج · الحجز · الرفض',
    description:
      'تقارير فحص الخامات، قرارات إفراج الإنتاج التام، وبطاقات حالة الجودة. قرار الإفراج أو الحجز أو الرفض من الجودة فقط.',
    icon: 'shield',
  },
  {
    id: 'warehouse',
    ar: 'إدارة المخازن',
    en: 'Warehouse',
    tagline: 'أذون الإضافة والصرف والتسليم',
    description:
      'أذون الإضافة والصرف والتسليم، مرتجعات الموردين، كروت الأصناف ومحاضر الجرد. المخزن هو قلب الدورة المستندية.',
    icon: 'warehouse',
  },
  {
    id: 'purchasing',
    ar: 'إدارة المشتريات',
    en: 'Purchasing',
    tagline: 'التوريد والموردون',
    description:
      'أوامر الشراء ومتابعة الطلبات والتوريدات مع المخزن والجودة والحسابات.',
    icon: 'cart',
  },
  {
    id: 'production',
    ar: 'إدارة الإنتاج',
    en: 'Production',
    tagline: 'المصنع وخطوط الإنتاج',
    description:
      'طلبات صرف الخامات، بطاقات الباليتات، أذون إضافة الإنتاج التام ومرتجعات المصنع.',
    icon: 'factory',
  },
  {
    id: 'sales',
    ar: 'إدارة المبيعات',
    en: 'Sales',
    tagline: 'الطلبات والتسليم والمرتجعات',
    description:
      'أوامر البيع وطلبات التحميل وإذون مرتجع المبيعات بالتنسيق مع المخزن والجودة.',
    icon: 'truck',
  },
  {
    id: 'finance',
    ar: 'الحسابات والاعتماد',
    en: 'Finance & Approval',
    tagline: 'الرقابة والاعتماد الإداري',
    description:
      'اعتماد أوامر الشراء ومتابعة الأذون المخزنية ومحاضر الجرد وتسوياتها.',
    icon: 'scale',
  },
];

const QUALITY_ROWS: ChoiceOption[] = [
  opt('under_inspection', 'تحت الفحص', 'info'),
  opt('released', 'مقبول', 'ok'),
  opt('hold', 'HOLD', 'warn'),
  opt('rejected', 'مرفوض', 'bad'),
];

/* -------------------------------------------------------------------------- */
/*  Forms F-01 .. F-18                                                        */
/* -------------------------------------------------------------------------- */

export const FORMS: FormDef[] = [
  {
    code: 'F-01',
    ar: 'طلب شراء',
    en: 'Purchase Requisition',
    owner: 'warehouse',
    icon: 'clipboard',
    summary:
      'طلب احتياج المخزن من الأصناف مع الرصيد الحالي وحد الطلب، واعتماده من المخازن والمشتريات.',
    fields: [
      f('reqNo', 'رقم الطلب'),
      dateField(),
      f('requestingDept', 'الجهة الطالبة'),
      f('neededBy', 'مطلوب قبل'),
      f('priority', 'الأولوية'),
      f('poRef', 'رقم أمر الشراء'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '27'),
      col('unit', 'الوحدة', '9'),
      col('balance', 'الرصيد الحالي', '15', { type: 'number' }),
      col('limit', 'حد الطلب', '14', { type: 'number' }),
      col('qty', 'الكمية المطلوبة', '17', { type: 'number' }),
    ],
    notes: true,
    signatures: [
      s('أمين المخزن', 'warehouse'),
      s('مدير المخازن', 'warehouse'),
      s('مدير المشتريات', 'purchasing'),
      s('الاعتماد', 'finance'),
    ],
    copies: 'أصل: المشتريات – صورة: المخزن',
    docNumberKey: 'reqNo',
    docDateKey: 'date',
  },
  {
    code: 'F-02',
    ar: 'أمر شراء',
    en: 'Purchase Order',
    owner: 'purchasing',
    icon: 'cart',
    summary:
      'أمر الشراء الرسمي للمورد: الأصناف والكميات والأسعار وشروط التوريد والدفع.',
    fields: [
      f('poNo', 'رقم أمر الشراء'),
      dateField(),
      f('supplier', 'المورد'),
      f('prRef', 'رقم طلب الشراء'),
      f('deliveryDate', 'تاريخ التوريد', { type: 'date' }),
      f('deliveryPlace', 'مكان التسليم'),
      f('paymentTerms', 'شروط الدفع'),
      f('currency', 'العملة'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '25'),
      col('unit', 'الوحدة', '9'),
      col('qty', 'الكمية', '13', { type: 'number' }),
      col('price', 'سعر الوحدة', '16', { type: 'number' }),
      col('total', 'الإجمالي', '19', { compute: 'lineTotal', from: ['qty', 'price'] }),
    ],
    choices: [
      {
        key: 'attachments',
        label: 'مطلوب مع التوريد',
        kind: 'multi',
        options: [
          opt('analysis', 'شهادة تحليل'),
          opt('deliveryPermit', 'إذن تسليم المورد'),
          opt('invoice', 'فاتورة'),
        ],
      },
    ],
    notes: true,
    signatures: [
      s('مسؤول المشتريات', 'purchasing'),
      s('مدير المشتريات', 'purchasing'),
      s('الإدارة المالية', 'finance'),
      s('اعتماد الإدارة', 'finance'),
    ],
    copies: 'المورد – المخزن – الحسابات – المشتريات',
    docNumberKey: 'poNo',
    docDateKey: 'date',
  },
  {
    code: 'F-03',
    ar: 'محضر استلام مؤقت وطلب فحص',
    en: 'Receiving Note & Inspection Request',
    owner: 'warehouse',
    icon: 'search',
    summary:
      'تسجيل استلام الشحنة من المورد بكمياتها وأرقام التشغيلات، وطلب فحص الجودة.',
    fields: [
      f('noteNo', 'رقم المحضر'),
      f('dateTime', 'التاريخ والوقت', { type: 'datetime', prefillToday: true }),
      f('supplier', 'المورد'),
      f('poRef', 'رقم أمر الشراء'),
      f('supplierNote', 'إذن تسليم المورد'),
      f('carNo', 'رقم السيارة'),
    ],
    rowCount: 9,
    columns: [
      col('code', 'كود الصنف', '14'),
      col('name', 'اسم الصنف', '25'),
      col('unit', 'الوحدة', '9'),
      col('docQty', 'الكمية بالمستند', '15', { type: 'number' }),
      col('actualQty', 'الكمية الفعلية', '15', { type: 'number' }),
      col('batch', 'رقم التشغيلة', '17'),
    ],
    choices: [
      {
        key: 'packaging',
        label: 'حالة العبوات',
        kind: 'single',
        options: [
          opt('sound', 'سليمة', 'ok'),
          opt('damaged', 'تالفة', 'bad'),
          opt('short', 'ناقصة', 'warn'),
        ],
      },
      {
        key: 'status',
        label: 'الحالة',
        kind: 'single',
        options: [opt('under_inspection', 'تحت الفحص', 'info')],
        defaults: ['under_inspection'],
      },
    ],
    notes: true,
    signatures: [s('مندوب المورد'), s('أمين المخزن', 'warehouse'), s('استلام الجودة', 'quality')],
    copies: 'الجودة – المخزن – المشتريات',
    docNumberKey: 'noteNo',
    docDateKey: 'dateTime',
  },
  {
    code: 'F-04',
    ar: 'تقرير فحص الخامات وقرار الجودة',
    en: 'Incoming Quality Inspection Report',
    owner: 'quality',
    icon: 'shield',
    summary:
      'تقرير فحص الخامات مع بنود الفحص والقرار النهائي: مقبول أو HOLD أو مرفوض أو قبول جزئي.',
    fields: [
      f('reportNo', 'رقم التقرير'),
      dateField(),
      f('item', 'الصنف / الكود'),
      f('supplier', 'المورد'),
      f('batch', 'رقم التشغيلة'),
      f('receiptRef', 'رقم محضر الاستلام / الإضافة'),
      f('receivedQty', 'الكمية المستلمة', { type: 'number' }),
      f('sampleSize', 'حجم العينة'),
    ],
    rowCount: 8,
    columns: [
      col('item', 'بند الفحص', '25', { type: 'textarea' }),
      col('spec', 'المواصفة', '25', { type: 'textarea' }),
      col('result', 'النتيجة', '20'),
      col('match', 'مطابق / غير مطابق', '24', { type: 'select', options: ['مطابق', 'غير مطابق'] }),
    ],
    choices: [
      {
        key: 'decision',
        label: 'القرار',
        kind: 'single',
        options: [
          opt('accepted', 'مقبول', 'ok'),
          opt('hold', 'محجوز HOLD', 'warn'),
          opt('rejected', 'مرفوض', 'bad'),
          opt('partial', 'قبول جزئي', 'info'),
        ],
      },
      {
        key: 'amounts',
        label: 'الكميات',
        kind: 'amounts',
        options: [
          opt('acceptedQty', 'مقبول', 'ok'),
          opt('holdQty', 'HOLD', 'warn'),
          opt('rejectedQty', 'مرفوض', 'bad'),
        ],
      },
    ],
    notes: true,
    signatures: [
      s('فاحص الجودة', 'quality'),
      s('مدير الجودة', 'quality'),
      s('علم أمين المخزن', 'warehouse'),
    ],
    copies: 'المخزن – المشتريات – الجودة',
    docNumberKey: 'reportNo',
    docDateKey: 'date',
  },
  {
    code: 'F-05',
    ar: 'إذن إضافة مخزني',
    en: 'Goods Receipt Voucher',
    owner: 'warehouse',
    icon: 'warehouse',
    summary: 'إثبات إضافة الكميات المستلمة إلى المخزن تحت الفحص لحين قرار الجودة.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('supplier', 'المورد'),
      f('poRef', 'رقم أمر الشراء'),
      f('receivingRef', 'رقم محضر الاستلام'),
      f('store', 'المخزن'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '25'),
      col('unit', 'الوحدة', '9'),
      col('qty', 'الكمية المضافة', '15', { type: 'number' }),
      col('batch', 'رقم التشغيلة', '15'),
      col('location', 'مكان التخزين', '18'),
    ],
    choices: [
      {
        key: 'receiptStatus',
        label: 'حالة الإضافة',
        kind: 'single',
        options: [opt('under_inspection', 'تحت الفحص (لحين قرار الجودة F-04)', 'info')],
        defaults: ['under_inspection'],
      },
    ],
    notes: true,
    signatures: [
      s('أمين المخزن', 'warehouse'),
      s('مدير المخازن', 'warehouse'),
      s('المشتريات', 'purchasing'),
      s('الحسابات', 'finance'),
    ],
    copies: 'الحسابات – المشتريات – المخزن',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-06',
    ar: 'إذن مرتجع للمورد',
    en: 'Return to Supplier',
    owner: 'warehouse',
    icon: 'return',
    summary:
      'إذن إرجاع الأصناف المرفوضة إلى المورد مع سبب الارتجاع واعتمادات المخزن والجودة والمشتريات.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('supplier', 'المورد'),
      f('poRef', 'رقم أمر الشراء'),
      f('inspectionRef', 'رقم تقرير الفحص'),
      f('carNo', 'رقم السيارة'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '24'),
      col('unit', 'الوحدة', '9'),
      col('qty', 'الكمية', '13', { type: 'number' }),
      col('batch', 'رقم التشغيلة', '15'),
      col('reason', 'سبب الارتجاع', '21', { type: 'textarea' }),
    ],
    notes: true,
    signatures: [
      s('أمين المخزن', 'warehouse'),
      s('الجودة', 'quality'),
      s('المشتريات', 'purchasing'),
      s('استلام المورد'),
    ],
    copies: 'المورد – المشتريات – الحسابات – المخزن – البوابة',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-07',
    ar: 'طلب صرف خامات من المصنع',
    en: 'Material Request',
    owner: 'production',
    icon: 'factory',
    summary: 'طلب المصنع احتياجاته من الخامات ومواد التعبئة لكل أمر إنتاج ووردية.',
    fields: [
      f('requestNo', 'رقم الطلب'),
      dateField(),
      f('sectionLine', 'القسم / الخط'),
      f('shift', 'الوردية'),
      f('productionOrder', 'أمر الإنتاج'),
      f('plannedQty', 'الكمية المخططة (كرتونة)', { type: 'number' }),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '24'),
      col('unit', 'الوحدة', '9'),
      col('qty', 'الكمية المطلوبة', '15', { type: 'number' }),
      col('lineBalance', 'رصيد بجوار الخط', '15', { type: 'number' }),
      col('notes', 'ملاحظات', '19', { type: 'textarea' }),
    ],
    notes: true,
    signatures: [
      s('مشرف الإنتاج', 'production'),
      s('مدير المصنع', 'production'),
      s('استلام المخزن', 'warehouse'),
    ],
    copies: 'المخزن – المصنع',
    docNumberKey: 'requestNo',
    docDateKey: 'date',
  },
  {
    code: 'F-08',
    ar: 'إذن صرف خامات ومواد تعبئة',
    en: 'Material Issue Voucher',
    owner: 'warehouse',
    icon: 'doc',
    summary: 'إذن صرف الخامات ومواد التعبئة من المخزن إلى المصنع بالكميات وأرقام التشغيلات.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('requestRef', 'رقم طلب الصرف'),
      f('receivingParty', 'الجهة المستلمة'),
      f('shift', 'الوردية'),
      f('productionOrder', 'أمر الإنتاج'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '24'),
      col('unit', 'الوحدة', '9'),
      col('reqQty', 'الكمية المطلوبة', '14', { type: 'number' }),
      col('issuedQty', 'الكمية المنصرفة', '16', { type: 'number' }),
      col('batch', 'رقم التشغيلة', '19'),
    ],
    notes: true,
    signatures: [
      s('أمين المخزن', 'warehouse'),
      s('المستلم من المصنع', 'production'),
      s('مدير المخازن', 'warehouse'),
    ],
    copies: 'الحسابات – المصنع – المخزن',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-09',
    ar: 'إذن ارتجاع من المصنع للمخزن',
    en: 'Return from Production',
    owner: 'production',
    icon: 'return',
    summary: 'إرجاع الفائض أو التالف من المصنع إلى المخزن مع تحديد حالة المرتجع.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('issueRef', 'رقم إذن الصرف'),
      f('section', 'القسم'),
      f('shift', 'الوردية'),
      f('productionOrder', 'أمر الإنتاج'),
    ],
    rowCount: 10,
    columns: [
      col('code', 'كود الصنف', '13'),
      col('name', 'اسم الصنف', '24'),
      col('unit', 'الوحدة', '9'),
      col('qty', 'الكمية المرتجعة', '14', { type: 'number' }),
      col('batch', 'رقم التشغيلة', '15'),
      col('reason', 'سبب الارتجاع', '20', { type: 'textarea' }),
    ],
    choices: [
      {
        key: 'returnStatus',
        label: 'حالة المرتجع',
        kind: 'single',
        options: [opt('under_inspection', 'تحت الفحص', 'info'), opt('damaged', 'تالف', 'bad')],
      },
    ],
    notes: true,
    signatures: [
      s('مشرف الإنتاج', 'production'),
      s('أمين المخزن', 'warehouse'),
      s('الجودة', 'quality'),
    ],
    copies: 'المخزن – المصنع – الحسابات',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-10',
    ar: 'بطاقة باليتة إنتاج تام',
    en: 'Finished Goods Pallet Card',
    owner: 'production',
    icon: 'tag',
    layout: 'pallet',
    summary:
      'بطاقة تعريف الباليتة: الصنف والتشغيلة وتواريخ الإنتاج والانتهاء وحالة الجودة — تُلصق على الباليتة.',
    fields: [
      f('palletNo', 'رقم الباليتة / Pallet No.'),
      f('cartons', 'عدد الكراتين / Cartons on pallet', { type: 'number' }),
      f('productionDate', 'تاريخ الإنتاج / Production date', { type: 'date', prefillToday: true }),
      f('expiryDate', 'تاريخ الانتهاء / Expiry date', { type: 'date' }),
      f('product', 'الصنف / الحجم / Product / size'),
      f('batch', 'رقم التشغيلة / Batch No.'),
      f('shiftLine', 'الوردية / الخط / Shift / Line'),
      f('palletTime', 'وقت الرص / Time', { type: 'time', prefillNow: true }),
    ],
    choices: [
      { key: 'qualityStatus', label: 'حالة الجودة', kind: 'single', options: QUALITY_ROWS },
    ],
    notes: false,
    signatures: [
      s('مشرف الإنتاج', 'production'),
      s('الجودة', 'quality'),
      s('أمين المخزن', 'warehouse'),
    ],
    copies: 'تلصق على جانبين من الباليتة، وصورة للمخزن',
    docNumberKey: 'palletNo',
    docDateKey: 'productionDate',
  },
  {
    code: 'F-11',
    ar: 'إذن إضافة إنتاج تام',
    en: 'Finished Goods Receipt',
    owner: 'production',
    icon: 'warehouse',
    summary: 'إثبات استلام الإنتاج التام من المصنع إلى المخزن بالباليتات والكراتين.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      f('productionDate', 'تاريخ الإنتاج', { type: 'date', prefillToday: true }),
      f('shift', 'الوردية'),
      f('line', 'خط الإنتاج'),
      f('product', 'الصنف / الحجم'),
      f('batch', 'رقم التشغيلة'),
      f('totalPallets', 'إجمالي الباليتات', { type: 'number' }),
      f('totalCartons', 'إجمالي الكراتين', { type: 'number' }),
    ],
    rowCount: 14,
    columns: [
      col('palletNo', 'رقم الباليتة', '20'),
      col('productionDate', 'تاريخ الإنتاج', '16', { type: 'date' }),
      col('cartons', 'عدد الكراتين', '14', { type: 'number' }),
      col('location', 'مكان التخزين', '22'),
      col('notes', 'ملاحظات', '22', { type: 'textarea' }),
    ],
    choices: [
      {
        key: 'receiptStatus',
        label: 'الحالة عند الإضافة',
        kind: 'single',
        options: [opt('under_inspection', 'تحت الفحص', 'info')],
        defaults: ['under_inspection'],
      },
    ],
    notes: true,
    signatures: [
      s('مشرف الإنتاج', 'production'),
      s('مدير المصنع', 'production'),
      s('أمين المخزن', 'warehouse'),
      s('الجودة', 'quality'),
    ],
    copies: 'المخزن – المصنع – الحسابات',
    docNumberKey: 'voucherNo',
    docDateKey: 'productionDate',
  },
  {
    code: 'F-12',
    ar: 'قرار فحص وإفراج الإنتاج التام',
    en: 'Finished Goods Release',
    owner: 'quality',
    icon: 'check',
    summary:
      'قرار الجودة على الإنتاج التام بالباليتة: مقبول أو HOLD أو مرفوض، مع الفحوصات المرفقة.',
    fields: [
      f('decisionNo', 'رقم القرار'),
      dateField(),
      f('batch', 'رقم التشغيلة'),
      f('productionDate', 'تاريخ الإنتاج', { type: 'date' }),
      f('receiptRef', 'رقم إذن الإضافة'),
      f('sampleSize', 'حجم العينة'),
    ],
    rowCount: 12,
    columns: [
      col('palletNo', 'رقم الباليتة', '19'),
      col('cartons', 'عدد الكراتين', '13', { type: 'number' }),
      col('result', 'نتيجة الفحص', '18', { type: 'textarea' }),
      col('decision', 'القرار: مقبول / HOLD / مرفوض', '18', {
        type: 'select',
        options: ['مقبول', 'HOLD', 'مرفوض'],
      }),
      col('reason', 'السبب', '27', { type: 'textarea' }),
    ],
    choices: [
      {
        key: 'tests',
        label: 'الفحوصات المرفقة',
        kind: 'multi',
        options: [
          opt('chemical', 'كيميائي'),
          opt('micro', 'ميكروبيولوجي'),
          opt('cap', 'الغطاء والإحكام'),
          opt('label', 'الليبل والتاريخ'),
        ],
      },
    ],
    notes: true,
    signatures: [
      s('فاحص الجودة', 'quality'),
      s('مدير الجودة', 'quality'),
      s('علم أمين المخزن', 'warehouse'),
    ],
    copies: 'المخزن – المصنع – المبيعات – الجودة',
    docNumberKey: 'decisionNo',
    docDateKey: 'date',
  },
  {
    code: 'F-13',
    ar: 'بطاقات حالة الجودة',
    en: 'Quality Status Tags (cut and attach)',
    owner: 'quality',
    icon: 'tag',
    layout: 'tags',
    summary: 'أربع بطاقات جاهزة للطباعة والقص: تحت الفحص، مقبول، محجوز، مرفوض.',
    fields: [
      f('item', 'الصنف'),
      f('palletBatch', 'رقم الباليتة / التشغيلة'),
      f('qty', 'الكمية'),
      f('reason', 'السبب'),
      f('date', 'التاريخ', { type: 'date', prefillToday: true }),
      f('qc', 'مسؤول الجودة'),
    ],
    tags: [
      { key: 'under_inspection', ar: 'تحت الفحص', en: 'UNDER INSPECTION', tone: 'info' },
      { key: 'released', ar: 'مقبول', en: 'RELEASED', tone: 'ok' },
      { key: 'hold', ar: 'محجوز', en: 'HOLD', tone: 'warn' },
      { key: 'rejected', ar: 'مرفوض', en: 'REJECTED', tone: 'bad' },
    ],
    notes: false,
    signatures: [],
  },
  {
    code: 'F-14',
    ar: 'أمر بيع وطلب تحميل',
    en: 'Sales Order & Loading Request',
    owner: 'sales',
    icon: 'truck',
    summary: 'طلب العميل وبيانات التحميل والتسليم والأسعار والإجماليات.',
    fields: [
      f('salesOrderNo', 'رقم أمر البيع'),
      dateField(),
      f('customer', 'العميل'),
      f('customerCode', 'كود العميل'),
      f('deliveryAddress', 'عنوان التسليم'),
      f('deliveryDate', 'تاريخ التسليم', { type: 'date' }),
      f('salesRep', 'مندوب المبيعات'),
      f('paymentTerms', 'شروط الدفع'),
    ],
    rowCount: 8,
    columns: [
      col('item', 'الصنف / الحجم', '28'),
      col('qty', 'الكمية (كرتونة)', '14', { type: 'number' }),
      col('price', 'السعر', '14', { type: 'number' }),
      col('total', 'الإجمالي', '18', { compute: 'lineTotal', from: ['qty', 'price'] }),
      col('notes', 'ملاحظات', '20', { type: 'textarea' }),
    ],
    notes: true,
    signatures: [
      s('مندوب المبيعات', 'sales'),
      s('مدير المبيعات', 'sales'),
      s('الحسابات', 'finance'),
      s('استلام المخزن', 'warehouse'),
    ],
    copies: 'المخزن – الحسابات – المبيعات',
    docNumberKey: 'salesOrderNo',
    docDateKey: 'date',
  },
  {
    code: 'F-15',
    ar: 'إذن صرف وتسليم مبيعات',
    en: 'Delivery Note',
    owner: 'warehouse',
    icon: 'truck',
    summary:
      'إذن خروج وتسليم الباليتات للعميل مع مراجعات ما قبل التحميل وتوقيعات البوابة والعميل.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('salesOrderRef', 'رقم أمر البيع'),
      f('customer', 'العميل'),
      f('deliveryAddress', 'عنوان التسليم'),
      f('exitTime', 'وقت الخروج', { type: 'time', prefillNow: true }),
      f('carNo', 'رقم السيارة'),
      f('driver', 'السائق'),
    ],
    rowCount: 11,
    columns: [
      col('palletNo', 'رقم الباليتة', '20'),
      col('item', 'الصنف', '26'),
      col('productionDate', 'تاريخ الإنتاج', '16', { type: 'date' }),
      col('cartons', 'عدد الكراتين', '14', { type: 'number' }),
      col('notes', 'ملاحظات', '18', { type: 'textarea' }),
    ],
    choices: [
      {
        key: 'preloadChecks',
        label: 'مراجعة قبل التحميل',
        kind: 'multi',
        options: [
          opt('pallets', 'كل الباليتات مقبولة'),
          opt('cleanTruck', 'السيارة نظيفة'),
          opt('qtyMatch', 'العدد مطابق'),
        ],
      },
    ],
    notes: true,
    signatures: [
      s('أمين المخزن', 'warehouse'),
      s('السائق'),
      s('أمن البوابة'),
      s('استلام العميل'),
    ],
    copies: 'العميل – الحسابات – المبيعات – المخزن – البوابة',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-16',
    ar: 'إذن مرتجع مبيعات',
    en: 'Sales Return',
    owner: 'sales',
    icon: 'return',
    summary:
      'تسجيل مرتجع العميل بالباليتات وسببه، وقرار الجودة: إعادة للمخزون أو فرز أو إعدام.',
    fields: [
      f('voucherNo', 'رقم الإذن'),
      dateField(),
      f('customer', 'العميل'),
      f('deliveryRef', 'رقم إذن التسليم'),
      f('carNo', 'رقم السيارة'),
      f('salesRep', 'مندوب المبيعات'),
    ],
    rowCount: 10,
    columns: [
      col('palletNo', 'رقم الباليتة', '22'),
      col('productionDate', 'تاريخ الإنتاج', '18', { type: 'date' }),
      col('cartons', 'عدد الكراتين', '18', { type: 'number' }),
      col('reason', 'سبب الارتجاع', '36', { type: 'textarea' }),
    ],
    choices: [
      {
        key: 'receiptStatus',
        label: 'الحالة عند الاستلام',
        kind: 'single',
        options: [opt('hold', 'محجوز HOLD', 'warn')],
      },
      {
        key: 'qualityDecision',
        label: 'قرار الجودة',
        kind: 'single',
        options: [
          opt('restock', 'إعادة للمخزون', 'ok'),
          opt('resort', 'إعادة فرز', 'info'),
          opt('destroy', 'إعدام', 'bad'),
        ],
      },
    ],
    notes: true,
    signatures: [
      s('المبيعات', 'sales'),
      s('أمين المخزن', 'warehouse'),
      s('الجودة', 'quality'),
      s('الحسابات', 'finance'),
    ],
    copies: 'الحسابات – المبيعات – المخزن',
    docNumberKey: 'voucherNo',
    docDateKey: 'date',
  },
  {
    code: 'F-17',
    ar: 'كارت صنف',
    en: 'Stock Card',
    owner: 'warehouse',
    icon: 'clipboard',
    summary: 'كارت متابعة الصنف: الوارد والمنصرف والرصيد وحالة الجودة لكل حركة.',
    fields: [
      f('itemCode', 'كود الصنف'),
      f('itemName', 'اسم الصنف'),
      f('unit', 'الوحدة'),
      f('location', 'مكان التخزين'),
      f('reorderPoint', 'حد إعادة الطلب', { type: 'number' }),
      f('safetyStock', 'مخزون الأمان', { type: 'number' }),
    ],
    rowCount: 18,
    columns: [
      col('date', 'التاريخ', '12', { type: 'date' }),
      col('permitNo', 'رقم الإذن', '12'),
      col('inQty', 'وارد', '11', { type: 'number' }),
      col('outQty', 'منصرف', '11', { type: 'number' }),
      col('balance', 'الرصيد', '12', { type: 'number' }),
      col('status', 'حالة الجودة', '17', { type: 'select', options: ['مقبول', 'تحت الفحص', 'HOLD', 'مرفوض'] }),
      col('signature', 'التوقيع', '20'),
    ],
    notes: true,
    signatures: [s('أمين المخزن', 'warehouse'), s('مدير المخازن', 'warehouse')],
    copies: 'يحفظ مع الصنف',
    docNumberKey: 'itemCode',
  },
  {
    code: 'F-18',
    ar: 'محضر جرد وتسوية',
    en: 'Stock Count & Adjustment',
    owner: 'warehouse',
    icon: 'clipboard',
    summary: 'جرد فعلي ومقارنته برصيد الدفتر مع حساب الفرق وسببه واعتمادات الجرد.',
    fields: [
      f('countNo', 'رقم المحضر'),
      dateField('countDate', 'تاريخ الجرد'),
      f('store', 'المخزن'),
      f('countType', 'نوع الجرد'),
    ],
    rowCount: 14,
    columns: [
      col('code', 'كود الصنف', '12'),
      col('name', 'اسم الصنف', '22'),
      col('unit', 'الوحدة', '8'),
      col('bookBalance', 'رصيد الدفتر', '11', { type: 'number' }),
      col('actualBalance', 'الرصيد الفعلي', '11', { type: 'number' }),
      col('difference', 'الفرق', '11', { compute: 'difference', from: ['actualBalance', 'bookBalance'] }),
      col('reason', 'السبب', '20', { type: 'textarea' }),
    ],
    notes: true,
    signatures: [
      s('لجنة الجرد'),
      s('أمين المخزن', 'warehouse'),
      s('الحسابات', 'finance'),
      s('اعتماد الإدارة', 'finance'),
    ],
    copies: 'الحسابات – المخازن – الإدارة',
    docNumberKey: 'countNo',
    docDateKey: 'countDate',
  },
];

/* -------------------------------------------------------------------------- */
/*  F-00 cover — document cycle and fixed rules                               */
/* -------------------------------------------------------------------------- */

export interface CycleStep {
  ar: string;
  dept: string;
  code?: string;
  /** Internal departments that take part in this step (drives guide placement). */
  depts?: DeptId[];
}

export interface CycleDef {
  id: string;
  title: string;
  steps: CycleStep[];
  note?: string;
}

export interface CycleGuide {
  code: 'F-00';
  ar: string;
  en: string;
  subtitle: string;
  cycles: CycleDef[];
  rules: string[];
}

export const CYCLE_GUIDE: CycleGuide = {
  code: 'F-00',
  ar: 'الدورة المستندية لنظام المخازن',
  en: 'Warehouse Document Cycle | F-00',
  subtitle: 'المشتريات ⇄ المخزن ⇄ المصنع · المخزن ⇄ المبيعات · والجودة تتحكم في الإفراج',
  cycles: [
    {
      id: 'purchase',
      title: 'دورة الشراء والإضافة',
      steps: [
        { ar: 'طلب شراء', dept: 'المخزن', code: 'F-01', depts: ['warehouse'] },
        { ar: 'أمر شراء', dept: 'المشتريات', code: 'F-02', depts: ['purchasing'] },
        { ar: 'استلام وطلب فحص', dept: 'المخزن', code: 'F-03', depts: ['warehouse'] },
        { ar: 'إذن إضافة', dept: 'المخزن', code: 'F-05', depts: ['warehouse'] },
        { ar: 'فحص وقرار', dept: 'الجودة', code: 'F-04', depts: ['quality'] },
      ],
      note: 'بعد القرار: مقبول = متاح للصرف · HOLD = يعزل لحين قرار · مرفوض = مرتجع للمورد F-06',
    },
    {
      id: 'issue',
      title: 'دورة الصرف للمصنع',
      steps: [
        { ar: 'طلب صرف', dept: 'المصنع', code: 'F-07', depts: ['production'] },
        { ar: 'إذن صرف (مقبول فقط)', dept: 'المخزن', code: 'F-08', depts: ['warehouse'] },
        { ar: 'استلام بالتوقيع', dept: 'المصنع', code: 'F-08', depts: ['production'] },
        { ar: 'ارتجاع الفائض', dept: 'المصنع', code: 'F-09', depts: ['production'] },
        { ar: 'إعادة فحص', dept: 'الجودة', code: 'F-04', depts: ['quality'] },
      ],
    },
    {
      id: 'production',
      title: 'دورة الإنتاج التام',
      steps: [
        { ar: 'بطاقة باليتة', dept: 'الإنتاج', code: 'F-10', depts: ['production'] },
        { ar: 'إذن إضافة إنتاج', dept: 'المصنع ← المخزن', code: 'F-11', depts: ['production', 'warehouse'] },
        { ar: 'تحت الفحص', dept: 'الجودة', code: 'F-13', depts: ['quality'] },
        { ar: 'قرار الإفراج', dept: 'الجودة', code: 'F-12', depts: ['quality'] },
        { ar: 'متاح للبيع', dept: 'المخزن', code: 'F-13', depts: ['warehouse'] },
      ],
    },
    {
      id: 'sales',
      title: 'دورة البيع والتسليم',
      steps: [
        { ar: 'أمر بيع', dept: 'المبيعات', code: 'F-14', depts: ['sales'] },
        { ar: 'تجهيز: الأقدم أولاً', dept: 'المخزن', code: 'FEFO', depts: ['warehouse'] },
        { ar: 'إذن صرف وتسليم', dept: 'المخزن', code: 'F-15', depts: ['warehouse'] },
        { ar: 'استلام العميل', dept: 'العميل', code: 'F-15', depts: [] },
        { ar: 'مرتجع إن وجد', dept: 'المبيعات', code: 'F-16', depts: ['sales'] },
      ],
    },
  ],
  rules: [
    'لا صرف ولا إضافة بدون إذن مسلسل وموقّع، ويسجّل في ملف الإكسل في نفس اليوم.',
    'لا يصرف للمصنع ولا للمبيعات أي صنف تحت الفحص أو HOLD أو مرفوض.',
    'قرار الإفراج والحجز والرفض من الجودة فقط.',
    'الأقدم صلاحية يصرف أولاً، والأذون الملغاة تحفظ ولا تمزّق.',
    'مكان معزول ومعلّم لكل حالة جودة داخل المخزن.',
  ],
};

/* -------------------------------------------------------------------------- */
/*  Lookup helpers                                                            */
/* -------------------------------------------------------------------------- */

const FORM_BY_CODE = new Map(FORMS.map((form) => [form.code, form]));
const DEPT_BY_ID = new Map(DEPARTMENTS.map((dept) => [dept.id, dept]));

export function getForm(code: string): FormDef | undefined {
  return FORM_BY_CODE.get(code);
}

export function getDepartment(id: DeptId): DepartmentDef | undefined {
  return DEPT_BY_ID.get(id);
}

/**
 * Forms owned by a department (the "core" papers shown first) and forms owned
 * by another department but signed/approved by this one ("shared").
 */
export function formsForDepartment(id: DeptId): { owned: FormDef[]; shared: FormDef[] } {
  return {
    owned: FORMS.filter((form) => form.owner === id),
    shared: FORMS.filter(
      (form) =>
        form.owner !== id &&
        (form.signatures ?? []).some((sig) => sig.dept === id)
    ),
  };
}

/** Number of forms a department owns or co-signs (used on the hub cards). */
export function departmentFormCount(id: DeptId): number {
  const { owned, shared } = formsForDepartment(id);
  return owned.length + shared.length;
}

/**
 * F-00 cycles that involve a department (any step whose `depts` includes it).
 * Guides are shown on each department page that actually takes part in them:
 * Warehouse 4, Quality 3, Production 2, Purchasing 1, Sales 1, Finance 0.
 */
export function cyclesForDepartment(id: DeptId): CycleDef[] {
  return CYCLE_GUIDE.cycles.filter((cycle) =>
    cycle.steps.some((step) => (step.depts ?? []).includes(id))
  );
}
