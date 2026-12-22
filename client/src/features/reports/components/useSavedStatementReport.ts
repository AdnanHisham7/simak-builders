import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  SaveReportPayload,
  SavedReportRecord,
  SavedReportType,
  createSavedReport,
  updateSavedReport,
} from "@/services/reportService";
import { EditableReportRow } from "./editableReport";
import { ActiveSavedReportMeta } from "./SavedReportBanner";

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

export interface StatementSnapshotState {
  siteId: string;
  supervisionPercentage: number;
  startDate: string;
  endDate: string;
  rows: EditableReportRow[];
  roundAmounts: boolean;
  supervisionOverride: number | null;
  varavOverride: number | null;
  includePreviousBalance: boolean;
  previousBalance: number;
  roundBalance: boolean;
  balanceOverride: number | null;
}

export const buildStatementSignature = (state: StatementSnapshotState): string =>
  JSON.stringify({
    siteId: state.siteId,
    supervisionPercentage: Number(state.supervisionPercentage) || 0,
    startDate: state.startDate || "",
    endDate: state.endDate || "",
    rows: state.rows.map((r) => ({
      id: r.id,
      itemOfWork: r.itemOfWork,
      quantity: r.quantity,
      amount: r.amount,
      isCustom: r.isCustom,
    })),
    roundAmounts: Boolean(state.roundAmounts),
    supervisionOverride: state.supervisionOverride ?? null,
    varavOverride: state.varavOverride ?? null,
    includePreviousBalance: Boolean(state.includePreviousBalance),
    previousBalance: state.includePreviousBalance ? Number(state.previousBalance) || 0 : 0,
    roundBalance: Boolean(state.roundBalance),
    balanceOverride: state.balanceOverride ?? null,
  });

interface UseSavedStatementReportParams {
  reportType: SavedReportType;
  siteName: string;
  hasReportData: boolean;
  currentState: StatementSnapshotState;
  varav?: number;
  onApplySavedReport: (record: SavedReportRecord) => StatementSnapshotState;
}

export const useSavedStatementReport = ({
  reportType,
  siteName,
  hasReportData,
  currentState,
  varav = 0,
  onApplySavedReport,
}: UseSavedStatementReportParams) => {
  const [activeSavedReport, setActiveSavedReport] =
    useState<ActiveSavedReportMeta | null>(null);
  const [baselineSignature, setBaselineSignature] = useState<string | null>(null);
  const [saveModalMode, setSaveModalMode] = useState<
    "create" | "saveAs" | "rename" | null
  >(null);
  const [loadModalOpen, setLoadModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const currentSignature = useMemo(
    () => (hasReportData ? buildStatementSignature(currentState) : null),
    [hasReportData, currentState]
  );

  const hasUnsavedChanges = Boolean(
    hasReportData &&
      baselineSignature !== null &&
      currentSignature !== null &&
      currentSignature !== baselineSignature
  );

  const resetOnFreshGenerate = useCallback((freshState: StatementSnapshotState) => {
    setActiveSavedReport(null);
    setBaselineSignature(buildStatementSignature(freshState));
  }, []);

  const clearSavedState = useCallback(() => {
    setActiveSavedReport(null);
    setBaselineSignature(null);
  }, []);

  const buildPayload = useCallback(
    (title: string, notes: string): SaveReportPayload => ({
      title,
      notes,
      reportType,
      siteId: currentState.siteId,
      filters: {
        supervisionPercentage: Number(currentState.supervisionPercentage) || 0,
        startDate: currentState.startDate || "",
        endDate: currentState.endDate || "",
      },
      rows: currentState.rows.map((r) => ({
        id: r.id,
        itemOfWork: r.itemOfWork,
        quantity: r.quantity,
        amount: r.amount,
        isCustom: r.isCustom,
      })),
      roundAmounts: currentState.roundAmounts,
      supervisionOverride: currentState.supervisionOverride,
      ...(reportType === "clientReport"
        ? {
            varav,
            varavOverride: currentState.varavOverride,
            includePreviousBalance: currentState.includePreviousBalance,
            previousBalance: currentState.includePreviousBalance
              ? Number(currentState.previousBalance) || 0
              : 0,
            roundBalance: currentState.roundBalance,
            balanceOverride: currentState.balanceOverride,
          }
        : {}),
    }),
    [reportType, currentState, varav]
  );

  const updateMetaFromRecord = useCallback(
    (saved: SavedReportRecord, stateForBaseline: StatementSnapshotState) => {
      setActiveSavedReport({
        _id: saved._id,
        title: saved.title,
        notes: saved.notes,
        updatedAt: saved.updatedAt,
      });
      setBaselineSignature(buildStatementSignature(stateForBaseline));
    },
    []
  );

  const handleSaveClick = useCallback(async () => {
    if (!hasReportData || !currentState.siteId) return;

    if (!activeSavedReport) {
      setSaveModalMode("create");
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload(
        activeSavedReport.title,
        activeSavedReport.notes || ""
      );
      const updated = await updateSavedReport(activeSavedReport._id, payload);
      updateMetaFromRecord(updated, currentState);
      toast.success(`Saved changes to "${updated.title}"`);
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, "Failed to save report"));
    } finally {
      setSaving(false);
    }
  }, [hasReportData, currentState, activeSavedReport, buildPayload, updateMetaFromRecord]);

  const handleModalConfirm = useCallback(
    async ({ title, notes }: { title: string; notes: string }) => {
      if (!currentState.siteId || !saveModalMode) return;
      setSaving(true);
      try {
        const payload = buildPayload(title, notes);
        if (saveModalMode === "rename" && activeSavedReport) {
          const updated = await updateSavedReport(activeSavedReport._id, payload);
          updateMetaFromRecord(updated, currentState);
          toast.success("Saved report details updated");
        } else {
          const created = await createSavedReport(payload);
          updateMetaFromRecord(created, currentState);
          toast.success(`Report "${created.title}" saved`);
        }
        setSaveModalMode(null);
      } catch (error: unknown) {
        toast.error(getApiErrorMessage(error, "Failed to save report"));
      } finally {
        setSaving(false);
      }
    },
    [currentState, saveModalMode, activeSavedReport, buildPayload, updateMetaFromRecord]
  );

  const handleLoadReport = useCallback(
    (record: SavedReportRecord) => {
      const loadedState = onApplySavedReport(record);
      updateMetaFromRecord(record, loadedState);
    },
    [onApplySavedReport, updateMetaFromRecord]
  );

  const handleDeletedReport = useCallback(
    (deletedId: string) => {
      if (activeSavedReport?._id === deletedId) {
        setActiveSavedReport(null);
      }
    },
    [activeSavedReport]
  );

  const suggestedTitle = useMemo(() => {
    const typeLabel =
      reportType === "clientReport" ? "Client Statement" : "Site Expense Statement";
    const dateLabel =
      currentState.startDate && currentState.endDate
        ? `${currentState.startDate} to ${currentState.endDate}`
        : new Date().toISOString().split("T")[0];
    return `${siteName || "Site"} - ${typeLabel} (${dateLabel})`;
  }, [reportType, siteName, currentState.startDate, currentState.endDate]);

  return {
    activeSavedReport,
    hasUnsavedChanges,
    saving,
    saveModalMode,
    loadModalOpen,
    suggestedTitle,
    setLoadModalOpen,
    openSaveAsModal: () => setSaveModalMode("saveAs"),
    openRenameModal: () => setSaveModalMode("rename"),
    closeSaveModal: () => setSaveModalMode(null),
    handleSaveClick,
    handleModalConfirm,
    handleLoadReport,
    handleDeletedReport,
    resetOnFreshGenerate,
    clearSavedState,
  };
};
