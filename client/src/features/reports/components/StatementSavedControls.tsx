import React from "react";
import { RefreshCw, FolderOpen, Save, FileDown } from "lucide-react";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import ConfirmModal from "@/components/ui/ConfirmModal";
import SaveReportModal from "./SaveReportModal";
import SavedReportsModal from "./SavedReportsModal";
import { SavedReportRecord, SavedReportType } from "@/services/reportService";
import { ActiveSavedReportMeta } from "./SavedReportBanner";

interface StatementActionButtonsProps {
  canGenerate: boolean;
  canSave: boolean;
  canExport: boolean;
  loading: boolean;
  exporting: boolean;
  saving: boolean;
  activeSavedReport: ActiveSavedReportMeta | null;
  hasUnsavedChanges: boolean;
  onGenerate: () => void;
  onOpenLoad: () => void;
  onSave: () => void;
  onExportPdf: () => void;
}

export const StatementActionButtons: React.FC<StatementActionButtonsProps> = ({
  canGenerate,
  canSave,
  canExport,
  loading,
  exporting,
  saving,
  activeSavedReport,
  hasUnsavedChanges,
  onGenerate,
  onOpenLoad,
  onSave,
  onExportPdf,
}) => {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={onGenerate} loading={loading} disabled={!canGenerate}>
        <RefreshCw size={15} /> {loading ? "Generating..." : "Generate report"}
      </Button>
      <Button
        variant="secondary"
        onClick={onOpenLoad}
        disabled={loading || exporting || saving}
      >
        <FolderOpen size={15} /> Saved Reports
      </Button>
      <Button
        variant={hasUnsavedChanges ? "primary" : "outline"}
        onClick={onSave}
        loading={saving}
        disabled={loading || exporting || !canSave}
      >
        <Save size={15} />{" "}
        {activeSavedReport ? "Save Changes" : "Save Report"}
      </Button>
      <Button
        variant="danger"
        onClick={onExportPdf}
        loading={exporting}
        disabled={loading || !canExport}
      >
        <FileDown size={15} /> {exporting ? "Exporting..." : "Export PDF"}
      </Button>
      {!activeSavedReport && hasUnsavedChanges && (
        <Badge variant="warning">Unsaved changes</Badge>
      )}
    </div>
  );
};

interface StatementSavedModalsProps {
  reportType: SavedReportType;
  siteId: string;
  siteName: string;
  rowCount: number;
  netTotal: number;
  previousBalance?: number | null;
  balance?: number;
  saveModalMode: "create" | "saveAs" | "rename" | null;
  loadModalOpen: boolean;
  saving: boolean;
  suggestedTitle: string;
  activeSavedReport: ActiveSavedReportMeta | null;
  hasUnsavedChanges: boolean;
  discardConfirmOpen: boolean;
  discardConfirmMessage: string;
  onCloseSaveModal: () => void;
  onConfirmSaveModal: (data: { title: string; notes: string }) => Promise<void>;
  onCloseLoadModal: () => void;
  onLoadReport: (record: SavedReportRecord) => void;
  onDeletedReport: (deletedId: string) => void;
  onCancelDiscard: () => void;
  onConfirmDiscard: () => void;
}

export const StatementSavedModals: React.FC<StatementSavedModalsProps> = ({
  reportType,
  siteId,
  siteName,
  rowCount,
  netTotal,
  previousBalance,
  balance,
  saveModalMode,
  loadModalOpen,
  saving,
  suggestedTitle,
  activeSavedReport,
  hasUnsavedChanges,
  discardConfirmOpen,
  discardConfirmMessage,
  onCloseSaveModal,
  onConfirmSaveModal,
  onCloseLoadModal,
  onLoadReport,
  onDeletedReport,
  onCancelDiscard,
  onConfirmDiscard,
}) => {
  const initialTitle =
    saveModalMode === "rename"
      ? activeSavedReport?.title || suggestedTitle
      : saveModalMode === "saveAs" && activeSavedReport
        ? `${activeSavedReport.title} (Copy)`
        : suggestedTitle;

  const initialNotes =
    saveModalMode === "rename" || saveModalMode === "saveAs"
      ? activeSavedReport?.notes || ""
      : "";

  return (
    <>
      <SaveReportModal
        isOpen={Boolean(saveModalMode)}
        onClose={onCloseSaveModal}
        onConfirm={onConfirmSaveModal}
        mode={saveModalMode || "create"}
        reportType={reportType}
        siteName={siteName}
        initialTitle={initialTitle}
        initialNotes={initialNotes}
        rowCount={rowCount}
        netTotal={netTotal}
        previousBalance={previousBalance}
        balance={balance}
        saving={saving}
      />

      <SavedReportsModal
        isOpen={loadModalOpen}
        onClose={onCloseLoadModal}
        reportType={reportType}
        currentSiteId={siteId}
        activeSavedReportId={activeSavedReport?._id}
        hasUnsavedChanges={hasUnsavedChanges}
        onLoadReport={onLoadReport}
        onDeletedReport={onDeletedReport}
      />

      <ConfirmModal
        isOpen={discardConfirmOpen}
        onClose={onCancelDiscard}
        onConfirm={onConfirmDiscard}
        title="Discard Unsaved Changes?"
        message={discardConfirmMessage}
        variant="warning"
        confirmText="Continue"
      />
    </>
  );
};
