import React, { useState } from "react";
import { Gamepad2, Search, Star, Hash, ArrowRight } from "lucide-react";
import { library } from "../../wailsjs/go/models";

interface HomeGridProps {
  games: library.Game[];
  favorites: Set<number>;
  onSelectGame: (appId: number, name?: string) => void;
  onToggleFavorite: (appId: number) => void;
  onOpenCustomAppId: (appId: number) => void;
}

export const HomeGrid: React.FC<HomeGridProps> = ({
  games,
  favorites,
  onSelectGame,
  onToggleFavorite,
  onOpenCustomAppId,
}) => {
  const [manualAppId, setManualAppId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [installFilter, setInstallFilter] = useState<"all" | "installed" | "uninstalled">("all");

  const trimmedSearch = searchQuery.trim();
  const isNumericSearch = /^\d+$/.test(trimmedSearch);
  const parsedSearchAppId = isNumericSearch ? parseInt(trimmedSearch, 10) : 0;

  const filteredGames = games.filter((g) => {
    if (installFilter === "installed" && !g.isInstalled) return false;
    if (installFilter === "uninstalled" && g.isInstalled) return false;
    if (!trimmedSearch) return true;
    return (
      g.name.toLowerCase().includes(trimmedSearch.toLowerCase()) ||
      String(g.appId).includes(trimmedSearch)
    );
  });

  const handleLoadManual = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(manualAppId.trim(), 10);
    if (!isNaN(parsed) && parsed > 0) {
      onOpenCustomAppId(parsed);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2a475e] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">Your Steam Library</h1>
          <p className="text-xs text-[#8f98a0] mt-1">
            Select any owned game (installed or uninstalled) or enter an AppID to manage achievements and stats.
          </p>
        </div>

        <form onSubmit={handleLoadManual} className="flex items-center gap-2">
          <div className="relative">
            <Hash className="w-3.5 h-3.5 text-[#8f98a0] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              min="1"
              value={manualAppId}
              onChange={(e) => setManualAppId(e.target.value)}
              placeholder="Enter AppID (e.g. 1213700)"
              className="bg-[#16202d] border border-[#2a475e] focus:border-[#66c0f4] rounded pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#67707b] outline-none w-52"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded bg-[#1a9fff] hover:bg-[#38aeff] text-white text-xs font-semibold transition cursor-pointer"
          >
            Connect AppID
          </button>
        </form>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 bg-[#16202d] p-1 rounded border border-[#2a475e]">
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
              className={`px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                installFilter === tab.key
                  ? "bg-[#2a475e] text-white"
                  : "text-[#8f98a0] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[#8f98a0] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && parsedSearchAppId > 0) {
                onOpenCustomAppId(parsedSearchAppId);
              }
            }}
            placeholder="Filter library or type AppID..."
            className="w-full bg-[#16202d] border border-[#2a475e] focus:border-[#66c0f4] rounded pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#67707b] outline-none"
          />
        </div>
      </div>

      {isNumericSearch && parsedSearchAppId > 0 && (
        <button
          onClick={() => onOpenCustomAppId(parsedSearchAppId)}
          className="w-full flex items-center justify-between px-4 py-3 rounded-md bg-[#1a9fff]/15 hover:bg-[#1a9fff]/25 border border-[#1a9fff]/40 text-[#66c0f4] text-sm font-semibold transition cursor-pointer"
        >
          <span>Open AppID: {parsedSearchAppId}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      )}

      {filteredGames.length === 0 ? (
        <div className="bg-[#16202d] border border-[#2a475e] rounded-lg p-12 text-center space-y-3">
          <Gamepad2 className="w-10 h-10 text-[#66c0f4] mx-auto opacity-70" />
          <h2 className="text-base font-semibold text-white">No Matching Games Found</h2>
          <p className="text-xs text-[#8f98a0] max-w-md mx-auto">
            You can still connect to any owned game by entering its Steam AppID above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredGames.map((game) => {
            const isFav = favorites.has(game.appId);
            return (
              <div
                key={game.appId}
                onClick={() => onSelectGame(game.appId, game.name)}
                className="group bg-[#16202d] border border-[#2a475e] hover:border-[#66c0f4] rounded-md overflow-hidden cursor-pointer transition shadow-md hover:shadow-xl flex flex-col"
              >
                <div className="relative aspect-[460/215] bg-[#101216] overflow-hidden">
                  <img
                    src={game.headerUrl}
                    alt={game.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(game.appId);
                    }}
                    title={isFav ? "Remove from Favorites" : "Add to Favorites"}
                    className="absolute top-2 right-2 p-1.5 rounded bg-black/60 hover:bg-black/80 text-amber-400 transition"
                  >
                    <Star className="w-3.5 h-3.5" fill={isFav ? "currentColor" : "none"} />
                  </button>
                  <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-[#66c0f4]">
                    {game.appId}
                  </span>
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white truncate group-hover:text-[#66c0f4] transition">
                    {game.name}
                  </span>
                  {!game.isInstalled && (
                    <span className="px-1.5 py-0.5 rounded bg-[#212631] text-[#8f98a0] text-[10px] font-medium shrink-0">
                      Not Installed
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
