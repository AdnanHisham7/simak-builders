import { privateClient } from "@/api";

export interface ReportFilterParams {
  siteId?: string;
  year?: string | number;
  month?: string | number;
  startDate?: string;
  endDate?: string;
  date?: string;
  employeeId?: string;
  vendorId?: string;
  contractorId?: string;
  paymentStatus?: string;
  lenderId?: string;
  capitalType?: string;
  type?: string;
  clientId?: string;
  status?: string;
  siteStatus?: string;
  balanceStatus?: string;
}

// 1. Annual / Financial Overview
export interface AnnualFinancialReportData {
  kpis: {
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    margin: number;
    materialSpend: number;
    contractorSpend: number;
    laborSpend: number;
    miscSpend: number;
  };
  monthlyTrends: Array<{
    month: string;
    revenue: number;
    expense: number;
    profit: number;
    margin: number;
    materials: number;
    contractors: number;
    labor: number;
    misc: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  siteComparison: Array<{
    siteId: string;
    siteName: string;
    revenue: number;
    expense: number;
    profit: number;
    margin: number;
  }>;
}

export const getAnnualFinancialReport = async (
  params: ReportFilterParams
): Promise<AnnualFinancialReportData> => {
  const res = await privateClient.get("/reports/annual-financial", { params });
  return res.data;
};

// 2. Salary & Payroll Report
export interface SalaryPayrollReportData {
  kpis: {
    totalGrossEarned: number;
    totalDisbursed: number;
    totalPending: number;
    totalManDays: number;
    activeEmployees: number;
  };
  roleDistribution: Array<{
    name: string;
    value: number;
  }>;
  monthlyTrend: Array<{
    month: string;
    totalWage: number;
    paidAmount: number;
    pendingAmount: number;
  }>;
  employeeRegister: Array<{
    employeeId: string;
    name: string;
    phone: string;
    position: string;
    dailyWage: number;
    totalDays: number;
    totalEarned: number;
    totalPaid: number;
    pendingAmount: number;
  }>;
}

export const getSalaryPayrollReport = async (
  params: ReportFilterParams
): Promise<SalaryPayrollReportData> => {
  const res = await privateClient.get("/reports/salary", { params });
  return res.data;
};

// 3. Comprehensive Vendor Procurement Report
export interface VendorProcurementReportData {
  kpis: {
    totalPurchasesAmount: number;
    totalPaid: number;
    totalCredit: number;
    totalInvoices: number;
  };
  categoryBreakdown: Array<{
    name: string;
    value: number;
  }>;
  monthlySpendTrend: Array<{
    month: string;
    totalAmount: number;
    paidAmount: number;
    creditAmount: number;
  }>;
  topVendors: Array<{
    vendorId: string;
    name: string;
    phone: string;
    invoiceCount: number;
    totalAmount: number;
    paidAmount: number;
    balance: number;
  }>;
  purchases: Array<{
    id: string;
    date: string;
    vendorName: string;
    siteName: string;
    itemsCount: number;
    totalAmount: number;
    paymentMethod: string;
    isPaid: boolean;
    billUrl?: string;
    notes?: string;
  }>;
}

export const getComprehensiveVendorsReport = async (
  params: ReportFilterParams
): Promise<VendorProcurementReportData> => {
  const res = await privateClient.get("/reports/vendors-comprehensive", { params });
  return res.data;
};

// 4. Contractor Work & Payout Report
export interface ContractorReportData {
  kpis: {
    totalContractValue: number;
    totalAdvances: number;
    totalExpenses: number;
    totalAdditional: number;
    totalPaid: number;
    pendingBalance: number;
    totalContractors: number;
  };
  monthlyTrend: Array<{
    month: string;
    advance: number;
    expense: number;
    additional: number;
    total: number;
  }>;
  typeDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  contractorSummaries: Array<{
    contractorId: string;
    name: string;
    phone: string;
    category: string;
    siteName: string;
    contractAmount: number;
    advances: number;
    expenses: number;
    additional: number;
    netPaid: number;
    balance: number;
  }>;
  transactions: Array<{
    id: string;
    date: string;
    contractorName: string;
    siteName: string;
    type: string;
    amount: number;
    description: string;
    category: string;
  }>;
}

export const getComprehensiveContractorsReport = async (
  params: ReportFilterParams
): Promise<ContractorReportData> => {
  const res = await privateClient.get("/reports/contractors-comprehensive", { params });
  return res.data;
};

// 5. Capital Infusion & Debt / Lender Report
export interface CapitalLendersReportData {
  kpis: {
    totalInfused: number;
    totalOwnCapital: number;
    totalLendedCapital: number;
    totalSettled: number;
    totalOutstandingDebt: number;
    activeLenders: number;
  };
  monthlyTrend: Array<{
    month: string;
    ownInfusion: number;
    lendedInfusion: number;
    settlement: number;
  }>;
  capitalDistribution: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  lenderSummaries: Array<{
    id: string;
    name: string;
    phone: string;
    notes: string;
    totalLended: number;
    totalSettled: number;
    outstandingBalance: number;
  }>;
  transactions: Array<{
    id: string;
    date: string;
    type: string;
    category: string;
    amount: number;
    lenderName: string;
    description: string;
  }>;
}

export const getCapitalLendersReport = async (
  params: ReportFilterParams
): Promise<CapitalLendersReportData> => {
  const res = await privateClient.get("/reports/capital-lenders", { params });
  return res.data;
};

// 5b. Client Receipts & Collections Report
export interface ClientReceiptsReportData {
  kpis: {
    totalAmount: number;
    totalVerified: number;
    totalPending: number;
    totalReceipts: number;
    verifiedCount: number;
    pendingCount: number;
    uniqueClients: number;
  };
  monthlyTrend: Array<{
    month: string;
    verified: number;
    pending: number;
    total: number;
  }>;
  siteBreakdown: Array<{
    siteId: string;
    siteName: string;
    clientName: string;
    verifiedAmount: number;
    pendingAmount: number;
    totalAmount: number;
    receiptCount: number;
  }>;
  clientSummaries: Array<{
    clientId: string;
    name: string;
    email: string;
    phone: string;
    siteNames: string;
    receiptCount: number;
    verifiedAmount: number;
    pendingAmount: number;
    totalAmount: number;
    lastReceiptDate: string | null;
  }>;
  receipts: Array<{
    id: string;
    date: string;
    clientName: string;
    clientEmail: string;
    clientPhone: string;
    siteId: string;
    siteName: string;
    amount: number;
    status: "verified" | "pending";
    notes: string;
    verifiedByName: string;
    verifiedAt: string | null;
  }>;
}

export const getClientReceiptsReport = async (
  params: ReportFilterParams
): Promise<ClientReceiptsReportData> => {
  const res = await privateClient.get("/reports/client-receipts", { params });
  return res.data;
};

// 5c. Client Receivables (Amount To Be Received) Report
export interface ClientReceivablesReportData {
  kpis: {
    netAmountToBeReceived: number;
    grossReceivableDue: number;
    advanceCredit: number;
    totalExpenses: number;
    totalVerifiedReceived: number;
    totalPendingVerification: number;
    clientsWithDue: number;
    totalClients: number;
    totalSites: number;
  };
  clientComparisonChart: Array<{
    name: string;
    expenses: number;
    received: number;
    receivable: number;
  }>;
  receivablesDistribution: Array<{
    name: string;
    value: number;
  }>;
  clientSummaries: Array<{
    clientId: string;
    name: string;
    email: string;
    phone: string;
    siteCount: number;
    siteNames: string[];
    siteNamesText: string;
    totalExpenses: number;
    verifiedReceived: number;
    pendingVerification: number;
    amountToBeReceived: number;
    collectionRate: number;
  }>;
  siteReceivables: Array<{
    siteId: string;
    siteName: string;
    siteStatus: string;
    clientId: string;
    clientName: string;
    clientEmail: string;
    clientPhone: string;
    expenses: number;
    verifiedReceived: number;
    pendingVerification: number;
    amountToBeReceived: number;
    collectionRate: number;
  }>;
}

export const getClientReceivablesReport = async (
  params: ReportFilterParams
): Promise<ClientReceivablesReportData> => {
  const res = await privateClient.get("/reports/client-receivables", { params });
  return res.data;
};

// 6. Saved Statement Reports (Site Expense Statement & Client Statement)
export type SavedReportType = "expenseReport" | "clientReport";

export interface SavedReportRowDTO {
  id: string;
  itemOfWork: string;
  quantity: number | null;
  amount: number;
  isCustom: boolean;
}

export interface SavedReportSiteSnapshot {
  id: string;
  name: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  status?: string;
  client?: {
    id?: string;
    name: string;
  } | null;
}

export interface SavedReportRecord {
  _id: string;
  title: string;
  notes?: string;
  reportType: SavedReportType;
  site: string | { _id: string; name?: string };
  siteSnapshot: SavedReportSiteSnapshot;
  filters: {
    supervisionPercentage: number;
    startDate?: string;
    endDate?: string;
  };
  rows?: SavedReportRowDTO[];
  roundAmounts: boolean;
  supervisionOverride: number | null;
  varav: number;
  varavOverride: number | null;
  includePreviousBalance?: boolean;
  previousBalance?: number;
  roundBalance: boolean;
  balanceOverride: number | null;
  summary: {
    totalAmount: number;
    supervisionAmount: number;
    netTotal: number;
    effectiveVarav?: number;
    previousBalance?: number;
    balance?: number;
    rowCount: number;
  };
  createdBy?: { _id: string; name?: string; email?: string } | string;
  updatedBy?: { _id: string; name?: string; email?: string } | string;
  createdAt: string;
  updatedAt: string;
}

export interface SaveReportPayload {
  title: string;
  notes?: string;
  reportType: SavedReportType;
  siteId: string;
  filters: {
    supervisionPercentage: number;
    startDate?: string;
    endDate?: string;
  };
  rows: SavedReportRowDTO[];
  roundAmounts: boolean;
  supervisionOverride: number | null;
  varav?: number;
  varavOverride?: number | null;
  includePreviousBalance?: boolean;
  previousBalance?: number;
  roundBalance?: boolean;
  balanceOverride?: number | null;
}

export const listSavedReports = async (params?: {
  reportType?: SavedReportType;
  siteId?: string;
  search?: string;
}): Promise<SavedReportRecord[]> => {
  const res = await privateClient.get("/reports/saved", { params });
  return res.data;
};

export const getSavedReportById = async (
  savedReportId: string
): Promise<SavedReportRecord> => {
  const res = await privateClient.get(`/reports/saved/${savedReportId}`);
  return res.data;
};

export const createSavedReport = async (
  payload: SaveReportPayload
): Promise<SavedReportRecord> => {
  const res = await privateClient.post("/reports/saved", payload);
  return res.data;
};

export const updateSavedReport = async (
  savedReportId: string,
  payload: SaveReportPayload
): Promise<SavedReportRecord> => {
  const res = await privateClient.put(`/reports/saved/${savedReportId}`, payload);
  return res.data;
};

export const deleteSavedReport = async (
  savedReportId: string
): Promise<{ message: string }> => {
  const res = await privateClient.delete(`/reports/saved/${savedReportId}`);
  return res.data;
};
