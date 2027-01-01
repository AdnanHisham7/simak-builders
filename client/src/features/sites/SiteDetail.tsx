import React, { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import {
  getSiteDetails,
  updateSite,
  Site,
  getSites,
  updatePhaseStatus,
  uploadDocument,
  markSiteAsCompleted,
  updateSupervisionPercentage,
} from "@/services/siteService";
import SelectUserModal from "./SelectUserModal";
import AddPurchaseModal from "./AddPurchaseModal";
import {
  ChevronLeft,
  MapPin,
  DollarSign,
  Users,
  Calendar,
  CheckCircle2,
  Circle,
  UserPlus,
  ShoppingCart,
  TrendingUp,
  Clock,
  Building,
  Eye,
  UserX,
  Plus,
  Activity,
  Package,
  Download,
  Wrench,
  X,
  FileText,
  Upload,
  User,
  ChevronDown,
  ChevronRight,
  FileX,
  Trash2,
  Edit2,
  Percent,
  Check,
  Search,
  Briefcase,
  ExternalLink,
  PenTool,
  History,
  Sliders,
  BellRing,
  AlertTriangle,
  XCircle,
  Camera,
} from "lucide-react";
import { SiteMediaTab } from "./SiteMediaTab";
import ConvertToPortfolioModal from "./ConvertToPortfolioModal";
import SiteProgressTimeline from "./SiteProgressTimeline";
import SiteBudgetDashboard from "./SiteBudgetDashboard";
import SignDocumentModal from "./SignDocumentModal";
import DocumentVersionsModal from "./DocumentVersionsModal";
import RejectDocumentModal from "./RejectDocumentModal";
import EditThresholdModal from "../stocks/EditThresholdModal";
import { getProjectBySiteId, Project as PortfolioProject } from "@/services/portfolioService";
import RequestTransferModal from "../stocks/RequestTransferModal";
import { usePreferences } from "@/hooks/usePreferences";
import { formatDate as formatDateUtil } from "@/utils/formatters";
import {
  getPurchasesBySite,
  verifyPurchase,
  updatePurchaseItem,
  updatePurchaseDate,
  deleteBillUpload,
  deletePurchase,
} from "@/services/purchaseService";
import { searchItems, ItemSuggestion } from "@/services/itemService";
import { PURCHASE_CATEGORIES } from "@/constants/purchaseOptions";
import {
  getStocksBySite,
  logStockUsage,
  requestStockTransfer,
  Stock,
} from "@/services/stockService";
import LogUsageModal from "../stocks/LogUsageModal";
import {
  getAttendanceDetailsForDay,
  getSiteAttendance,
} from "@/services/attendanceService";
import MarkAttendanceModal from "./MarkAttendanceModal";
import AttendanceByDay from "./AttendanceByDay";
import AddMiscellaneousExpenseModal from "./AddMiscellaneousExpenseModal";
import {
  deleteMiscellaneousExpense,
  getMiscellaneousExpensesBySite,
  verifyMiscellaneousExpense,
  updateMiscellaneousExpense,
  updateMiscellaneousExpenseDate,
} from "@/services/miscellaneousExpenseService";
import TransactionsModal from "./TransactionsModal";
import { toast } from "sonner";
import { privateClient } from "@/api";
import CompleteSiteModal from "./CompleteSiteModal";
import ClientPaymentsModal from "./ClientPaymentsModal";
import SiteContractorsManager from "../contractors/SiteContractorsManager";
import { Card } from "@/components/ui/Card";
import GradientStatCard from "@/components/ui/GradientStatCard";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import PageLoader from "@/components/ui/PageLoader";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Tooltip from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";

interface SiteTransaction {
  date: string;
  amount: number;
  type:
    | "purchase"
    | "miscellaneous"
    | "attendance"
    | "stockTransfer"
    | "client_payment"
    | "contractor_payment";
  description: string;
  relatedId: string;
  user: { id: string; name: string };
}

interface ExtendedSite extends Omit<Site, "transactions"> {
  transactions: SiteTransaction[];
}

const TAB_CONFIG = [
  { id: "overview", label: "Overview", icon: Eye },
  { id: "budget", label: "Budget & Burn Rate", icon: TrendingUp },
  { id: "team", label: "Team", icon: Users },
  { id: "contractors", label: "Contractors", icon: Users },
  { id: "attendance", label: "Attendance", icon: Calendar },
  { id: "purchases", label: "Purchases", icon: ShoppingCart },
  { id: "miscellaneous", label: "Miscellaneous", icon: Wrench },
  { id: "stocks", label: "Stocks", icon: Package },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "media", label: "Media & Updates", icon: Camera },
] as const;

const SectionCard: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <div className={cn("rounded-console border border-console-border bg-white p-6", className)}>
    {children}
  </div>
);

const SiteDetail: React.FC = () => {
  const { formatDate, formatNumber, formatDecimal, timezone } = usePreferences();
  const { siteId } = useParams<{ siteId: string }>();
  const navigate = useNavigate();
  const { user, userType } = useSelector((state: RootState) => state.auth);
  const isSiteManager =
    userType === "siteManager" || user?.role === "siteManager";
  const [site, setSite] = useState<ExtendedSite | null>(null);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [miscellaneousExpenses, setMiscellaneousExpenses] = useState<any[]>([]);
  const [stocks, setStocks] = useState<Stock[]>([]);
  const [editingStockThreshold, setEditingStockThreshold] = useState<{
    id: string;
    name: string;
    unit: string;
    currentThreshold?: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAddPurchaseModalOpen, setIsAddPurchaseModalOpen] = useState(false);
  const [isAddMiscellaneousModalOpen, setIsAddMiscellaneousModalOpen] =
    useState(false);
  const [isLogUsageModalOpen, setIsLogUsageModalOpen] = useState(false);
  const [isRequestTransferModalOpen, setIsRequestTransferModalOpen] =
    useState(false);
  const [reorderInitialItem, setReorderInitialItem] = useState<{
    name?: string;
    unit?: string;
    category?: string;
    quantity?: string | number;
    price?: string | number;
  } | null>(null);
  const [attendanceData, setAttendanceData] = useState<
    { date: string; count: number; level: number }[]
  >([]);
  const [isAttendanceLoading, setIsAttendanceLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedDayAttendance, setSelectedDayAttendance] = useState<
    any[] | null
  >(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const hasTriggeredSiteDetailHighlightRef = useRef(false);
  const [showBudgetBurnRate, setShowBudgetBurnRate] = useState<boolean>(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    const highlightParam = new URLSearchParams(window.location.search).get("highlight");
    return tabParam === "budget" || highlightParam === "budget";
  });
  const [selectedTab, setSelectedTab] = useState<
    (typeof TAB_CONFIG)[number]["id"]
  >(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (
      tabParam &&
      !(tabParam === "contractors" && isSiteManager) &&
      TAB_CONFIG.some((t) => t.id === tabParam)
    ) {
      return tabParam as (typeof TAB_CONFIG)[number]["id"];
    }
    return "overview";
  });

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    const highlightParam = searchParams.get("highlight");
    if (tabParam === "budget" || highlightParam === "budget") {
      setShowBudgetBurnRate(true);
    }
    if (
      tabParam &&
      !(tabParam === "contractors" && isSiteManager) &&
      TAB_CONFIG.some((t) => t.id === tabParam)
    ) {
      setSelectedTab(tabParam as (typeof TAB_CONFIG)[number]["id"]);
    } else if (isSiteManager && selectedTab === "contractors") {
      setSelectedTab("overview");
    }
  }, [searchParams, isSiteManager, selectedTab]);

  // Contextual smooth scroll-down and 2-second highlight when arriving via notification or action button
  useEffect(() => {
    if (loading || !site) return;
    const highlightParam = searchParams.get("highlight");
    const tabParam = searchParams.get("tab");

    if (!highlightParam && tabParam !== "documents" && tabParam !== "phases" && tabParam !== "stocks" && tabParam !== "budget") {
      return;
    }

    const timer = setTimeout(() => {
      let targetEl: HTMLElement | null = null;
      let matchedId: string | null = null;

      if (highlightParam && highlightParam !== "documents" && highlightParam !== "phases" && highlightParam !== "stocks" && highlightParam !== "budget") {
        targetEl = document.getElementById(`highlight-${highlightParam}`);
        if (targetEl) matchedId = highlightParam;
      }

      if (!targetEl) {
        if (tabParam === "budget" || highlightParam === "budget") {
          targetEl = document.getElementById("site-budget-tab-section");
        } else if (tabParam === "documents" || highlightParam === "documents") {
          targetEl = document.getElementById("site-documents-tab-section");
        } else if (tabParam === "stocks" || highlightParam === "stocks") {
          targetEl = document.getElementById("site-stocks-tab-section");
        } else if (tabParam === "overview" || highlightParam === "phases") {
          targetEl = document.getElementById("site-overview-tab-section");
        }
      }

      if (targetEl) {
        hasTriggeredSiteDetailHighlightRef.current = true;
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });

        if (matchedId) {
          setHighlightedItemId(matchedId);
          const clearTimer = setTimeout(() => setHighlightedItemId(null), 2000);
          return () => clearTimeout(clearTimer);
        }

        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete("highlight");
        setSearchParams(nextParams, { replace: true });
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [loading, site, searchParams, selectedTab]);

  const handleQuickReorder = (stockItem: any) => {
    const thresh = stockItem.lowStockThreshold ?? 10;
    const suggestedQty = Math.max(thresh * 2 - (stockItem.quantity || 0), 10);
    setReorderInitialItem({
      name: stockItem.name,
      unit: stockItem.unit,
      category: stockItem.category || "",
      quantity: suggestedQty,
      price: stockItem.averagePrice || "",
    });
    setIsAddPurchaseModalOpen(true);
  };

  useEffect(() => {
    if (loading || !site) return;
    const actionParam = searchParams.get("action");
    if (actionParam === "reorder") {
      const stockName = searchParams.get("stockName");
      const matchedStock = stocks.find(
        (s) => s.name.toLowerCase() === (stockName || "").toLowerCase(),
      );
      if (matchedStock) {
        handleQuickReorder(matchedStock);
      } else if (stockName) {
        setReorderInitialItem({ name: stockName });
        setIsAddPurchaseModalOpen(true);
      } else {
        setIsAddPurchaseModalOpen(true);
      }
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("action");
      nextParams.delete("stockName");
      setSearchParams(nextParams, { replace: true });
    }
  }, [loading, site, stocks, searchParams]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMarkAttendanceModalOpen, setIsMarkAttendanceModalOpen] =
    useState(false);
  const [currentRole, setCurrentRole] = useState<
    "siteManager" | "architect" | null
  >(null);
  const [isTransactionsModalOpen, setIsTransactionsModalOpen] = useState(false);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [isConvertModalOpen, setIsConvertModalOpen] = useState(false);
  const [linkedPortfolioProject, setLinkedPortfolioProject] =
    useState<PortfolioProject | null>(null);
  const [isEditingSupervision, setIsEditingSupervision] = useState(false);
  const [supervisionInput, setSupervisionInput] = useState("0");
  const [isSavingSupervision, setIsSavingSupervision] = useState(false);

  const [isClientPaymentsModalOpen, setIsClientPaymentsModalOpen] =
    useState(false);
  const [isManualPaymentModalOpen, setIsManualPaymentModalOpen] =
    useState(false);
  const [manualAmount, setManualAmount] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualDate, setManualDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [isSubmittingManualPayment, setIsSubmittingManualPayment] =
    useState(false);
  const isSubmittingManualPaymentRef = useRef(false);
  const [expandedPurchases, setExpandedPurchases] = useState<Set<string>>(
    new Set(),
  );
  const [editingItem, setEditingItem] = useState<{
    purchaseId: string;
    index: number;
  } | null>(null);
  const [editItemName, setEditItemName] = useState("");
  const [editItemCategory, setEditItemCategory] = useState("");
  const [editItemSuggestions, setEditItemSuggestions] = useState<
    ItemSuggestion[]
  >([]);
  const [showEditSuggestions, setShowEditSuggestions] = useState(false);
  const [savingItemEdit, setSavingItemEdit] = useState(false);
  const editItemSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [purchaseSearchQuery, setPurchaseSearchQuery] = useState("");
  const [miscSearchQuery, setMiscSearchQuery] = useState("");
  const [stockSearchQuery, setStockSearchQuery] = useState("");
  const [documentSearchQuery, setDocumentSearchQuery] = useState("");
  const [documentCategoryTab, setDocumentCategoryTab] = useState<"site" | "client">("site");
  const [documentStatusFilter, setDocumentStatusFilter] = useState<
    "all" | "pending_signature" | "signed" | "draft" | "rejected"
  >("all");
  const [documentModalInitialTab, setDocumentModalInitialTab] = useState<
    "history" | "new_version" | "request_sign"
  >("history");
  const [activeStatusPopoverId, setActiveStatusPopoverId] = useState<string | null>(null);

  useEffect(() => {
    const handleOutsideClick = () => setActiveStatusPopoverId(null);
    if (activeStatusPopoverId) {
      window.addEventListener("click", handleOutsideClick);
      return () => window.removeEventListener("click", handleOutsideClick);
    }
  }, [activeStatusPopoverId]);

  const [editingMiscId, setEditingMiscId] = useState<string | null>(null);
  const [editMiscName, setEditMiscName] = useState("");
  const [editMiscCategory, setEditMiscCategory] = useState("");
  const [savingMiscEdit, setSavingMiscEdit] = useState(false);

  const [editingPurchaseDateId, setEditingPurchaseDateId] = useState<string | null>(null);
  const [editPurchaseDateValue, setEditPurchaseDateValue] = useState<string>("");
  const [isSavingPurchaseDate, setIsSavingPurchaseDate] = useState<boolean>(false);

  const [editingMiscDateId, setEditingMiscDateId] = useState<string | null>(null);
  const [editMiscDateValue, setEditMiscDateValue] = useState<string>("");
  const [isSavingMiscDate, setIsSavingMiscDate] = useState<boolean>(false);

  const [deletePurchaseTarget, setDeletePurchaseTarget] = useState<any | null>(
    null,
  );
  const [deletingPurchase, setDeletingPurchase] = useState(false);
  const [deleteMiscTarget, setDeleteMiscTarget] = useState<any | null>(null);
  const [deletingMisc, setDeletingMisc] = useState(false);
  const [resetPhasesConfirmOpen, setResetPhasesConfirmOpen] = useState(false);
  const [resettingPhases, setResettingPhases] = useState(false);
  const [verifyingPurchaseIds, setVerifyingPurchaseIds] = useState<Set<string>>(
    new Set(),
  );
  const [verifyingMiscIds, setVerifyingMiscIds] = useState<Set<string>>(
    new Set(),
  );

  const [selectedDocForVersions, setSelectedDocForVersions] = useState<any | null>(null);
  const [selectedDocForSign, setSelectedDocForSign] = useState<any | null>(null);
  const [selectedDocForReject, setSelectedDocForReject] = useState<any | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchSite = useCallback(async () => {
    try {
      const siteData = await getSiteDetails(siteId!);
      setSite(siteData as ExtendedSite);

      const stocksData = await getStocksBySite(siteId!);
      setStocks(stocksData);
      const sitesData = await getSites();
      setSites(sitesData);
      setLoading(false);
    } catch (err) {
      console.error("Error fetching site details:", err);
      setError("Failed to fetch site details.");
      setLoading(false);
    }
  }, [siteId]);

  useEffect(() => {
    fetchSite();
  }, [fetchSite]);

  useEffect(() => {
    if (userType !== "admin" || !siteId) return;
    getProjectBySiteId(siteId)
      .then(setLinkedPortfolioProject)
      .catch(() => setLinkedPortfolioProject(null));
  }, [siteId, userType]);

  const handleStartEditingSupervision = () => {
    setSupervisionInput(String(site?.supervisionPercentage ?? 0));
    setIsEditingSupervision(true);
  };

  const handleCancelEditingSupervision = () => {
    setIsEditingSupervision(false);
    setSupervisionInput(String(site?.supervisionPercentage ?? 0));
  };

  const handleSaveSupervision = async () => {
    const parsed = Number(supervisionInput);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
      toast.error("Supervision percentage must be between 0 and 100");
      return;
    }
    setIsSavingSupervision(true);
    try {
      await updateSupervisionPercentage(siteId!, parsed);
      setSite((prev) => (prev ? { ...prev, supervisionPercentage: parsed } : prev));
      setIsEditingSupervision(false);
      toast.success("Supervision percentage updated");
    } catch (err) {
      console.error("Error updating supervision percentage:", err);
      toast.error("Failed to update supervision percentage");
    } finally {
      setIsSavingSupervision(false);
    }
  };

  const handleManualPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingManualPaymentRef.current) return;

    const amount = parseFloat(manualAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    isSubmittingManualPaymentRef.current = true;
    setIsSubmittingManualPayment(true);

    try {
      await privateClient.post(`/client/${siteId}/client-payments/manual`, {
        amount,
        notes: manualNotes,
        date: manualDate,
      });
      toast.success("Manual client payment recorded (pending verification)");
      setIsManualPaymentModalOpen(false);
      setManualAmount("");
      setManualNotes("");
      setManualDate(new Date().toISOString().split("T")[0]);
    } catch (err) {
      console.error(err);
      toast.error("Failed to record manual payment");
    } finally {
      isSubmittingManualPaymentRef.current = false;
      setIsSubmittingManualPayment(false);
    }
  };

  const fetchPurchases = async () => {
    try {
      const data = await getPurchasesBySite(siteId!);
      const sortedData = data.sort(
        (a: any, b: any) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setPurchases(sortedData);
    } catch (err) {
      console.error("Error fetching purchases:", err);
    }
  };

  const fetchMiscellaneousExpenses = async () => {
    try {
      const data = await getMiscellaneousExpensesBySite(siteId!);
      const sortedData = [...data].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setMiscellaneousExpenses(sortedData);
    } catch (err) {
      console.error("Error fetching miscellaneous expenses:", err);
    }
  };

  const fetchAttendance = async () => {
    setIsAttendanceLoading(true);
    try {
      const endDate = new Date();
      const startDate = new Date(endDate);
      startDate.setMonth(endDate.getMonth() - 10);
      const data = await getSiteAttendance(
        siteId!,
        startDate.toISOString(),
        endDate.toISOString(),
      );
      const dateRange = [];
      let currentDate = new Date(startDate);
      while (currentDate <= endDate) {
        dateRange.push(currentDate.toISOString().split("T")[0]);
        currentDate.setDate(currentDate.getDate() + 1);
      }
      const attendanceMap = new Map(data.map((d: any) => [d.date, d]));
      const getLevel = (percentage: number) => {
        if (percentage === 0) return 0;
        if (percentage <= 25) return 1;
        if (percentage <= 50) return 2;
        if (percentage <= 75) return 3;
        return 4;
      };
      const computedAttendanceData = dateRange.map((date) => {
        const record: any = attendanceMap.get(date);
        if (record) {
          const percentage = record.percentage;
          return {
            date,
            count: record.totalEffectiveAttendance,
            level: getLevel(percentage),
          };
        }
        return { date, count: 0, level: 0 };
      });
      setAttendanceData(computedAttendanceData);
    } catch (err) {
      console.error("Error fetching attendance:", err);
      toast.error("Failed to fetch attendance data.");
    } finally {
      setIsAttendanceLoading(false);
    }
  };

  useEffect(() => {
    if (selectedTab === "purchases") {
      fetchPurchases();
    } else if (selectedTab === "attendance") {
      fetchAttendance();
    } else if (selectedTab === "miscellaneous") {
      fetchMiscellaneousExpenses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTab, siteId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [attendanceData]);

  const handleVerifyMiscellaneous = async (expenseId: string) => {
    if (verifyingMiscIds.has(expenseId)) return;
    setVerifyingMiscIds((prev) => new Set(prev).add(expenseId));
    try {
      const data = await verifyMiscellaneousExpense(expenseId);
      setMiscellaneousExpenses((prev) =>
        prev.map((exp) =>
          exp._id === expenseId ? { ...exp, status: "verified" } : exp,
        ),
      );
      if (data?.site) {
        setSite((prev) =>
          prev
            ? {
                ...prev,
                expenses: data.site.expenses,
                transactions: data.transaction
                  ? [data.transaction, ...prev.transactions]
                  : prev.transactions,
              }
            : prev,
        );
      }
      toast.success("Expense verified");
    } catch (err: any) {
      const message = err.response?.data?.message || "Failed to verify expense";
      toast.error(message);
      // The backend rejects a repeat verify with "already verified" once the
      // first request has gone through elsewhere (another admin tab, or a
      // stale notification panel). Reconcile local state instead of leaving
      // a pending badge on an expense that's actually done.
      if (typeof message === "string" && message.toLowerCase().includes("already verified")) {
        setMiscellaneousExpenses((prev) =>
          prev.map((exp) =>
            exp._id === expenseId ? { ...exp, status: "verified" } : exp,
          ),
        );
      }
    } finally {
      setVerifyingMiscIds((prev) => {
        const next = new Set(prev);
        next.delete(expenseId);
        return next;
      });
    }
  };

  const startEditMiscExpense = (exp: any) => {
    setEditingMiscId(exp._id);
    setEditMiscName(exp.name);
    setEditMiscCategory(exp.category);
  };

  const cancelEditMiscExpense = () => {
    setEditingMiscId(null);
    setEditMiscName("");
    setEditMiscCategory("");
  };

  const saveEditMiscExpense = async () => {
    if (!editingMiscId) return;
    if (!editMiscName.trim() || !editMiscCategory) {
      toast.error("Name and category are required");
      return;
    }
    setSavingMiscEdit(true);
    try {
      const data = await updateMiscellaneousExpense(editingMiscId, {
        name: editMiscName.trim(),
        category: editMiscCategory,
      });
      setMiscellaneousExpenses((prev) =>
        prev.map((exp) =>
          exp._id === editingMiscId
            ? {
                ...exp,
                name: data?.expense?.name ?? editMiscName.trim(),
                category: data?.expense?.category ?? editMiscCategory,
              }
            : exp,
        ),
      );
      toast.success("Expense updated successfully");
      cancelEditMiscExpense();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update expense.");
    } finally {
      setSavingMiscEdit(false);
    }
  };

  const MISC_EXPENSE_CATEGORIES = ["machinery", "rental", "service", "material"];

  const canEditDate = userType === "admin" || userType === "siteManager";

  const startEditPurchaseDate = (purchase: any) => {
    setEditingPurchaseDateId(purchase._id);
    const initialVal = formatDateUtil(
      purchase.date || purchase.createdAt,
      "YYYY-MM-DD",
      timezone,
    );
    setEditPurchaseDateValue(
      initialVal && initialVal !== "-"
        ? initialVal
        : new Date().toISOString().split("T")[0],
    );
  };

  const cancelEditPurchaseDate = () => {
    setEditingPurchaseDateId(null);
    setEditPurchaseDateValue("");
  };

  const saveEditPurchaseDate = async () => {
    if (!editingPurchaseDateId) return;
    if (!editPurchaseDateValue || !editPurchaseDateValue.trim()) {
      toast.error("Please enter a valid date");
      return;
    }
    const parsed = new Date(editPurchaseDateValue);
    if (isNaN(parsed.getTime())) {
      toast.error("Invalid date");
      return;
    }

    setIsSavingPurchaseDate(true);
    try {
      await updatePurchaseDate(editingPurchaseDateId, editPurchaseDateValue);
      setPurchases((prev) =>
        prev.map((p) =>
          p._id === editingPurchaseDateId
            ? { ...p, date: editPurchaseDateValue }
            : p,
        ),
      );
      setMiscellaneousExpenses((prev) =>
        prev.map((m) =>
          m.purchaseId?._id === editingPurchaseDateId ||
          m.purchaseId === editingPurchaseDateId
            ? {
                ...m,
                date: editPurchaseDateValue,
                purchaseId:
                  typeof m.purchaseId === "object"
                    ? { ...m.purchaseId, date: editPurchaseDateValue }
                    : m.purchaseId,
              }
            : m,
        ),
      );
      setSite((prev) => {
        if (!prev || !prev.transactions) return prev;
        return {
          ...prev,
          transactions: prev.transactions.map((t: any) =>
            t.relatedId?.toString() === editingPurchaseDateId
              ? { ...t, date: editPurchaseDateValue }
              : t,
          ),
        };
      });
      toast.success("Purchase date updated successfully");
      cancelEditPurchaseDate();
    } catch (err: any) {
      console.error("Error updating purchase date:", err);
      toast.error(
        err.response?.data?.message || err.message || "Failed to update purchase date",
      );
    } finally {
      setIsSavingPurchaseDate(false);
    }
  };

  const startEditMiscDate = (exp: any) => {
    setEditingMiscDateId(exp._id);
    const initialVal = formatDateUtil(exp.date, "YYYY-MM-DD", timezone);
    setEditMiscDateValue(
      initialVal && initialVal !== "-"
        ? initialVal
        : new Date().toISOString().split("T")[0],
    );
  };

  const cancelEditMiscDate = () => {
    setEditingMiscDateId(null);
    setEditMiscDateValue("");
  };

  const saveEditMiscDate = async () => {
    if (!editingMiscDateId) return;
    if (!editMiscDateValue || !editMiscDateValue.trim()) {
      toast.error("Please enter a valid date");
      return;
    }
    const parsed = new Date(editMiscDateValue);
    if (isNaN(parsed.getTime())) {
      toast.error("Invalid date");
      return;
    }

    setIsSavingMiscDate(true);
    try {
      await updateMiscellaneousExpenseDate(
        editingMiscDateId,
        editMiscDateValue,
      );
      setMiscellaneousExpenses((prev) =>
        prev.map((m) =>
          m._id === editingMiscDateId
            ? { ...m, date: editMiscDateValue }
            : m,
        ),
      );
      setSite((prev) => {
        if (!prev || !prev.transactions) return prev;
        return {
          ...prev,
          transactions: prev.transactions.map((t: any) =>
            t.relatedId?.toString() === editingMiscDateId
              ? { ...t, date: editMiscDateValue }
              : t,
          ),
        };
      });
      toast.success("Miscellaneous expense date updated successfully");
      cancelEditMiscDate();
    } catch (err: any) {
      console.error("Error updating miscellaneous expense date:", err);
      toast.error(
        err.response?.data?.message || err.message || "Failed to update expense date",
      );
    } finally {
      setIsSavingMiscDate(false);
    }
  };

  const handleLogUsage = async (usageData: any) => {
    try {
      await logStockUsage(usageData);
      const updatedStocks = await getStocksBySite(siteId!);
      setStocks(updatedStocks);
      setIsLogUsageModalOpen(false);
      toast.success("Usage logged");
    } catch (err) {
      toast.error("Failed to log usage");
    }
  };

  const canVerifyPurchase = userType === "admin";
  const canMarkAttendance =
    userType === "admin" ||
    (userType === "siteManager" &&
      site?.siteManagers.some((m) => m.id === user?.id));
  const canUploadDocuments =
    userType === "admin" ||
    (userType === "siteManager" &&
      site?.siteManagers.some((m) => m.id === user?.id)) ||
    (userType === "architect" &&
      site?.architects.some((a) => a.id === user?.id)) ||
    userType === "client";

  const handleVerify = async (purchaseId: string) => {
    if (verifyingPurchaseIds.has(purchaseId)) return;
    setVerifyingPurchaseIds((prev) => new Set(prev).add(purchaseId));
    try {
      const data = await verifyPurchase(purchaseId);
      setPurchases((prev) =>
        prev.map((p) =>
          p._id === purchaseId
            ? { ...p, status: "verified", items: data?.purchase?.items ?? p.items }
            : p,
        ),
      );
      if (data?.site) {
        setSite((prev) =>
          prev
            ? {
                ...prev,
                expenses: data.site.expenses,
                transactions: data.transaction
                  ? [data.transaction, ...prev.transactions]
                  : prev.transactions,
              }
            : prev,
        );
      }
      // Stock levels change on verification too, keep the Stocks tab fresh.
      getStocksBySite(siteId!).then(setStocks).catch(() => {});
      toast.success("Purchase verified");
    } catch (err: any) {
      const message = err.response?.data?.message || "Failed to verify purchase";
      toast.error(message);
      if (typeof message === "string" && message.toLowerCase().includes("already verified")) {
        setPurchases((prev) =>
          prev.map((p) =>
            p._id === purchaseId ? { ...p, status: "verified" } : p,
          ),
        );
      }
    } finally {
      setVerifyingPurchaseIds((prev) => {
        const next = new Set(prev);
        next.delete(purchaseId);
        return next;
      });
    }
  };

  const startEditPurchaseItem = (
    purchaseId: string,
    index: number,
    currentName: string,
    currentCategory: string,
  ) => {
    setEditingItem({ purchaseId, index });
    setEditItemName(currentName);
    setEditItemCategory(currentCategory);
    setEditItemSuggestions([]);
    setShowEditSuggestions(false);
  };

  const cancelEditPurchaseItem = () => {
    setEditingItem(null);
    setEditItemName("");
    setEditItemCategory("");
    setEditItemSuggestions([]);
    setShowEditSuggestions(false);
  };

  const handleEditItemNameChange = (value: string) => {
    setEditItemName(value);
    setShowEditSuggestions(true);
    if (editItemSearchTimer.current) clearTimeout(editItemSearchTimer.current);
    if (!value || value.trim().length < 2) {
      setEditItemSuggestions([]);
      return;
    }
    editItemSearchTimer.current = setTimeout(async () => {
      try {
        const results = await searchItems(value.trim());
        setEditItemSuggestions(results);
      } catch (err) {
        console.error("Error fetching item suggestions:", err);
      }
    }, 300);
  };

  const saveEditPurchaseItem = async () => {
    if (!editingItem) return;
    if (!editItemName.trim() || !editItemCategory.trim()) {
      toast.error("Item name and category are required");
      return;
    }
    setSavingItemEdit(true);
    try {
      const data = await updatePurchaseItem(
        editingItem.purchaseId,
        editingItem.index,
        {
          name: editItemName.trim(),
          category: editItemCategory.trim(),
        },
      );
      setPurchases((prev) =>
        prev.map((p) => {
          if (p._id !== editingItem.purchaseId) return p;
          const items = [...p.items];
          items[editingItem.index] = data?.item ?? {
            ...items[editingItem.index],
            name: editItemName.trim(),
            category: editItemCategory.trim(),
          };
          return { ...p, items };
        }),
      );
      // A verified purchase's item edit can move stock between item names.
      getStocksBySite(siteId!).then(setStocks).catch(() => {});
      toast.success("Item updated successfully");
      cancelEditPurchaseItem();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update item.");
    } finally {
      setSavingItemEdit(false);
    }
  };

  const downloadSiteDocumentsZip = async () => {
    try {
      const response = await privateClient.get(
        `/sites/${siteId}/documents/zip`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `site_${siteId}_documents.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Error downloading site documents:", error);
      toast.error("Failed to download site documents.");
    }
  };

  const downloadPurchaseBillsZip = async () => {
    try {
      const response = await privateClient.get(
        `/sites/${siteId}/purchases/bills/zip`,
        { responseType: "blob" },
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `site_${siteId}_purchase_bills.zip`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error("Error downloading purchase bills:", error);
      toast.error("Failed to download purchase bills.");
    }
  };

  const handleMarkAsCompleted = async (
    deleteSiteDocuments: boolean,
    deletePurchaseBills: boolean,
  ) => {
    try {
      await markSiteAsCompleted(siteId!, deleteSiteDocuments, deletePurchaseBills);
      const updatedSite = await getSiteDetails(siteId!);
      setSite(updatedSite as ExtendedSite);
      toast.success("Site marked as completed successfully.");
    } catch (error) {
      console.error("Error marking site as completed:", error);
      toast.error("Failed to mark site as completed.");
    }
  };

  const handleDeletePurchase = async () => {
    if (!deletePurchaseTarget) return;
    setDeletingPurchase(true);
    try {
      const targetId = deletePurchaseTarget._id;
      const data = await deletePurchase(targetId);
      setPurchases((prev) => prev.filter((p) => p._id !== targetId));
      // Deleting a verified purchase with a transportation fee also removes
      // its linked miscellaneous (transportation) expense on the backend.
      setMiscellaneousExpenses((prev) =>
        prev.filter((exp) => exp.purchaseId?._id !== targetId && exp.purchaseId !== targetId),
      );
      if (data?.site) {
        setSite((prev) =>
          prev
            ? {
                ...prev,
                expenses: data.site.expenses,
                transactions:
                  data.site.transactions && data.site.transactions.length > 0
                    ? [...data.site.transactions, ...prev.transactions]
                    : prev.transactions,
              }
            : prev,
        );
      }
      toast.success("Purchase deleted successfully");
      setDeletePurchaseTarget(null);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete purchase.");
    } finally {
      setDeletingPurchase(false);
    }
  };

  const handleDeleteMiscellaneous = async () => {
    if (!deleteMiscTarget) return;
    setDeletingMisc(true);
    try {
      const targetId = deleteMiscTarget._id;
      const data = await deleteMiscellaneousExpense(targetId);
      setMiscellaneousExpenses((prev) =>
        prev.filter((exp) => exp._id !== targetId),
      );
      if (data?.site) {
        setSite((prev) =>
          prev
            ? {
                ...prev,
                expenses: data.site.expenses,
                transactions:
                  data.site.transactions && data.site.transactions.length > 0
                    ? [...data.site.transactions, ...prev.transactions]
                    : prev.transactions,
              }
            : prev,
        );
      }
      toast.success("Miscellaneous expense deleted successfully");
      setDeleteMiscTarget(null);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete expense");
    } finally {
      setDeletingMisc(false);
    }
  };

  const openAddModal = (role: "siteManager" | "architect") => {
    setCurrentRole(role);
    setIsModalOpen(true);
  };

  const handleRequestTransfer = async (transferData: any) => {
    try {
      await requestStockTransfer(transferData);
      const updatedStocks = await getStocksBySite(siteId!);
      setStocks(updatedStocks);
      setIsRequestTransferModalOpen(false);
      toast.success("Transfer requested");
    } catch (err) {
      toast.error("Failed to request transfer");
    }
  };

  const handleResetPhases = async () => {
    if (userType !== "admin") return;
    setResettingPhases(true);
    const resetPhases = site!.phases.map((phase) => ({
      _id: phase.id,
      name: phase.name,
      status: "not started",
      completionDate: null,
    }));
    try {
      await updateSite(site!.id, { phases: resetPhases });
      const updatedPhases = site!.phases.map((phase) => ({
        ...phase,
        status: "not started" as const,
        completionDate: undefined,
      }));
      setSite({ ...site!, phases: updatedPhases });
      toast.success("Phases reset");
      setResetPhasesConfirmOpen(false);
    } catch (err) {
      console.error("Error resetting phases:", err);
      toast.error("Failed to reset phases.");
    } finally {
      setResettingPhases(false);
    }
  };

  const handlePhaseStatusChange = async (
    phaseId: string,
    newStatus: "not started" | "pending" | "completed",
  ) => {
    try {
      await updatePhaseStatus(site!.id, phaseId, newStatus);
      const updatedPhases = site!.phases.map((phase) =>
        phase.id === phaseId
          ? {
              ...phase,
              status: newStatus,
              completionDate:
                newStatus === "completed"
                  ? new Date().toISOString()
                  : newStatus === "not started"
                    ? undefined
                    : phase.completionDate,
            }
          : phase,
      );
      setSite({ ...site!, phases: updatedPhases });
      toast.success(
        newStatus === "completed"
          ? "Phase marked as completed"
          : newStatus === "pending"
            ? "Phase completion requested"
            : "Phase status updated",
      );
    } catch (err) {
      console.error("Error updating phase status:", err);
      toast.error("Failed to update phase status.");
    }
  };

  const handleAddTeamMember = async (
    teamUser: any,
    role: "siteManager" | "architect",
  ) => {
    try {
      let updatedIds: string[];
      let field: string;
      if (role === "siteManager") {
        updatedIds = [...site!.siteManagers.map((m) => m.id), teamUser.id];
        field = "siteManagerIds";
      } else {
        updatedIds = [...site!.architects.map((a) => a.id), teamUser.id];
        field = "architectIds";
      }
      await updateSite(site!.id, { [field]: updatedIds });
      const updatedSite = await getSiteDetails(site!.id);
      setSite(updatedSite as ExtendedSite);
      setIsModalOpen(false);
      toast.success("Team member added");
    } catch (err) {
      toast.error("Failed to add team member.");
    }
  };

  const handleRemoveTeamMember = async (
    memberId: string,
    role: "siteManager" | "architect",
  ) => {
    if (userType !== "admin") return;
    const field = role === "siteManager" ? "siteManagers" : "architects";
    const updatedMembers = (site as any)[field].filter(
      (member: any) => member.id !== memberId,
    );
    const updateField =
      role === "siteManager" ? "siteManagerIds" : "architectIds";
    try {
      await updateSite(site!.id, {
        [updateField]: updatedMembers.map((m: any) => m.id),
      });
      setSite({ ...site!, [field]: updatedMembers } as ExtendedSite);
      toast.success("Team member removed");
    } catch (err) {
      toast.error("Failed to remove team member.");
    }
  };

  const handleDeleteBillUpload = async (purchaseId: string) => {
    try {
      await deleteBillUpload(purchaseId);
      setPurchases(
        purchases.map((p) =>
          p._id === purchaseId ? { ...p, billUpload: null } : p,
        ),
      );
      toast.success("Bill successfully deleted");
    } catch (err) {
      console.error("Error deleting bill upload:", err);
      toast.error("Failed to delete bill upload.");
    }
  };

  const handleDayClick = async (date: string) => {
    setSelectedDate(date);
    setSelectedDayAttendance(null);
    try {
      const data = await getAttendanceDetailsForDay(siteId!, date);
      setSelectedDayAttendance(data || []);
    } catch (error) {
      console.error("Error fetching attendance details:", error);
      setSelectedDayAttendance([]);
    }
  };

  const handleUpload = async (
    targetSiteId: string,
    file: File,
    category: "client" | "site",
  ) => {
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("category", category);
      await uploadDocument(targetSiteId, formData);
      const updatedSite = await getSiteDetails(targetSiteId);
      setSite(updatedSite as ExtendedSite);
      toast.success("Document uploaded");
    } catch (error) {
      console.error("Error uploading document:", error);
      toast.error("Failed to upload document.");
    }
  };

  const getAttendanceColor = (level: number) => {
    const colors = [
      "bg-success-50",
      "bg-success-100",
      "bg-success-500",
      "bg-success-600",
      "bg-success-700",
    ];
    return colors[level] || colors[0];
  };

  const formatHeatmapDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const renderAttendanceGrid = () => {
    const weeks: any[] = [];
    let currentWeek: any[] = [];
    attendanceData.forEach((day, index) => {
      const date = new Date(day.date);
      const dayOfWeek = date.getDay();
      if (index === 0) {
        for (let i = 0; i < dayOfWeek; i++) {
          currentWeek.push(null);
        }
      }
      currentWeek.push(day);
      if (dayOfWeek === 6 || index === attendanceData.length - 1) {
        while (currentWeek.length < 7) {
          currentWeek.push(null);
        }
        weeks.push([...currentWeek]);
        currentWeek = [];
      }
    });
    return weeks;
  };

  const getMonthLabelsPositions = () => {
    const labels: { label: string; index: number }[] = [];
    let lastMonth: string | null = null;
    renderAttendanceGrid().forEach((week, index) => {
      const firstDay = week.find((d: any) => d !== null);
      if (!firstDay) return;
      const month = new Date(firstDay.date).toLocaleString("default", {
        month: "short",
      });
      if (month !== lastMonth) {
        labels.push({ label: month, index });
        lastMonth = month;
      }
    });
    return labels;
  };

  const togglePurchaseExpand = (purchaseId: string) => {
    setExpandedPurchases((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(purchaseId)) newSet.delete(purchaseId);
      else newSet.add(purchaseId);
      return newSet;
    });
  };

  const canAddPurchase =
    userType === "admin" || userType === "siteManager";
  const canManageStocks = userType === "siteManager" || userType === "admin";
  const canAddMiscellaneous = canAddPurchase;

  const filteredPurchases = useMemo(() => {
    const query = purchaseSearchQuery.trim().toLowerCase();
    if (!query) return purchases;
    return purchases.filter((purchase) =>
      purchase.items.some((item: any) => item.name.toLowerCase().includes(query)),
    );
  }, [purchases, purchaseSearchQuery]);

  const getMatchingItems = useMemo(() => {
    const query = purchaseSearchQuery.trim().toLowerCase();
    if (!query) return null;
    const map = new Map<string, any[]>();
    purchases.forEach((purchase) => {
      const matched = purchase.items.filter((item: any) =>
        item.name.toLowerCase().includes(query),
      );
      if (matched.length > 0) map.set(purchase._id, matched);
    });
    return map;
  }, [purchases, purchaseSearchQuery]);

  const purchaseSearchAggregates = useMemo(() => {
    const query = purchaseSearchQuery.trim().toLowerCase();
    if (!query) return null;
    let totalQty = 0;
    let totalAmount = 0;
    purchases.forEach((purchase) => {
      purchase.items.forEach((item: any) => {
        if (item.name.toLowerCase().includes(query)) {
          totalQty += parseFloat(item.quantity) || 0;
          totalAmount += parseFloat(item.totalAmount) || 0;
        }
      });
    });
    return { totalQty, totalAmount };
  }, [purchases, purchaseSearchQuery]);

  const filteredMiscExpenses = useMemo(() => {
    const query = miscSearchQuery.trim().toLowerCase();
    if (!query) return miscellaneousExpenses;
    return miscellaneousExpenses.filter(
      (exp) =>
        exp.name.toLowerCase().includes(query) ||
        exp.category.toLowerCase().includes(query),
    );
  }, [miscellaneousExpenses, miscSearchQuery]);

  const filteredStocks = useMemo(() => {
    const query = stockSearchQuery.trim().toLowerCase();
    if (!query) return stocks;
    return stocks.filter(
      (stock) =>
        stock.name.toLowerCase().includes(query) ||
        (stock.category || "").toLowerCase().includes(query),
    );
  }, [stocks, stockSearchQuery]);

  const allDocuments = useMemo(() => site?.documents || [], [site]);

  const siteDocumentsCount = useMemo(
    () => allDocuments.filter((doc) => doc.category === "site").length,
    [allDocuments],
  );
  const clientDocumentsCount = useMemo(
    () => allDocuments.filter((doc) => doc.category === "client").length,
    [allDocuments],
  );
  const pendingDocumentsCount = useMemo(
    () => allDocuments.filter((doc) => doc.status === "pending_signature").length,
    [allDocuments],
  );
  const signedDocumentsCount = useMemo(
    () => allDocuments.filter((doc) => doc.status === "signed").length,
    [allDocuments],
  );

  const filteredDocuments = useMemo(() => {
    const query = documentSearchQuery.trim().toLowerCase();
    return allDocuments.filter((doc) => {
      // Category classification filter
      if (doc.category !== documentCategoryTab) {
        return false;
      }
      // Status filter
      if (documentStatusFilter !== "all" && doc.status !== documentStatusFilter) {
        return false;
      }
      // Search query
      if (query) {
        const matchName = (doc.name || "").toLowerCase().includes(query);
        const matchUploader =
          typeof doc.uploadedBy === "object" && doc.uploadedBy?.name
            ? doc.uploadedBy.name.toLowerCase().includes(query)
            : false;
        const matchPhase = (doc.phaseName || "").toLowerCase().includes(query);
        const matchNotes = (doc.notes || "").toLowerCase().includes(query);
        if (!matchName && !matchUploader && !matchPhase && !matchNotes) {
          return false;
        }
      }
      return true;
    });
  }, [allDocuments, documentCategoryTab, documentStatusFilter, documentSearchQuery]);

  if (loading) {
    return <PageLoader label="Loading site details" />;
  }

  if (error || !site) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <Card className="max-w-md text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600">
            <Building size={22} />
          </div>
          <h2 className="text-lg font-semibold text-console-text">Site not found</h2>
          <p className="mt-1 text-sm text-console-muted">
            {error || "The requested site could not be found."}
          </p>
          <Button className="mt-5" onClick={() => navigate(`/${userType}/sites`)}>
            Back to sites
          </Button>
        </Card>
      </div>
    );
  }

  const completedPhases = site.phases.filter((p) => p.status === "completed").length;
  const pendingPhases = site.phases.filter((p) => p.status === "pending").length;
  const notStartedPhases = site.phases.filter((p) => p.status === "not started").length;
  const totalPhases = site.phases.length;
  const progressPercentage = totalPhases > 0 ? (completedPhases / totalPhases) * 100 : 0;
  const clientDocuments = site.documents.filter((doc) => doc.category === "client");
  const siteDocuments = site.documents.filter((doc) => doc.category === "site");
  const budgetUtilizationPercentage =
    site.budget > 0 ? ((site.expenses || 0) / site.budget) * 100 : 0;
  const teamSize = site.siteManagers.length + site.architects.length;

  return (
    <div className="space-y-6">
      {/* Sticky header: site name, location, status, supervision — glassmorphism, pinned on scroll */}
      <div className="sticky top-0 z-30 -mx-4 sm:-mx-6 border-b border-white/40 bg-white/70 px-4 py-4 shadow-sm backdrop-blur-md backdrop-saturate-150 sm:px-6">
        <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[auto_1fr_auto] lg:gap-6">
          <div className="lg:border-r lg:border-console-border/40 lg:pr-6">
            <button
              type="button"
              onClick={() => navigate(`/${userType}/sites`)}
              className="flex items-center gap-1.5 text-sm font-medium text-console-muted transition-colors hover:text-console-text"
            >
              <ChevronLeft size={16} /> Back to sites
            </button>
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold text-console-text">{site.name}</h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-console-muted">
              <MapPin size={13} className="shrink-0" />
              <span className="truncate">
                {site.address}, {site.city}, {site.state} {site.zip}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Badge variant={site.status === "InProgress" ? "warning" : "success"}>
              {site.status}
            </Badge>
            <div className="flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50/90 px-3 py-1 text-sm font-medium text-brand-800 backdrop-blur-sm">
              <Percent size={13} />
              {isEditingSupervision ? (
                <>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    autoFocus
                    value={supervisionInput}
                    onChange={(e) => setSupervisionInput(e.target.value)}
                    className="w-16 rounded border border-brand-200 px-1 py-0.5 text-brand-900 focus:outline-none focus:ring-1 focus:ring-brand-400"
                  />
                  <button
                    type="button"
                    onClick={handleSaveSupervision}
                    disabled={isSavingSupervision}
                    className="text-success-600 hover:text-success-800 disabled:opacity-50"
                    title="Save"
                  >
                    <Check size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEditingSupervision}
                    disabled={isSavingSupervision}
                    className="text-console-muted hover:text-console-text disabled:opacity-50"
                    title="Cancel"
                  >
                    <X size={15} />
                  </button>
                </>
              ) : (
                <>
                  <span>Supervision: {site.supervisionPercentage ?? 0}%</span>
                  {userType === "admin" && (
                    <button
                      type="button"
                      onClick={handleStartEditingSupervision}
                      className="text-brand-600 hover:text-brand-800"
                      title="Edit supervision percentage"
                    >
                      <Edit2 size={13} />
                    </button>
                  )}
                </>
              )}
            </div>
            {userType === "admin" && site.status === "InProgress" && (
              <Button size="sm" onClick={() => setIsCompleteModalOpen(true)}>
                <CheckCircle2 size={15} /> Mark as completed
              </Button>
            )}
            {userType === "admin" && (
              linkedPortfolioProject ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate(`/admin/portfolio?projectId=${linkedPortfolioProject.id}`)}
                >
                  <Briefcase size={15} /> View portfolio project
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsConvertModalOpen(true)}
                >
                  <Briefcase size={15} /> Convert to portfolio
                </Button>
              )
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GradientStatCard
          label="Received from client"
          value={site.budget}
          prefix="₹"
          tone="success"
          icon={DollarSign}
          helperText={`Balance: ₹${formatNumber(site.budget - (site.expenses || 0))}`}
          onClick={() => setIsClientPaymentsModalOpen(true)}
          action={
            userType === "admin" || userType === "siteManager"
              ? {
                  label: "Add payment",
                  onClick: () => setIsManualPaymentModalOpen(true),
                }
              : undefined
          }
        />

        <GradientStatCard
          label="Expenses"
          value={site.expenses}
          prefix="₹"
          tone="danger"
          icon={TrendingUp}
          helperText={
            site.budget > 0
              ? `${budgetUtilizationPercentage.toFixed(1)}% of received funds utilized • Click to view transactions`
              : "No funds received yet"
          }
          onClick={() => setIsTransactionsModalOpen(true)}
          action={{
            label: "Burn rate",
            isToggle: true,
            active: showBudgetBurnRate,
            onClick: () => {
              setShowBudgetBurnRate((prev) => {
                const next = !prev;
                if (next) {
                  setSelectedTab("budget");
                  setTimeout(() => {
                    const budgetSection = document.getElementById("site-budget-tab-section");
                    if (budgetSection) {
                      budgetSection.scrollIntoView({ behavior: "smooth", block: "start" });
                    } else {
                      const nav = document.getElementById("site-tabs-navigation");
                      if (nav) {
                        nav.scrollIntoView({ behavior: "smooth", block: "start" });
                      }
                    }
                  }, 80);
                } else {
                  if (selectedTab === "budget") {
                    setSelectedTab("overview");
                  }
                }
                return next;
              });
            },
          }}
        />

        <div className="rounded-glass border border-console-border bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-console-muted">Progress</p>
              <p className="mt-1 text-xl font-semibold text-console-text">
                {Math.round(progressPercentage)}%
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Activity size={18} />
            </div>
          </div>
          <p className="mt-2 text-xs text-console-muted">
            {totalPhases > 0
              ? `${completedPhases} done • ${pendingPhases} pending • ${notStartedPhases} not started`
              : "No phases added yet"}
          </p>
        </div>

        <div className="rounded-glass border border-console-border bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-console-muted">Team size</p>
              <p className="mt-1 text-xl font-semibold text-console-text">
                {teamSize}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-info-50 text-info-700">
              <Users size={18} />
            </div>
          </div>
          <p className="mt-2 text-xs text-console-muted">
            {site.siteManagers.length} managers • {site.architects.length} architects
          </p>
        </div>
      </div>

      <SectionCard>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-console-text">Project progress</h3>
          <span className="text-sm text-console-muted">
            {completedPhases} of {totalPhases} phases completed
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-console-bg">
          <div
            className="h-2.5 rounded-full bg-brand-600 transition-all duration-700"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </SectionCard>

      <div id="site-tabs-navigation" className="flex items-center gap-1 rounded-console border border-console-border bg-console-bg p-1 scroll-mt-6 overflow-x-auto no-scrollbar flex-nowrap">
        {TAB_CONFIG.filter((tab) => {
          if (tab.id === "budget" && !showBudgetBurnRate) return false;
          if (tab.id === "contractors" && isSiteManager) return false;
          return true;
        }).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedTab(tab.id)}
              className={cn(
                "flex shrink-0 whitespace-nowrap items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                selectedTab === tab.id
                  ? "bg-white text-brand-700 shadow-console"
                  : "text-console-muted hover:bg-white/60",
              )}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {selectedTab === "overview" && (
        <div id="site-overview-tab-section" className="scroll-mt-6">
          <SiteProgressTimeline
            phases={site.phases}
            siteCreatedAt={site.createdAt}
            siteName={site.name}
            userType={userType}
            onUpdateStatus={handlePhaseStatusChange}
            onResetPhases={() => setResetPhasesConfirmOpen(true)}
          />
        </div>
      )}

      {selectedTab === "budget" && showBudgetBurnRate && (
        <div id="site-budget-tab-section" className="scroll-mt-6">
          <SiteBudgetDashboard
            siteId={site.id}
            siteBudget={site.budget}
          />
        </div>
      )}

      {selectedTab === "team" && (
        <div className="grid gap-6">
          {[
            { role: "siteManager" as const, title: "Site Managers", members: site.siteManagers, icon: Users, tone: "info" },
            { role: "architect" as const, title: "Architects", members: site.architects, icon: Building, tone: "brand" },
          ].map((group) => (
            <SectionCard key={group.role}>
              <div className="mb-5 flex items-center justify-between">
                <h3 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
                  <group.icon size={18} className="text-brand-600" />
                  {group.title}
                </h3>
                {userType === "admin" && (
                  <Button size="sm" variant="secondary" onClick={() => openAddModal(group.role)}>
                    <UserPlus size={14} /> Add
                  </Button>
                )}
              </div>
              {group.members.length === 0 ? (
                <p className="py-4 text-center text-sm text-console-muted">
                  No {group.title.toLowerCase()} assigned to this site yet.
                </p>
              ) : (
                <div className="grid gap-2.5">
                  {group.members.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between rounded-xl bg-console-bg p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                          {member.name.split(" ").map((n) => n[0]).join("")}
                        </div>
                        <span className="text-sm font-medium text-console-text">{member.name}</span>
                      </div>
                      {userType === "admin" && (
                        <Tooltip label="Remove member">
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamMember(member.id, group.role)}
                            aria-label="Remove member"
                            className="rounded-lg p-2 text-danger-600 transition-colors hover:bg-danger-50"
                          >
                            <UserX size={16} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          ))}
        </div>
      )}

      {selectedTab === "contractors" && !isSiteManager && (
        <SiteContractorsManager
          siteId={siteId!}
          siteName={site.name}
          userType={userType as any}
          onSiteUpdated={fetchSite}
        />
      )}

      {selectedTab === "attendance" && (
        <SectionCard>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
                <Calendar size={20} className="text-brand-600" />
                Employee attendance
              </h2>
              <p className="mt-1 text-sm text-console-muted">
                Track daily employee attendance with visual insights
              </p>
            </div>
            <div className="flex items-center gap-4">
              {canMarkAttendance && (
                <Button size="sm" onClick={() => setIsMarkAttendanceModalOpen(true)}>
                  <Plus size={15} /> Mark attendance
                </Button>
              )}
              <div className="flex items-center gap-2 text-xs text-console-muted">
                <span>Less</span>
                <div className="flex gap-1">
                  {[0, 1, 2, 3, 4].map((level) => (
                    <div key={level} className={cn("h-3 w-3 rounded-sm", getAttendanceColor(level))} />
                  ))}
                </div>
                <span>More</span>
              </div>
            </div>
          </div>
          {isAttendanceLoading ? (
            <PageLoader label="Loading attendance data" fullHeight={false} />
          ) : (
            <div className="overflow-x-auto" ref={scrollRef}>
              <div className="inline-block min-w-full">
                <div className="ml-[40px] mb-1 flex">
                  {renderAttendanceGrid().map((_, index) => {
                    const labelObj = getMonthLabelsPositions().find((l) => l.index === index);
                    return (
                      <div key={index} className="mr-1 w-3 text-xs text-console-muted">
                        {labelObj ? labelObj.label : ""}
                      </div>
                    );
                  })}
                </div>
                <div className="flex">
                  <div className="mr-2 flex flex-col">
                    {["Mon", "Wed", "Fri"].map((dayLabel, i) => (
                      <div
                        key={i}
                        className="mb-1 h-3 text-xs text-console-muted"
                        style={{ marginTop: i === 0 ? "12px" : "18px" }}
                      >
                        {dayLabel}
                      </div>
                    ))}
                  </div>
                  <div className="flex">
                    {renderAttendanceGrid().map((week, weekIndex) => (
                      <div key={weekIndex} className="mr-1 flex flex-col">
                        {week.map((day: any, dayIndex: number) => (
                          <div
                            key={`${weekIndex}-${dayIndex}`}
                            className={cn(
                              "mb-1 h-3 w-3 cursor-pointer rounded-sm transition-transform hover:scale-110",
                              day ? getAttendanceColor(day.level) : "bg-slate-100",
                            )}
                            onClick={() => day && handleDayClick(day.date)}
                            title={
                              day
                                ? `${formatHeatmapDate(day.date)}: ${day.count?.toFixed(1)} effective attendance`
                                : ""
                            }
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {selectedTab === "purchases" && (
        <SectionCard>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
              <ShoppingCart size={20} className="text-brand-600" />
              Purchases
            </h2>
            {canAddPurchase && (
              <Button size="sm" onClick={() => setIsAddPurchaseModalOpen(true)}>
                <Plus size={15} /> Add purchase
              </Button>
            )}
          </div>

          <div className="mb-5">
            <div className="relative max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-console-muted" size={15} />
              <input
                type="text"
                placeholder="Search items in purchases..."
                value={purchaseSearchQuery}
                onChange={(e) => setPurchaseSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-console-border py-2.5 pl-10 pr-4 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            {purchaseSearchQuery.trim() && purchaseSearchAggregates && (
              <div className="mt-3 flex flex-wrap items-center gap-6 rounded-lg border border-info-100 bg-info-50 p-4">
                <div>
                  <span className="text-sm text-console-muted">Total quantity of matching items:</span>
                  <span className="ml-2 font-semibold text-info-800">
                    {purchaseSearchAggregates.totalQty}
                  </span>
                </div>
                <div>
                  <span className="text-sm text-console-muted">Total amount of matching items:</span>
                  <span className="ml-2 font-semibold text-info-800">
                    ₹{formatDecimal(purchaseSearchAggregates.totalAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPurchaseSearchQuery("")}
                  className="ml-auto text-sm font-medium text-info-700 hover:text-info-800"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {filteredPurchases.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-console-border">
                <thead className="bg-console-bg">
                  <tr>
                    <th className="w-10 px-4 py-3" />
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Amount</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Vendor</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-console-border">
                  {filteredPurchases.map((purchase: any) => {
                    const isExpanded = expandedPurchases.has(purchase._id);
                    const itemsToShow = purchaseSearchQuery.trim()
                      ? getMatchingItems?.get(purchase._id) || []
                      : purchase.items;

                    return (
                      <React.Fragment key={purchase._id}>
                        <tr
                          className={cn("cursor-pointer hover:bg-console-bg", isExpanded && "bg-brand-50/50")}
                          onClick={() => togglePurchaseExpand(purchase._id)}
                        >
                          <td className="px-4 py-3.5">
                            {isExpanded ? (
                              <ChevronDown size={15} className="text-console-muted" />
                            ) : (
                              <ChevronRight size={15} className="text-console-muted" />
                            )}
                          </td>
                          <td
                            className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {editingPurchaseDateId === purchase._id ? (
                              <div
                                className="flex items-center gap-1.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <input
                                  type="date"
                                  value={editPurchaseDateValue}
                                  onChange={(e) =>
                                    setEditPurchaseDateValue(e.target.value)
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      saveEditPurchaseDate();
                                    } else if (e.key === "Escape") {
                                      e.preventDefault();
                                      cancelEditPurchaseDate();
                                    }
                                  }}
                                  disabled={isSavingPurchaseDate}
                                  className="rounded-md border border-console-border bg-white px-2 py-1 text-xs text-console-text focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    saveEditPurchaseDate();
                                  }}
                                  disabled={isSavingPurchaseDate}
                                  className="rounded p-1 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                                  title="Save date"
                                >
                                  <Check size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    cancelEditPurchaseDate();
                                  }}
                                  disabled={isSavingPurchaseDate}
                                  className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                                  title="Cancel"
                                >
                                  <X size={14} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 group">
                                <span>
                                  {formatDate(purchase.date || purchase.createdAt)}
                                </span>
                                {canEditDate && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startEditPurchaseDate(purchase);
                                    }}
                                    className="rounded p-1 text-console-muted hover:text-brand-700 hover:bg-brand-50 transition-colors"
                                    title="Edit date"
                                  >
                                    <Edit2 size={13} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-sm font-semibold text-console-text">
                            ₹{formatNumber(purchase.totalAmount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text">
                            {purchase.vendor?.name || purchase.vendor}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <Badge variant={purchase.status === "verified" ? "success" : "warning"}>
                              {purchase.status}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1">
                              {canVerifyPurchase && purchase.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => handleVerify(purchase._id)}
                                  disabled={verifyingPurchaseIds.has(purchase._id)}
                                  className="rounded-md bg-brand-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {verifyingPurchaseIds.has(purchase._id) ? "Verifying..." : "Verify"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/${userType === "siteManager" ? "siteManager" : "admin"}/purchases/${purchase._id}`
                                  )
                                }
                                className="rounded-lg p-1.5 text-console-muted hover:bg-brand-50 hover:text-brand-700"
                                title="View full purchase details page"
                              >
                                <ExternalLink size={15} />
                              </button>
                              {purchase.billUpload && purchase.billUpload.url && (
                                <a
                                  href={purchase.billUpload.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg p-1.5 text-console-muted hover:bg-info-50 hover:text-info-700"
                                  title="View bill"
                                >
                                  <Eye size={15} />
                                </a>
                              )}
                              {userType === "admin" && purchase.billUpload && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBillUpload(purchase._id)}
                                  className="rounded-lg p-1.5 text-console-muted hover:bg-danger-50 hover:text-danger-700"
                                  title="Delete bill upload"
                                >
                                  <FileX size={15} />
                                </button>
                              )}
                              {(userType === "admin" || purchase.status === "pending") && (
                                <button
                                  type="button"
                                  onClick={() => setDeletePurchaseTarget(purchase)}
                                  className="rounded-lg p-1.5 text-console-muted hover:bg-danger-50 hover:text-danger-700"
                                  title={
                                    purchase.status === "verified"
                                      ? "Delete verified purchase (reversal)"
                                      : "Delete unverified purchase"
                                  }
                                >
                                  <Trash2 size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr>
                            <td colSpan={6} className="bg-console-bg p-6">
                              <h4 className="mb-4 flex items-center text-sm font-semibold text-console-text">
                                <Package size={16} className="mr-2" />
                                Purchased items
                                {purchaseSearchQuery.trim() && (
                                  <span className="ml-3 text-xs font-normal text-console-muted">
                                    (showing matching items only)
                                  </span>
                                )}
                              </h4>
                              <div className="space-y-3">
                                {itemsToShow.map((item: any, idx: number) => {
                                  const originalIndex = purchase.items.findIndex(
                                    (origItem: any) => origItem === item,
                                  );
                                  const itemIndex = originalIndex !== -1 ? originalIndex : idx;
                                  const isEditingThisItem =
                                    editingItem?.purchaseId === purchase._id &&
                                    editingItem?.index === itemIndex;
                                  const canEditItem =
                                    userType === "admin" ||
                                    purchase.addedBy?._id === user?.id ||
                                    purchase.addedBy === user?.id;

                                  return (
                                    <div
                                      key={itemIndex}
                                      className="flex items-center justify-between rounded-xl border border-console-border bg-white p-4"
                                    >
                                      {isEditingThisItem ? (
                                        <div
                                          className="grid flex-1 grid-cols-1 gap-3 md:grid-cols-2"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <div className="relative">
                                            <label className="mb-1 block text-xs font-medium text-console-muted">
                                              Item name
                                            </label>
                                            <input
                                              type="text"
                                              value={editItemName}
                                              autoComplete="off"
                                              onChange={(e) => handleEditItemNameChange(e.target.value)}
                                              onFocus={() => setShowEditSuggestions(true)}
                                              onBlur={() =>
                                                setTimeout(() => setShowEditSuggestions(false), 150)
                                              }
                                              className="w-full rounded-lg border border-console-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                                            />
                                            {showEditSuggestions && editItemSuggestions.length > 0 && (
                                              <div className="absolute z-20 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-console-border bg-white shadow-console-lg">
                                                {editItemSuggestions.map((s) => (
                                                  <button
                                                    type="button"
                                                    key={s._id}
                                                    onMouseDown={() => {
                                                      setEditItemName(s.name);
                                                      if (s.category) setEditItemCategory(s.category);
                                                      setShowEditSuggestions(false);
                                                    }}
                                                    className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-brand-50"
                                                  >
                                                    <span>{s.name}</span>
                                                    {s.category && (
                                                      <span className="text-xs text-console-muted">
                                                        {s.category}
                                                      </span>
                                                    )}
                                                  </button>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                          <div>
                                            <label className="mb-1 block text-xs font-medium text-console-muted">
                                              Category
                                            </label>
                                            <select
                                              value={
                                                PURCHASE_CATEGORIES.includes(editItemCategory)
                                                  ? editItemCategory
                                                  : editItemCategory
                                                    ? "Other"
                                                    : ""
                                              }
                                              onChange={(e) => setEditItemCategory(e.target.value)}
                                              className="w-full rounded-lg border border-console-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                                            >
                                              <option value="">Select category</option>
                                              {PURCHASE_CATEGORIES.filter((c) => c !== "Other").map((c) => (
                                                <option key={c} value={c}>
                                                  {c}
                                                </option>
                                              ))}
                                              <option value="Other">Other</option>
                                            </select>
                                            {(editItemCategory === "Other" ||
                                              (editItemCategory &&
                                                !PURCHASE_CATEGORIES.includes(editItemCategory))) && (
                                              <input
                                                type="text"
                                                placeholder="Enter custom category..."
                                                value={editItemCategory === "Other" ? "" : editItemCategory}
                                                onChange={(e) => setEditItemCategory(e.target.value)}
                                                className="mt-2 w-full rounded-lg border border-console-border px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                                              />
                                            )}
                                          </div>
                                          <div className="mt-1 flex items-center justify-end gap-2 md:col-span-2">
                                            <button
                                              type="button"
                                              onClick={cancelEditPurchaseItem}
                                              disabled={savingItemEdit}
                                              className="rounded-lg border border-console-border px-3 py-1.5 text-sm text-console-muted hover:bg-console-bg disabled:opacity-50"
                                            >
                                              Cancel
                                            </button>
                                            <button
                                              type="button"
                                              onClick={saveEditPurchaseItem}
                                              disabled={savingItemEdit}
                                              className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm text-white hover:bg-brand-800 disabled:opacity-50"
                                            >
                                              {savingItemEdit ? "Saving..." : "Save"}
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex flex-1 items-center gap-2">
                                          <div>
                                            <div className="text-sm font-medium text-console-text">{item.name}</div>
                                            <div className="text-xs text-console-muted">
                                              {item.category} • {item.unit}
                                            </div>
                                          </div>
                                          {canEditItem && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                startEditPurchaseItem(
                                                  purchase._id,
                                                  itemIndex,
                                                  item.name,
                                                  item.category,
                                                )
                                              }
                                              className="rounded p-1 text-console-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
                                              title="Edit item name/category"
                                            >
                                              <Edit2 size={14} />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                      {!isEditingThisItem && (
                                        <div className="flex items-center gap-6 text-right">
                                          <div>
                                            <div className="text-xs text-console-muted">Qty</div>
                                            <div className="text-sm font-semibold text-console-text">
                                              {item.quantity} {item.unit}
                                            </div>
                                          </div>
                                          <div>
                                            <div className="text-xs text-console-muted">Unit price</div>
                                            <div className="text-sm font-medium text-console-text">
                                              ₹{formatDecimal(parseFloat(item.price))}
                                            </div>
                                          </div>
                                          <div className="text-base font-bold text-success-700">
                                            ₹{formatDecimal(parseFloat(item.totalAmount))}
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                {itemsToShow.length === 0 && (
                                  <p className="text-sm text-console-muted">
                                    No matching items found in this purchase.
                                  </p>
                                )}
                              </div>

                              {parseFloat(purchase.transportationFee || 0) > 0 && (
                                <div className="mt-5 flex items-center justify-between rounded-xl border border-warning-200 bg-warning-50 p-4">
                                  <div className="flex items-center gap-3">
                                    <DollarSign size={18} className="text-warning-600" />
                                    <span className="text-sm font-medium text-warning-800">
                                      Transportation fee (recorded as miscellaneous service)
                                    </span>
                                  </div>
                                  <span className="text-lg font-semibold text-warning-800">
                                    ₹
                                    {formatDecimal(parseFloat(purchase.transportationFee || 0))}
                                  </span>
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={ShoppingCart}
              title={purchaseSearchQuery.trim() ? "No purchases match the search" : "No purchases found"}
              description={
                purchaseSearchQuery.trim()
                  ? "Try a different search term."
                  : "Purchases recorded for this site will appear here."
              }
            />
          )}
        </SectionCard>
      )}

      {selectedTab === "stocks" && (
        <div id="site-stocks-tab-section" className="scroll-mt-6">
          <SectionCard>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
              <Package size={20} className="text-brand-600" />
              Stocks
            </h2>
            {canManageStocks && (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setIsRequestTransferModalOpen(true)}>
                  Request transfer
                </Button>
                <Button size="sm" onClick={() => setIsLogUsageModalOpen(true)}>
                  Log usage
                </Button>
              </div>
            )}
          </div>

          {stocks.length > 0 && (
            <div className="mb-5">
              <div className="relative max-w-sm">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-console-muted" size={15} />
                <input
                  type="text"
                  placeholder="Search stock items..."
                  value={stockSearchQuery}
                  onChange={(e) => setStockSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-console-border py-2.5 pl-10 pr-4 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              {stockSearchQuery.trim() && (
                <p className="mt-2 text-sm text-console-muted">
                  Found {filteredStocks.length} matching stock items.
                </p>
              )}
            </div>
          )}

          {(() => {
            const lowStocks = stocks.filter(
              (s) => s.quantity <= (s.lowStockThreshold ?? 10),
            );
            const outStocks = lowStocks.filter((s) => s.quantity <= 0);
            if (lowStocks.length === 0) return null;
            return (
              <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50/90 p-3.5 text-xs text-amber-900">
                <BellRing size={18} className="mt-0.5 shrink-0 text-amber-600 animate-pulse" />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <strong className="font-semibold text-amber-950">Site Low Stock Alert</strong>
                    <Badge variant={outStocks.length > 0 ? "error" : "warning"}>
                      {lowStocks.length} item{lowStocks.length !== 1 ? "s" : ""} below threshold
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-amber-800">
                    {outStocks.length > 0 && (
                      <span className="mr-2 font-semibold text-rose-700">
                        • {outStocks.length} completely depleted
                      </span>
                    )}
                    Reorder supplies soon to prevent construction downtime. Automated cron checks verify stock levels daily.
                  </p>
                  {canAddPurchase && lowStocks.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleQuickReorder(lowStocks[0])}
                        className="text-xs py-1 px-3 bg-amber-800 hover:bg-amber-900 text-white border-none shadow-xs"
                      >
                        <ShoppingCart size={13} />
                        <span>Reorder {lowStocks[0].name} (Add Purchase)</span>
                      </Button>
                      {lowStocks.length > 1 && (
                        <span className="text-[11px] text-amber-800 font-medium">
                          + {lowStocks.length - 1} more low item{lowStocks.length - 1 !== 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {stocks.length === 0 ? (
            <EmptyState icon={Package} title="No stock recorded for this site" />
          ) : filteredStocks.length === 0 ? (
            <EmptyState icon={Package} title="No stock items match the search" />
          ) : (
            <div className="overflow-x-auto rounded-console border border-console-border">
              <table className="min-w-full divide-y divide-console-border">
                <thead className="bg-console-bg">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Item</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Quantity</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Reorder Min</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Status</th>
                    {(canManageStocks || canAddPurchase) && (
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-console-muted">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-console-border bg-white">
                  {filteredStocks.map((stock: any) => {
                    const thresh = stock.lowStockThreshold ?? 10;
                    const isOut = stock.quantity <= 0;
                    const isLow = stock.quantity <= thresh;
                    const isItemHighlighted = highlightedItemId === stock._id;
                    return (
                      <tr
                        key={stock._id}
                        id={`highlight-${stock._id}`}
                        className={cn(
                          "transition-all duration-700",
                          isItemHighlighted
                            ? "bg-amber-100/90 font-semibold ring-2 ring-amber-400"
                            : "hover:bg-console-bg",
                        )}
                      >
                        <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-console-text">
                          {stock.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text">
                          <span className="font-semibold">{stock.quantity}</span> {stock.unit}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-muted">
                          <span className="font-medium text-console-text">{thresh}</span> {stock.unit}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5">
                          <Badge variant={isOut ? "error" : isLow ? "warning" : "success"}>
                            {isOut ? "Out of stock" : isLow ? `Low stock (≤${thresh})` : "In stock"}
                          </Badge>
                        </td>
                        {(canManageStocks || canAddPurchase) && (
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              {canAddPurchase && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickReorder(stock)}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors shadow-2xs",
                                    isLow
                                      ? "bg-amber-600 text-white hover:bg-amber-700"
                                      : "border border-console-border bg-white text-console-text hover:bg-console-bg"
                                  )}
                                  title="Submit purchase to replenish stock"
                                >
                                  <ShoppingCart size={12} />
                                  <span>Reorder</span>
                                </button>
                              )}
                              {canManageStocks && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingStockThreshold({
                                      id: stock._id,
                                      name: stock.name,
                                      unit: stock.unit,
                                      currentThreshold: thresh,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-console-border bg-white px-2.5 py-1 text-xs font-medium text-console-text hover:bg-console-bg"
                                  title="Set reorder threshold minimum"
                                >
                                  <Sliders size={12} /> Set min
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
        </div>
      )}

      {selectedTab === "miscellaneous" && (
        <SectionCard>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
              <Wrench size={20} className="text-brand-600" />
              Miscellaneous expenses
            </h2>
            {canAddMiscellaneous && (
              <Button size="sm" onClick={() => setIsAddMiscellaneousModalOpen(true)}>
                <Plus size={15} /> Add expense
              </Button>
            )}
          </div>

          <div className="mb-5">
            <div className="relative max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-console-muted" size={15} />
              <input
                type="text"
                placeholder="Search expenses..."
                value={miscSearchQuery}
                onChange={(e) => setMiscSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-console-border py-2.5 pl-10 pr-4 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>
            {miscSearchQuery.trim() && (
              <p className="mt-2 text-sm text-console-muted">
                Found {filteredMiscExpenses.length} matching expenses.
              </p>
            )}
          </div>

          {filteredMiscExpenses.length > 0 ? (
            <div className="overflow-x-auto rounded-console border border-console-border">
              <table className="min-w-full divide-y divide-console-border">
                <thead className="bg-console-bg">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Date</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Category</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Name</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Amount</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Tip</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Total</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-console-muted">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-console-border bg-white">
                  {filteredMiscExpenses.map((exp: any) => (
                    <tr key={exp._id}>
                      <td
                        className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {editingMiscDateId === exp._id ? (
                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="date"
                              value={editMiscDateValue}
                              onChange={(e) => setEditMiscDateValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  saveEditMiscDate();
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelEditMiscDate();
                                }
                              }}
                              disabled={isSavingMiscDate}
                              className="rounded-md border border-console-border bg-white px-2 py-1 text-xs text-console-text focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                saveEditMiscDate();
                              }}
                              disabled={isSavingMiscDate}
                              className="rounded p-1 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                              title="Save date"
                            >
                              <Check size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                cancelEditMiscDate();
                              }}
                              disabled={isSavingMiscDate}
                              className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                              title="Cancel"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 group">
                            <span>{formatDate(exp.date)}</span>
                            {canEditDate && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditMiscDate(exp);
                                }}
                                className="rounded p-1 text-console-muted hover:text-brand-700 hover:bg-brand-50 transition-colors"
                                title="Edit date"
                              >
                                <Edit2 size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-sm capitalize text-console-text">
                        {editingMiscId === exp._id ? (
                          <select
                            value={editMiscCategory}
                            onChange={(e) => setEditMiscCategory(e.target.value)}
                            className="rounded-md border border-console-border px-2 py-1 text-sm capitalize focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          >
                            {MISC_EXPENSE_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        ) : (
                          exp.category
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text">
                        {editingMiscId === exp._id ? (
                          <input
                            type="text"
                            value={editMiscName}
                            onChange={(e) => setEditMiscName(e.target.value)}
                            className="rounded-md border border-console-border px-2 py-1 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          />
                        ) : (
                          exp.name
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text">
                        ₹{formatNumber(exp.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm text-console-text">
                        ₹{formatNumber(exp.tip || 0)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-sm font-medium text-console-text">
                        ₹{formatNumber(exp.amount + (exp.tip || 0))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <Badge variant={exp.status === "verified" ? "success" : "warning"}>
                          {exp.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          {editingMiscId === exp._id ? (
                            <>
                              <button
                                type="button"
                                onClick={saveEditMiscExpense}
                                disabled={savingMiscEdit}
                                className="rounded-md bg-brand-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-800 disabled:opacity-50"
                              >
                                {savingMiscEdit ? "Saving..." : "Save"}
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditMiscExpense}
                                disabled={savingMiscEdit}
                                className="rounded-md border border-console-border px-2.5 py-1 text-xs text-console-muted hover:bg-console-bg disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              {(userType === "admin" ||
                                exp.addedBy?._id === user?.id ||
                                exp.addedBy === user?.id) && (
                                <button
                                  type="button"
                                  onClick={() => startEditMiscExpense(exp)}
                                  className="rounded p-1 text-console-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
                                  title="Edit name/category"
                                >
                                  <Edit2 size={14} />
                                </button>
                              )}
                              {userType === "admin" && exp.status === "pending" && (
                                <button
                                  type="button"
                                  onClick={() => handleVerifyMiscellaneous(exp._id)}
                                  disabled={verifyingMiscIds.has(exp._id)}
                                  className="rounded-md bg-brand-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {verifyingMiscIds.has(exp._id) ? "Verifying..." : "Verify"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/${userType === "siteManager" ? "siteManager" : "admin"}/miscellaneous-expenses/${exp._id}`
                                  )
                                }
                                className="rounded p-1 text-console-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
                                title="View full expense details page"
                              >
                                <ExternalLink size={14} />
                              </button>
                              {(userType === "admin" || exp.status === "pending") && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteMiscTarget(exp)}
                                  className="rounded p-1 text-console-muted transition-colors hover:bg-danger-50 hover:text-danger-700"
                                  title={
                                    exp.status === "verified"
                                      ? "Delete verified expense (reversal)"
                                      : "Delete unverified expense"
                                  }
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        {exp.notes && (
                          <p className="mt-1 flex items-center gap-2 text-xs text-console-muted">
                            Notes:{" "}
                            {exp.notes === "from purchase" && exp.purchaseId ? (
                              <span
                                className="inline-flex cursor-help items-center gap-1 underline decoration-dotted transition-colors hover:text-brand-700"
                                title={`Purchase ID: ${exp.purchaseId._id}\nAmount: ₹${formatNumber(exp.purchaseId.totalAmount)}\nDate: ${formatDate(exp.purchaseId.date)}`}
                              >
                                from purchase
                                <span className="rounded-full bg-info-100 px-1.5 py-0.5 font-mono text-[10px] text-info-700">
                                  ID
                                </span>
                              </span>
                            ) : (
                              exp.notes
                            )}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Wrench}
              title={
                miscSearchQuery.trim()
                  ? "No expenses match the search"
                  : "No miscellaneous expenses found"
              }
            />
          )}
        </SectionCard>
      )}

      {selectedTab === "documents" && (
        <div id="site-documents-tab-section" className="scroll-mt-6">
          <SectionCard>
          {/* Header & Quick Actions */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2.5 text-base font-semibold text-console-text">
                <FileText size={20} className="text-brand-600" />
                <span>Documents &amp; Contracts</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {allDocuments.length}
                </span>
                {pendingDocumentsCount > 0 && (
                  <span className="flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    <Clock size={11} className="text-amber-600" />
                    {pendingDocumentsCount} awaiting sign-off
                  </span>
                )}
              </h2>
              <p className="mt-1 text-sm text-console-muted">
                Track blueprints, engineering documents, client contracts, and version revisions
              </p>
            </div>

            <div className="flex items-center gap-2">
              {allDocuments.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={downloadSiteDocumentsZip}
                  title="Download all documents as ZIP"
                >
                  <Download size={14} /> Download ZIP
                </Button>
              )}

              {canUploadDocuments && (
                <label className={cn(
                  "cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors",
                  documentCategoryTab === "client"
                    ? "bg-indigo-600 hover:bg-indigo-700"
                    : "bg-brand-700 hover:bg-brand-800",
                )}>
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleUpload(site.id, e.target.files[0], documentCategoryTab);
                      }
                    }}
                  />
                  <Upload size={14} />
                  <span>
                    {documentCategoryTab === "client" ? "Upload Client Document" : "Upload Site Document"}
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Classification Navigation Tabs */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {[
                { id: "site" as const, label: "Site Documentation", count: siteDocumentsCount },
                { id: "client" as const, label: "Client Documentation", count: clientDocumentsCount },
              ].map((tab) => {
                const isActive = documentCategoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDocumentCategoryTab(tab.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs transition-all",
                      isActive
                        ? "bg-white text-brand-700 font-semibold shadow-xs"
                        : "text-slate-600 hover:text-slate-900 font-medium",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                        isActive ? "bg-brand-50 text-brand-700" : "bg-slate-200 text-slate-600",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Status Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all" as const, label: "All" },
                { id: "pending_signature" as const, label: "Pending Sign-off", count: pendingDocumentsCount },
                { id: "signed" as const, label: "Signed", count: signedDocumentsCount },
                { id: "draft" as const, label: "Draft" },
                { id: "rejected" as const, label: "Rejected" },
              ].map((pill) => {
                const isActive = documentStatusFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setDocumentStatusFilter(pill.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs transition-colors",
                      isActive
                        ? "bg-brand-700 text-white font-medium shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 font-normal",
                    )}
                  >
                    {pill.label}
                    {pill.count !== undefined && pill.count > 0 && (
                      <span
                        className={cn(
                          "ml-1 rounded-full px-1 text-[10px] font-bold",
                          isActive ? "bg-brand-800 text-white" : "bg-slate-200 text-slate-700",
                        )}
                      >
                        {pill.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Input Bar */}
          <div className="mb-5">
            <div className="relative max-w-sm">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-console-muted" size={15} />
              <input
                type="text"
                placeholder="Search by name, uploader, phase, notes..."
                value={documentSearchQuery}
                onChange={(e) => setDocumentSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-console-border py-2.5 pl-10 pr-8 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
              {documentSearchQuery && (
                <button
                  type="button"
                  onClick={() => setDocumentSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-console-muted hover:text-console-text"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {documentSearchQuery.trim() && (
              <p className="mt-2 text-sm text-console-muted">
                Found {filteredDocuments.length} matching {filteredDocuments.length === 1 ? "document" : "documents"}.
              </p>
            )}
          </div>

          {/* Document Cards List */}
          {allDocuments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center bg-slate-50/40">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 mb-3">
                <FileText size={24} />
              </div>
              <h4 className="text-sm font-semibold text-slate-800">No documents uploaded yet</h4>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                Keep site blueprints, contractor agreements, and milestone approval documents organized with version history.
              </p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-6 text-center bg-slate-50/30">
              <p className="text-xs text-slate-600 font-medium">No documents match the selected filters or search.</p>
              <button
                type="button"
                onClick={() => {
                  setDocumentSearchQuery("");
                  setDocumentCategoryTab("site");
                  setDocumentStatusFilter("all");
                }}
                className="mt-2 text-xs font-semibold text-brand-700 hover:underline"
              >
                Clear all filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDocuments.map((doc: any) => {
                const isSigned = doc.status === "signed";
                const isPending = doc.status === "pending_signature";
                const isRejected = doc.status === "rejected";

                const currentUserId = user?.id || (user as any)?._id;
                const docUploaderId =
                  doc.uploadedBy?.id || (typeof doc.uploadedBy === "string" ? doc.uploadedBy : undefined);
                const isUploader = Boolean(
                  currentUserId && docUploaderId && String(currentUserId) === String(docUploaderId),
                );

                // Check if current user is the requested signer
                const isRequestedSigner = Boolean(
                  doc.signRequests?.some((sr: any) => {
                    const targetUserId =
                      typeof sr.requestedTo === "object"
                        ? sr.requestedTo?._id || sr.requestedTo?.id
                        : sr.requestedTo;
                    if (currentUserId && targetUserId && String(currentUserId) === String(targetUserId)) {
                      return true;
                    }
                    const targetRole = sr.requestedRole || sr.role;
                    if (targetRole) {
                      const normalizedTarget = targetRole.toLowerCase();
                      const normalizedUserRole = (userType || (user as any)?.role || "").toLowerCase();
                      return (
                        normalizedTarget === normalizedUserRole ||
                        (normalizedTarget === "client" && normalizedUserRole === "client") ||
                        (normalizedTarget === "sitemanager" && normalizedUserRole === "sitemanager") ||
                        (normalizedTarget === "architect" && normalizedUserRole === "architect") ||
                        (normalizedTarget === "admin" && normalizedUserRole === "admin")
                      );
                    }
                    return false;
                  }) ||
                    (doc.status === "pending_signature" &&
                      doc.category === "client" &&
                      (userType === "client" || (user as any)?.role === "client")),
                );

                const showSignButton = !isSigned && (isUploader || isRequestedSigner);
                const showRejectButton =
                  !isSigned &&
                  !isUploader &&
                  (isRequestedSigner || userType === "admin" || userType === "siteManager");

                const firstReq = doc.signRequests?.[0];
                const reqRole =
                  firstReq?.requestedRole ||
                  firstReq?.role ||
                  (doc.category === "client" ? "Client" : "Required Signer");
                const reqPerson =
                  typeof firstReq?.requestedTo === "object" && firstReq?.requestedTo?.name
                    ? ` (${firstReq.requestedTo.name})`
                    : "";
                const reqMsg = firstReq?.message;

                const ext = (doc.name || "").split(".").pop()?.toUpperCase() || "DOC";

                const isItemHighlighted =
                  highlightedItemId === doc.id ||
                  highlightedItemId === doc._id;

                return (
                  <div
                    key={doc.id || doc._id}
                    id={`highlight-${doc._id || doc.id}`}
                    className={cn(
                      "flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 rounded-xl border p-3.5 shadow-xs transition-all duration-700",
                      isItemHighlighted
                        ? "ring-4 ring-brand-500/60 border-brand-400 bg-brand-50/80 shadow-2xl scale-[1.015]"
                        : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      {/* File Icon Badge */}
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[10px] font-bold">
                        {ext.slice(0, 4)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900" title={doc.name}>
                            {doc.name}
                          </p>

                          {/* Version Badge Button -> Opens history modal */}
                          <button
                            type="button"
                            onClick={() => {
                              setDocumentModalInitialTab("history");
                              setSelectedDocForVersions(doc);
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 hover:bg-slate-200/80 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-700 transition-colors cursor-pointer"
                            title="Click to view revision history"
                          >
                            <History size={11} className="text-slate-500" />
                            v{doc.version || 1}
                            {doc.versions && doc.versions.length > 0 && (
                              <span className="text-[10px] text-slate-500 font-normal">
                                ({doc.versions.length + 1} revs)
                              </span>
                            )}
                          </button>

                          {/* Clickable Status Badge with Floating Popover */}
                          <div className="relative inline-block">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveStatusPopoverId(
                                  activeStatusPopoverId === (doc.id || doc._id)
                                    ? null
                                    : doc.id || doc._id
                                );
                              }}
                              title="Click to view sign-off details"
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-all cursor-pointer hover:shadow-xs focus:outline-none focus:ring-2 focus:ring-offset-1",
                                isSigned
                                  ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80 focus:ring-emerald-400"
                                  : isPending
                                  ? "bg-amber-100 text-amber-900 hover:bg-amber-200/80 focus:ring-amber-400"
                                  : isRejected
                                  ? "bg-rose-100 text-rose-900 hover:bg-rose-200/80 focus:ring-rose-400"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 focus:ring-slate-400",
                                activeStatusPopoverId === (doc.id || doc._id) && "ring-2 ring-offset-1"
                              )}
                            >
                              {isSigned ? (
                                <>
                                  <CheckCircle2 size={11} className="text-emerald-600" /> Signed
                                </>
                              ) : isPending ? (
                                <>
                                  <Clock size={11} className="text-amber-600" /> Pending Sign-off
                                </>
                              ) : isRejected ? (
                                <>
                                  <XCircle size={11} className="text-rose-600" /> Rejected
                                </>
                              ) : (
                                "Draft"
                              )}
                            </button>

                            {/* Floating Popover on Click */}
                            {activeStatusPopoverId === (doc.id || doc._id) && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={cn(
                                  "absolute left-0 top-full mt-1.5 z-30 w-72 sm:w-80 rounded-xl border p-3 shadow-xl text-xs transition-all",
                                  isSigned
                                    ? "border-emerald-200 bg-emerald-50/95 text-emerald-950"
                                    : isPending
                                    ? "border-amber-200 bg-amber-50/95 text-amber-950"
                                    : isRejected
                                    ? "border-rose-200 bg-rose-50/95 text-rose-950"
                                    : "border-slate-200 bg-white text-slate-800"
                                )}
                              >
                                <div className="flex items-start justify-between gap-2 mb-1.5 pb-1 border-b border-black/5 font-semibold">
                                  <span className="flex items-center gap-1.5">
                                    {isSigned && <CheckCircle2 size={13} className="text-emerald-600" />}
                                    {isPending && <Clock size={13} className="text-amber-600" />}
                                    {isRejected && <XCircle size={13} className="text-rose-600" />}
                                    {isSigned
                                      ? "Signature Details"
                                      : isPending
                                      ? "Sign-off Request"
                                      : isRejected
                                      ? "Rejection Details"
                                      : "Document Status"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setActiveStatusPopoverId(null)}
                                    className="text-slate-400 hover:text-slate-600 p-0.5 rounded"
                                  >
                                    <X size={12} />
                                  </button>
                                </div>

                                {isSigned && doc.signature && (
                                  <div className="space-y-1">
                                    <p>
                                      Signed by <strong>{doc.signature.signerName}</strong> ({doc.signature.signerRole})
                                    </p>
                                    <p className="text-[11px] opacity-80">
                                      Date: {formatDate(doc.signature.signedAt)}
                                    </p>
                                    {doc.signature.comments && (
                                      <p className="mt-1 rounded bg-emerald-100/60 p-1.5 text-[11px] italic">
                                        "{doc.signature.comments}"
                                      </p>
                                    )}
                                  </div>
                                )}

                                {isPending && (
                                  <div className="space-y-1">
                                    <p>
                                      <strong>Required Signer:</strong>{" "}
                                      <span className="capitalize">{reqRole}</span>
                                      {reqPerson}
                                    </p>
                                    {reqMsg ? (
                                      <p className="mt-1 rounded bg-amber-100/60 p-1.5 text-[11px] italic">
                                        "{reqMsg}"
                                      </p>
                                    ) : (
                                      <p className="text-[11px] opacity-80">
                                        Awaiting formal sign-off approval from the designated signer.
                                      </p>
                                    )}
                                  </div>
                                )}

                                {isRejected && (
                                  <div className="space-y-1">
                                    <p>
                                      <strong>Rejection reason:</strong>{" "}
                                      {doc.rejectionReason || "No reason provided."}
                                    </p>
                                  </div>
                                )}

                                {!isSigned && !isPending && !isRejected && (
                                  <p className="text-[11px] opacity-80">
                                    This document is currently saved as a draft. Click "Sign / Request" to submit for approval.
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{(doc.size / 1024).toFixed(1)} KB</span>
                          <span>•</span>
                          <User size={11} className="text-slate-400" />
                          <span>
                            Uploaded by: <strong>{doc.uploadedBy?.name || "Member"}</strong>
                          </span>
                          <span>•</span>
                          <Calendar size={11} className="text-slate-400" />
                          <span>{formatDate(doc.uploadDate)}</span>
                          {doc.phaseName && (
                            <>
                              <span>•</span>
                              <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700">
                                Phase: {doc.phaseName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setDocumentModalInitialTab("history");
                          setSelectedDocForVersions(doc);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
                        title="View revision history"
                      >
                        <History size={13} className="text-slate-500" />
                        <span>History</span>
                      </button>

                      {canUploadDocuments && (
                        <button
                          type="button"
                          onClick={() => {
                            setDocumentModalInitialTab("new_version");
                            setSelectedDocForVersions(doc);
                          }}
                          className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
                          title="Upload revised version of this document"
                        >
                          <Upload size={13} className="text-slate-500" />
                          <span>New Version</span>
                        </button>
                      )}

                      {showSignButton && (
                        <button
                          type="button"
                          onClick={() => setSelectedDocForSign(doc)}
                          className="flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-800 transition-colors"
                          title="Sign Document"
                        >
                          <PenTool size={13} />
                          <span>Sign</span>
                        </button>
                      )}

                      {showRejectButton && (
                        <button
                          type="button"
                          onClick={() => setSelectedDocForReject(doc)}
                          className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 shadow-xs hover:bg-rose-100 transition-colors"
                          title="Reject Document"
                        >
                          <XCircle size={13} />
                          <span>Reject</span>
                        </button>
                      )}

                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                        title="View / Download file"
                      >
                        <Download size={13} className="text-slate-500" />
                        <span>View</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
        </div>
      )}

      {selectedTab === "media" && (
        <div id="site-media-tab-section" className="scroll-mt-6">
          <SiteMediaTab
            siteId={site.id}
            siteName={site.name}
            userType={userType}
          />
        </div>
      )}

      {isAddPurchaseModalOpen && (
        <AddPurchaseModal
          siteId={siteId!}
          isAdmin={userType === "admin"}
          initialItem={reorderInitialItem || undefined}
          onClose={() => {
            setIsAddPurchaseModalOpen(false);
            setReorderInitialItem(null);
            if (selectedTab === "purchases") fetchPurchases();
            fetchStocks();
          }}
        />
      )}

      {isRequestTransferModalOpen && (
        <RequestTransferModal
          isOpen={isRequestTransferModalOpen}
          onClose={() => setIsRequestTransferModalOpen(false)}
          onSubmit={handleRequestTransfer}
          sites={sites}
          stocks={stocks}
          allowedToSites={sites.map((s) => s.id)}
        />
      )}

      {isLogUsageModalOpen && (
        <LogUsageModal
          isOpen={isLogUsageModalOpen}
          onClose={() => setIsLogUsageModalOpen(false)}
          onSubmit={handleLogUsage}
          sites={sites}
          stocks={stocks}
        />
      )}

      {isModalOpen && currentRole && (
        <SelectUserModal
          role={currentRole}
          excludedIds={
            currentRole === "siteManager"
              ? site.siteManagers.map((m) => m.id)
              : site.architects.map((a) => a.id)
          }
          onSelect={(selectedUser: any) => handleAddTeamMember(selectedUser, currentRole)}
          onClose={() => setIsModalOpen(false)}
        />
      )}

      {isMarkAttendanceModalOpen && (
        <MarkAttendanceModal
          siteId={siteId!}
          onClose={() => setIsMarkAttendanceModalOpen(false)}
          onAttendanceMarked={fetchAttendance}
        />
      )}

      {selectedDate && (
        <AttendanceByDay
          selectedDate={selectedDate}
          selectedDayAttendance={selectedDayAttendance}
          formatDate={formatDate}
          onClose={() => setSelectedDate(null)}
        />
      )}

      <AddMiscellaneousExpenseModal
        isOpen={isAddMiscellaneousModalOpen}
        siteId={siteId!}
        isAdmin={userType === "admin"}
        onClose={() => {
          setIsAddMiscellaneousModalOpen(false);
          if (selectedTab === "miscellaneous") fetchMiscellaneousExpenses();
        }}
      />

      <TransactionsModal
        isOpen={isTransactionsModalOpen}
        transactions={site.transactions || []}
        onClose={() => setIsTransactionsModalOpen(false)}
      />

      {isCompleteModalOpen && (
        <CompleteSiteModal
          isOpen={isCompleteModalOpen}
          onClose={() => setIsCompleteModalOpen(false)}
          onConfirm={handleMarkAsCompleted}
          downloadSiteDocuments={downloadSiteDocumentsZip}
          downloadPurchaseBills={downloadPurchaseBillsZip}
        />
      )}

      {isConvertModalOpen && (
        <ConvertToPortfolioModal
          isOpen={isConvertModalOpen}
          onClose={() => setIsConvertModalOpen(false)}
          site={site}
          onConverted={() => {
            getProjectBySiteId(siteId!).then(setLinkedPortfolioProject);
          }}
        />
      )}

      {isClientPaymentsModalOpen && (
        <ClientPaymentsModal
          siteId={siteId!}
          onClose={() => setIsClientPaymentsModalOpen(false)}
          onPaymentChanged={() => {
            getSiteDetails(siteId!).then((updated) => setSite(updated as ExtendedSite));
          }}
        />
      )}

      {selectedDocForVersions && (
        <DocumentVersionsModal
          isOpen={Boolean(selectedDocForVersions)}
          onClose={() => setSelectedDocForVersions(null)}
          siteId={site.id}
          document={selectedDocForVersions}
          sitePhases={site.phases}
          canUploadVersion={canUploadDocuments}
          initialTab={documentModalInitialTab}
          canSign={Boolean(
            !selectedDocForVersions.signature &&
            (
              (user?.id && selectedDocForVersions.uploadedBy?.id && String(user.id) === String(selectedDocForVersions.uploadedBy.id)) ||
              selectedDocForVersions.signRequests?.some((sr: any) => {
                const targetUserId = typeof sr.requestedTo === "object" ? (sr.requestedTo?._id || sr.requestedTo?.id) : sr.requestedTo;
                if (user?.id && targetUserId && String(user.id) === String(targetUserId)) return true;
                const targetRole = (sr.requestedRole || sr.role || "").toLowerCase();
                const userRole = (userType || "").toLowerCase();
                return targetRole === userRole;
              }) ||
              (selectedDocForVersions.status === "pending_signature" && selectedDocForVersions.category === "client" && userType === "client")
            )
          )}
          canReject={Boolean(
            !selectedDocForVersions.signature &&
            !(user?.id && selectedDocForVersions.uploadedBy?.id && String(user.id) === String(selectedDocForVersions.uploadedBy.id)) &&
            (
              userType === "admin" ||
              userType === "siteManager" ||
              selectedDocForVersions.signRequests?.some((sr: any) => {
                const targetUserId = typeof sr.requestedTo === "object" ? (sr.requestedTo?._id || sr.requestedTo?.id) : sr.requestedTo;
                if (user?.id && targetUserId && String(user.id) === String(targetUserId)) return true;
                const targetRole = (sr.requestedRole || sr.role || "").toLowerCase();
                const userRole = (userType || "").toLowerCase();
                return targetRole === userRole;
              }) ||
              (selectedDocForVersions.status === "pending_signature" && selectedDocForVersions.category === "client" && userType === "client")
            )
          )}
          onDocumentUpdated={async () => {
            const updated = await getSiteDetails(siteId!);
            setSite(updated as ExtendedSite);
          }}
          onOpenSignModal={(doc) => {
            setSelectedDocForSign(doc);
          }}
          onOpenRejectModal={(doc) => {
            setSelectedDocForReject(doc);
          }}
        />
      )}

      {selectedDocForSign && (
        <SignDocumentModal
          isOpen={Boolean(selectedDocForSign)}
          onClose={() => setSelectedDocForSign(null)}
          siteId={site.id}
          document={selectedDocForSign}
          defaultSignerName={user?.name}
          defaultSignerRole={userType || "client"}
          onSigned={async () => {
            const updated = await getSiteDetails(siteId!);
            setSite(updated as ExtendedSite);
          }}
        />
      )}

      {selectedDocForReject && (
        <RejectDocumentModal
          isOpen={Boolean(selectedDocForReject)}
          onClose={() => setSelectedDocForReject(null)}
          siteId={site.id}
          documentId={selectedDocForReject.id || selectedDocForReject._id}
          documentName={selectedDocForReject.name}
          onSuccess={async () => {
            const updated = await getSiteDetails(siteId!);
            setSite(updated as ExtendedSite);
          }}
        />
      )}

      <Modal
        isOpen={isManualPaymentModalOpen}
        onClose={() => {
          if (isSubmittingManualPayment) return;
          setIsManualPaymentModalOpen(false);
          setManualAmount("");
          setManualNotes("");
          setManualDate(new Date().toISOString().split("T")[0]);
        }}
        title="Record Direct Client Payment"
        description="Use this when the client paid offline. The payment stays unverified until approved."
      >
        <form onSubmit={handleManualPaymentSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-console-text">Amount (₹)</label>
            <input
              type="number"
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              placeholder="Enter amount"
              step="0.01"
              autoFocus
              disabled={isSubmittingManualPayment}
              required
              className="w-full rounded-lg border border-console-border px-3.5 py-2.5 text-lg font-semibold focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-console-text">Date</label>
            <input
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              disabled={isSubmittingManualPayment}
              required
              className="w-full rounded-lg border border-console-border px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-console-text">
              Notes <span className="text-xs text-console-muted">(Optional)</span>
            </label>
            <textarea
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Any remarks..."
              rows={3}
              disabled={isSubmittingManualPayment}
              className="w-full resize-none rounded-lg border border-console-border px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:opacity-60"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmittingManualPayment}
              onClick={() => {
                if (isSubmittingManualPayment) return;
                setIsManualPaymentModalOpen(false);
                setManualAmount("");
                setManualNotes("");
                setManualDate(new Date().toISOString().split("T")[0]);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSubmittingManualPayment}
              disabled={isSubmittingManualPayment}
            >
              Record payment
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletePurchaseTarget}
        onClose={() => setDeletePurchaseTarget(null)}
        onConfirm={handleDeletePurchase}
        title="Delete purchase"
        message={
          deletePurchaseTarget?.status === "verified"
            ? "This is a verified purchase. Deleting will reverse all accounting entries (stock, expenses, source funds)."
            : "Are you sure you want to delete this unverified purchase?"
        }
        variant="danger"
        confirmText="Delete"
        isLoading={deletingPurchase}
      />

      <ConfirmDialog
        isOpen={!!deleteMiscTarget}
        onClose={() => setDeleteMiscTarget(null)}
        onConfirm={handleDeleteMiscellaneous}
        title="Delete miscellaneous expense"
        message={
          deleteMiscTarget?.status === "verified"
            ? "This expense is verified. Deleting will reverse the accounting entries."
            : "Are you sure you want to delete this unverified miscellaneous expense?"
        }
        variant="danger"
        confirmText="Delete"
        isLoading={deletingMisc}
      />

      <ConfirmDialog
        isOpen={resetPhasesConfirmOpen}
        onClose={() => setResetPhasesConfirmOpen(false)}
        onConfirm={handleResetPhases}
        title="Reset all phases"
        message="Are you sure you want to reset all phases to 'not started'? This cannot be undone."
        variant="warning"
        confirmText="Reset phases"
        isLoading={resettingPhases}
      />

      {editingStockThreshold && (
        <EditThresholdModal
          isOpen={!!editingStockThreshold}
          onClose={() => setEditingStockThreshold(null)}
          stock={editingStockThreshold}
          onSuccess={(newThreshold) => {
            setStocks((prev) =>
              prev.map((s) =>
                s._id === editingStockThreshold.id
                  ? { ...s, lowStockThreshold: newThreshold }
                  : s,
              ),
            );
          }}
        />
      )}
    </div>
  );
};

export default SiteDetail;