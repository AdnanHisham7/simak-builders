import { Schema, model } from "mongoose";
import { SavedReport } from "@entities/savedReport";

const SavedReportRowSchema = new Schema(
  {
    id: { type: String, required: true },
    itemOfWork: { type: String, required: true, trim: true },
    quantity: { type: Number, default: null },
    amount: { type: Number, required: true },
    isCustom: { type: Boolean, default: false },
  },
  { _id: false }
);

const SavedReportSiteSnapshotSchema = new Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    address: { type: String, default: "" },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    zip: { type: String, default: "" },
    status: { type: String, default: "" },
    client: {
      type: new Schema(
        {
          id: { type: String },
          name: { type: String, required: true },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { _id: false }
);

const SavedReportSchema = new Schema<SavedReport>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    notes: { type: String, trim: true, default: "", maxlength: 1000 },
    reportType: {
      type: String,
      enum: ["expenseReport", "clientReport"],
      required: true,
    },
    site: { type: Schema.Types.ObjectId, ref: "Site", required: true },
    siteSnapshot: { type: SavedReportSiteSnapshotSchema, required: true },
    filters: {
      supervisionPercentage: { type: Number, default: 0, min: 0, max: 100 },
      startDate: { type: String, default: "" },
      endDate: { type: String, default: "" },
    },
    rows: { type: [SavedReportRowSchema], default: [] },
    roundAmounts: { type: Boolean, default: false },
    supervisionOverride: { type: Number, default: null },
    varav: { type: Number, default: 0 },
    varavOverride: { type: Number, default: null },
    includePreviousBalance: { type: Boolean, default: false },
    previousBalance: { type: Number, default: 0 },
    roundBalance: { type: Boolean, default: false },
    balanceOverride: { type: Number, default: null },
    summary: {
      totalAmount: { type: Number, required: true, default: 0 },
      supervisionAmount: { type: Number, required: true, default: 0 },
      netTotal: { type: Number, required: true, default: 0 },
      effectiveVarav: { type: Number },
      previousBalance: { type: Number },
      balance: { type: Number },
      rowCount: { type: Number, required: true, default: 0 },
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SavedReportSchema.index({ reportType: 1, updatedAt: -1 });
SavedReportSchema.index({ site: 1, reportType: 1, updatedAt: -1 });
SavedReportSchema.index({ createdBy: 1, updatedAt: -1 });

export const SavedReportModel = model<SavedReport>(
  "SavedReport",
  SavedReportSchema
);
