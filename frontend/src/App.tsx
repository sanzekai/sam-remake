import { useEffect, useState } from "react";
import {
  CommitChanges,
  ConnectGame,
  GetInstalledGames,
  ResetAllStats,
} from "../wailsjs/go/main/App";
import { library, service, steam } from "../wailsjs/go/models";
import { Sidebar } from "./components/Sidebar";
import { HomeGrid } from "./components/HomeGrid";
import { GameWorkspace } from "./components/GameWorkspace";
import { StatusBar } from "./components/StatusBar";
import { AlertCircle, Loader2 } from "lucide-react";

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

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [steamOnline, setSteamOnline] = useState(false);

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
    GetInstalledGames()
      .then((list) => {
        setGames(list || []);
      })
      .catch((err) => {
        setErrorMsg(String(err));
      });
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

  const handleSelectGame = async (appId: number, knownName?: string) => {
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

      // Refresh session state after commit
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
      setStatusMsg(
        alsoAchievements ? "Reset all stats and achievements." : "Reset all stats."
      );
    } catch (err) {
      setErrorMsg(`Reset failed: ${String(err)}`);
      setStatusMsg(null);
    }
  };

  const pendingCount = Object.keys(pendingAch).length + Object.keys(pendingStats).length;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#1b2838] text-[#c7d5e0] overflow-hidden">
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
            />
          ) : (
            <GameWorkspace
              appId={selectedAppId}
              gameName={selectedGameName}
              achievements={achievements}
              stats={stats}
              pendingAch={pendingAch}
              pendingStats={pendingStats}
              isFavorite={favorites.has(selectedAppId)}
              isCommitting={isCommitting}
              onToggleFavorite={() => toggleFavorite(selectedAppId)}
              onToggleAchievement={handleToggleAchievement}
              onBulkAchievements={handleBulkAchievements}
              onChangeStat={handleChangeStat}
              onCommitChanges={handleCommitChanges}
              onResetAll={handleResetAll}
            />
          )}
        </main>
      </div>

      <StatusBar
        connectedAppId={selectedAppId}
        pendingCount={pendingCount}
        statusMessage={statusMsg}
      />
    </div>
  );
}

export default App;
