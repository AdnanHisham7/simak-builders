import React from "react";
import { BookmarkCheck, CopyPlus, Pencil, Clock } from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";

export interface ActiveSavedReportMeta {
  _id: string;
  title: string;
  notes?: string;
  updatedAt: string;
}

interface SavedReportBannerProps {
  activeReport: ActiveSavedReportMeta;
  hasUnsavedChanges: boolean;
  onRename: () => void;
  onSaveAsNew: () => void;
  disabled?: boolean;
}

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

const SavedReportBanner: React.FC<SavedReportBannerProps> = ({
  activeReport,
  hasUnsavedChanges,
  onRename,
  onSaveAsNew,
  disabled = false,
}) => {
  return (
    <div className="flex flex-col gap-3 rounded-console border border-brand-200 bg-brand-50/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <BookmarkCheck size={16} className="shrink-0 text-brand-700" />
          <span className="text-xs font-medium uppercase tracking-wide text-brand-700">
            Saved Draft
          </span>
          <span className="text-sm font-semibold text-console-text truncate">
            {activeReport.title}
          </span>
          {hasUnsavedChanges ? (
            <Badge variant="warning">Unsaved changes</Badge>
          ) : (
            <Badge variant="success">All changes saved</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-console-muted">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} />
            Last saved {formatTimestamp(activeReport.updatedAt)}
          </span>
          {activeReport.notes && (
            <span className="truncate max-w-xl" title={activeReport.notes}>
              Note: {activeReport.notes}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={onRename}
          disabled={disabled}
        >
          <Pencil size={13} /> Edit details
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onSaveAsNew}
          disabled={disabled}
        >
          <CopyPlus size={13} /> Save as new
        </Button>
      </div>
    </div>
  );
};

export default SavedReportBanner;
