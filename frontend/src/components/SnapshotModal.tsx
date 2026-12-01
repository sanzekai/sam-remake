import React, { useState } from "react";
import { Archive, Download, Upload, X, CheckCircle2 } from "lucide-react";
import {
  ApplyRestoreSnapshot,
  ExportGameSnapshot,
  PreviewRestoreSnapshot,
} from "../../wailsjs/go/main/App";
import { backup } from "../../wailsjs/go/models";

interface SnapshotModalProps {
  appId: number;
  gameName: string;
  onClose: () => void;
  onRestored: () => Promise<void>;
}

export const SnapshotModal: React.FC<SnapshotModalProps> = ({
  appId,
  gameName,
  onClose,
  onRestored,
}) => {
  const [preview, setPreview] = useState<backup.RestorePreview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const savedPath = await ExportGameSnapshot(appId, gameName);
      if (savedPath) {
        setMessage(`Snapshot exported to: ${savedPath}`);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewRestore = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await PreviewRestoreSnapshot(appId);
      if (res && res.filePath) {
        setPreview(res);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyRestore = async () => {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      await ApplyRestoreSnapshot(appId, preview.filePath);
      await onRestored();
      setPreview(null);
      setMessage("Snapshot restored successfully!");
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-[#16202d] border border-[#2a475e] rounded-lg max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#2a475e] bg-[#141a24] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#66c0f4]" />
            <h3 className="text-sm font-bold text-white">Snapshot Backup & Restore</h3>
          </div>
          <button onClick={onClose} className="text-[#8f98a0] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-[#8f98a0]">
            Export or restore achievements and stats for{" "}
            <strong className="text-white">{gameName}</strong> (AppID {appId}).
          </p>

          {error && (
            <div className="bg-red-900/40 border border-red-500/50 rounded px-3 py-2 text-red-200">
              {error}
            </div>
          )}

          {message && (
            <div className="bg-[#75b022]/15 border border-[#75b022]/50 rounded px-3 py-2 text-[#a4e04b] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="break-all">{message}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              disabled={busy}
              onClick={handleExport}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded bg-[#1a9fff] hover:bg-[#38aeff] text-white font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Export JSON
            </button>
            <button
              disabled={busy}
              onClick={handlePreviewRestore}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded bg-[#2a475e] hover:bg-[#365a77] text-white font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              Restore JSON
            </button>
          </div>

          {preview && (
            <div className="bg-[#1b2838] border border-[#2a475e] rounded p-3.5 space-y-2.5">
              <div className="font-bold text-white">Restore Diff Preview</div>
              <div className="text-[11px] text-[#8f98a0] space-y-1">
                <div>Backup Date: {preview.exportedAt}</div>
                <div>Achievements to Unlock: {preview.toUnlock}</div>
                <div>Achievements to Lock: {preview.toLock}</div>
                <div>Stats to Update: {preview.statsToChange}</div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setPreview(null)}
                  className="px-3 py-1 rounded bg-[#212b38] text-[#c7d5e0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  disabled={busy || preview.totalDiffs === 0}
                  onClick={handleApplyRestore}
                  className="px-3 py-1 rounded bg-gradient-to-b from-[#75b022] to-[#5c7e10] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  Apply {preview.totalDiffs} Change(s)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
