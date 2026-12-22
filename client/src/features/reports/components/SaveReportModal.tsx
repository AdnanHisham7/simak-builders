import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { SavedReportType } from "@/services/reportService";
import { usePreferences } from "@/hooks/usePreferences";

interface SaveReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (data: { title: string; notes: string }) => Promise<void>;
  mode: "create" | "saveAs" | "rename";
  reportType: SavedReportType;
  siteName: string;
  initialTitle: string;
  initialNotes?: string;
  rowCount: number;
  netTotal: number;
  previousBalance?: number | null;
  balance?: number;
  saving?: boolean;
}

const SaveReportModal: React.FC<SaveReportModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  mode,
  reportType,
  siteName,
  initialTitle,
  initialNotes = "",
  rowCount,
  netTotal,
  previousBalance = null,
  balance,
  saving = false,
}) => {
  const { formatNumber } = usePreferences();
  const [title, setTitle] = useState(initialTitle);
  const [notes, setNotes] = useState(initialNotes);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setTitle(initialTitle);
      setNotes(initialNotes);
      setError("");
    }
  }, [isOpen, initialTitle, initialNotes]);

  const modalTitle =
    mode === "rename"
      ? "Edit Saved Report Details"
      : mode === "saveAs"
        ? "Save Copy as New Report"
        : "Save Edited Report";

  const modalDescription =
    mode === "rename"
      ? "Update the title or notes for this saved statement."
      : "Save your customized rows, amounts, rounding, and overrides so you can load and continue editing later.";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Please enter a report title.");
      return;
    }
    setError("");
    await onConfirm({ title: trimmedTitle, notes: notes.trim() });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      description={modalDescription}
      size="md"
      disableClose={saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" onClick={handleSubmit} loading={saving}>
            <Save size={15} />
            {mode === "rename" ? "Update Details" : "Save Report"}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-lg border border-console-border bg-console-bg/70 p-3 text-xs text-console-muted space-y-1">
          <div className="flex items-center justify-between">
            <span>Statement Type</span>
            <span className="font-medium text-console-text">
              {reportType === "clientReport" ? "Client Statement" : "Site Expense Statement"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Site</span>
            <span className="font-medium text-console-text">{siteName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Items / Net Total</span>
            <span className="font-medium text-console-text">
              {rowCount} {rowCount === 1 ? "row" : "rows"} · ₹{formatNumber(netTotal)}
            </span>
          </div>
          {reportType === "clientReport" &&
            previousBalance !== null &&
            previousBalance !== undefined && (
              <div className="flex items-center justify-between">
                <span>Previous Balance</span>
                <span className="font-medium text-console-text">
                  ₹{formatNumber(previousBalance)}
                </span>
              </div>
            )}
          {reportType === "clientReport" && balance !== undefined && (
            <div className="flex items-center justify-between">
              <span>Balance</span>
              <span className="font-medium text-console-text">₹{formatNumber(balance)}</span>
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-console-text mb-1.5">
            Report Title <span className="text-danger-600">*</span>
          </label>
          <input
            type="text"
            autoFocus
            maxLength={160}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError("");
            }}
            placeholder="e.g., Villa Phase 2 - Finalized Client Statement"
            className="w-full rounded-lg border border-console-border bg-white px-3.5 py-2 text-sm text-console-text focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          {error && <p className="mt-1 text-xs text-danger-600">{error}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-console-text mb-1.5">
            Notes <span className="text-xs font-normal text-console-muted">(optional)</span>
          </label>
          <textarea
            rows={3}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add context about manual adjustments or pending follow-ups..."
            className="w-full rounded-lg border border-console-border bg-white px-3.5 py-2 text-sm text-console-text focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 resize-none"
          />
        </div>
      </form>
    </Modal>
  );
};

export default SaveReportModal;
