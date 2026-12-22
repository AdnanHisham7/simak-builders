import React, { useEffect, useMemo, useState } from "react";
import {
  FolderOpen,
  Search,
  Trash2,
  Calendar,
  Building2,
  Clock,
  FileText,
  User,
} from "lucide-react";
import { toast } from "sonner";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import PageLoader from "@/components/ui/PageLoader";
import ConfirmModal from "@/components/ui/ConfirmModal";
import {
  SavedReportRecord,
  SavedReportType,
  deleteSavedReport,
  getSavedReportById,
  listSavedReports,
} from "@/services/reportService";
import { usePreferences } from "@/hooks/usePreferences";
import { cn } from "@/lib/cn";

interface SavedReportsModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportType: SavedReportType;
  currentSiteId?: string;
  activeSavedReportId?: string | null;
  hasUnsavedChanges: boolean;
  onLoadReport: (report: SavedReportRecord) => void;
  onDeletedReport?: (deletedId: string) => void;
}

const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: { data?: { message?: unknown } } }).response?.data?.message === "string"
  ) {
    return (error as { response: { data: { message: string } } }).response.data.message;
  }
  return fallback;
};

const formatTimestamp = (iso: string) => {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
};

const SavedReportsModal: React.FC<SavedReportsModalProps> = ({
  isOpen,
  onClose,
  reportType,
  currentSiteId,
  activeSavedReportId,
  hasUnsavedChanges,
  onLoadReport,
  onDeletedReport,
}) => {
  const { formatNumber } = usePreferences();
  const [reports, setReports] = useState<SavedReportRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingReportId, setLoadingReportId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyCurrentSite, setOnlyCurrentSite] = useState(false);

  const [pendingLoadReport, setPendingLoadReport] = useState<SavedReportRecord | null>(null);
  const [pendingDeleteReport, setPendingDeleteReport] = useState<SavedReportRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSavedReports = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await listSavedReports({
        reportType,
      });
      setReports(data);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to load saved reports"));
    } finally {
      setLoading(false);
    }
  }, [reportType]);

  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      setOnlyCurrentSite(false);
      fetchSavedReports();
    }
  }, [isOpen, fetchSavedReports]);

  const filteredReports = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return reports.filter((item) => {
      if (onlyCurrentSite && currentSiteId) {
        const itemSiteId =
          typeof item.site === "object" ? item.site?._id : item.site || item.siteSnapshot?.id;
        if (String(itemSiteId) !== String(currentSiteId)) {
          return false;
        }
      }
      if (!query) return true;
      return (
        item.title?.toLowerCase().includes(query) ||
        item.notes?.toLowerCase().includes(query) ||
        item.siteSnapshot?.name?.toLowerCase().includes(query) ||
        item.siteSnapshot?.client?.name?.toLowerCase().includes(query)
      );
    });
  }, [reports, searchQuery, onlyCurrentSite, currentSiteId]);

  const executeLoad = async (summaryRecord: SavedReportRecord) => {
    setLoadingReportId(summaryRecord._id);
    try {
      const fullReport = await getSavedReportById(summaryRecord._id);
      onLoadReport(fullReport);
      onClose();
      toast.success(`Loaded "${fullReport.title}"`);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to load saved report"));
    } finally {
      setLoadingReportId(null);
      setPendingLoadReport(null);
    }
  };

  const handleSelectToLoad = (record: SavedReportRecord) => {
    if (hasUnsavedChanges) {
      setPendingLoadReport(record);
      return;
    }
    executeLoad(record);
  };

  const handleDeleteConfirm = async () => {
    if (!pendingDeleteReport) return;
    setDeleting(true);
    try {
      await deleteSavedReport(pendingDeleteReport._id);
      setReports((prev) => prev.filter((r) => r._id !== pendingDeleteReport._id));
      onDeletedReport?.(pendingDeleteReport._id);
      toast.success(`Deleted "${pendingDeleteReport.title}"`);
      setPendingDeleteReport(null);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to delete saved report"));
    } finally {
      setDeleting(false);
    }
  };

  const reportTypeLabel =
    reportType === "clientReport" ? "Client Statement" : "Site Expense Statement";

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Saved ${reportTypeLabel}s`}
        description="Load a previously saved report to continue editing your custom rows, amounts, and overrides."
        size="xl"
        disableClose={Boolean(loadingReportId) || deleting}
        footer={
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-console-muted"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by report title, site, client, or notes..."
                className="w-full rounded-lg border border-console-border bg-white py-2 pl-10 pr-4 text-sm text-console-text focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </div>

            {currentSiteId && (
              <label className="flex cursor-pointer select-none items-center gap-2 rounded-lg border border-console-border bg-white px-3 py-2 text-xs font-medium text-console-text">
                <input
                  type="checkbox"
                  checked={onlyCurrentSite}
                  onChange={(e) => setOnlyCurrentSite(e.target.checked)}
                  className="rounded border-console-border text-brand-600 focus:ring-brand-500"
                />
                Current site only
              </label>
            )}
          </div>

          {loading ? (
            <PageLoader label="Loading saved reports" fullHeight={false} />
          ) : filteredReports.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={reports.length === 0 ? "No saved reports yet" : "No matching saved reports"}
              description={
                reports.length === 0
                  ? `Generate a ${reportTypeLabel.toLowerCase()}, customize your rows, and click "Save Report" to keep a reusable draft.`
                  : "Try clearing your search or site filter."
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredReports.map((item) => {
                const isActive = activeSavedReportId === item._id;
                const isItemLoading = loadingReportId === item._id;
                const updatedByName =
                  typeof item.updatedBy === "object"
                    ? item.updatedBy?.name
                    : typeof item.createdBy === "object"
                      ? item.createdBy?.name
                      : null;
                const periodLabel =
                  item.filters?.startDate && item.filters?.endDate
                    ? `${item.filters.startDate} to ${item.filters.endDate}`
                    : item.filters?.startDate
                      ? `From ${item.filters.startDate}`
                      : item.filters?.endDate
                        ? `Up to ${item.filters.endDate}`
                        : "All dates";

                return (
                  <div
                    key={item._id}
                    className={cn(
                      "rounded-xl border p-4 transition-colors",
                      isActive
                        ? "border-brand-400 bg-brand-50/40"
                        : "border-console-border bg-white hover:border-brand-200"
                    )}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold text-console-text truncate">
                            {item.title}
                          </h4>
                          {isActive && <Badge variant="info">Loaded</Badge>}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-console-muted">
                          <span className="inline-flex items-center gap-1">
                            <Building2 size={13} />
                            {item.siteSnapshot?.name || "Unknown Site"}
                          </span>
                          {item.siteSnapshot?.client?.name && (
                            <span className="inline-flex items-center gap-1">
                              <User size={13} />
                              {item.siteSnapshot.client.name}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={13} />
                            {periodLabel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileText size={13} />
                            {item.summary?.rowCount ?? 0} rows · Sup.{" "}
                            {item.filters?.supervisionPercentage ?? 0}%
                          </span>
                        </div>

                        {item.notes && (
                          <p className="text-xs text-slate-600 line-clamp-2">{item.notes}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-console-muted">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} />
                            Saved {formatTimestamp(item.updatedAt)}
                            {updatedByName ? ` by ${updatedByName}` : ""}
                          </span>
                          <span className="font-medium text-console-text">
                            Net Total: ₹{formatNumber(item.summary?.netTotal || 0)}
                          </span>
                          {reportType === "clientReport" &&
                            item.includePreviousBalance &&
                            item.summary?.previousBalance !== undefined && (
                              <span className="font-medium text-slate-600">
                                Prev. Bal: ₹{formatNumber(item.summary.previousBalance || 0)}
                              </span>
                            )}
                          {reportType === "clientReport" &&
                            item.summary?.balance !== undefined && (
                              <span
                                className={cn(
                                  "font-medium",
                                  (item.summary.balance || 0) > 0
                                    ? "text-danger-600"
                                    : "text-success-700"
                                )}
                              >
                                Balance: ₹{formatNumber(item.summary.balance || 0)}
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                        <Button
                          size="sm"
                          variant={isActive ? "outline" : "primary"}
                          loading={isItemLoading}
                          disabled={Boolean(loadingReportId) || deleting}
                          onClick={() => handleSelectToLoad(item)}
                        >
                          <FolderOpen size={14} />
                          {isActive ? "Reload" : "Load"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          disabled={Boolean(loadingReportId) || deleting}
                          onClick={() => setPendingDeleteReport(item)}
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(pendingLoadReport)}
        onClose={() => setPendingLoadReport(null)}
        onConfirm={() => {
          if (pendingLoadReport) {
            executeLoad(pendingLoadReport);
          }
        }}
        title="Replace Unsaved Changes?"
        message={`You have unsaved edits in the current report. Loading "${pendingLoadReport?.title}" will replace your current workspace.`}
        variant="warning"
        confirmText="Load Saved Report"
        isLoading={Boolean(loadingReportId)}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDeleteReport)}
        onClose={() => setPendingDeleteReport(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Saved Report?"
        message={`Are you sure you want to delete "${pendingDeleteReport?.title}"? This cannot be undone.`}
        variant="danger"
        confirmText="Delete Report"
        isLoading={deleting}
      />
    </>
  );
};

export default SavedReportsModal;
