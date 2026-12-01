import React from "react";
import { scheduler } from "../../wailsjs/go/models";
import { BrowserOpenURL } from "../../wailsjs/runtime/runtime";

interface StatusBarProps {
  connectedAppId: number | null;
  pendingCount: number;
  statusMessage: string | null;
  queueState: scheduler.QueueSnapshot | null;
}

function formatSec(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  connectedAppId,
  pendingCount,
  statusMessage,
  queueState,
}) => {
  const queueRunning = Boolean(queueState?.running);

  return (
    <footer className="h-7 bg-[#14161c] border-t border-[#2a475e] px-4 flex items-center justify-between text-[11px] text-[#8f98a0] shrink-0">
      <div className="flex items-center gap-2">
        <span
          className={`w-2 h-2 rounded-full ${
            connectedAppId ? "bg-[#75b022]" : "bg-[#67707b]"
          }`}
        />
        <span>
          {connectedAppId
            ? `Connected to Steam • AppID: ${connectedAppId} • Pending Changes: ${pendingCount}`
            : "Ready • Select a game from your Steam library"}
        </span>
      </div>

      <div className="flex items-center gap-4">
        {queueRunning && queueState && (
          <span className="text-[#a4e04b] font-mono font-medium">
            Queue Running: {queueState.completedCount}/{queueState.totalCount} • Next{" "}
            {queueState.currentItemId} in {formatSec(queueState.remainingSeconds)}
          </span>
        )}
        {statusMessage && (
          <span className="text-[#66c0f4] font-medium truncate max-w-md">{statusMessage}</span>
        )}
        <span
          onClick={() => BrowserOpenURL("https://sanzekai.com")}
          className="text-[11px] text-slate-500/70 hover:text-[#66c0f4] transition-colors cursor-pointer select-none"
        >
          sanzekai.com
        </span>
      </div>
    </footer>
  );
};
