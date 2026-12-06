(() => {
  const copyBtn = document.getElementById("copy-btn");
  const installCmd = document.getElementById("install-cmd");

  if (copyBtn && installCmd) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(installCmd.textContent.trim());
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1600);
      } catch {
        copyBtn.textContent = "Failed";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1600);
      }
    });
  }

  const games = [
    {
      appId: 620,
      name: "Portal 2",
      installed: true,
      achievements: [
        { id: "WAKE_UP", name: "Wake Up Call", desc: "Survive the manual override", unlocked: true },
        { id: "LUNAR", name: "Lunacy", desc: "That just happened", unlocked: true },
        { id: "PROFESSOR", name: "Professor Portal", desc: "Complete co-op with a friend who hasn't played before", unlocked: false },
        { id: "SMASH_TV", name: "Smash TV", desc: "Break 11 test chamber monitors", unlocked: false }
      ]
    },
    {
      appId: 400,
      name: "Portal",
      installed: true,
      achievements: [
        { id: "LAB_RAT", name: "Lab Rat", desc: "Acquire the fully powered Aperture Science Handheld Portal Device", unlocked: true },
        { id: "PARTYGOER", name: "Partygoer", desc: "Make the correct party escort submission position decision", unlocked: false },
        { id: "HEARTBREAKER", name: "Heartbreaker", desc: "Complete Portal", unlocked: true }
      ]
    },
    {
      appId: 730,
      name: "Counter-Strike 2",
      installed: false,
      achievements: [
        { id: "NEW_BEGINNING", name: "A New Beginning", desc: "This is Counter-Strike, too.", unlocked: true }
      ]
    },
    {
      appId: 105600,
      name: "Terraria",
      installed: false,
      achievements: [
        { id: "TIMBER", name: "Timber!!", desc: "Chop down your first tree.", unlocked: true },
        { id: "BENCHED", name: "Benched", desc: "Craft your first work bench.", unlocked: true },
        { id: "SLAYER", name: "Slayer of Worlds", desc: "Defeat every boss in Terraria.", unlocked: false }
      ]
    }
  ];

  let selectedAppId = games[0].appId;
  let filterQuery = "";

  const gameListEl = document.getElementById("game-list");
  const filterInput = document.getElementById("game-filter");
  const titleEl = document.getElementById("selected-game-title");
  const metaEl = document.getElementById("selected-game-meta");
  const achListEl = document.getElementById("achievement-list");
  const unlockAllBtn = document.getElementById("btn-unlock-all");
  const lockAllBtn = document.getElementById("btn-lock-all");
  const commitBtn = document.getElementById("btn-commit");

  function renderGames() {
    const q = filterQuery.trim().toLowerCase();
    const filtered = games.filter(
      (g) => g.name.toLowerCase().includes(q) || String(g.appId).includes(q)
    );

    gameListEl.innerHTML = "";
    filtered.forEach((game) => {
      const li = document.createElement("li");
      li.className = `game-item${game.appId === selectedAppId ? " active" : ""}`;
      li.innerHTML = `
        <span class="game-item-name">${game.name}</span>
        <span class="game-item-status ${game.installed ? "status-installed" : "status-uninstalled"}">
          ${game.installed ? "Installed" : "Not Installed"}
        </span>
      `;
      li.addEventListener("click", () => {
        selectedAppId = game.appId;
        renderGames();
        renderAchievements();
      });
      gameListEl.appendChild(li);
    });
  }

  function renderAchievements() {
    const game = games.find((g) => g.appId === selectedAppId);
    if (!game) return;

    titleEl.textContent = game.name;
    metaEl.textContent = `AppID: ${game.appId} · ${game.installed ? "Installed" : "Not Installed"}`;

    achListEl.innerHTML = "";
    game.achievements.forEach((ach) => {
      const row = document.createElement("div");
      row.className = "achievement-row";

      const info = document.createElement("div");
      info.className = "ach-info";
      info.innerHTML = `
        <span class="ach-name">${ach.name}</span>
        <span class="ach-desc">${ach.desc}</span>
      `;

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = `ach-toggle ${ach.unlocked ? "unlocked" : "locked"}`;
      toggle.textContent = ach.unlocked ? "Unlocked" : "Locked";
      toggle.addEventListener("click", () => {
        ach.unlocked = !ach.unlocked;
        renderAchievements();
      });

      row.appendChild(info);
      row.appendChild(toggle);
      achListEl.appendChild(row);
    });
  }

  if (filterInput) {
    filterInput.addEventListener("input", (e) => {
      filterQuery = e.target.value;
      renderGames();
    });
  }

  if (unlockAllBtn) {
    unlockAllBtn.addEventListener("click", () => {
      const game = games.find((g) => g.appId === selectedAppId);
      if (!game) return;
      game.achievements.forEach((a) => (a.unlocked = true));
      renderAchievements();
    });
  }

  if (lockAllBtn) {
    lockAllBtn.addEventListener("click", () => {
      const game = games.find((g) => g.appId === selectedAppId);
      if (!game) return;
      game.achievements.forEach((a) => (a.unlocked = false));
      renderAchievements();
    });
  }

  if (commitBtn) {
    commitBtn.addEventListener("click", () => {
      const original = commitBtn.textContent;
      commitBtn.textContent = "Stored to Steam!";
      setTimeout(() => {
        commitBtn.textContent = original;
      }, 1400);
    });
  }

  renderGames();
  renderAchievements();
})();
