import React from "react";

interface StatusBarProps {
  connectedAppId: number | null;
  pendingCount: number;
  statusMessage: string | null;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  connectedAppId,
  pendingCount,
  statusMessage,
}) => {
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

      {statusMessage && (
        <span className="text-[#66c0f4] font-medium truncate max-w-md">{statusMessage}</span>
      )}
    </footer>
  );
};
