import { useEffect, useState } from "react";
import {
  BuildSmartQueue,
  ClearQueue,
  CommitChanges,
  ConnectGame,
  DisconnectGame,
  FetchGlobalRarity,
  GetActiveSession,
  GetLibraryGames,
  GetQueueState,
  PauseQueue,
  RemoveQueueItem,
  ReorderQueue,
  ResetAllStats,
  ResolveCustomAppID,
  StartQueue,
} from "../wailsjs/go/main/App";
import { EventsOn } from "../wailsjs/runtime/runtime";
import { library, scheduler, service, steam } from "../wailsjs/go/models";
import { Sidebar } from "./components/Sidebar";
import { HomeGrid } from "./components/HomeGrid";
import { GameWorkspace } from "./components/GameWorkspace";
import { StatusBar } from "./components/StatusBar";
import { SplashScreen } from "./components/SplashScreen";
import { AlertCircle, AlertTriangle, Loader2, Power } from "lucide-react";

const FAVORITES_STORAGE_KEY = "sam-remake-favorites";

function App() {
  const [games, setGames] = useState<library.Game[]>([]);
  const [activeView, setActiveView] = useState<"home" | "game">("home");
  const [selectedAppId, setSelectedAppId] = useState<number | null>(null);
  const [selectedGameName, setSelectedGameName] = useState<string>("");
  const [loadingAppId, setLoadingAppId] = useState<number | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);

  const [achievements, setAchievements] = useState<steam.Achievement[]>([]);
  const [stats, setStats] = useState<steam.StatDefinition[]>([]);
  const [pendingAch, setPendingAch] = useState<Record<string, boolean>>({});
  const [pendingStats, setPendingStats] = useState<
    Record<string, { type: string; intValue: number; floatValue: number }>
  >({});
  const [queueState, setQueueState] = useState<scheduler.QueueSnapshot | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [steamOnline, setSteamOnline] = useState(false);
  const [switchWarningTarget, setSwitchWarningTarget] = useState<{
    appId: number;
    name?: string;
  } | null>(null);
  const [showSplash, setShowSplash] = useState(true);

  const [favorites, setFavorites] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        return new Set<number>(JSON.parse(raw));
      }
    } catch {
      // ignore storage errors
    }
    return new Set<number>();
  });

  useEffect(() => {
    GetLibraryGames()
      .then((list) => setGames(list || []))
      .catch((err) => setErrorMsg(String(err)));

    GetQueueState()
      .then((snap) => {
        if (snap) setQueueState(snap);
      })
      .catch(() => {});

    GetActiveSession()
      .then((sess) => {
        if (sess && sess.appId > 0) {
          connectToGame(sess.appId, sess.gameName);
        }
      })
      .catch(() => {});

    const unsubscribe = EventsOn("queue:tick", (snap: scheduler.QueueSnapshot) => {
      setQueueState(snap);
      // Reflect newly completed achievements in the active achievement list
      if (snap?.items?.length) {
        const completedIds = new Set(
          snap.items.filter((i) => i.status === "COMPLETED").map((i) => i.achievementId)
        );
        if (completedIds.size > 0) {
          setAchievements((prev) =>
            prev.map((a) => (completedIds.has(a.id) ? { ...a, isUnlocked: true } : a))
          );
        }
      }
    });

    return () => {
      if (typeof unsubscribe === "function") {
        unsubscribe();
      }
    };
  }, []);

  const toggleFavorite = (appId: number) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) next.delete(appId);
      else next.add(appId);
      try {
        localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const connectToGame = async (appId: number, knownName?: string) => {
    setErrorMsg(null);
    setStatusMsg(`Connecting to AppID ${appId}...`);
    setLoadingAppId(appId);

    try {
      const data = await ConnectGame(appId);
      const matched = games.find((g) => g.appId === appId);
      setSelectedAppId(appId);
      setSelectedGameName(knownName || matched?.name || `AppID ${appId}`);
      setAchievements(data.achievements || []);
      setStats(data.stats || []);
      setPendingAch({});
      setPendingStats({});
      setSteamOnline(true);
      setActiveView("game");
      setStatusMsg(
        `Loaded ${(data.achievements || []).length} achievements and ${(data.stats || []).length} stats.`
      );
    } catch (err) {
      setErrorMsg(`Failed to connect to AppID ${appId}: ${String(err)}`);
      setStatusMsg(null);
    } finally {
      setLoadingAppId(null);
    }
  };

  const handleSelectGame = async (appId: number, knownName?: string) => {
    if (selectedAppId !== null && selectedAppId !== appId) {
      setSwitchWarningTarget({ appId, name: knownName });
      return;
    }
    await connectToGame(appId, knownName);
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    try {
      await DisconnectGame();
    } catch {
      // ignore
    }
    setSelectedAppId(null);
    setSelectedGameName("");
    setAchievements([]);
    setStats([]);
    setPendingAch({});
    setPendingStats({});
    setSteamOnline(false);
    setActiveView("home");
    setStatusMsg("Disconnected from Steam session.");
  };

  const handleDisconnectAndSwitch = async () => {
    const target = switchWarningTarget;
    setSwitchWarningTarget(null);
    await handleDisconnect();
    if (target) {
      await connectToGame(target.appId, target.name);
    }
  };

  const handleToggleAchievement = (id: string, targetUnlocked: boolean) => {
    const original = achievements.find((a) => a.id === id);
    if (!original) return;

    setPendingAch((prev) => {
      const next = { ...prev };
      if (targetUnlocked === original.isUnlocked) {
        delete next[id];
      } else {
        next[id] = targetUnlocked;
      }
      return next;
    });
  };

  const handleBulkAchievements = (updates: Record<string, boolean>) => {
    setPendingAch((prev) => {
      const next = { ...prev };
      for (const [id, targetUnlocked] of Object.entries(updates)) {
        const original = achievements.find((a) => a.id === id);
        if (!original) continue;
        if (targetUnlocked === original.isUnlocked) {
          delete next[id];
        } else {
          next[id] = targetUnlocked;
        }
      }
      return next;
    });
  };

  const handleChangeStat = (id: string, type: string, value: number) => {
    const original = stats.find((s) => s.id === id);
    if (!original) return;

    setPendingStats((prev) => {
      const next = { ...prev };
      const isSame =
        type === "INT" ? value === original.intValue : value === original.floatValue;
      if (isSame) {
        delete next[id];
      } else {
        next[id] = {
          type,
          intValue: type === "INT" ? value : original.intValue,
          floatValue: type === "FLOAT" ? value : original.floatValue,
        };
      }
      return next;
    });
  };

  const handleCommitChanges = async () => {
    if (!selectedAppId) return;
    setErrorMsg(null);
    setIsCommitting(true);
    setStatusMsg("Committing changes to Steam...");

    try {
      const achChanges = Object.entries(pendingAch).map(
        ([id, unlock]) => new service.AchievementChange({ id, unlock })
      );
      const statChanges = Object.entries(pendingStats).map(
        ([id, val]) =>
          new service.StatChange({
            id,
            type: val.type,
            intValue: val.intValue,
            floatValue: val.floatValue,
          })
      );

      await CommitChanges(selectedAppId, achChanges, statChanges);

      const refreshed = await ConnectGame(selectedAppId);
      setAchievements(refreshed.achievements || []);
      setStats(refreshed.stats || []);
      setPendingAch({});
      setPendingStats({});
      setStatusMsg(`Committed ${achChanges.length + statChanges.length} change(s) successfully.`);
    } catch (err) {
      setErrorMsg(`Commit failed: ${String(err)}`);
      setStatusMsg(null);
    } finally {
      setIsCommitting(false);
    }
  };

  const handleResetAll = async (alsoAchievements: boolean) => {
    if (!selectedAppId) return;
    setErrorMsg(null);
    setStatusMsg("Resetting stats...");

    try {
      await ResetAllStats(selectedAppId, alsoAchievements);
      const refreshed = await ConnectGame(selectedAppId);
      setAchievements(refreshed.achievements || []);
      setStats(refreshed.stats || []);
      setPendingAch({});
      setPendingStats({});
      setStatusMsg(alsoAchievements ? "Reset all stats and achievements." : "Reset all stats.");
    } catch (err) {
      setErrorMsg(`Reset failed: ${String(err)}`);
      setStatusMsg(null);
    }
  };

  const handleFetchRarity = async () => {
    if (!selectedAppId) return;
    try {
      const rarityMap = await FetchGlobalRarity(selectedAppId);
      if (rarityMap && Object.keys(rarityMap).length > 0) {
        setAchievements((prev) =>
          prev.map((a) => ({
            ...a,
            globalPercent: rarityMap[a.id] !== undefined ? rarityMap[a.id] : -1,
          }))
        );
        setStatusMsg("Updated global achievement rarity from Steam Web API.");
      }
    } catch {
      // ignore rarity errors gracefully
    }
  };

  const refreshQueueState = async () => {
    try {
      const snap = await GetQueueState();
      setQueueState(snap);
    } catch {
      // ignore
    }
  };

  const handleBuildQueue = async (ids: string[], cfg: scheduler.SchedulerConfig) => {
    if (!selectedAppId) return;
    setErrorMsg(null);
    try {
      await BuildSmartQueue(selectedAppId, ids, cfg);
      await refreshQueueState();
      setStatusMsg(`Built Smart Queue with ${ids.length} item(s).`);
    } catch (err) {
      setErrorMsg(`Failed to build queue: ${String(err)}`);
    }
  };

  const handleStartQueue = async () => {
    if (!selectedAppId) return;
    setErrorMsg(null);
    try {
      await StartQueue(selectedAppId);
      await refreshQueueState();
      setStatusMsg("Smart Queue started.");
    } catch (err) {
      setErrorMsg(`Failed to start queue: ${String(err)}`);
    }
  };

  const handlePauseQueue = async () => {
    setErrorMsg(null);
    try {
      await PauseQueue();
      await refreshQueueState();
      setStatusMsg("Smart Queue paused.");
    } catch (err) {
      setErrorMsg(`Failed to pause queue: ${String(err)}`);
    }
  };

  const handleClearQueue = async () => {
    setErrorMsg(null);
    try {
      await ClearQueue();
      await refreshQueueState();
      setStatusMsg("Smart Queue cleared.");
    } catch (err) {
      setErrorMsg(`Failed to clear queue: ${String(err)}`);
    }
  };

  const handleReorderQueue = async (orderedIds: string[]) => {
    setErrorMsg(null);
    try {
      await ReorderQueue(orderedIds);
      await refreshQueueState();
    } catch (err) {
      setErrorMsg(`Failed to reorder queue: ${String(err)}`);
    }
  };

  const handleRemoveQueueItem = async (id: string) => {
    setErrorMsg(null);
    try {
      await RemoveQueueItem(id);
      await refreshQueueState();
    } catch (err) {
      setErrorMsg(`Failed to remove queue item: ${String(err)}`);
    }
  };

  const handleOpenCustomAppId = async (appId: number) => {
    setErrorMsg(null);
    setLoadingAppId(appId);
    try {
      const resolved = await ResolveCustomAppID(appId);
      setGames((prev) => {
        if (prev.some((g) => g.appId === resolved.appId)) return prev;
        return [resolved, ...prev];
      });
      await handleSelectGame(resolved.appId, resolved.name);
    } catch (err) {
      setErrorMsg(String(err));
      setLoadingAppId(null);
    }
  };

  const pendingCount = Object.keys(pendingAch).length + Object.keys(pendingStats).length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#1b2838] text-[#c7d5e0] overflow-hidden">
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          games={games}
          selectedAppId={selectedAppId}
          activeView={activeView}
          favorites={favorites}
          steamOnline={steamOnline}
          loadingAppId={loadingAppId}
          onSelectHome={() => setActiveView("home")}
          onSelectGame={handleSelectGame}
          onOpenCustomAppId={handleOpenCustomAppId}
        />

        <main className="flex-1 flex flex-col min-w-0 bg-[#1b2838] relative overflow-hidden">
          {errorMsg && (
            <div className="bg-red-900/40 border-b border-red-500/50 px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-red-200 shrink-0">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                onClick={() => setErrorMsg(null)}
                className="text-red-300 hover:text-white font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingAppId && (
            <div className="absolute inset-0 bg-[#171a21]/75 backdrop-blur-[1px] z-40 flex items-center justify-center">
              <div className="bg-[#16202d] border border-[#2a475e] rounded-lg px-6 py-4 flex items-center gap-3 shadow-2xl">
                <Loader2 className="w-5 h-5 text-[#66c0f4] animate-spin" />
                <span className="text-sm font-medium text-white">
                  Connecting to Steam (AppID {loadingAppId})...
                </span>
              </div>
            </div>
          )}

          {activeView === "home" || !selectedAppId ? (
            <HomeGrid
              games={games}
              favorites={favorites}
              onSelectGame={handleSelectGame}
              onToggleFavorite={toggleFavorite}
              onOpenCustomAppId={handleOpenCustomAppId}
            />
          ) : (
            <GameWorkspace
              appId={selectedAppId}
              gameName={selectedGameName}
              games={games}
              achievements={achievements}
              stats={stats}
              pendingAch={pendingAch}
              pendingStats={pendingStats}
              queueState={queueState}
              isFavorite={favorites.has(selectedAppId)}
              isCommitting={isCommitting}
              onToggleFavorite={() => toggleFavorite(selectedAppId)}
              onToggleAchievement={handleToggleAchievement}
              onBulkAchievements={handleBulkAchievements}
              onChangeStat={handleChangeStat}
              onCommitChanges={handleCommitChanges}
              onResetAll={handleResetAll}
              onFetchRarity={handleFetchRarity}
              onBuildQueue={handleBuildQueue}
              onStartQueue={handleStartQueue}
              onPauseQueue={handlePauseQueue}
              onClearQueue={handleClearQueue}
              onReorderQueue={handleReorderQueue}
              onRemoveQueueItem={handleRemoveQueueItem}
              onRefreshGame={async () => {
                if (selectedAppId) {
                  await connectToGame(selectedAppId, selectedGameName);
                }
              }}
              onDisconnect={handleDisconnect}
            />
          )}

          {/* Warn-on-Switch Modal */}
          {switchWarningTarget && (
            <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
              <div className="bg-[#16202d] border border-amber-500/60 rounded-lg max-w-md w-full p-5 space-y-4 shadow-2xl">
                <div className="flex items-center gap-3 text-amber-400">
                  <AlertTriangle className="w-6 h-6 shrink-0" />
                  <h3 className="text-base font-bold text-white">Sesi Aktif Terdeteksi!</h3>
                </div>
                <p className="text-xs text-[#c7d5e0] leading-relaxed">
                  Anda sedang mengelola{" "}
                  <strong className="text-white">
                    {selectedGameName || `AppID ${selectedAppId}`}
                  </strong>
                  . Harap putuskan koneksi (Disconnect) dari game ini terlebih dahulu sebelum
                  membuka game lain.
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setSwitchWarningTarget(null)}
                    className="px-3.5 py-1.5 rounded bg-[#212b38] hover:bg-[#2a3748] text-xs font-medium text-[#c7d5e0] hover:text-white cursor-pointer"
                  >
                    Mengerti / Tutup
                  </button>
                  <button
                    onClick={handleDisconnectAndSwitch}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Disconnect Sekarang
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <StatusBar
        connectedAppId={selectedAppId}
        pendingCount={pendingCount}
        statusMessage={statusMsg}
        queueState={queueState}
      />
    </div>
  );
}

export default App;
