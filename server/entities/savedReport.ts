import { Types } from "mongoose";

export type SavedReportType = "expenseReport" | "clientReport";

export interface SavedReportRow {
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

export interface SavedReport {
  _id: Types.ObjectId;
  title: string;
  notes?: string;
  reportType: SavedReportType;
  site: Types.ObjectId;
  siteSnapshot: SavedReportSiteSnapshot;
  filters: {
    supervisionPercentage: number;
    startDate?: string;
    endDate?: string;
  };
  rows: SavedReportRow[];
  roundAmounts: boolean;
  supervisionOverride: number | null;
  varav: number;
  varavOverride: number | null;
  includePreviousBalance: boolean;
  previousBalance: number;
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
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}
