import React, { useState } from "react";
import {
  Play,
  Pause,
  Trash2,
  ArrowUp,
  ArrowDown,
  ListPlus,
  Clock,
  CheckCircle2,
  XCircle,
  Timer,
} from "lucide-react";
import { scheduler, steam } from "../../wailsjs/go/models";

interface SmartQueuePanelProps {
  appId: number;
  achievements: steam.Achievement[];
  queueState: scheduler.QueueSnapshot | null;
  onBuildQueue: (ids: string[], cfg: scheduler.SchedulerConfig) => Promise<void>;
  onStartQueue: () => Promise<void>;
  onPauseQueue: () => Promise<void>;
  onClearQueue: () => Promise<void>;
  onReorderQueue: (orderedIds: string[]) => Promise<void>;
  onRemoveItem: (id: string) => Promise<void>;
}

function formatDuration(totalSec: number): string {
  if (totalSec <= 0) return "00:00";
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatETA(unixSec: number): string {
  if (!unixSec) return "—";
  return new Date(unixSec * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export const SmartQueuePanel: React.FC<SmartQueuePanelProps> = ({
  appId,
  achievements,
  queueState,
  onBuildQueue,
  onStartQueue,
  onPauseQueue,
  onClearQueue,
  onReorderQueue,
  onRemoveItem,
}) => {
  const [baseDelayMin, setBaseDelayMin] = useState<number>(
    queueState?.config?.baseDelayMinutes ?? 5
  );
  const [jitterSec, setJitterSec] = useState<number>(
    queueState?.config?.randomJitterSeconds ?? 30
  );
  const [pauseAfter, setPauseAfter] = useState<number>(
    queueState?.config?.multiPhasePauseAfter ?? 5
  );
  const [pauseHours, setPauseHours] = useState<number>(
    queueState?.config?.multiPhasePauseHours ?? 1
  );

  const items = queueState?.items || [];
  const isRunning = Boolean(queueState?.running);
  const belongsToOtherApp =
    queueState && queueState.appId !== 0 && queueState.appId !== appId && items.length > 0;

  const lockedCount = achievements.filter((a) => !a.isUnlocked).length;

  const handleLoadLockedSorted = async () => {
    const locked = achievements
      .filter((a) => !a.isUnlocked)
      .sort((a, b) => (b.globalPercent ?? -1) - (a.globalPercent ?? -1));

    const cfg = new scheduler.SchedulerConfig({
      baseDelayMinutes: baseDelayMin,
      randomJitterSeconds: jitterSec,
      multiPhasePauseAfter: pauseAfter,
      multiPhasePauseHours: pauseHours,
    });
    await onBuildQueue(
      locked.map((a) => a.id),
      cfg
    );
  };

  const moveItem = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    await onReorderQueue(copy.map((it) => it.achievementId));
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-5">
      {/* Top Settings + Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Scheduler Settings */}
        <div className="lg:col-span-2 bg-[#16202d] border border-[#2a475e] rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#66c0f4]" />
              Scheduler Settings
            </h2>
            <button
              disabled={isRunning || lockedCount === 0}
              onClick={handleLoadLockedSorted}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition ${
                isRunning || lockedCount === 0
                  ? "bg-[#2a333d] text-[#67707b] cursor-not-allowed"
                  : "bg-[#1a9fff] hover:bg-[#38aeff] text-white cursor-pointer"
              }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              Queue Locked ({lockedCount}) by Rarity
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[#8f98a0] block">Base Delay (min)</span>
              <input
                type="number"
                min={0}
                disabled={isRunning}
                value={baseDelayMin}
                onChange={(e) => setBaseDelayMin(Math.max(0, parseInt(e.target.value || "0", 10)))}
                className="w-full bg-[#101216] border border-[#2a475e] focus:border-[#66c0f4] rounded px-2.5 py-1.5 text-white font-mono outline-none disabled:opacity-50"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#8f98a0] block">Random Jitter (±sec)</span>
              <input
                type="number"
                min={0}
                disabled={isRunning}
                value={jitterSec}
                onChange={(e) => setJitterSec(Math.max(0, parseInt(e.target.value || "0", 10)))}
                className="w-full bg-[#101216] border border-[#2a475e] focus:border-[#66c0f4] rounded px-2.5 py-1.5 text-white font-mono outline-none disabled:opacity-50"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#8f98a0] block">Pause After (items)</span>
              <input
                type="number"
                min={0}
                disabled={isRunning}
                value={pauseAfter}
                onChange={(e) => setPauseAfter(Math.max(0, parseInt(e.target.value || "0", 10)))}
                className="w-full bg-[#101216] border border-[#2a475e] focus:border-[#66c0f4] rounded px-2.5 py-1.5 text-white font-mono outline-none disabled:opacity-50"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#8f98a0] block">Phase Pause (hrs)</span>
              <input
                type="number"
                min={0}
                step="0.25"
                disabled={isRunning}
                value={pauseHours}
                onChange={(e) => setPauseHours(Math.max(0, parseFloat(e.target.value || "0")))}
                className="w-full bg-[#101216] border border-[#2a475e] focus:border-[#66c0f4] rounded px-2.5 py-1.5 text-white font-mono outline-none disabled:opacity-50"
              />
            </label>
          </div>
        </div>

        {/* Live Status & Controls */}
        <div className="bg-[#16202d] border border-[#2a475e] rounded-md p-4 flex flex-col justify-between space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8f98a0]">Next Unlock Countdown</span>
              <span className="font-mono font-bold text-[#66c0f4] text-sm flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" />
                {isRunning ? formatDuration(queueState?.remainingSeconds ?? 0) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8f98a0]">Estimated Completion (ETA)</span>
              <span className="font-mono text-white">
                {items.length > 0 ? formatETA(queueState?.etaTimestamp ?? 0) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#8f98a0]">Progress</span>
              <span className="font-mono text-[#c7d5e0]">
                {queueState?.completedCount ?? 0} / {queueState?.totalCount ?? 0}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            {!isRunning ? (
              <button
                disabled={items.length === 0 || Boolean(belongsToOtherApp)}
                onClick={onStartQueue}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-xs font-bold text-white transition ${
                  items.length > 0 && !belongsToOtherApp
                    ? "bg-gradient-to-b from-[#75b022] to-[#5c7e10] hover:from-[#86c62b] hover:to-[#698f13] cursor-pointer"
                    : "bg-[#2a333d] text-[#67707b] cursor-not-allowed"
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                {queueState?.paused ? "Resume" : "Start"}
              </button>
            ) : (
              <button
                onClick={onPauseQueue}
                className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white transition cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Pause
              </button>
            )}

            <button
              disabled={items.length === 0}
              onClick={onClearQueue}
              className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-1 transition ${
                items.length > 0
                  ? "bg-[#1b2838] border-red-500/40 hover:bg-red-500/15 text-red-300 cursor-pointer"
                  : "bg-[#1b2838] border-[#2a475e] text-[#67707b] cursor-not-allowed"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>
      </div>

      {belongsToOtherApp && (
        <div className="bg-amber-500/10 border border-amber-500/40 rounded-md px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between">
          <span>
            Saved queue belongs to AppID <strong>{queueState?.appId}</strong>. Clear it or switch to
            that game to resume.
          </span>
        </div>
      )}

      {/* Queue Items Table */}
      <div className="bg-[#16202d] border border-[#2a475e] rounded-md overflow-hidden">
        {items.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#8f98a0]">
            Queue is empty. Click <strong>Queue Locked by Rarity</strong> above to build a schedule.
          </div>
        ) : (
          <div className="divide-y divide-[#2a475e]/60">
            {items.map((item, idx) => {
              const isUpNext = item.status === "UP_NEXT";
              const isDone = item.status === "COMPLETED";
              const isFailed = item.status === "FAILED";

              return (
                <div
                  key={item.achievementId}
                  className={`flex items-center gap-4 px-4 py-2.5 text-xs ${
                    isUpNext ? "bg-[#1a9fff]/10" : isDone ? "opacity-60" : ""
                  }`}
                >
                  <span className="w-6 text-center font-mono text-[#67707b]">{idx + 1}</span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white truncate">
                        {item.name || item.achievementId}
                      </span>
                      <span className="text-[10px] font-mono text-[#67707b]">
                        {item.achievementId}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8f98a0] truncate">
                      {item.error ? (
                        <span className="text-red-400">{item.error}</span>
                      ) : (
                        item.description || "No description"
                      )}
                    </p>
                  </div>

                  <div className="text-right w-20 shrink-0 font-mono text-[#66c0f4]">
                    {item.rarityPercent >= 0 ? `${item.rarityPercent.toFixed(1)}%` : "N/A"}
                  </div>

                  <div className="text-right w-20 shrink-0 font-mono text-[#c7d5e0]">
                    {isUpNext && isRunning
                      ? formatDuration(queueState?.remainingSeconds ?? 0)
                      : formatDuration(item.plannedDelaySec)}
                  </div>

                  <div className="w-24 shrink-0 flex justify-center">
                    {isUpNext && (
                      <span className="px-2 py-0.5 rounded bg-[#1a9fff]/25 text-[#66c0f4] font-bold text-[10px]">
                        UP NEXT
                      </span>
                    )}
                    {item.status === "PENDING" && (
                      <span className="px-2 py-0.5 rounded bg-[#2a475e]/60 text-[#c7d5e0] font-semibold text-[10px]">
                        PENDING
                      </span>
                    )}
                    {isDone && (
                      <span className="px-2 py-0.5 rounded bg-[#75b022]/25 text-[#a4e04b] font-bold text-[10px] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        DONE
                      </span>
                    )}
                    {isFailed && (
                      <span className="px-2 py-0.5 rounded bg-red-500/25 text-red-300 font-bold text-[10px] flex items-center gap-1">
                        <XCircle className="w-3 h-3" />
                        FAILED
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      disabled={isRunning || idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      title="Move Up"
                      className="p-1 rounded bg-[#1b2838] border border-[#2a475e] text-[#c7d5e0] hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={isRunning || idx === items.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      title="Move Down"
                      className="p-1 rounded bg-[#1b2838] border border-[#2a475e] text-[#c7d5e0] hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={isRunning}
                      onClick={() => onRemoveItem(item.achievementId)}
                      title="Remove"
                      className="p-1 rounded bg-[#1b2838] border border-[#2a475e] text-red-300 hover:bg-red-500/20 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
