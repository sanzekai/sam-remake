import React, { useEffect, useState } from "react";
import { Play, Square, X, Plus, Clock, Hash } from "lucide-react";
import {
  GetActiveIdlers,
  StartIdleGame,
  StopAllIdle,
  StopIdleGame,
} from "../../wailsjs/go/main/App";
import { idler, library } from "../../wailsjs/go/models";

interface IdlerModalProps {
  games: library.Game[];
  currentAppId: number;
  onClose: () => void;
}

function formatSec(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export const IdlerModal: React.FC<IdlerModalProps> = ({
  games,
  currentAppId,
  onClose,
}) => {
  const [sessions, setSessions] = useState<idler.IdlerSession[]>([]);
  const [manualAppId, setManualAppId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const list = await GetActiveIdlers();
      setSessions(list || []);
    } catch (err) {
      setError(String(err));
    }
  };

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleStart = async (appId: number) => {
    setError(null);
    try {
      await StartIdleGame(appId);
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const handleStop = async (appId: number) => {
    setError(null);
    try {
      await StopIdleGame(appId);
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const handleStopAll = async () => {
    setError(null);
    try {
      await StopAllIdle();
      await refresh();
    } catch (err) {
      setError(String(err));
    }
  };

  const activeSet = new Set(sessions.map((s) => s.appId));

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <div className="bg-[#16202d] border border-[#2a475e] rounded-lg max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#2a475e] bg-[#141a24] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Play className="w-4 h-4 text-[#66c0f4]" />
            <h3 className="text-sm font-bold text-white">Multi-Game Headless Idler</h3>
            <span className="px-2 py-0.5 rounded bg-[#2a475e]/70 text-[10px] font-mono text-[#66c0f4]">
              {sessions.length} / 10 Active
            </span>
          </div>
          <button onClick={onClose} className="text-[#8f98a0] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="bg-red-900/40 border border-red-500/50 rounded px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          {/* Manual AppID Input */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Hash className="w-3.5 h-3.5 text-[#8f98a0] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min={1}
                value={manualAppId}
                onChange={(e) => setManualAppId(e.target.value)}
                placeholder="Enter AppID to idle..."
                className="w-full bg-[#101216] border border-[#2a475e] focus:border-[#66c0f4] rounded pl-8 pr-3 py-1.5 text-xs text-white outline-none"
              />
            </div>
            <button
              onClick={() => {
                const id = parseInt(manualAppId.trim(), 10);
                if (!isNaN(id) && id > 0) {
                  handleStart(id);
                  setManualAppId("");
                }
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#1a9fff] hover:bg-[#38aeff] text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Start AppID
            </button>
            {currentAppId > 0 && !activeSet.has(currentAppId) && (
              <button
                onClick={() => handleStart(currentAppId)}
                className="px-3 py-1.5 rounded bg-[#2a475e] hover:bg-[#365a77] text-xs font-semibold text-white cursor-pointer"
              >
                Idle Current ({currentAppId})
              </button>
            )}
          </div>

          {/* Active Sessions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-[#8f98a0] text-[10px]">
                Active Idle Workers ({sessions.length})
              </span>
              {sessions.length > 0 && (
                <button
                  onClick={handleStopAll}
                  className="text-red-300 hover:text-red-200 text-[11px] font-semibold cursor-pointer"
                >
                  Stop All
                </button>
              )}
            </div>

            {sessions.length === 0 ? (
              <div className="bg-[#1b2838] border border-[#2a475e]/60 rounded p-4 text-center text-xs text-[#8f98a0]">
                No active idle workers running.
              </div>
            ) : (
              <div className="space-y-1.5">
                {sessions.map((s) => {
                  const game = games.find((g) => g.appId === s.appId);
                  return (
                    <div
                      key={s.appId}
                      className="flex items-center justify-between bg-[#1b2838] border border-[#2a475e] rounded px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {game?.name || `AppID ${s.appId}`}
                        </div>
                        <div className="text-[10px] font-mono text-[#67707b]">
                          AppID {s.appId} • PID {s.pid}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-[#a4e04b] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatSec(s.durationSec)}
                        </span>
                        <button
                          onClick={() => handleStop(s.appId)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/80 hover:bg-red-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Square className="w-3 h-3" />
                          Stop
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Add from Library */}
          {games.length > 0 && (
            <div className="space-y-2">
              <div className="font-bold uppercase tracking-wider text-[#8f98a0] text-[10px]">
                Installed Games
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                {games.map((g) => {
                  const running = activeSet.has(g.appId);
                  return (
                    <div
                      key={g.appId}
                      className="flex items-center justify-between bg-[#101216]/60 border border-[#2a475e]/60 rounded px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate text-[#c7d5e0] mr-2">{g.name}</span>
                      <button
                        disabled={running}
                        onClick={() => handleStart(g.appId)}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                          running
                            ? "bg-[#75b022]/25 text-[#a4e04b] cursor-default"
                            : "bg-[#2a475e] hover:bg-[#365a77] text-white cursor-pointer"
                        }`}
                      >
                        {running ? "Idling" : "Start"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
