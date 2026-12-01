# AGENTS.md — Development Rules for SAM Remake

1. **Architecture Compliance:**
   - Always follow `docs/ARCHITECTURE.md`.
   - Load `steamclient64.dll` (Windows) and `steamclient.so` (Linux) directly. **NEVER** use shortcuts like per-game `steam_api64.dll` or `libsteam_api.so`.
   - Separate OS-specific code strictly using Go build tags (`//go:build windows` and `//go:build linux`).

2. **Sprint-by-Sprint Execution:**
   - Follow `docs/SPRINT.md` sequentially. Do not jump ahead to future sprint features unless explicitly instructed.
   - Keep code modular, clean, and well-tested at each sprint boundary.

3. **Reference Code:**
   - Use `references/SteamAchievementManager` (`SAM.API`) as the internal reference for `ISteamClient` / `ISteamUserStats` vtable offsets and struct layouts.
   - Never commit `references/` to Git.
