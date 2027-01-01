import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Filter,
  RefreshCw,
  FileSpreadsheet,
  FileDown,
  Scale,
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
  ClientReceivablesReportData,
  ReportFilterParams,
  getClientReceivablesReport,
} from "@/services/reportService";
import { exportAnalyticsReportToPdf } from "./exportAnalyticsPdf";

interface ClientReceivablesReportViewProps {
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

const COLORS = ["#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#06B6D4"];

const getBalanceBadge = (amount: number) => {
  if (amount > 0) return { label: "Due", variant: "warning" as const };
  if (amount < 0) return { label: "Advance", variant: "info" as const };
  return { label: "Settled", variant: "success" as const };
};

const ClientReceivablesReportView: React.FC<ClientReceivablesReportViewProps> = ({
  sites,
}) => {
  const { formatNumber } = usePreferences();

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [siteId, setSiteId] = useState("all");
  const [clientId, setClientId] = useState("all");
  const [siteStatus, setSiteStatus] = useState("all");
  const [balanceStatus, setBalanceStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ClientReceivablesReportData | null>(null);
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
      if (
        c.clientId &&
        c.clientId !== "unassigned" &&
        !merged.has(c.clientId)
      ) {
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
      const params: ReportFilterParams = {
        siteId,
        clientId,
        siteStatus,
        balanceStatus,
      };
      const res = await getClientReceivablesReport(params);
      setData(res);
    } catch {
      toast.error("Failed to load client receivables report");
    } finally {
      setLoading(false);
    }
  }, [siteId, clientId, siteStatus, balanceStatus]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const filteredClients = useMemo(() => {
    const list = data?.clientSummaries || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.siteNamesText.toLowerCase().includes(q),
    );
  }, [data, searchTerm]);

  const filteredSites = useMemo(() => {
    const list = data?.siteReceivables || [];
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.siteName.toLowerCase().includes(q) ||
        s.clientName.toLowerCase().includes(q) ||
        s.clientEmail.toLowerCase().includes(q) ||
        s.clientPhone.toLowerCase().includes(q),
    );
  }, [data, searchTerm]);

  const exportExcel = () => {
    if (!data) return;
    try {
      const workbook = XLSX.utils.book_new();

      const clientRows = filteredClients.map((c) => ({
        "Client Name": c.name,
        Email: c.email || "-",
        Phone: c.phone || "-",
        Sites: c.siteNamesText || "-",
        "Site Expenses (₹)": c.totalExpenses,
        "Verified Received (₹)": c.verifiedReceived,
        "Pending Verification (₹)": c.pendingVerification,
        "To Be Received (₹)": c.amountToBeReceived,
        "Collection %": `${c.collectionRate}%`,
        Status: getBalanceBadge(c.amountToBeReceived).label,
      }));
      const wsClients = XLSX.utils.json_to_sheet(clientRows);
      XLSX.utils.book_append_sheet(workbook, wsClients, "Client Receivables");

      const siteRows = filteredSites.map((s) => ({
        "Site Name": s.siteName,
        "Site Status": s.siteStatus,
        Client: s.clientName,
        "Site Expenses (₹)": s.expenses,
        "Verified Received (₹)": s.verifiedReceived,
        "Pending Verification (₹)": s.pendingVerification,
        "To Be Received (₹)": s.amountToBeReceived,
        Status: getBalanceBadge(s.amountToBeReceived).label,
      }));
      const wsSites = XLSX.utils.json_to_sheet(siteRows);
      XLSX.utils.book_append_sheet(workbook, wsSites, "Site Breakdown");

      XLSX.writeFile(
        workbook,
        `Client_Amount_To_Be_Received_${new Date().toISOString().split("T")[0]}.xlsx`,
      );
      toast.success("Exported client receivables report to Excel");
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
      const siteStatusLabel =
        siteStatus === "all"
          ? "All Site Statuses"
          : siteStatus === "InProgress"
            ? "In Progress"
            : "Completed";
      const balanceStatusLabel =
        balanceStatus === "due"
          ? "Balance Due (> Rs. 0)"
          : balanceStatus === "settled"
            ? "Settled (Rs. 0)"
            : balanceStatus === "advance"
              ? "Advance / Overpaid (< Rs. 0)"
              : "All Balances";

      await exportAnalyticsReportToPdf({
        element: reportRef.current,
        fileName: `Client_Amount_To_Be_Received_${siteId}_${new Date().toISOString().split("T")[0]}.pdf`,
        reportTitle: "Client Amount To Be Received Report",
        filterParameters: [
          { label: "Site", value: selectedSiteName },
          { label: "Client", value: selectedClientName },
          { label: "Site Status", value: siteStatusLabel },
          { label: "Balance Filter", value: balanceStatusLabel },
          ...(searchTerm.trim()
            ? [{ label: "Search", value: searchTerm.trim() }]
            : []),
        ],
      });
      toast.success("Client receivables report exported to PDF");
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
            Client Receivables Filters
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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

          {/* Site Status */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Site Status
            </label>
            <select
              value={siteStatus}
              onChange={(e) => setSiteStatus(e.target.value)}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="InProgress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          {/* Balance Status */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-console-muted">
              Balance Status
            </label>
            <select
              value={balanceStatus}
              onChange={(e) => setBalanceStatus(e.target.value)}
              className="w-full rounded-lg border border-console-border bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="all">All Balances</option>
              <option value="due">Balance Due (&gt; ₹0)</option>
              <option value="settled">Settled (₹0)</option>
              <option value="advance">Advance / Overpaid (&lt; ₹0)</option>
            </select>
          </div>

          {/* Search Table */}
          <div data-html2canvas-ignore="true">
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
                placeholder="Client or site..."
                className="w-full rounded-lg border border-console-border bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Calculating client receivables" fullHeight={false} />
      ) : !data ? (
        <EmptyState
          icon={Scale}
          title="No receivables data"
          description="Adjust the filters to generate the client receivables report."
        />
      ) : (
        <div className="space-y-6">
          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Net Amount To Be Received"
              value={`₹${formatNumber(kpis?.netAmountToBeReceived || 0)}`}
              change={`Expenses − Verified Received`}
              trend={(kpis?.netAmountToBeReceived || 0) > 0 ? "down" : "up"}
            />
            <StatCard
              label="Gross Receivables Due"
              value={`₹${formatNumber(kpis?.grossReceivableDue || 0)}`}
              change={`${kpis?.clientsWithDue || 0} of ${kpis?.totalClients || 0} clients due`}
              trend={(kpis?.grossReceivableDue || 0) > 0 ? "down" : "neutral"}
            />
            <StatCard
              label="Total Site Expenses"
              value={`₹${formatNumber(kpis?.totalExpenses || 0)}`}
              change={`Across ${kpis?.totalSites || 0} sites`}
              trend="neutral"
            />
            <StatCard
              label="Verified Received"
              value={`₹${formatNumber(kpis?.totalVerifiedReceived || 0)}`}
              change={`Pending review: ₹${formatNumber(kpis?.totalPendingVerification || 0)}`}
              trend="up"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Expenses vs Received per Client */}
            <div className="rounded-console border border-console-border bg-white p-5 lg:col-span-2">
              <div className="mb-4">
                <h4 className="font-semibold text-console-text">
                  Client Expenses vs. Verified Received
                </h4>
                <p className="text-xs text-console-muted">
                  Comparison across top clients (Expenses − Received = To Be Received)
                </p>
              </div>
              <div className="h-72 w-full">
                {data.clientComparisonChart.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-console-muted">
                    No client comparison data
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.clientComparisonChart}
                      margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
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
                      <Bar
                        dataKey="expenses"
                        name="Site Expenses"
                        fill="#3B82F6"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="received"
                        name="Verified Received"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Receivables Due Share by Client */}
            <div className="rounded-console border border-console-border bg-white p-5">
              <div className="mb-4">
                <h4 className="font-semibold text-console-text">
                  Pending Dues Share by Client
                </h4>
                <p className="text-xs text-console-muted">
                  Distribution of positive amounts to be received
                </p>
              </div>
              <div className="h-64 w-full">
                {data.receivablesDistribution.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-console-muted">
                    No outstanding client dues
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.receivablesDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {data.receivablesDistribution.map((_, index) => (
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
                {data.receivablesDistribution.slice(0, 5).map((item, index) => (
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

          {/* Per-Client Amount To Be Received Table */}
          <div className="overflow-hidden rounded-console border border-console-border bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-border bg-slate-50 px-5 py-3.5">
              <div>
                <h4 className="font-semibold text-console-text">
                  Amount To Be Received — By Client ({filteredClients.length})
                </h4>
                <p className="text-xs text-console-muted">
                  Cumulative site expenses minus verified client receipts per client
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-console-border bg-slate-50 text-xs font-semibold uppercase text-console-muted">
                  <tr>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Sites</th>
                    <th className="px-4 py-3 text-right">Site Expenses</th>
                    <th className="px-4 py-3 text-right">Verified Received</th>
                    <th className="px-4 py-3 text-right">Pending Review</th>
                    <th className="px-4 py-3 text-right">To Be Received</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-xs text-console-muted"
                      >
                        No clients match this selection
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((c) => {
                      const statusMeta = getBalanceBadge(c.amountToBeReceived);
                      return (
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
                            {c.siteNamesText || "—"}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-console-text whitespace-nowrap">
                            ₹{formatNumber(c.totalExpenses)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-success-700 whitespace-nowrap">
                            ₹{formatNumber(c.verifiedReceived)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium whitespace-nowrap ${
                              c.pendingVerification > 0
                                ? "text-brand-700"
                                : "text-console-muted"
                            }`}
                          >
                            ₹{formatNumber(c.pendingVerification)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
                              c.amountToBeReceived > 0
                                ? "text-warning-700"
                                : c.amountToBeReceived < 0
                                  ? "text-success-700"
                                  : "text-console-muted"
                            }`}
                          >
                            {c.amountToBeReceived < 0
                              ? `-₹${formatNumber(Math.abs(c.amountToBeReceived))}`
                              : `₹${formatNumber(c.amountToBeReceived)}`}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge variant={statusMeta.variant}>
                              {statusMeta.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Site-wise Breakdown Table */}
          <div className="overflow-hidden rounded-console border border-console-border bg-white">
            <div className="border-b border-console-border bg-slate-50 px-5 py-3.5">
              <h4 className="font-semibold text-console-text">
                Site-wise Receivables Breakdown ({filteredSites.length})
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-console-border bg-slate-50 text-xs font-semibold uppercase text-console-muted">
                  <tr>
                    <th className="px-4 py-3">Site</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3 text-right">Expenses</th>
                    <th className="px-4 py-3 text-right">Verified Received</th>
                    <th className="px-4 py-3 text-right">Pending Review</th>
                    <th className="px-4 py-3 text-right">To Be Received</th>
                    <th className="px-4 py-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSites.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-xs text-console-muted"
                      >
                        No sites match this selection
                      </td>
                    </tr>
                  ) : (
                    filteredSites.map((s) => {
                      const statusMeta = getBalanceBadge(s.amountToBeReceived);
                      return (
                        <tr key={s.siteId} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-console-text">
                              {s.siteName}
                            </div>
                            <div className="text-[11px] text-console-muted">
                              {s.siteStatus}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-console-muted">
                            {s.clientName}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-console-text whitespace-nowrap">
                            ₹{formatNumber(s.expenses)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-success-700 whitespace-nowrap">
                            ₹{formatNumber(s.verifiedReceived)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium whitespace-nowrap ${
                              s.pendingVerification > 0
                                ? "text-brand-700"
                                : "text-console-muted"
                            }`}
                          >
                            ₹{formatNumber(s.pendingVerification)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
                              s.amountToBeReceived > 0
                                ? "text-warning-700"
                                : s.amountToBeReceived < 0
                                  ? "text-success-700"
                                  : "text-console-muted"
                            }`}
                          >
                            {s.amountToBeReceived < 0
                              ? `-₹${formatNumber(Math.abs(s.amountToBeReceived))}`
                              : `₹${formatNumber(s.amountToBeReceived)}`}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Badge variant={statusMeta.variant}>
                              {statusMeta.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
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

export default ClientReceivablesReportView;
