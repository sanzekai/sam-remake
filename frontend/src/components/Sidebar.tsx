import React, { useState } from "react";
import { Home, Search, Star, Gamepad2, ArrowRight, Wifi, WifiOff, Lock } from "lucide-react";
import { library } from "../../wailsjs/go/models";

interface SidebarProps {
  games: library.Game[];
  selectedAppId: number | null;
  activeView: "home" | "game";
  favorites: Set<number>;
  steamOnline: boolean;
  loadingAppId: number | null;
  onSelectHome: () => void;
  onSelectGame: (appId: number, name?: string) => void;
  onOpenCustomAppId: (appId: number) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  games,
  selectedAppId,
  activeView,
  favorites,
  steamOnline,
  loadingAppId,
  onSelectHome,
  onSelectGame,
  onOpenCustomAppId,
}) => {
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "favorites">("all");
  const [installFilter, setInstallFilter] = useState<"all" | "installed" | "uninstalled">("all");

  const trimmed = query.trim();
  const isNumericQuery = /^\d+$/.test(trimmed);
  const parsedAppId = isNumericQuery ? parseInt(trimmed, 10) : 0;

  const filteredGames = games.filter((g) => {
    if (filterMode === "favorites" && !favorites.has(g.appId)) {
      return false;
    }
    if (installFilter === "installed" && !g.isInstalled) {
      return false;
    }
    if (installFilter === "uninstalled" && g.isInstalled) {
      return false;
    }
    if (!trimmed) return true;
    return (
      g.name.toLowerCase().includes(trimmed.toLowerCase()) ||
      String(g.appId).includes(trimmed)
    );
  });

  const selectedGame = games.find((g) => g.appId === selectedAppId);

  return (
    <aside className="w-[260px] shrink-0 bg-[#171a21] border-r border-[#2a475e] flex flex-col h-full">
      {/* Top Navigation */}
      <div className="p-3 border-b border-[#2a475e]/70 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onSelectHome}
            className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded text-xs font-bold tracking-wider uppercase transition ${
              activeView === "home"
                ? "bg-[#2a475e] text-white shadow-inner"
                : "bg-[#212631] text-[#c7d5e0] hover:bg-[#2a475e]/60 hover:text-white"
            }`}
          >
            <Home className="w-3.5 h-3.5 text-[#66c0f4]" />
            HOME
          </button>
          <button
            onClick={() => setFilterMode(filterMode === "all" ? "favorites" : "all")}
            title={filterMode === "all" ? "Show Favorites Only" : "Show All Games"}
            className={`py-2 px-2.5 rounded text-xs font-semibold flex items-center gap-1 transition ${
              filterMode === "favorites"
                ? "bg-[#2a475e] text-[#66c0f4]"
                : "bg-[#212631] text-[#8f98a0] hover:text-white"
            }`}
          >
            <Star className="w-3.5 h-3.5" fill={filterMode === "favorites" ? "currentColor" : "none"} />
            GAMES
          </button>
        </div>

        {/* Search / Manual AppID Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#8f98a0] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && parsedAppId > 0) {
                onOpenCustomAppId(parsedAppId);
              }
            }}
            placeholder="Search game or AppID..."
            className="w-full bg-[#101216] border border-[#2a475e]/80 focus:border-[#66c0f4] rounded pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-[#67707b] outline-none transition"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-[#101216] p-0.5 rounded border border-[#2a475e]/50">
          {(
            [
              { key: "all", label: "All Owned" },
              { key: "installed", label: "Installed" },
              { key: "uninstalled", label: "Uninstalled" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setInstallFilter(tab.key)}
              className={`py-1 px-1.5 rounded text-[10px] font-semibold transition cursor-pointer ${
                installFilter === tab.key
                  ? "bg-[#2a475e] text-white"
                  : "text-[#8f98a0] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isNumericQuery && parsedAppId > 0 && (
          <button
            onClick={() => onOpenCustomAppId(parsedAppId)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded bg-[#1a9fff]/15 hover:bg-[#1a9fff]/25 border border-[#1a9fff]/40 text-[#66c0f4] text-xs font-medium transition cursor-pointer"
          >
            <span>Open AppID: {parsedAppId}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Selected Game Cover Banner */}
      {selectedAppId && (
        <div className="px-3 pt-3 pb-2 border-b border-[#2a475e]/50">
          <div className="relative rounded overflow-hidden border border-[#2a475e] bg-[#16202d] aspect-[460/215]">
            <img
              src={
                selectedGame?.headerUrl ||
                `https://cdn.cloudflare.steamstatic.com/steam/apps/${selectedAppId}/header.jpg`
              }
              alt={selectedGame?.name || `App ${selectedAppId}`}
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2 py-1">
              <p className="text-[11px] font-semibold text-white truncate">
                {selectedGame?.name || `AppID ${selectedAppId}`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Vertical Game List */}
      <div className="flex-1 overflow-y-auto py-1.5 px-1.5 space-y-0.5">
        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#67707b]">
          {installFilter === "all"
            ? "All Owned"
            : installFilter === "installed"
            ? "Installed"
            : "Uninstalled"}{" "}
          ({filteredGames.length})
        </div>
        {filteredGames.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#67707b]">
            No matching games found.
          </div>
        ) : (
          filteredGames.map((game) => {
            const isActive = activeView === "game" && selectedAppId === game.appId;
            const isLockedOther = selectedAppId !== null && selectedAppId !== game.appId;
            const isLoading = loadingAppId === game.appId;
            const isFav = favorites.has(game.appId);

            return (
              <button
                key={game.appId}
                onClick={() => onSelectGame(game.appId, game.name)}
                className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded text-left transition group ${
                  isActive
                    ? "bg-[#2a475e] text-white"
                    : isLockedOther
                    ? "text-[#8f98a0] opacity-60 hover:opacity-85 hover:bg-[#212b38]/60"
                    : "text-[#c7d5e0] hover:bg-[#212b38] hover:text-white"
                }`}
              >
                <div className="w-7 h-4 rounded-sm overflow-hidden bg-[#101216] shrink-0 flex items-center justify-center border border-[#2a475e]/60">
                  <img
                    src={game.headerUrl}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <Gamepad2 className="w-3 h-3 text-[#67707b] hidden" />
                </div>
                <span className="flex-1 text-xs truncate font-medium">{game.name}</span>
                {!game.isInstalled && (
                  <span className="px-1 py-0.5 rounded bg-[#212631] text-[#8f98a0] text-[9px] font-medium shrink-0">
                    Not Installed
                  </span>
                )}
                {isLoading && (
                  <span className="w-2 h-2 rounded-full bg-[#66c0f4] animate-ping shrink-0" />
                )}
                {!isLoading && isLockedOther && (
                  <Lock className="w-3 h-3 text-[#67707b] shrink-0" />
                )}
                {!isLoading && !isLockedOther && isFav && (
                  <Star className="w-3 h-3 text-amber-400 shrink-0" fill="currentColor" />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Footer Steam Status */}
      <div className="px-3 py-2 border-t border-[#2a475e]/70 bg-[#14161c] flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          {steamOnline ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#75b022]" />
              <span className="text-[#c7d5e0] font-medium">Steam Online</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[#8f98a0]">Offline / Idle</span>
            </>
          )}
        </div>
        <span className="text-[10px] text-[#67707b]">SAM Remake</span>
      </div>
    </aside>
  );
};
