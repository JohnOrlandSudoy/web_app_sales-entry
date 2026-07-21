export interface Employee {
  id: string;
  /** Per-promo staff number (ex: 18897). Store-wide code is AppSettings.storeCode. */
  promoCode: string;
  name: string;
}

export interface SalesItem {
  id: string;
  barcode: string;
  price: number;
  discount: number;
  quantity: number;
  lineTotal: number;
}

export interface SalesEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  items: SalesItem[];
  grandTotal: number;
  manualTotal?: number;
  status: 'OPEN' | 'CLOSED';
  date: string;
  weekKey: string;
  emailedAt?: string | null;
}

export interface CashReconciliation {
  employeeId: string;
  date: string;
  systemTotal: number;
  actualCash: number;
  status: 'MATCH' | 'NOT MATCH';
}

/** UI settings — PINs never stored plain after load; change via set_store_pins RPC */
export interface AppSettings {
  systemPin: string;
  masterPin: string;
  employees: Employee[];
  sentDates: string[];
  sentSalesKeys: string[];
  promoHeadName: string;
  /** General store identifier */
  storeCode: string;
  /** @deprecated store-level; use Employee.promoCode */
  promoCode: string;
  senderEmail: string;
  recipientEmail: string;
  smtpAppPassword: string;
}

export interface StoreInfo {
  id: string;
  name: string;
  storeCode: string;
  promoCode: string;
}

export interface WeekRecord {
  weekKey: string;
  weekLabel: string;
  entries: SalesEntry[];
}

export type Screen = 'sales' | 'dashboard' | 'history' | 'settings' | 'email';
