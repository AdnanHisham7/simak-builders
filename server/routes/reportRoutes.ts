import express from "express";
import reportController from "../controllers/reportController";
import savedReportController from "../controllers/savedReportController";
import { authMiddleware, requireRoles } from "@middleware/authMiddleware";

const router = express.Router();

// Saved Statement Reports (Site Expense & Client Statements)
router.get("/saved", authMiddleware, requireRoles("admin", "siteManager"), savedReportController.listSavedReports);
router.get("/saved/:savedReportId", authMiddleware, requireRoles("admin", "siteManager"), savedReportController.getSavedReportById);
router.post("/saved", authMiddleware, requireRoles("admin", "siteManager"), savedReportController.createSavedReport);
router.put("/saved/:savedReportId", authMiddleware, requireRoles("admin", "siteManager"), savedReportController.updateSavedReport);
router.delete("/saved/:savedReportId", authMiddleware, requireRoles("admin", "siteManager"), savedReportController.deleteSavedReport);

// Stocks
router.get("/stock-transactions", authMiddleware, requireRoles("admin", "siteManager"), reportController.getStockTransactions);
router.get("/stock-inventory", authMiddleware, requireRoles("admin", "siteManager"), reportController.getStockInventory);
router.get("/vendors", authMiddleware, requireRoles("admin", "siteManager"), reportController.getVendorsReport);
router.get("/clients", authMiddleware, requireRoles("admin"), reportController.getClientsReport);
router.get("/vendor-purchases", authMiddleware, requireRoles("admin", "siteManager"), reportController.getVendorPurchases);
router.get("/expense-report", authMiddleware, requireRoles("admin", "siteManager"), reportController.getExpenseReport);
router.get("/client-report", authMiddleware, requireRoles("admin", "siteManager", "client"), reportController.getClientReport);

// Comprehensive Analytical Reports
router.get("/annual-financial", authMiddleware, requireRoles("admin", "siteManager"), reportController.getAnnualFinancialReport);
router.get("/salary", authMiddleware, requireRoles("admin", "siteManager"), reportController.getSalaryPayrollReport);
router.get("/vendors-comprehensive", authMiddleware, requireRoles("admin", "siteManager"), reportController.getComprehensiveVendorsReport);
router.get("/contractors-comprehensive", authMiddleware, requireRoles("admin", "siteManager"), reportController.getComprehensiveContractorsReport);
router.get("/capital-lenders", authMiddleware, requireRoles("admin", "siteManager"), reportController.getCapitalLendersReport);
router.get("/client-receipts", authMiddleware, requireRoles("admin", "siteManager"), reportController.getClientReceiptsReport);
router.get("/client-receivables", authMiddleware, requireRoles("admin", "siteManager"), reportController.getClientReceivablesReport);

export default router;