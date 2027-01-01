import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Filter,
  RefreshCw,
  FileSpreadsheet,
  FileDown,
  HandCoins,
  Search,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import Button from "@/components/ui/Button";
import PageLoader from "@/components/ui/PageLoader";
import EmptyState from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import { usePreferences } from "@/hooks/usePreferences";
import { privateClient } from "@/api";
import {
  ClientReceiptsReportData,
  ReportFilterParams,
  getClientReceiptsReport,
} from "@/services/reportService";
import { exportAnalyticsReportToPdf } from "./exportAnalyticsPdf";

interface ClientReceiptsReportViewProps {
  sites: Array<{
    _id: string;
    name: string;
    client?: { _id?: string; name: string };
  }>;
}

interface ClientOption {
  _id: string;
  name: string;
}

const COLORS = ["#10B981", "#3B82F6", "#F59E0B", "#8B5CF6", "#EC4899", "#06B6D4"];

const MONTHS = [
  { value: "all", label: "Full Year (All Months)" },
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const ClientReceiptsReportView: React.FC<ClientReceiptsReportViewProps> = ({
  sites,
}) => {
  const { formatNumber, formatDate } = usePreferences();
  const currentYearNum = new Date().getFullYear();

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYearNum; y >= 2024; y -= 1) {
      list.push(y);
    }
    return list;
  }, [currentYearNum]);

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [siteId, setSiteId] = useState("all");
  const [clientId, setClientId] = useState("all");
  const [status, setStatus] = useState("all");
  const [periodType, setPeriodType] = useState<"year" | "range" | "day">("year");
  const [year, setYear] = useState(String(currentYearNum));
  const [month, setMonth] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [singleDate, setSingleDate] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ClientReceiptsReportData | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const loadClients = async () => {
      const clientMap = new Map<string, string>();
      try {
        const res = await privateClient.get("/users", {
          params: { role: "client", includeDeleted: true },
        });
        if (Array.isArray(res.data)) {
          res.data.forEach(
            (c: { _id?: string; id?: string; name?: string }) => {
              const cid = c._id || c.id;
              if (cid && c.name) {
                clientMap.set(cid, c.name);
              }
            },
          );
        }
      } catch {
        // Fallback to clients referenced on sites if user directory is restricted
      }

      sites.forEach((s) => {
        if (s.client?._id && s.client?.name && !clientMap.has(s.client._id)) {
          clientMap.set(s.client._id, s.client.name);
        }
      });

      setClients(
        Array.from(clientMap.entries())
          .map(([_id, name]) => ({ _id, name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
    };

    loadClients();
  }, [sites]);

  const clientOptions = useMemo(() => {
    const merged = new Map<string, string>();
    clients.forEach((c) => merged.set(c._id, c.name));
    data?.clientSummaries.forEach((c) => {
      if (c.clientId && c.clientId !== "unknown" && !merged.has(c.clientId)) {
        merged.set(c.clientId, c.name);
      }
    });
    return Array.from(merged.entries())
      .map(([_id, name]) => ({ _id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, data?.clientSummaries]);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const params: ReportFilterParams = { siteId, clientId, status };
      if (periodType === "year") {
        params.year = year;
        if (year !== "all" && month !== "all") {
          params.month = month;
        }
      } else if (periodType === "range") {
        if (startDate) params.startDate = startDate;
        if (endDate) params.endDate = endDate;
      } else if (periodType === "day") {
        if (singleDate) params.date = singleDate;
      }

      const res = await getClientReceiptsReport(params);
      setData(res);
    } catch {
      toast.error("Failed to load client receipts report");
    } finally {
      setLoading(false);
    }
  }, [
    siteId,
    clientId,
    status,
    periodType,
    year,
    month,
    startDate,
    endDate,
    singleDate,
  ]);

  useEffect(() => {
    if (periodType === "year") {
      fetchReport();
    } else if (periodType === "range") {
      fetchReport();
    } else if (periodType === "day" && singleDate) {
      fetchReport();
    }
  }, [periodType, fetchReport, startDate, endDate, singleDate]);

  const filteredClientSummaries = useMemo(() => {
    const list = data?.clientSummaries || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.siteNames.toLowerCase().includes(q),
    );
  }, [data, searchTerm]);

  const filteredReceipts = useMemo(() => {
    const list = data?.receipts || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.clientName.toLowerCase().includes(q) ||
        r.clientEmail.toLowerCase().includes(q) ||
        r.clientPhone.toLowerCase().includes(q) ||
        r.siteName.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q),
    );
  }, [data, searchTerm]);

  const pieData = useMemo(
    () =>
      (data?.siteBreakdown || [])
        .map((s) => ({
          name: s.siteName,
          value:
            status === "verified"
              ? s.verifiedAmount
              : status === "pending"
                ? s.pendingAmount
                : s.totalAmount,
        }))
        .filter((s) => s.value > 0),
    [data, status],
  );

  const periodDescription = useMemo(() => {
    if (periodType === "year") {
      if (year === "all") return "All Years";
      if (month !== "all") {
        const mLabel = MONTHS.find((m) => m.value === month)?.label || month;
        return `${mLabel} ${year}`;
      }
      return `Year ${year}`;
    }
    if (periodType === "range") {
      if (startDate && endDate) return `${startDate} to ${endDate}`;
      if (startDate) return `From ${startDate}`;
      if (endDate) return `Up to ${endDate}`;
      return "All Dates";
    }
    return singleDate || "Single Day";
  }, [periodType, year, month, startDate, endDate, singleDate]);

  const filePeriodSlug = useMemo(
    () => periodDescription.replace(/[^a-zA-Z0-9_-]+/g, "_"),
    [periodDescription],
  );

  const exportExcel = () => {
    if (!data) return;
    try {
      const workbook = XLSX.utils.book_new();

      const summaryRows = filteredClientSummaries.map((c) => ({
        "Client Name": c.name,
        Email: c.email || "-",
        Phone: c.phone || "-",
        Sites: c.siteNames || "-",
        "Receipts Count": c.receiptCount,
        "Verified Received (₹)": c.verifiedAmount,
        "Pending Verification (₹)": c.pendingAmount,
        "Total Amount (₹)": c.totalAmount,
        "Last Receipt Date": c.lastReceiptDate ? formatDate(c.lastReceiptDate) : "-",
      }));
      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      XLSX.utils.book_append_sheet(workbook, wsSummary, "Client Summaries");

      const receiptRows = filteredReceipts.map((r) => ({
        Date: r.date ? formatDate(r.date) : "-",
        Client: r.clientName,
        Site: r.siteName,
        "Amount (₹)": r.amount,
        Status: r.status === "verified" ? "Verified" : "Pending",
        "Verified By": r.verifiedByName || "-",
        Notes: r.notes || "-",
      }));
      const wsReceipts = XLSX.utils.json_to_sheet(receiptRows);
      XLSX.utils.book_append_sheet(workbook, wsReceipts, "Client Receipts");

      XLSX.writeFile(
        workbook,
        `Client_Receipts_Report_${filePeriodSlug}_${new Date().toISOString().split("T")[0]}.xlsx`,
      );
      toast.success("Exported client receipts report to Excel");
    } catch {
      toast.error("Failed to export Excel");
    }
  };

  const handleExportPdf = async () => {
    if (!reportRef.current || !data) return;
    setIsExportingPdf(true);
    try {
      const selectedSiteName =
        siteId === "all"
          ? "All Sites"
          : sites.find((s) => s._id === siteId)?.name || siteId;
      const selectedClientName =
        clientId === "all"
          ? "All Clients"
          : clientOptions.find((c) => c._id === clientId)?.name || clientId;
      const statusLabel =
        status === "verified"
          ? "Verified Only"
          : status === "pending"
            ? "Pending Verification"
            : "All Receipts";

      await exportAnalyticsReportToPdf({
        element: reportRef.current,
        fileName: `Client_Receipts_Report_${filePeriodSlug}_${siteId}.pdf`,
        reportTitle: "Client Receipts & Collections Report",
        filterParameters: [
          { label: "Site", value: selectedSiteName },
          { label: "Client", value: selectedClientName },
          { label: "Status", value: statusLabel },
          { label: "Period", value: periodDescription },
          ...(searchTerm.trim()
            ? [{ label: "Search", value: searchTerm.trim() }]
            : []),
        ],
      });
      toast.success("Client receipts report exported to PDF");
    } catch {
      toast.error("Failed to export PDF");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const kpis = data?.kpis;

  return (
    <div ref={reportRef} className="space-y-6">
      {/* Filter Bar */}
      <div
        data-report-filters="true"
        className="rounded-console border border-console-border bg-console-bg p-4 sm:p-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-console-text">
            <Filter size={16} className="text-brand-600" />
            Client Receipts &amp; Collections Filters
          </h3>
          <div className="flex items-center gap-2" data-html2canvas-ignore="true">
            <Button variant="secondary" size="sm" onClick={fetchReport} loading={loading}>
              <RefreshCw size={14} /> Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={exportExcel}
              disabled={!data || loading}
            >
              <FileSpreadsheet size={14} className="text-success-700" /> Export Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportPdf}
              disabled={!data || loading}
              loading={isExportingPdf}
            >
              <FileDown size={14} className="text-brand-600" /> Export PDF
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Site Selector */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Site
            </label>
            <select
              value={siteId}
              onChange={(e) => setSiteId(e.target.value)}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Sites</option>
              {sites.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Client Selector */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Client
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Clients</option>
              {clientOptions.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Verification Status */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Verification Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Receipts</option>
              <option value="verified">Verified Only</option>
              <option value="pending">Pending Verification</option>
            </select>
          </div>

          {/* Period Type */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Period Type
            </label>
            <select
              value={periodType}
              onChange={(e) => {
                const nextType = e.target.value as "year" | "range" | "day";
                setPeriodType(nextType);
                if (nextType === "day" && !singleDate) {
                  setSingleDate(new Date().toISOString().split("T")[0]);
                }
              }}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="year">Year &amp; Month</option>
              <option value="range">Custom Date Range</option>
              <option value="day">Single Specific Day</option>
            </select>
          </div>

          {periodType === "year" && (
            <div className="grid grid-cols-2 gap-2 sm:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-console-muted">
                  Year
                </label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="w-full rounded-lg border border-console-border bg-white px-2.5 py-2 text-sm focus:border-brand-500 focus:outline-none"
                >
                  <option value="all">All Years</option>
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-console-muted">
                  Month
                </label>
                <select
                  value={month}
                  disabled={year === "all"}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full rounded-lg border border-console-border bg-white px-2.5 py-2 text-sm focus:border-brand-500 focus:outline-none disabled:bg-slate-100 disabled:text-console-muted"
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {periodType === "range" && (
            <div className="grid grid-cols-2 gap-2 sm:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-console-muted">
                  Start Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-console-border bg-white px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-console-muted">
                  End Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-console-border bg-white px-2.5 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {periodType === "day" && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-console-muted">
                Select Day
              </label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="w-full rounded-lg border border-console-border bg-white px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                />
                <Button size="sm" onClick={fetchReport} loading={loading}>
                  Apply
                </Button>
              </div>
            </div>
          )}

          {/* Quick Search */}
          <div className="sm:col-span-2" data-html2canvas-ignore="true">
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Search Table
            </label>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-console-muted"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by client, site, phone, or notes..."
                className="w-full rounded-lg border border-console-border bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Analyzing client receipts data" fullHeight={false} />
      ) : !data ? (
        <EmptyState
          icon={HandCoins}
          title="No client receipts data"
          description="Adjust the filters to generate the client receipts report."
        />
      ) : (
        <div className="space-y-6">
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Receipts Logged"
              value={`₹${formatNumber(kpis?.totalAmount || 0)}`}
              change={`${kpis?.totalReceipts || 0} transactions`}
              trend="neutral"
            />
            <StatCard
              label="Verified Amount Received"
              value={`₹${formatNumber(kpis?.totalVerified || 0)}`}
              change={`${kpis?.verifiedCount || 0} verified receipts`}
              trend="up"
            />
            <StatCard
              label="Pending Verification"
              value={`₹${formatNumber(kpis?.totalPending || 0)}`}
              change={`${kpis?.pendingCount || 0} awaiting review`}
              trend={(kpis?.totalPending || 0) > 0 ? "down" : "neutral"}
            />
            <StatCard
              label="Contributing Clients"
              value={kpis?.uniqueClients || 0}
              change={`Across ${data.siteBreakdown.length} sites`}
              trend="neutral"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Monthly Client Collections Bar Chart */}
            <div className="rounded-console border border-console-border bg-white p-5 lg:col-span-2">
              <div className="mb-4">
                <h4 className="font-semibold text-console-text">
                  Monthly Client Collections (Verified vs. Pending)
                </h4>
                <p className="text-xs text-console-muted">
                  Monthly payment inflow across selected filters
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.monthlyTrend}
                    margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="month" stroke="#94a3b8" fontSize={12} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={12}
                      tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                    />
                    <RechartsTooltip
                      formatter={(val: number | string) => [
                        `₹${formatNumber(Number(val))}`,
                        "",
                      ]}
                    />
                    <Legend />
                    {status !== "pending" && (
                      <Bar
                        dataKey="verified"
                        name="Verified Received"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                    )}
                    {status !== "verified" && (
                      <Bar
                        dataKey="pending"
                        name="Pending Verification"
                        fill="#F59E0B"
                        radius={[4, 4, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Collections by Site Pie Chart */}
            <div className="rounded-console border border-console-border bg-white p-5">
              <div className="mb-4">
                <h4 className="font-semibold text-console-text">
                  Collections by Site
                </h4>
                <p className="text-xs text-console-muted">
                  {status === "verified"
                    ? "Share of verified amounts per project site"
                    : status === "pending"
                      ? "Share of pending amounts per project site"
                      : "Share of total logged amounts per project site"}
                </p>
              </div>
              <div className="h-64 w-full">
                {pieData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-console-muted">
                    No site collection data
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {pieData.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={COLORS[index % COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <RechartsTooltip
                        formatter={(val: number | string) => [
                          `₹${formatNumber(Number(val))}`,
                          "",
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="mt-2 space-y-1 text-xs">
                {pieData.slice(0, 5).map((item, index) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      />
                      <span className="truncate text-console-text">{item.name}</span>
                    </span>
                    <span className="font-semibold text-console-text">
                      ₹{formatNumber(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Client Collection Summary Table */}
          <div className="overflow-hidden rounded-console border border-console-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-border bg-slate-50 px-5 py-3.5">
              <h4 className="font-semibold text-console-text">
                Client Collection Summary ({filteredClientSummaries.length})
              </h4>
              {status !== "all" && (
                <Badge variant={status === "verified" ? "success" : "warning"}>
                  {status === "verified"
                    ? "Clients with Verified Receipts"
                    : "Clients with Pending Receipts"}
                </Badge>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-console-border bg-slate-50 text-xs font-semibold uppercase text-console-muted">
                  <tr>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Sites</th>
                    <th className="px-4 py-3 text-right">Receipts</th>
                    <th className="px-4 py-3 text-right">Verified Received</th>
                    <th className="px-4 py-3 text-right">Pending</th>
                    <th className="px-4 py-3 text-right">Total Amount</th>
                    <th className="px-4 py-3">Last Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClientSummaries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-xs text-console-muted"
                      >
                        No client receipts found for this selection
                      </td>
                    </tr>
                  ) : (
                    filteredClientSummaries.map((c) => (
                      <tr key={c.clientId} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-console-text">
                            {c.name}
                          </div>
                          {(c.phone || c.email) && (
                            <div className="text-[11px] text-console-muted">
                              {c.phone || c.email}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-console-muted">
                          {c.siteNames || "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-console-text">
                          {c.receiptCount}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-success-700">
                          ₹{formatNumber(c.verifiedAmount)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-medium ${
                            c.pendingAmount > 0
                              ? "text-warning-700"
                              : "text-console-muted"
                          }`}
                        >
                          ₹{formatNumber(c.pendingAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-console-text">
                          ₹{formatNumber(c.totalAmount)}
                        </td>
                        <td className="px-4 py-3 text-xs text-console-muted">
                          {c.lastReceiptDate ? formatDate(c.lastReceiptDate) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Itemized Client Receipts Register Table */}
          <div className="overflow-hidden rounded-console border border-console-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-border bg-slate-50 px-5 py-3.5">
              <h4 className="font-semibold text-console-text">
                Itemized Client Receipts Register ({filteredReceipts.length})
              </h4>
              {status !== "all" && (
                <Badge variant={status === "verified" ? "success" : "warning"}>
                  {status === "verified" ? "Verified Only" : "Pending Only"}
                </Badge>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-console-border bg-slate-50 text-xs font-semibold uppercase text-console-muted">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Site</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3">Verified By</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReceipts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-xs text-console-muted"
                      >
                        No itemized receipts found for this selection
                      </td>
                    </tr>
                  ) : (
                    filteredReceipts.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 text-xs text-console-muted whitespace-nowrap">
                          {formatDate(r.date)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-console-text">
                            {r.clientName}
                          </div>
                          {r.clientPhone && (
                            <div className="text-[11px] text-console-muted">
                              {r.clientPhone}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-console-muted">
                          {r.siteName}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-console-text whitespace-nowrap">
                          ₹{formatNumber(r.amount)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge
                            variant={
                              r.status === "verified" ? "success" : "warning"
                            }
                          >
                            {r.status === "verified" ? "Verified" : "Pending"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-console-muted">
                          {r.verifiedByName || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-console-muted max-w-xs truncate">
                          {r.notes || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientReceiptsReportView;
