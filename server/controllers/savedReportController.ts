import { Request, Response, NextFunction } from "express";
import Joi from "joi";
import { Types } from "mongoose";
import { SavedReportModel } from "@models/SavedReport";
import { SiteModel } from "@models/Site";
import { ApiError } from "@utils/errors/ApiError";
import { HttpStatus } from "@utils/enums/httpStatus";
import { SavedReportRow, SavedReportType } from "@entities/savedReport";

const roundToCents = (value: number): number => Math.round(value * 100) / 100;

const displayAmount = (amount: number, roundAmounts: boolean): number =>
  roundAmounts ? Math.round(amount) : roundToCents(amount);

const computeSummary = (input: {
  reportType: SavedReportType;
  rows: SavedReportRow[];
  supervisionPercentage: number;
  roundAmounts: boolean;
  supervisionOverride: number | null;
  varav: number;
  varavOverride: number | null;
  includePreviousBalance: boolean;
  previousBalance: number;
  roundBalance: boolean;
  balanceOverride: number | null;
}) => {
  const totalAmount = roundToCents(
    input.rows.reduce(
      (sum, row) => sum + displayAmount(Number(row.amount) || 0, input.roundAmounts),
      0
    )
  );

  const supervisionAmount =
    input.supervisionOverride !== null && input.supervisionOverride !== undefined
      ? displayAmount(Number(input.supervisionOverride) || 0, input.roundAmounts)
      : displayAmount(
          (totalAmount * (Number(input.supervisionPercentage) || 0)) / 100,
          input.roundAmounts
        );

  const netTotal = displayAmount(totalAmount + supervisionAmount, input.roundAmounts);

  if (input.reportType === "clientReport") {
    const effectiveVarav =
      input.varavOverride !== null && input.varavOverride !== undefined
        ? Number(input.varavOverride) || 0
        : Number(input.varav) || 0;
    const effectivePreviousBalance = input.includePreviousBalance
      ? roundToCents(Number(input.previousBalance) || 0)
      : 0;
    const rawBalance =
      input.balanceOverride !== null && input.balanceOverride !== undefined
        ? Number(input.balanceOverride) || 0
        : netTotal - effectiveVarav + effectivePreviousBalance;
    const balance = input.roundBalance
      ? Math.round(rawBalance)
      : roundToCents(rawBalance);

    return {
      totalAmount,
      supervisionAmount,
      netTotal,
      effectiveVarav: roundToCents(effectiveVarav),
      ...(input.includePreviousBalance
        ? { previousBalance: effectivePreviousBalance }
        : {}),
      balance,
      rowCount: input.rows.length,
    };
  }

  return {
    totalAmount,
    supervisionAmount,
    netTotal,
    rowCount: input.rows.length,
  };
};

const savedReportRowSchema = Joi.object({
  id: Joi.string().trim().min(1).required(),
  itemOfWork: Joi.string().trim().min(1).required(),
  quantity: Joi.number().allow(null).optional(),
  amount: Joi.number().required(),
  isCustom: Joi.boolean().optional().default(false),
});

const savedReportPayloadSchema = Joi.object({
  title: Joi.string().trim().min(1).max(160).required(),
  notes: Joi.string().trim().allow("").max(1000).optional().default(""),
  reportType: Joi.string().valid("expenseReport", "clientReport").required(),
  siteId: Joi.string().required(),
  filters: Joi.object({
    supervisionPercentage: Joi.number().min(0).max(100).required(),
    startDate: Joi.string().allow("").optional().default(""),
    endDate: Joi.string().allow("").optional().default(""),
  }).required(),
  rows: Joi.array().items(savedReportRowSchema).required(),
  roundAmounts: Joi.boolean().optional().default(false),
  supervisionOverride: Joi.number().allow(null).optional().default(null),
  varav: Joi.number().optional().default(0),
  varavOverride: Joi.number().allow(null).optional().default(null),
  includePreviousBalance: Joi.boolean().optional().default(false),
  previousBalance: Joi.number().optional().default(0),
  roundBalance: Joi.boolean().optional().default(false),
  balanceOverride: Joi.number().allow(null).optional().default(null),
});

const getAssignedSiteIdStrings = (req: Request): string[] =>
  (req.authUser?.assignedSites || []).map((id: any) => id.toString());

const assertSiteAccess = (req: Request, siteId: string) => {
  if (req.user?.role !== "siteManager") return;
  const assigned = getAssignedSiteIdStrings(req);
  if (!assigned.includes(siteId)) {
    throw new ApiError(
      "Access forbidden: you do not have access to this site's reports",
      HttpStatus.FORBIDDEN
    );
  }
};

const listSavedReports = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { reportType, siteId, search } = req.query as {
      reportType?: string;
      siteId?: string;
      search?: string;
    };

    const filter: any = {};

    if (reportType) {
      if (reportType !== "expenseReport" && reportType !== "clientReport") {
        throw new ApiError("Invalid report type", HttpStatus.BAD_REQUEST);
      }
      filter.reportType = reportType;
    }

    if (siteId) {
      if (!Types.ObjectId.isValid(siteId)) {
        throw new ApiError("Invalid site ID", HttpStatus.BAD_REQUEST);
      }
      assertSiteAccess(req, siteId);
      filter.site = new Types.ObjectId(siteId);
    } else if (req.user?.role === "siteManager") {
      filter.site = { $in: req.authUser?.assignedSites || [] };
    }

    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      filter.$or = [
        { title: regex },
        { notes: regex },
        { "siteSnapshot.name": regex },
        { "siteSnapshot.client.name": regex },
      ];
    }

    const savedReports = await SavedReportModel.find(filter)
      .sort({ updatedAt: -1 })
      .select("-rows")
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email")
      .lean();

    res.status(HttpStatus.OK).json(savedReports);
  } catch (error) {
    next(error);
  }
};

const getSavedReportById = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { savedReportId } = req.params;
    if (!Types.ObjectId.isValid(savedReportId)) {
      throw new ApiError("Invalid saved report ID", HttpStatus.BAD_REQUEST);
    }

    const savedReport: any = await SavedReportModel.findById(savedReportId)
      .populate({
        path: "site",
        select: "name address city state zip status client",
        populate: { path: "client", select: "name email" },
      })
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email")
      .lean();

    if (!savedReport) {
      throw new ApiError("Saved report not found", HttpStatus.NOT_FOUND);
    }

    const siteIdStr =
      savedReport.site?._id?.toString() ||
      savedReport.site?.toString() ||
      savedReport.siteSnapshot?.id;

    if (siteIdStr) {
      assertSiteAccess(req, siteIdStr);
    }

    // Refresh site snapshot from live site document if available
    if (savedReport.site && typeof savedReport.site === "object" && savedReport.site._id) {
      savedReport.siteSnapshot = {
        id: savedReport.site._id.toString(),
        name: savedReport.site.name,
        address: savedReport.site.address || "",
        city: savedReport.site.city || "",
        state: savedReport.site.state || "",
        zip: savedReport.site.zip || "",
        status: savedReport.site.status || "",
        client: savedReport.site.client
          ? {
              id: savedReport.site.client._id?.toString(),
              name: savedReport.site.client.name,
            }
          : null,
      };
    }

    res.status(HttpStatus.OK).json(savedReport);
  } catch (error) {
    next(error);
  }
};

const buildSiteSnapshot = async (siteId: string) => {
  if (!Types.ObjectId.isValid(siteId)) {
    throw new ApiError("Valid site ID is required", HttpStatus.BAD_REQUEST);
  }
  const site: any = await SiteModel.findById(siteId)
    .populate("client", "name email")
    .lean();

  if (!site) {
    throw new ApiError("Site not found", HttpStatus.NOT_FOUND);
  }

  return {
    id: site._id.toString(),
    name: site.name,
    address: site.address || "",
    city: site.city || "",
    state: site.state || "",
    zip: site.zip || "",
    status: site.status || "",
    client: site.client
      ? {
          id: site.client._id?.toString(),
          name: site.client.name,
        }
      : null,
  };
};

const createSavedReport = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { error, value } = savedReportPayloadSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      throw new ApiError(
        error.details.map((d) => d.message).join(", "),
        HttpStatus.BAD_REQUEST
      );
    }

    assertSiteAccess(req, value.siteId);
    const siteSnapshot = await buildSiteSnapshot(value.siteId);

    const normalizedRows: SavedReportRow[] = value.rows.map((r: any) => ({
      id: String(r.id),
      itemOfWork: String(r.itemOfWork).trim(),
      quantity:
        r.quantity !== null && r.quantity !== undefined && !Number.isNaN(Number(r.quantity))
          ? Number(r.quantity)
          : null,
      amount: roundToCents(Number(r.amount) || 0),
      isCustom: Boolean(r.isCustom),
    }));

    const summary = computeSummary({
      reportType: value.reportType,
      rows: normalizedRows,
      supervisionPercentage: Number(value.filters.supervisionPercentage) || 0,
      roundAmounts: Boolean(value.roundAmounts),
      supervisionOverride:
        value.supervisionOverride !== null && value.supervisionOverride !== undefined
          ? Number(value.supervisionOverride)
          : null,
      varav: Number(value.varav) || 0,
      varavOverride:
        value.varavOverride !== null && value.varavOverride !== undefined
          ? Number(value.varavOverride)
          : null,
      includePreviousBalance: Boolean(value.includePreviousBalance),
      previousBalance: value.includePreviousBalance
        ? roundToCents(Number(value.previousBalance) || 0)
        : 0,
      roundBalance: Boolean(value.roundBalance),
      balanceOverride:
        value.balanceOverride !== null && value.balanceOverride !== undefined
          ? Number(value.balanceOverride)
          : null,
    });

    const created = await SavedReportModel.create({
      title: value.title,
      notes: value.notes || "",
      reportType: value.reportType,
      site: new Types.ObjectId(value.siteId),
      siteSnapshot,
      filters: {
        supervisionPercentage: Number(value.filters.supervisionPercentage) || 0,
        startDate: value.filters.startDate || "",
        endDate: value.filters.endDate || "",
      },
      rows: normalizedRows,
      roundAmounts: Boolean(value.roundAmounts),
      supervisionOverride:
        value.supervisionOverride !== null && value.supervisionOverride !== undefined
          ? Number(value.supervisionOverride)
          : null,
      varav: Number(value.varav) || 0,
      varavOverride:
        value.varavOverride !== null && value.varavOverride !== undefined
          ? Number(value.varavOverride)
          : null,
      includePreviousBalance: Boolean(value.includePreviousBalance),
      previousBalance: value.includePreviousBalance
        ? roundToCents(Number(value.previousBalance) || 0)
        : 0,
      roundBalance: Boolean(value.roundBalance),
      balanceOverride:
        value.balanceOverride !== null && value.balanceOverride !== undefined
          ? Number(value.balanceOverride)
          : null,
      summary,
      createdBy: new Types.ObjectId(req.user?.userId),
      updatedBy: new Types.ObjectId(req.user?.userId),
    });

    const populated = await SavedReportModel.findById(created._id)
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email")
      .lean();

    res.status(HttpStatus.CREATED).json(populated);
  } catch (error) {
    next(error);
  }
};

const updateSavedReport = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { savedReportId } = req.params;
    if (!Types.ObjectId.isValid(savedReportId)) {
      throw new ApiError("Invalid saved report ID", HttpStatus.BAD_REQUEST);
    }

    const existing = await SavedReportModel.findById(savedReportId);
    if (!existing) {
      throw new ApiError("Saved report not found", HttpStatus.NOT_FOUND);
    }

    assertSiteAccess(req, existing.site.toString());

    const { error, value } = savedReportPayloadSchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      throw new ApiError(
        error.details.map((d) => d.message).join(", "),
        HttpStatus.BAD_REQUEST
      );
    }

    if (value.reportType !== existing.reportType) {
      throw new ApiError(
        "Cannot change report type of an existing saved report",
        HttpStatus.BAD_REQUEST
      );
    }

    assertSiteAccess(req, value.siteId);
    const siteSnapshot = await buildSiteSnapshot(value.siteId);

    const normalizedRows: SavedReportRow[] = value.rows.map((r: any) => ({
      id: String(r.id),
      itemOfWork: String(r.itemOfWork).trim(),
      quantity:
        r.quantity !== null && r.quantity !== undefined && !Number.isNaN(Number(r.quantity))
          ? Number(r.quantity)
          : null,
      amount: roundToCents(Number(r.amount) || 0),
      isCustom: Boolean(r.isCustom),
    }));

    const summary = computeSummary({
      reportType: value.reportType,
      rows: normalizedRows,
      supervisionPercentage: Number(value.filters.supervisionPercentage) || 0,
      roundAmounts: Boolean(value.roundAmounts),
      supervisionOverride:
        value.supervisionOverride !== null && value.supervisionOverride !== undefined
          ? Number(value.supervisionOverride)
          : null,
      varav: Number(value.varav) || 0,
      varavOverride:
        value.varavOverride !== null && value.varavOverride !== undefined
          ? Number(value.varavOverride)
          : null,
      includePreviousBalance: Boolean(value.includePreviousBalance),
      previousBalance: value.includePreviousBalance
        ? roundToCents(Number(value.previousBalance) || 0)
        : 0,
      roundBalance: Boolean(value.roundBalance),
      balanceOverride:
        value.balanceOverride !== null && value.balanceOverride !== undefined
          ? Number(value.balanceOverride)
          : null,
    });

    existing.title = value.title;
    existing.notes = value.notes || "";
    existing.site = new Types.ObjectId(value.siteId);
    existing.siteSnapshot = siteSnapshot;
    existing.filters = {
      supervisionPercentage: Number(value.filters.supervisionPercentage) || 0,
      startDate: value.filters.startDate || "",
      endDate: value.filters.endDate || "",
    };
    existing.rows = normalizedRows;
    existing.roundAmounts = Boolean(value.roundAmounts);
    existing.supervisionOverride =
      value.supervisionOverride !== null && value.supervisionOverride !== undefined
        ? Number(value.supervisionOverride)
        : null;
    existing.varav = Number(value.varav) || 0;
    existing.varavOverride =
      value.varavOverride !== null && value.varavOverride !== undefined
        ? Number(value.varavOverride)
        : null;
    existing.includePreviousBalance = Boolean(value.includePreviousBalance);
    existing.previousBalance = value.includePreviousBalance
      ? roundToCents(Number(value.previousBalance) || 0)
      : 0;
    existing.roundBalance = Boolean(value.roundBalance);
    existing.balanceOverride =
      value.balanceOverride !== null && value.balanceOverride !== undefined
        ? Number(value.balanceOverride)
        : null;
    existing.summary = summary;
    existing.updatedBy = new Types.ObjectId(req.user?.userId);

    await existing.save();

    const populated = await SavedReportModel.findById(existing._id)
      .populate("createdBy", "name email")
      .populate("updatedBy", "name email")
      .lean();

    res.status(HttpStatus.OK).json(populated);
  } catch (error) {
    next(error);
  }
};

const deleteSavedReport = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const { savedReportId } = req.params;
    if (!Types.ObjectId.isValid(savedReportId)) {
      throw new ApiError("Invalid saved report ID", HttpStatus.BAD_REQUEST);
    }

    const existing = await SavedReportModel.findById(savedReportId);
    if (!existing) {
      throw new ApiError("Saved report not found", HttpStatus.NOT_FOUND);
    }

    assertSiteAccess(req, existing.site.toString());

    await existing.deleteOne();
    res.status(HttpStatus.OK).json({ message: "Saved report deleted" });
  } catch (error) {
    next(error);
  }
};

export default {
  listSavedReports,
  getSavedReportById,
  createSavedReport,
  updateSavedReport,
  deleteSavedReport,
};
