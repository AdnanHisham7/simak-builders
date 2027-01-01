import { Request, Response, NextFunction } from "express";
import { CompanyModel } from "@models/Company";
import { ApiError } from "@utils/errors/ApiError";
import { HttpStatus } from "@utils/enums/httpStatus";
import { ClientTransactionModel } from "@models/ClientTransaction";
import { EmployeeModel } from "@models/Employee";
import { SiteModel } from "@models/Site";
import { StockModel } from "@models/Stock";
import { AttendanceModel } from "@models/Attendance";
import { ActivityLogModel } from "@models/ActivityLog";
import { UserModel } from "@models/User";
import { VendorModel } from "@models/Vendor";
import { ContractorModel } from "@models/Contractor";
import upload from "@middleware/multer";
import cloudinary from "../services/cloudinaryService";
import Joi from "joi";
import mongoose, { startSession, Types } from "mongoose";
import { PurchaseModel } from "@models/Purchase";
import { MiscellaneousExpenseModel } from "@models/MiscellaneousExpense";
import { StockUsageModel } from "@models/StockUsage";
import { ContractorTransactionModel } from "@models/ContractorTransaction";
import { LenderModel } from "@models/Lender";

const initializeComapny = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const company = new CompanyModel({
      totalAmount: 20000,
    });
    await company.save();

    res.status(HttpStatus.CREATED).json({
      message: "Company Initialized",
    });
  } catch (error) {
    next(error);
  }
};

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const roundToCents = (val: number): number => Math.round(val * 100) / 100;

const getDashboardData = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const rawYear = typeof req.query.year === "string" ? req.query.year.trim() : "";
    let selectedYear: number | null = null;
    if (rawYear && rawYear !== "all") {
      const parsed = parseInt(rawYear, 10);
      if (Number.isNaN(parsed) || parsed < 1900 || parsed > 3000) {
        throw new ApiError("Invalid year parameter", HttpStatus.BAD_REQUEST);
      }
      selectedYear = parsed;
    }

    const yearStart =
      selectedYear !== null ? new Date(selectedYear, 0, 1, 0, 0, 0, 0) : null;
    const yearEnd =
      selectedYear !== null ? new Date(selectedYear, 11, 31, 23, 59, 59, 999) : null;

    const totalEmployees = await EmployeeModel.countDocuments();
    const totalSites = await SiteModel.countDocuments();
    const totalStocks = await StockModel.countDocuments();

    const now = new Date();
    const startOfCurrentMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
    );

    const [
      employeesLastMonth,
      sitesLastMonth,
      stocksLastMonth,
      employeesAddedInPeriod,
      sitesCreatedInPeriod,
      stocksAddedInPeriod,
    ] = await Promise.all([
      EmployeeModel.countDocuments({
        createdAt: { $lt: startOfCurrentMonth },
      }),
      SiteModel.countDocuments({
        createdAt: { $lt: startOfCurrentMonth },
      }),
      StockModel.countDocuments({
        createdAt: { $lt: startOfCurrentMonth },
      }),
      yearStart && yearEnd
        ? EmployeeModel.countDocuments({ createdAt: { $gte: yearStart, $lte: yearEnd } })
        : Promise.resolve(totalEmployees),
      yearStart && yearEnd
        ? SiteModel.countDocuments({ createdAt: { $gte: yearStart, $lte: yearEnd } })
        : Promise.resolve(totalSites),
      yearStart && yearEnd
        ? StockModel.countDocuments({ createdAt: { $gte: yearStart, $lte: yearEnd } })
        : Promise.resolve(totalStocks),
    ]);

    const clientsCount = await UserModel.countDocuments({
      role: "client",
      isBlocked: false,
      isDeleted: { $ne: true },
    });
    const architectsCount = await UserModel.countDocuments({
      role: "architect",
      isBlocked: false,
    });
    const vendorsCount = await VendorModel.countDocuments();
    const contractorsCount = await ContractorModel.countDocuments({
      status: "active",
    });

    const stockDistribution = await StockModel.aggregate([
      { $group: { _id: "$category", value: { $sum: "$quantity" } } },
      { $project: { name: "$_id", value: 1, _id: 0 } },
    ]);

    const [companyDoc, siteYearsAgg, attendanceYearsAgg] = await Promise.all([
      CompanyModel.findOne()
        .select("transactions.date transactions.amount transactions.type")
        .lean(),
      SiteModel.aggregate([
        { $match: { createdAt: { $ne: null } } },
        { $group: { _id: { $year: "$createdAt" } } },
      ]),
      AttendanceModel.aggregate([
        { $match: { deletedAt: null, date: { $ne: null } } },
        { $group: { _id: { $year: "$date" } } },
      ]),
    ]);

    const yearSet = new Set<number>([now.getFullYear()]);
    for (const entry of siteYearsAgg) {
      if (typeof entry._id === "number") yearSet.add(entry._id);
    }
    for (const entry of attendanceYearsAgg) {
      if (typeof entry._id === "number") yearSet.add(entry._id);
    }

    const allCompanyTxns: Array<{
      date?: Date | string;
      amount?: number;
      type?: string;
    }> = Array.isArray((companyDoc as any)?.transactions)
      ? (companyDoc as any).transactions
      : [];

    for (const tx of allCompanyTxns) {
      if (!tx.date) continue;
      const y = new Date(tx.date).getFullYear();
      if (!Number.isNaN(y)) yearSet.add(y);
    }

    const availableYears = Array.from(yearSet).sort((a, b) => b - a);

    const periodCompanyTxns =
      yearStart && yearEnd
        ? allCompanyTxns.filter((tx) => {
            if (!tx.date) return false;
            const d = new Date(tx.date);
            return d >= yearStart && d <= yearEnd;
          })
        : allCompanyTxns;

    let monthlyRevenue: Array<{
      month: string;
      revenue: number;
      expenses: number;
    }> = [];

    if (selectedYear !== null) {
      const monthBuckets = Array.from({ length: 12 }, (_, idx) => ({
        month: MONTH_NAMES[idx],
        revenue: 0,
        grossExpenses: 0,
        reversals: 0,
      }));

      for (const tx of periodCompanyTxns) {
        if (!tx.date) continue;
        const m = new Date(tx.date).getMonth();
        const bucket = monthBuckets[m];
        if (!bucket) continue;
        const amt = Number(tx.amount) || 0;
        if (tx.type === "incoming") {
          bucket.revenue += amt;
        } else if (tx.type === "expenditure") {
          bucket.grossExpenses += Math.abs(amt);
        } else if (tx.type === "reversal") {
          bucket.reversals += amt;
        }
      }

      monthlyRevenue = monthBuckets.map((b) => ({
        month: b.month,
        revenue: roundToCents(b.revenue),
        expenses: roundToCents(Math.max(0, b.grossExpenses - b.reversals)),
      }));
    } else {
      const monthMap = new Map<
        string,
        { revenue: number; grossExpenses: number; reversals: number }
      >();

      for (const tx of periodCompanyTxns) {
        if (!tx.date) continue;
        const d = new Date(tx.date);
        if (Number.isNaN(d.getTime())) continue;
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const existing = monthMap.get(key) || {
          revenue: 0,
          grossExpenses: 0,
          reversals: 0,
        };
        const amt = Number(tx.amount) || 0;
        if (tx.type === "incoming") {
          existing.revenue += amt;
        } else if (tx.type === "expenditure") {
          existing.grossExpenses += Math.abs(amt);
        } else if (tx.type === "reversal") {
          existing.reversals += amt;
        }
        monthMap.set(key, existing);
      }

      monthlyRevenue = Array.from(monthMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, b]) => ({
          month,
          revenue: roundToCents(b.revenue),
          expenses: roundToCents(Math.max(0, b.grossExpenses - b.reversals)),
        }));
    }

    const periodTotalRevenue = roundToCents(
      monthlyRevenue.reduce((sum, m) => sum + m.revenue, 0),
    );
    const periodTotalExpenses = roundToCents(
      monthlyRevenue.reduce((sum, m) => sum + m.expenses, 0),
    );
    const periodNetCashFlow = roundToCents(
      periodCompanyTxns.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    );

    const pendingTransactions = await ClientTransactionModel.find({
      status: "pending",
    }).populate("client", "name email");

    const siteFilter: Record<string, any> = { deletedAt: null };
    if (yearEnd) {
      siteFilter.createdAt = { $lte: yearEnd };
    }
    const sites = await SiteModel.find(siteFilter)
      .select("name phases status")
      .lean();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const sitePerformance = await Promise.all(
      sites.map(async (site) => {
        const phases = Array.isArray(site.phases) ? site.phases : [];
        const completedPhases = phases.filter(
          (phase: any) => phase && phase.status === "completed",
        ).length;
        const totalPhases = phases.length;
        const efficiency =
          totalPhases > 0 ? (completedPhases / totalPhases) * 100 : 0;

        let attendances: any[];
        if (yearStart && yearEnd) {
          attendances = await AttendanceModel.find({
            site: site._id,
            date: { $gte: yearStart, $lte: yearEnd },
            deletedAt: null,
          }).lean();
        } else {
          attendances = await AttendanceModel.find({
            site: site._id,
            date: { $gte: thirtyDaysAgo },
            deletedAt: null,
          }).lean();

          // Fallback to all-time recent attendance for the site if no attendance in the last 30 days
          if (attendances.length === 0) {
            attendances = await AttendanceModel.find({
              site: site._id,
              deletedAt: null,
            })
              .sort({ date: -1 })
              .limit(100)
              .lean();
          }
        }

        const totalAttendance = attendances.reduce(
          (sum: number, att: any) =>
            sum + (typeof att.status === "number" ? att.status : Number(att.status) || 0),
          0,
        );
        const averageAttendance =
          attendances.length > 0 ? totalAttendance / attendances.length : 0;
        const utilization = Math.min(100, Math.max(0, averageAttendance * 100));

        return {
          name: site.name || "Site",
          efficiency: Math.round(efficiency) || 0,
          utilization: Math.round(utilization) || 0,
        };
      }),
    );

    // Fetch recent activities
    const recentEmployees = await EmployeeModel.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .select("name createdAt");
    const recentSites = await SiteModel.find()
      .sort({ updatedAt: -1 })
      .limit(5)
      .select("name updatedAt");
    const recentStocks = await StockModel.find()
      .sort({ updatedAt: -1 })
      .limit(5)
      .select("name updatedAt");

    const activities = [
      ...recentEmployees.map((emp) => ({
        id: emp._id.toString(),
        type: "employee",
        description: `New employee ${emp.name} onboarded`,
        timestamp: emp.createdAt.toISOString(),
      })),
      ...recentSites.map((site) => ({
        id: site._id.toString(),
        type: "site",
        description: `Site ${site.name} updated`,
        timestamp: site.updatedAt.toISOString(),
      })),
      ...recentStocks.map((stock) => ({
        id: stock._id.toString(),
        type: "stock",
        description: `Stock ${stock.name} updated`,
        timestamp: stock.updatedAt?.toISOString(),
      })),
    ];

    // Sort by timestamp and take the top 5
    const recentActivity = activities
      .filter((activity) => activity.timestamp !== undefined)
      .sort(
        (a, b) =>
          new Date(b.timestamp!).getTime() - new Date(a.timestamp!).getTime(),
      )
      .slice(0, 5);

    res.status(HttpStatus.OK).json({
      availableYears,
      selectedYear: selectedYear ?? "all",
      periodSummary: {
        totalRevenue: periodTotalRevenue,
        totalExpenses: periodTotalExpenses,
        netCashFlow: periodNetCashFlow,
        employeesAdded: employeesAddedInPeriod,
        sitesCreated: sitesCreatedInPeriod,
        stocksAdded: stocksAddedInPeriod,
      },
      totalEmployees,
      totalSites,
      totalStocks,
      employeesLastMonth,
      sitesLastMonth,
      stocksLastMonth,
      clientsCount,
      architectsCount,
      vendorsCount,
      contractorsCount,
      stockDistribution,
      monthlyRevenue,
      pendingTransactions,
      sitePerformance,
      recentActivity,
    });
  } catch (error) {
    next(error);
  }
};

const getAllActivityLogs = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { startDate, endDate, date, resource, action, search, limit } =
      req.query;

    const query: Record<string, any> = {};

    // Date filtering: support startDate/endDate range or single date
    if (startDate || endDate) {
      query.timestamp = {};
      if (startDate) {
        query.timestamp.$gte = new Date(startDate as string);
      }
      if (endDate) {
        query.timestamp.$lte = new Date(endDate as string);
      }
    } else if (date) {
      const startOfDay = new Date(date as string);
      startOfDay.setUTCHours(0, 0, 0, 0);
      const endOfDay = new Date(date as string);
      endOfDay.setUTCHours(23, 59, 59, 999);
      query.timestamp = { $gte: startOfDay, $lte: endOfDay };
    }

    if (resource && resource !== "all") {
      query.resource = resource;
    }

    if (action && action !== "all") {
      query.action = action;
    }

    if (search && typeof search === "string" && search.trim() !== "") {
      const sanitized = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      query.$or = [
        { details: { $regex: sanitized, $options: "i" } },
        { resource: { $regex: sanitized, $options: "i" } },
        { action: { $regex: sanitized, $options: "i" } },
      ];
    }

    const maxLimit = limit
      ? Math.min(Math.max(Number(limit), 1), 2000)
      : date || startDate || endDate
      ? 1000
      : 200;

    const activityLogs = await ActivityLogModel.find(query)
      .sort({ timestamp: -1 })
      .limit(maxLimit)
      .populate("user", "name email role");

    res.status(HttpStatus.OK).json(activityLogs);
  } catch (error) {
    next(error);
  }
};


// Bulk Import for Site
const createSiteWithBulkData = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const adminUser = req.user;
    if (!adminUser) {
      throw new ApiError("No authorization", HttpStatus.BAD_REQUEST);
    }

    const jsonData = JSON.parse(req.body.data);
    const files = req.files as Express.Multer.File[];

    const defaultPhases = [
      "Site Visit",
      "Prepare Plan and elevating detailed drawings",
      "Permit",
      "Settout Foundation Basement Belt Masonry, concrete work",
      "Wiring & plumbing",
      "Plastering, waterproofing",
      "White washing",
      "Floor work",
      "Interior work",
      "Paint work",
    ];

    const schema = Joi.object({
      site: Joi.object({
        name: Joi.string().required(),
        address: Joi.string().required(),
        city: Joi.string().required(),
        state: Joi.string().required(),
        zip: Joi.string().required(),
        client: Joi.string().required(),
        budget: Joi.number().required(),
        status: Joi.string().valid("InProgress", "Completed").optional(),
      }).required(),
      phases: Joi.array()
        .items(
          Joi.object({
            name: Joi.string()
              .valid(...defaultPhases)
              .required(),
            status: Joi.string().valid("not started", "completed").required(),
          }),
        )
        .length(10)
        .required(),
      purchases: Joi.array()
        .items(
          Joi.object({
            vendor: Joi.string().required(),
            items: Joi.array()
              .items(
                Joi.object({
                  name: Joi.string().required(),
                  unit: Joi.string().required(),
                  category: Joi.string().required(),
                  quantity: Joi.number().required(),
                  price: Joi.number().required(),
                }),
              )
              .required(),
            totalAmount: Joi.number().required(),
          }),
        )
        .optional(),
      miscellaneousExpenses: Joi.array()
        .items(
          Joi.object({
            category: Joi.string()
              .valid("machinery", "rental", "service", "material")
              .required(),
            name: Joi.string().required(),
            amount: Joi.number().required(),
            tip: Joi.number().optional().default(0),
            notes: Joi.string().optional().allow("").default(""),
            date: Joi.date().required(),
          }).unknown(true),
        )
        .optional(),
      attendances: Joi.array()
        .items(
          Joi.object({
            employee: Joi.string().required(),
            date: Joi.date().required(),
            status: Joi.number().min(0).max(1).required(),
            dailyWage: Joi.number().required(),
          }),
        )
        .optional(),
      stockUsages: Joi.array()
        .items(
          Joi.object({
            stock: Joi.string().required(),
            quantity: Joi.number().required(),
            usageDate: Joi.date(),
          }),
        )
        .optional(),
      contractorTransactions: Joi.array()
        .items(
          Joi.object({
            contractor: Joi.string().required(),
            type: Joi.string()
              .valid("advance", "expense", "additional_payment")
              .required(),
            amount: Joi.number().required(),
            description: Joi.string(),
            date: Joi.date(),
          }),
        )
        .optional(),
    });

    const { error } = schema.validate(jsonData);
    if (error) {
      throw new ApiError(
        `Validation error: ${error.details[0].message}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    let totalExpenditure = 0;
    if (jsonData.purchases) {
      totalExpenditure += jsonData.purchases.reduce(
        (sum: any, p: { totalAmount: any }) => sum + p.totalAmount,
        0,
      );
    }
    if (jsonData.miscellaneousExpenses) {
      totalExpenditure += jsonData.miscellaneousExpenses.reduce(
        (sum: any, exp: any) => sum + exp.amount + (exp.tip || 0),
        0,
      );
    }
    if (jsonData.attendances) {
      totalExpenditure += jsonData.attendances.reduce(
        (sum: any, a: { dailyWage: any }) => sum + a.dailyWage,
        0,
      );
    }
    if (jsonData.contractorTransactions) {
      totalExpenditure += jsonData.contractorTransactions.reduce(
        (sum: any, t: { amount: any }) => sum + t.amount,
        0,
      );
    }

    const company = await CompanyModel.findOne();
    if (!company) {
      throw new ApiError("Company not found", HttpStatus.INTERNAL_SERVER_ERROR);
    }
    if (company.totalAmount < totalExpenditure) {
      throw new ApiError("Insufficient company funds", HttpStatus.BAD_REQUEST);
    }

    const newSite = new SiteModel({
      ...jsonData.site,
      client: new mongoose.Types.ObjectId(jsonData.site.client),
      phases: jsonData.phases.map((phase: { name: any; status: string }) => ({
        name: phase.name,
        status: phase.status,
        completionDate: phase.status === "completed" ? new Date() : null,
        requestedBy: adminUser.userId,
      })),
      documents: [],
      transactions: [],
      expenses: 0,
    });
    await newSite.save();

    // Arrays to track saved documents for cleanup
    const savedPurchases = [];
    const savedExpenses = [];
    const savedAttendances = [];
    const savedStockUsages = [];
    const savedContractorTransactions = [];

    try {
      // Process documents from uploaded files
      const documentFiles = files.filter((f) =>
        f.fieldname.startsWith("documents["),
      );
      for (const docFile of documentFiles) {
        const document = {
          name: docFile.originalname,
          size: docFile.size,
          type: docFile.mimetype,
          url: docFile.path,
          public_id: docFile.filename,
          uploadedBy: new Types.ObjectId(adminUser.userId),
          uploadDate: new Date(),
          category: "site" as const,
        };
        newSite.documents.push(document);
      }

      // Process purchases with bill uploads
      if (jsonData.purchases) {
        for (const [index, purchaseData] of jsonData.purchases.entries()) {
          const billFieldName = `purchases[${index}].billUpload`;
          const billFile = files.find((f) => f.fieldname === billFieldName);
          let billUpload = null;
          if (billFile) {
            billUpload = {
              name: billFile.originalname,
              size: billFile.size,
              type: billFile.mimetype,
              uploadDate: new Date().toISOString(),
              url: billFile.path,
              public_id: billFile.filename,
            };
          }

          const purchase = new PurchaseModel({
            ...purchaseData,
            site: newSite._id,
            addedBy: adminUser.userId,
            status: "verified",
            billUpload,
          });
          await purchase.save();
          savedPurchases.push(purchase._id);

          // Update stocks since purchase is verified
          for (const item of purchase.items) {
            const { name, unit, category, quantity } = item;
            const stockQuery = { name, unit, category, site: newSite._id };
            let stock = await StockModel.findOne(stockQuery);
            if (!stock) {
              stock = new StockModel({
                name,
                quantity: 0,
                unit,
                category,
                site: newSite._id,
              });
            }
            stock.quantity += quantity;
            await stock.save();
          }

          // Add transaction to site
          newSite.transactions.push({
            date: new Date(),
            amount: purchase.totalAmount,
            type: "purchase",
            description: `Purchase from vendor ${purchaseData.vendor}`,
            relatedId: new Types.ObjectId(purchase._id),
            user: new Types.ObjectId(adminUser.userId),
          });

          newSite.expenses += purchase.totalAmount;
          newSite.budget -= purchase.totalAmount;
          // Update company transaction
          // company.totalAmount -= purchase.totalAmount;
          // company.transactions.push({
          //   date: new Date(),
          //   amount: -purchase.totalAmount,
          //   type: "expenditure",
          //   description: `Purchase for site ${newSite.name}`,
          //   site: newSite._id,
          // });
        }
      }

      // Process Miscellaneous Expenses
      if (jsonData.miscellaneousExpenses) {
        for (const expData of jsonData.miscellaneousExpenses) {
          const totalAmount = expData.amount + (expData.tip || 0);

          const expense = new MiscellaneousExpenseModel({
            site: newSite._id,
            category: expData.category,
            name: expData.name,
            amount: expData.amount,
            tip: expData.tip || 0,
            notes: expData.notes || "",
            date: expData.date,
            addedBy: adminUser.userId,
            status: "verified", // bulk import by admin → auto verified
          });
          await expense.save();
          savedExpenses.push(expense._id);

          newSite.transactions.push({
            date: new Date(expData.date),
            amount: totalAmount,
            type: "miscellaneous",
            description: `${expData.category} - ${expData.name}`,
            relatedId: expense._id,
            user: new Types.ObjectId(adminUser.userId),
          });

          newSite.expenses += totalAmount;
          newSite.budget -= totalAmount;
        }
      }

      // Process attendances
      if (jsonData.attendances) {
        for (const attendanceData of jsonData.attendances) {
          const attendance = new AttendanceModel({
            ...attendanceData,
            site: newSite._id,
            markedBy: adminUser.userId,
            isPaid: true,
          });
          await attendance.save();
          savedAttendances.push(attendance._id);
          newSite.transactions.push({
            date: attendanceData.date,
            amount: -attendanceData.dailyWage,
            type: "attendance",
            description: `Attendance for employee ${attendanceData.employee}`,
            relatedId: new Types.ObjectId(attendance._id),
            user: new Types.ObjectId(adminUser.userId),
          });
          company.totalAmount -= attendanceData.dailyWage;
          company.transactions.push({
            date: attendanceData.date,
            amount: -attendanceData.dailyWage,
            type: "expenditure",
            description: `Attendance payment for site ${newSite.name}`,
            site: newSite._id,
          });
        }
      }

      // Process stock usages
      if (jsonData.stockUsages) {
        for (const usageData of jsonData.stockUsages) {
          const usage = new StockUsageModel({
            ...usageData,
            site: newSite._id,
            usedBy: adminUser.userId,
          });
          await usage.save();
          savedStockUsages.push(usage._id);
        }
      }

      // Process contractor transactions
      if (jsonData.contractorTransactions) {
        for (const transactionData of jsonData.contractorTransactions) {
          const transaction = new ContractorTransactionModel({
            ...transactionData,
            site: newSite._id,
            createdBy: adminUser.userId,
          });
          await transaction.save();
          savedContractorTransactions.push(transaction._id);
          newSite.transactions.push({
            date: transactionData.date || new Date(),
            amount: -transactionData.amount,
            type: "contractor_payment",
            description: transactionData.description || "Contractor payment",
            relatedId: new Types.ObjectId(transaction._id),
            user: new Types.ObjectId(adminUser.userId),
          });
          company.totalAmount -= transactionData.amount;
          company.transactions.push({
            date: transactionData.date || new Date(),
            amount: -transactionData.amount,
            type: "expenditure",
            description: `Contractor payment for site ${newSite.name}`,
            site: newSite._id,
          });
        }
      }

      // Save updated site and company
      await newSite.save();
      await company.save();

      // Log the activity
      await ActivityLogModel.create({
        user: adminUser.userId,
        action: "create_site_with_bulk_data",
        resource: "site",
        resourceId: newSite._id,
        details: `New site ${newSite.name} created with bulk data`,
      });

      res.status(HttpStatus.CREATED).json({
        message: "Site created successfully with bulk data",
        siteId: newSite._id,
      });
    } catch (error) {
      // Cleanup on error
      await SiteModel.findByIdAndDelete(newSite._id);
      if (savedPurchases.length > 0) {
        await PurchaseModel.deleteMany({ _id: { $in: savedPurchases } });
      }
      if (savedExpenses.length > 0)
        await MiscellaneousExpenseModel.deleteMany({
          _id: { $in: savedExpenses },
        });
      if (savedAttendances.length > 0) {
        await AttendanceModel.deleteMany({ _id: { $in: savedAttendances } });
      }
      if (savedStockUsages.length > 0) {
        await StockUsageModel.deleteMany({ _id: { $in: savedStockUsages } });
      }
      if (savedContractorTransactions.length > 0) {
        await ContractorTransactionModel.deleteMany({
          _id: { $in: savedContractorTransactions },
        });
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

const getCompanySummary = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const company = await CompanyModel.findOne()
      .populate("transactions.site", "name")
      .populate("transactions.lender", "name phone")
      .populate("transactions.settlementFor", "name phone");
    if (!company) {
      throw new ApiError("Company not found", HttpStatus.NOT_FOUND);
    }
    const sortedTransactions = [...company.transactions].sort(
      (a: any, b: any) =>
        new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    res.status(HttpStatus.OK).json({
      totalAmount: company.totalAmount,
      transactions: sortedTransactions,
    });
  } catch (error) {
    next(error);
  }
};

const addCompanyFunds = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (req.user?.role !== "admin") {
      throw new ApiError("Unauthorized", HttpStatus.FORBIDDEN);
    }
    const {
      amount,
      notes,
      isCapitalInfusion,
      capitalType,
      lenderId,
      newLenderName,
      lenderPhone,
    } = req.body;

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new ApiError(
        "Amount must be greater than zero",
        HttpStatus.BAD_REQUEST,
      );
    }

    const company = await CompanyModel.findOne();
    if (!company) {
      throw new ApiError("Company not found", HttpStatus.NOT_FOUND);
    }

    let resolvedLender: any = null;
    let txDescription = notes ? String(notes).trim() : "Funds added to company";

    const isInfusion = Boolean(isCapitalInfusion);
    let capType: "own" | "lended" | undefined = undefined;

    if (isInfusion) {
      capType = capitalType === "lended" ? "lended" : "own";

      if (capType === "lended") {
        if (lenderId) {
          resolvedLender = await LenderModel.findById(lenderId);
          if (!resolvedLender) {
            throw new ApiError(
              "Selected lender not found",
              HttpStatus.NOT_FOUND,
            );
          }
        } else if (newLenderName && String(newLenderName).trim()) {
          const trimmedName = String(newLenderName).trim();
          resolvedLender = await LenderModel.findOne({
            name: { $regex: new RegExp(`^${trimmedName}$`, "i") },
          });
          if (!resolvedLender) {
            resolvedLender = await LenderModel.create({
              name: trimmedName,
              phone: lenderPhone ? String(lenderPhone).trim() : "",
            });
          }
        } else {
          throw new ApiError(
            "Lender name or selection is required for lended capital",
            HttpStatus.BAD_REQUEST,
          );
        }

        // Update lender totals and history
        resolvedLender.totalLended += numAmount;
        resolvedLender.outstandingBalance += numAmount;
        resolvedLender.history.push({
          type: "borrow",
          amount: numAmount,
          date: new Date(),
          notes: notes ? String(notes).trim() : "Lended capital infusion",
        });
        await resolvedLender.save();

        txDescription = notes
          ? `${String(notes).trim()} (Lended from ${resolvedLender.name})`
          : `Owner Capital Infusion (Lended from ${resolvedLender.name})`;
      } else {
        txDescription = notes
          ? `${String(notes).trim()} (Owner Capital - Own Funds)`
          : "Owner Capital Infusion (Own Funds)";
      }
    }

    company.totalAmount += numAmount;
    const newTx: any = {
      date: new Date(),
      amount: numAmount,
      type: "incoming",
      description: txDescription,
      isCapitalInfusion: isInfusion,
      capitalType: capType,
      lender: resolvedLender ? resolvedLender._id : undefined,
      lenderName: resolvedLender ? resolvedLender.name : "",
    };

    company.transactions.push(newTx);
    await company.save();

    await ActivityLogModel.create({
      user: req.user?.userId,
      action: "create",
      resource: "company",
      resourceId: company._id,
      details: `Added ₹${numAmount} to company funds${
        isInfusion
          ? ` as ${capType === "lended" ? `Loan from ${resolvedLender?.name}` : "Own Capital"}`
          : ""
      }`,
    });

    res.status(HttpStatus.CREATED).json({
      message: "Funds added successfully",
      totalAmount: company.totalAmount,
      transaction: newTx,
      lender: resolvedLender,
    });
  } catch (error) {
    next(error);
  }
};

const getLenders = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.user?.role !== "admin") {
      throw new ApiError("Unauthorized", HttpStatus.FORBIDDEN);
    }
    const lenders = await LenderModel.find().sort({ updatedAt: -1, name: 1 });
    res.status(HttpStatus.OK).json(lenders);
  } catch (error) {
    next(error);
  }
};

const getLenderById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (req.user?.role !== "admin") {
      throw new ApiError("Unauthorized", HttpStatus.FORBIDDEN);
    }
    const { id } = req.params;
    const lender = await LenderModel.findById(id);
    if (!lender) {
      throw new ApiError("Lender not found", HttpStatus.NOT_FOUND);
    }
    res.status(HttpStatus.OK).json(lender);
  } catch (error) {
    next(error);
  }
};

const settleLender = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (req.user?.role !== "admin") {
      throw new ApiError("Unauthorized", HttpStatus.FORBIDDEN);
    }
    const { lenderId, amount, notes } = req.body;
    const numAmount = Number(amount);

    if (!lenderId) {
      throw new ApiError("Lender ID is required", HttpStatus.BAD_REQUEST);
    }
    if (isNaN(numAmount) || numAmount <= 0) {
      throw new ApiError(
        "Settlement amount must be greater than zero",
        HttpStatus.BAD_REQUEST,
      );
    }

    const lender = await LenderModel.findById(lenderId);
    if (!lender) {
      throw new ApiError("Lender not found", HttpStatus.NOT_FOUND);
    }

    if (numAmount > lender.outstandingBalance) {
      throw new ApiError(
        `Settlement amount (₹${numAmount}) cannot exceed outstanding balance (₹${lender.outstandingBalance})`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const company = await CompanyModel.findOne();
    if (!company) {
      throw new ApiError("Company not found", HttpStatus.NOT_FOUND);
    }

    if (numAmount > company.totalAmount) {
      throw new ApiError(
        `Insufficient company funds (Available: ₹${company.totalAmount})`,
        HttpStatus.BAD_REQUEST,
      );
    }

    // Deduct from company funds
    company.totalAmount -= numAmount;
    const settlementTx: any = {
      date: new Date(),
      amount: -numAmount,
      type: "expenditure",
      description: notes
        ? `Loan settlement paid to ${lender.name}: ${String(notes).trim()}`
        : `Loan settlement paid to ${lender.name}`,
      settlementFor: lender._id,
      lenderName: lender.name,
    };
    company.transactions.push(settlementTx);
    await company.save();

    // Update lender settled amounts & balance
    lender.totalSettled += numAmount;
    lender.outstandingBalance = Math.max(
      0,
      lender.outstandingBalance - numAmount,
    );
    lender.history.push({
      type: "settlement",
      amount: numAmount,
      date: new Date(),
      notes: notes ? String(notes).trim() : "Loan repayment",
    });
    await lender.save();

    await ActivityLogModel.create({
      user: req.user?.userId,
      action: "update",
      resource: "company",
      resourceId: company._id,
      details: `Settled ₹${numAmount} to lender ${lender.name}`,
    });

    res.status(HttpStatus.OK).json({
      message: `Settled ₹${numAmount} successfully with ${lender.name}`,
      lender,
      totalAmount: company.totalAmount,
    });
  } catch (error) {
    next(error);
  }
};

const getCompanyProfile = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    let company = await CompanyModel.findOne();
    if (!company) {
      company = await CompanyModel.create({ totalAmount: 0 });
    }
    const isRequesterAdmin = req.user?.role === "admin";
    res.status(HttpStatus.OK).json({
      id: company._id,
      name: company.name || "",
      logo: company.logo || "",
      address: company.address || "",
      city: company.city || "",
      state: company.state || "",
      zip: company.zip || "",
      country: company.country || "",
      phone: company.phone || "",
      email: company.email || "",
      website: company.website || "",
      description: company.description || "",
      ...(isRequesterAdmin ? { taxId: company.taxId || "" } : {}),
    });
  } catch (error) {
    next(error);
  }
};

const COMPANY_PROFILE_TEXT_FIELDS = [
  "name",
  "address",
  "city",
  "state",
  "zip",
  "country",
  "phone",
  "email",
  "website",
  "taxId",
  "description",
] as const;

const updateCompanyProfile = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (req.user?.role !== "admin") {
      throw new ApiError("Unauthorized", HttpStatus.FORBIDDEN);
    }

    let company = await CompanyModel.findOne();
    if (!company) {
      company = new CompanyModel({ totalAmount: 0 });
    }

    for (const field of COMPANY_PROFILE_TEXT_FIELDS) {
      const value = (req.body as Record<string, unknown>)[field];
      if (value !== undefined) {
        (company as any)[field] = String(value).trim().slice(0, 500);
      }
    }

    if (req.file) {
      const previousPublicId = company.logoPublicId;
      company.logo = (req.file as Express.Multer.File).path;
      company.logoPublicId = (req.file as Express.Multer.File).filename;
      if (previousPublicId) {
        try {
          await cloudinary.uploader.destroy(previousPublicId);
        } catch (error) {
          // Non-fatal: stale asset can be cleaned up manually.
        }
      }
    }

    await company.save();

    await ActivityLogModel.create({
      user: req.user?.userId,
      action: "update",
      resource: "company_profile",
      resourceId: company._id,
      details: "Updated company profile",
    });

    res.status(HttpStatus.OK).json({
      message: "Company profile updated successfully",
      company: {
        id: company._id,
        name: company.name || "",
        logo: company.logo || "",
        address: company.address || "",
        city: company.city || "",
        state: company.state || "",
        zip: company.zip || "",
        country: company.country || "",
        phone: company.phone || "",
        email: company.email || "",
        website: company.website || "",
        taxId: company.taxId || "",
        description: company.description || "",
      },
    });
  } catch (error) {
    next(error);
  }
};

const getAmountToBeReceived = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const sites = await SiteModel.find()
      .select("name expenses client")
      .populate("client", "name");

    const receivedBySite = await ClientTransactionModel.aggregate([
      { $match: { status: "verified", site: { $ne: null } } }, // 1. Prevents null sites from aggregating
      { $group: { _id: "$site", totalReceived: { $sum: "$amount" } } },
    ]);

    const receivedMap = new Map(
      receivedBySite.map((r: any) => [r._id?.toString(), r.totalReceived]), // 2. Optional chaining fallback
    );

    const bySite = sites.map((site: any) => {
      // 3. Optional chaining fallback just in case a site lacks an _id
      const amountReceived = receivedMap.get(site._id?.toString()) || 0;
      const difference = (site.expenses || 0) - amountReceived;
      return {
        siteId: site._id,
        siteName: site.name,
        clientName: site.client?.name || "Unassigned",
        expenses: site.expenses || 0,
        amountReceived,
        amountToBeReceived: difference,
      };
    });

    const total = bySite.reduce((sum, s) => sum + s.amountToBeReceived, 0);

    res.status(HttpStatus.OK).json({ total, bySite });
  } catch (error) {
    next(error);
  }
};

export default {
  initializeComapny,
  getDashboardData,
  getAllActivityLogs,
  createSiteWithBulkData,
  getCompanySummary,
  addCompanyFunds,
  getAmountToBeReceived,
  getCompanyProfile,
  updateCompanyProfile,
  getLenders,
  getLenderById,
  settleLender,
};
