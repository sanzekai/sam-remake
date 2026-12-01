import React, { useMemo, useState } from "react";
import {
  Star,
  Archive,
  RotateCcw,
  Sliders,
  Clock,
  ArrowUpDown,
  Check,
  Play,
  Search,
  Eye,
  EyeOff,
  CheckSquare,
  Square,
  RefreshCw,
  Award,
  BarChart3,
  Lock,
  Unlock,
  AlertTriangle,
} from "lucide-react";
import { scheduler, steam } from "../../wailsjs/go/models";
import { SmartQueuePanel } from "./SmartQueuePanel";

interface GameWorkspaceProps {
  appId: number;
  gameName: string;
  achievements: steam.Achievement[];
  stats: steam.StatDefinition[];
  pendingAch: Record<string, boolean>;
  pendingStats: Record<string, { intValue: number; floatValue: number }>;
  queueState: scheduler.QueueSnapshot | null;
  isFavorite: boolean;
  isCommitting: boolean;
  onToggleFavorite: () => void;
  onToggleAchievement: (id: string, targetUnlocked: boolean) => void;
  onBulkAchievements: (updates: Record<string, boolean>) => void;
  onChangeStat: (id: string, type: string, value: number) => void;
  onCommitChanges: () => void;
  onResetAll: (alsoAchievements: boolean) => void;
  onFetchRarity: () => Promise<void>;
  onBuildQueue: (ids: string[], cfg: scheduler.SchedulerConfig) => Promise<void>;
  onStartQueue: () => Promise<void>;
  onPauseQueue: () => Promise<void>;
  onClearQueue: () => Promise<void>;
  onReorderQueue: (orderedIds: string[]) => Promise<void>;
  onRemoveQueueItem: (id: string) => Promise<void>;
}

export const GameWorkspace: React.FC<GameWorkspaceProps> = ({
  appId,
  gameName,
  achievements,
  stats,
  pendingAch,
  pendingStats,
  queueState,
  isFavorite,
  isCommitting,
  onToggleFavorite,
  onToggleAchievement,
  onBulkAchievements,
  onChangeStat,
  onCommitChanges,
  onResetAll,
  onFetchRarity,
  onBuildQueue,
  onStartQueue,
  onPauseQueue,
  onClearQueue,
  onReorderQueue,
  onRemoveQueueItem,
}) => {
  const [mainTab, setMainTab] = useState<"manual" | "queue">("manual");
  const [manualSubTab, setManualSubTab] = useState<"achievements" | "stats">("achievements");
  const [filterStatus, setFilterStatus] = useState<"all" | "locked" | "unlocked">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [revealHidden, setRevealHidden] = useState(false);
  const [sortByRarity, setSortByRarity] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showIdlerModal, setShowIdlerModal] = useState(false);
  const [showBackupNotice, setShowBackupNotice] = useState(false);

  const pendingCount = Object.keys(pendingAch).length + Object.keys(pendingStats).length;

  const unlockedCount = useMemo(() => {
    return achievements.filter((a) => {
      const effective = pendingAch[a.id] !== undefined ? pendingAch[a.id] : a.isUnlocked;
      return effective;
    }).length;
  }, [achievements, pendingAch]);

  const totalCount = achievements.length;
  const progressPercent = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  const displayedAchievements = useMemo(() => {
    let list = [...achievements];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q)
      );
    }

    if (filterStatus !== "all") {
      list = list.filter((a) => {
        const effective = pendingAch[a.id] !== undefined ? pendingAch[a.id] : a.isUnlocked;
        return filterStatus === "unlocked" ? effective : !effective;
      });
    }

    if (sortByRarity) {
      list.sort((a, b) => {
        const aEff = pendingAch[a.id] !== undefined ? pendingAch[a.id] : a.isUnlocked;
        const bEff = pendingAch[b.id] !== undefined ? pendingAch[b.id] : b.isUnlocked;
        if (aEff !== bEff) return aEff ? 1 : -1;
        return (b.globalPercent ?? -1) - (a.globalPercent ?? -1);
      });
    }

    return list;
  }, [achievements, searchQuery, filterStatus, sortByRarity, pendingAch]);

  const handleBulkAction = (mode: "all" | "none" | "invert") => {
    const updates: Record<string, boolean> = {};
    for (const a of displayedAchievements) {
      const current = pendingAch[a.id] !== undefined ? pendingAch[a.id] : a.isUnlocked;
      if (mode === "all") updates[a.id] = true;
      else if (mode === "none") updates[a.id] = false;
      else updates[a.id] = !current;
    }
    onBulkAchievements(updates);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Game Header */}
      <div className="bg-gradient-to-r from-[#16202d] via-[#1b2838] to-[#16202d] border-b border-[#2a475e] px-6 py-4 shrink-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-white truncate">{gameName}</h1>
              <span className="px-2 py-0.5 rounded bg-[#2a475e]/70 text-[11px] font-mono text-[#66c0f4] shrink-0">
                AppID {appId}
              </span>
            </div>

            {/* Progress Bar */}
            <div className="flex items-center gap-3 max-w-xl">
              <div className="flex-1 h-2 bg-[#101216] rounded-full overflow-hidden border border-[#2a475e]/60">
                <div
                  className="h-full bg-gradient-to-r from-[#1a9fff] to-[#66c0f4] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-xs font-medium text-[#c7d5e0] whitespace-nowrap">
                {unlockedCount} / {totalCount} Achievements • {progressPercent}%
              </span>
            </div>
          </div>

          {/* Utility Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onToggleFavorite}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition cursor-pointer ${
                isFavorite
                  ? "bg-amber-500/15 border-amber-400/50 text-amber-300"
                  : "bg-[#16202d] border-[#2a475e] text-[#c7d5e0] hover:border-[#66c0f4] hover:text-white"
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={isFavorite ? "currentColor" : "none"} />
              Favorite
            </button>

            <button
              onClick={() => setShowBackupNotice(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#16202d] border border-[#2a475e] hover:border-[#66c0f4] text-xs font-medium text-[#c7d5e0] hover:text-white transition cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-[#66c0f4]" />
              Snapshot
            </button>

            <button
              onClick={() => setShowResetModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#16202d] border border-red-500/40 hover:bg-red-500/15 text-xs font-medium text-red-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset All
            </button>
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="bg-[#16202d] border-b border-[#2a475e] px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMainTab("manual")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold transition cursor-pointer ${
              mainTab === "manual"
                ? "bg-[#2a475e] text-white border border-[#66c0f4]/50"
                : "bg-[#1b2838] text-[#8f98a0] hover:text-white border border-transparent"
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-[#66c0f4]" />
            Manual Edit
          </button>

          <button
            onClick={() => setMainTab("queue")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold transition cursor-pointer ${
              mainTab === "queue"
                ? "bg-[#2a475e] text-white border border-[#66c0f4]/50"
                : "bg-[#1b2838] text-[#8f98a0] hover:text-white border border-transparent"
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-[#66c0f4]" />
            Smart Queue
          </button>

          <button
            onClick={async () => {
              const next = !sortByRarity;
              setSortByRarity(next);
              if (next) {
                await onFetchRarity();
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border transition cursor-pointer ${
              sortByRarity
                ? "bg-[#1a9fff]/20 border-[#1a9fff] text-[#66c0f4]"
                : "bg-[#1b2838] border-[#2a475e] text-[#c7d5e0] hover:border-[#66c0f4]"
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            Auto-Sort by Global Rarity
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowIdlerModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#1b2838] border border-[#2a475e] hover:border-[#66c0f4] text-xs font-medium text-[#c7d5e0] hover:text-white transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#66c0f4]" />
            Playtime Idler
          </button>

          <button
            disabled={pendingCount === 0 || isCommitting}
            onClick={onCommitChanges}
            className={`flex items-center gap-2 px-4 py-1.5 rounded text-xs font-bold text-white shadow transition ${
              pendingCount > 0 && !isCommitting
                ? "bg-gradient-to-b from-[#75b022] to-[#5c7e10] hover:from-[#86c62b] hover:to-[#698f13] cursor-pointer"
                : "bg-[#2a333d] text-[#67707b] cursor-not-allowed"
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{isCommitting ? "Committing..." : "Commit Changes"}</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-black/35 text-[11px] font-mono">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {mainTab === "queue" ? (
        <SmartQueuePanel
          appId={appId}
          achievements={achievements}
          queueState={queueState}
          onBuildQueue={onBuildQueue}
          onStartQueue={onStartQueue}
          onPauseQueue={onPauseQueue}
          onClearQueue={onClearQueue}
          onReorderQueue={onReorderQueue}
          onRemoveItem={onRemoveQueueItem}
        />
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-Tabs & Filter Bar */}
          <div className="px-6 py-2.5 bg-[#1b2838] border-b border-[#2a475e]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-1 bg-[#16202d] p-1 rounded border border-[#2a475e]">
              <button
                onClick={() => setManualSubTab("achievements")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  manualSubTab === "achievements"
                    ? "bg-[#2a475e] text-white"
                    : "text-[#8f98a0] hover:text-white"
                }`}
              >
                <Award className="w-3.5 h-3.5 text-[#66c0f4]" />
                Achievements ({achievements.length})
              </button>
              <button
                onClick={() => setManualSubTab("stats")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                  manualSubTab === "stats"
                    ? "bg-[#2a475e] text-white"
                    : "text-[#8f98a0] hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5 text-[#66c0f4]" />
                Stats Editor ({stats.length})
              </button>
            </div>

            {manualSubTab === "achievements" && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Filter status */}
                <div className="flex items-center bg-[#16202d] rounded border border-[#2a475e] p-0.5 text-xs">
                  {(["all", "locked", "unlocked"] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => setFilterStatus(status)}
                      className={`px-2.5 py-1 rounded capitalize transition cursor-pointer ${
                        filterStatus === status
                          ? "bg-[#2a475e] text-white font-semibold"
                          : "text-[#8f98a0] hover:text-white"
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8f98a0] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter achievements..."
                    className="bg-[#16202d] border border-[#2a475e] focus:border-[#66c0f4] rounded pl-8 pr-2.5 py-1 text-xs text-white placeholder-[#67707b] outline-none w-44"
                  />
                </div>

                {/* Reveal Hidden */}
                <button
                  onClick={() => setRevealHidden(!revealHidden)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded border text-xs transition cursor-pointer ${
                    revealHidden
                      ? "bg-[#1a9fff]/20 border-[#1a9fff] text-[#66c0f4]"
                      : "bg-[#16202d] border-[#2a475e] text-[#8f98a0] hover:text-white"
                  }`}
                >
                  {revealHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  Reveal Hidden
                </button>

                {/* Bulk Actions */}
                <div className="flex items-center gap-1 border-l border-[#2a475e] pl-2">
                  <button
                    onClick={() => handleBulkAction("all")}
                    title="Select All"
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#16202d] border border-[#2a475e] hover:border-[#66c0f4] text-xs text-[#c7d5e0] cursor-pointer"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-[#75b022]" />
                    All
                  </button>
                  <button
                    onClick={() => handleBulkAction("none")}
                    title="Deselect All"
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#16202d] border border-[#2a475e] hover:border-[#66c0f4] text-xs text-[#c7d5e0] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 text-[#8f98a0]" />
                    None
                  </button>
                  <button
                    onClick={() => handleBulkAction("invert")}
                    title="Invert Selection"
                    className="flex items-center gap-1 px-2 py-1 rounded bg-[#16202d] border border-[#2a475e] hover:border-[#66c0f4] text-xs text-[#c7d5e0] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#66c0f4]" />
                    Invert
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* List Body */}
          <div className="flex-1 overflow-y-auto p-6">
            {manualSubTab === "achievements" ? (
              displayedAchievements.length === 0 ? (
                <div className="bg-[#16202d] border border-[#2a475e] rounded-md p-10 text-center text-xs text-[#8f98a0]">
                  No achievements match the current filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {displayedAchievements.map((ach) => {
                    const hasPending = pendingAch[ach.id] !== undefined;
                    const effectiveUnlocked = hasPending ? pendingAch[ach.id] : ach.isUnlocked;
                    const isMasked = ach.hidden && !effectiveUnlocked && !revealHidden;
                    const iconSrc = effectiveUnlocked
                      ? ach.iconUrl || ach.iconGrayUrl
                      : ach.iconGrayUrl || ach.iconUrl;

                    return (
                      <div
                        key={ach.id}
                        onClick={() => onToggleAchievement(ach.id, !effectiveUnlocked)}
                        className={`flex items-center gap-4 p-3 rounded-md border transition cursor-pointer ${
                          hasPending
                            ? effectiveUnlocked
                              ? "bg-[#1a2f23] border-[#75b022]/70"
                              : "bg-[#2f1e1e] border-amber-500/70"
                            : effectiveUnlocked
                            ? "bg-[#16202d] border-[#2a475e] hover:border-[#66c0f4]"
                            : "bg-[#16202d]/70 border-[#2a475e]/60 hover:border-[#66c0f4]"
                        }`}
                      >
                        {/* Icon */}
                        <div className="w-12 h-12 rounded bg-[#101216] border border-[#2a475e] shrink-0 overflow-hidden flex items-center justify-center">
                          {iconSrc ? (
                            <img
                              src={iconSrc}
                              alt={ach.name}
                              className={`w-full h-full object-cover ${
                                !effectiveUnlocked ? "grayscale opacity-65" : ""
                              }`}
                            />
                          ) : effectiveUnlocked ? (
                            <Unlock className="w-5 h-5 text-[#66c0f4]" />
                          ) : (
                            <Lock className="w-5 h-5 text-[#67707b]" />
                          )}
                        </div>

                        {/* Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white truncate">
                              {isMasked ? "Hidden Achievement" : ach.name || ach.id}
                            </span>
                            <span className="text-[10px] font-mono text-[#67707b]">
                              {ach.id}
                            </span>
                            {ach.hidden && (
                              <span className="px-1.5 py-0.5 rounded bg-[#2a475e]/60 text-[10px] text-[#8f98a0]">
                                Hidden
                              </span>
                            )}
                            {hasPending && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  effectiveUnlocked
                                    ? "bg-[#75b022]/25 text-[#a4e04b]"
                                    : "bg-amber-500/25 text-amber-300"
                                }`}
                              >
                                {effectiveUnlocked ? "Pending Unlock" : "Pending Lock"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#8f98a0] mt-0.5 line-clamp-2">
                            {isMasked
                              ? "Details hidden until unlocked or revealed."
                              : ach.description || "No description available."}
                          </p>
                        </div>

                        {/* Rarity + Toggle */}
                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right">
                            <div className="text-xs font-mono text-[#66c0f4]">
                              {ach.globalPercent >= 0 ? `${ach.globalPercent.toFixed(1)}%` : "N/A"}
                            </div>
                            <div className="text-[10px] text-[#67707b]">Global</div>
                          </div>

                          <div
                            className={`w-10 h-5 rounded-full p-0.5 transition flex items-center ${
                              effectiveUnlocked ? "bg-[#75b022] justify-end" : "bg-[#2a333d] justify-start"
                            }`}
                          >
                            <div className="w-4 h-4 rounded-full bg-white shadow" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : stats.length === 0 ? (
              <div className="bg-[#16202d] border border-[#2a475e] rounded-md p-10 text-center text-xs text-[#8f98a0]">
                No editable stats found in the local schema for this game.
              </div>
            ) : (
              <div className="bg-[#16202d] border border-[#2a475e] rounded-md overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#141a24] border-b border-[#2a475e] text-[#8f98a0] uppercase text-[10px] tracking-wider">
                      <th className="py-2.5 px-4">Stat Name</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Constraints</th>
                      <th className="py-2.5 px-4 w-48">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a475e]/50">
                    {stats.map((st) => {
                      const pending = pendingStats[st.id];
                      const currentVal =
                        st.type === "INT"
                          ? pending?.intValue ?? st.intValue
                          : pending?.floatValue ?? st.floatValue;

                      return (
                        <tr key={st.id} className="hover:bg-[#1b2838]/60">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-white">{st.displayName || st.id}</div>
                            <div className="text-[10px] font-mono text-[#67707b]">{st.id}</div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-[#2a475e]/60 font-mono text-[10px] text-[#66c0f4]">
                              {st.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-[#8f98a0]">
                            {st.incrementOnly ? "Increment Only" : "Editable"}
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="number"
                              step={st.type === "FLOAT" ? "0.01" : "1"}
                              value={currentVal}
                              onChange={(e) => {
                                const parsed =
                                  st.type === "INT"
                                    ? parseInt(e.target.value || "0", 10)
                                    : parseFloat(e.target.value || "0");
                                if (!isNaN(parsed)) {
                                  onChangeStat(st.id, st.type, parsed);
                                }
                              }}
                              className={`w-full bg-[#101216] border rounded px-2.5 py-1 text-xs text-white font-mono outline-none ${
                                pending ? "border-[#75b022]" : "border-[#2a475e] focus:border-[#66c0f4]"
                              }`}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#16202d] border border-[#2a475e] rounded-lg max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-white">Reset All Stats & Achievements?</h3>
            </div>
            <p className="text-xs text-[#8f98a0] leading-relaxed">
              This will immediately reset your progress for <strong className="text-white">{gameName}</strong> on Steam.
              Choose whether to reset only stats or both stats and achievements.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="px-3 py-1.5 rounded bg-[#212b38] text-xs text-[#c7d5e0] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowResetModal(false);
                  onResetAll(false);
                }}
                className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer"
              >
                Reset Stats Only
              </button>
              <button
                onClick={() => {
                  setShowResetModal(false);
                  onResetAll(true);
                }}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
              >
                Reset Stats & Achievements
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Playtime Idler Placeholder Modal */}
      {showIdlerModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#16202d] border border-[#2a475e] rounded-lg max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-[#66c0f4]" />
              Multi-Game Headless Idler
            </h3>
            <p className="text-xs text-[#8f98a0] leading-relaxed">
              Headless multi-game playtime idling will be implemented in{" "}
              <span className="text-[#66c0f4] font-semibold">Sprint 4</span>.
            </p>
            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowIdlerModal(false)}
                className="px-3.5 py-1.5 rounded bg-[#2a475e] text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup/Snapshot Placeholder Modal */}
      {showBackupNotice && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#16202d] border border-[#2a475e] rounded-lg max-w-sm w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Archive className="w-4 h-4 text-[#66c0f4]" />
              Snapshot Backup & Restore
            </h3>
            <p className="text-xs text-[#8f98a0] leading-relaxed">
              JSON Snapshot export & restore will be implemented in{" "}
              <span className="text-[#66c0f4] font-semibold">Sprint 4</span>.
            </p>
            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowBackupNotice(false)}
                className="px-3.5 py-1.5 rounded bg-[#2a475e] text-xs font-semibold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
