// src/types/index.ts

export type DatabaseAttachment = {
  name: string; // 檔案名稱 (e.g. 身份證正面.jpg)
  data: string; // Base64 string (注意：Firestore 單一文件上限 1MB)
};

export type DatabaseEntry = {
  id: string;
  managedBy?: string;
  // ★ 對齊 page.tsx 的 dbCategories 設定，支援 'Other'
  category: 'Person' | 'Company' | 'Vehicle' | 'CrossBorder' | 'Other';
  relatedPlateNo?: string;
  make?: string;
  model?: string;
  manufactureYear?: string;
  vehicleColor?: string;
  chassisNo?: string;
  engineNo?: string;
  engineSize?: number;
  firstRegCondition?: string;
  priceA1?: number;
  priceTax?: number;
  prevOwners?: number;
  seating?: number;
  registeredOwnerName?: string;
  registeredOwnerId?: string;
  registeredOwnerDate?: string;
  roles?: string[];
  name: string;
  phone?: string;
  address?: string;
  idNumber?: string;
  plateNoHK?: string;
  plateNoCN?: string;
  quotaNo?: string;
  receiptNo?: string;
  docType?: string;
  description: string;
  attachments: DatabaseAttachment[];
  tags: string[];
  // 證件 OCR 欄位
  hkid_name?: string;
  hkid_code?: string;
  hkid_dob?: string;
  hkid_issueDate?: string;
  hrp_nameCN?: string;
  hrp_expiry?: string;
  hrp_num?: string;
  hkdl_num?: string;
  hkdl_validTo?: string;
  hkdl_ref?: string;
  cndl_num?: string;
  cndl_address?: string;
  cndl_firstIssue?: string;
  cndl_validPeriod?: string;
  cndl_issueLoc?: string;
  cndl_fileNum?: string;
  createdAt: any;
  updatedAt?: any;
  reminderEnabled?: boolean;
  expiryDate?: string;
  renewalCount?: number;
  renewalDuration?: number;
  renewalUnit?: 'year' | 'month';
  customReminders?: any[];
  extractedData?: any;
  isPublic?: boolean;
  // 中港批文卡與行駛證專屬欄位
  approvalCardNo?: string;
  hkCompany?: string;
  mainlandCompany?: string;
  drivers?: string[];
  handleStatus?: string;
  currentApprovalNo?: string;
  ports?: string[];
  brandModel?: string;
  vin?: string;
  regDate?: string;
  issueDate?: string;
  licenseBarcodeNo?: string;
};

export type MediaLibraryItem = {
  id: string;
  url: string;
  path: string;
  fileName: string;
  tags: string[];
  status: 'unassigned' | 'linked';
  relatedVehicleId?: string;
  createdAt: any;
  isPrimary?: boolean;
  uploadedBy?: string;
  aiData?: {
    make?: string;
    model?: string;
    year?: string;
    color?: string;
    type?: string;
  };
  mediaType?: 'vehicle' | 'document';
};

export type ExpensePaymentMethod =
  | 'Cash'
  | 'Cheque'
  | 'Offset'
  | 'Transfer'
  | 'Card'
  | 'FPS'
  | 'USDT'
  | 'Partner'
  | 'Staff_Advance'
  | 'Included';

export type Expense = {
  id: string;
  type: string;
  company: string;
  amount: number; // 財務運算請統一搭配 roundMoney() 處理浮點數精度
  description: string;
  // ★ 支援 'Transferred'（已轉行家總帳對數）狀態
  status: 'Paid' | 'Unpaid' | 'Transferred';
  paymentMethod: ExpensePaymentMethod;
  isIncludedInPrice?: boolean; // ★ 標記是否包入車價（不重複計入未付欠款）
  date: string;
  invoiceNo?: string;
};

export type PaymentMethodType =
  | 'Cash'
  | 'Cheque'
  | 'Transfer'
  | 'FPS'
  | 'Card'
  | 'USDT'
  | 'Trade-in'
  | 'Third-Party';

export type Payment = {
  id: string;
  date: string;
  type: 'Deposit' | 'Part Payment' | 'Balance' | 'Full Payment' | 'Installment' | 'Service Fee' | 'Commission' | string;
  amount: number;
  method: PaymentMethodType | string;
  note?: string;
  remark?: string;
  relatedTaskId?: string;
  tradeInVehicleId?: string;
  isCbFee?: boolean;
};

export type SalesAddon = {
  id: string;
  name: string;
  amount: number;
  isFree?: boolean;
};

export type CrossBorderTask = {
  id: string;
  date: string;
  item: string;
  institution: string;
  handler: string;
  days: string;
  fee: number;
  currency: 'HKD' | 'RMB';
  note: string;
  remark?: string;
  isPaid: boolean;
};

export type DocCustodyLog = {
  id: string;
  docName: string;
  action: 'CheckIn' | 'CheckOut';
  direction: string;
  handler: string;
  timestamp: string;
  photoUrl?: string;
  note?: string;
};

export type CrossBorderData = {
  isEnabled: boolean;
  mainlandPlate?: string;
  driver1?: string;
  driver2?: string;
  driver3?: string;
  insuranceAgent?: string;
  quotaNumber?: string;
  ports?: string[];
  hkCompany?: string;
  mainlandCompany?: string;
  lastOutboundDate?: string; // ★ 支援強制 3 個月兜圈出境日期追蹤
  dateHkInsurance?: string;
  dateReservedPlate?: string;
  dateBr?: string;
  dateLicenseFee?: string;
  dateMainlandJqx?: string;
  dateMainlandSyx?: string;
  dateClosedRoad?: string;
  dateApproval?: string;
  dateMainlandLicense?: string;
  dateHkInspection?: string;
  cb_remind_HkInsurance?: boolean;
  cb_remind_ReservedPlate?: boolean;
  cb_remind_Br?: boolean;
  cb_remind_LicenseFee?: boolean;
  cb_remind_MainlandJqx?: boolean;
  cb_remind_MainlandSyx?: boolean;
  cb_remind_ClosedRoad?: boolean;
  cb_remind_Approval?: boolean;
  cb_remind_MainlandLicense?: boolean;
  cb_remind_HkInspection?: boolean;
  documentLogs?: DocCustodyLog[];
  tasks?: CrossBorderTask[];
  crossings?: any[]; // ★ 對齊 syncVehicleFinanceToLedger 中港收支流水
  expenses?: any[];
  hiddenDocs?: string[]; // 記錄使用者手動隱藏的關聯文件 ID
};

export type VehicleLogistics = {
  arrivalDate?: string;
  emissionsClearDate?: string;
  inspectionPassedDate?: string;
  registeredDate?: string;
  [key: string]: any;
};

export type Vehicle = {
  id: string;
  managedBy?: string;
  isPublic?: boolean;
  sourceType?: 'own' | 'consignment' | 'partner';
  partnerName?: string;
  regMark: string;
  make: string;
  model: string;
  year: string;
  chassisNo: string;
  engineNo: string;
  purchaseType: 'Used' | 'New' | 'Consignment' | string;
  colorExt: string;
  colorInt: string;
  colorInterior?: string;
  licenseExpiry: string;
  licenseReminderEnabled?: boolean;
  registeredOwnerDate?: string;
  transmission?: 'Automatic' | 'Manual';
  photos?: string[];
  previousOwners?: string | number;
  mileage?: number;
  remarks?: string;
  salesRemarks?: string;
  seating?: number;
  seat?: number | string;
  priceA1?: number;
  priceTax?: number;
  priceRegistered?: number;
  fuelType?: 'Petrol' | 'Diesel' | 'Electric';
  engineSize?: number;
  licenseFee?: number;
  price: number;
  vipDiscount?: number; // ★ VIP 專屬折扣（連動儀表板、財務報表與合約）
  costPrice?: number;
  status: 'Pending' | 'In Stock' | 'Sold' | 'Reserved' | 'Withdrawn';
  stockInDate?: string;
  reservedDate?: string | null;
  stockOutDate?: string | null;
  withdrawnDate?: string | null;
  lastOutboundDate?: string;
  eta?: string;
  logistics?: VehicleLogistics | null;
  expenses: Expense[];
  customerName?: string;
  customerPhone?: string;
  customerID?: string;
  customerAddress?: string;
  payments?: Payment[];
  salesAddons?: SalesAddon[];
  soldDate?: any;
  soldPrice?: number;
  deposit?: number;
  warrantyType?: string;
  insuranceExpiry?: string;
  insuranceReminderEnabled?: boolean;
  maintenanceRecords?: any[];
  financingRecords?: any[]; // ★ 車輛墊資 (Floor Plan) 紀錄
  // ★ 上會 / 分期試算欄位
  financePrice?: number;
  financeDeposit?: number;
  financeMonths?: number;
  financeRate?: number;
  financeType?: 'HP' | 'Lease' | string;
  financeAdvanceMonths?: number;
  financeCommOverride?: string;
  financeStatus?: string;
  financeStartDate?: string;
  crossBorder?: CrossBorderData;
  acquisition?: any;
  acqPayments?: Payment[];
  createdAt?: any;
  updatedAt?: any;
  activeWorkflow?: {
    type: string;
    currentStep: number;
    startDate: string;
    logs: {
      id: string;
      action: string;
      stage: string;
      details: string;
      timestamp: string;
      attachments: string[];
      user: string;
    }[];
  };
};

export type SystemSettings = {
  makes: string[];
  models: Record<string, string[]>;
  codes?: Record<string, string[]>;
  colors: string[];
  interiorColors?: string[];
  warrantyTypes?: string[];
  // ★ 新增：解決 Vercel TypeScript Build Error 並支援觸控選單字典
  lenders?: string[];
  partners?: string[];
  salesAddonItems?: string[];
  expenseTypes: (string | { name: string; defaultCompany: string; defaultAmount: number; defaultDays: string })[];
  expenseCompanies: string[];
  paymentTypes: string[];
  serviceItems?: string[];
  cbItems: (string | { name: string; defaultInst: string; defaultFee: number; defaultDays: string })[];
  cbInstitutions: string[];
  dbCategories: string[];
  dbRoles: string[];
  dbDocTypes: Record<string, string[]>;
  reminders?: {
    isEnabled: boolean;
    daysBefore: number;
    time: string;
    categories: {
      license: boolean;
      insurance: boolean;
      crossBorder: boolean;
      installments: boolean;
    };
  };
  backup?: {
    frequency: 'manual' | 'daily' | 'weekly' | 'monthly';
    lastBackupDate: string;
    autoCloud: boolean;
  };
  pushConfig?: {
    isEnabled: boolean;
    vapidKey: string;
    events: {
      newCar: boolean;
      sold: boolean;
      expiry: boolean;
      workflow: boolean;
    };
  };
  enable28carSync?: boolean; // 28car 大數據比對開關
};

export type Customer = {
  name: string;
  phone: string;
  hkid: string;
  address: string;
};

// ★ 補齊 'service_invoice'，對齊開單與列印模組
export type DocType =
  | 'sales_contract'
  | 'purchase_contract'
  | 'consignment_contract'
  | 'quotation'
  | 'invoice'
  | 'service_invoice'
  | 'receipt';
