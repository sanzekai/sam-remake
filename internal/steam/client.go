package steam

import (
	"fmt"
	"math"
	"time"
	"unsafe"
)

const (
	steamClientInterface    = "SteamClient018"
	steamUserStatsInterface = "STEAMUSERSTATS_INTERFACE_VERSION013"
	steamUserInterface      = "SteamUser012"
	steamApps001Interface   = "STEAMAPPS_INTERFACE_VERSION001"
	steamApps008Interface   = "STEAMAPPS_INTERFACE_VERSION008"

	callbackUserStatsReceived = 1101 // k_iSteamUserStatsCallbacks (1100) + 1
)

// ISteamClient018 vtable indices
const (
	scCreateSteamPipe     = 0
	scReleaseSteamPipe    = 1
	scConnectToGlobalUser = 2
	scReleaseUser         = 4
	scGetISteamUser       = 5
	scGetISteamUserStats  = 13
	scGetISteamApps       = 15
)

// ISteamApps001 vtable indices
const (
	sa001GetAppData = 0
)

// ISteamApps008 vtable indices
const (
	sa008IsSubscribedApp = 6
)

// ISteamUser012 vtable indices
const (
	suGetSteamID = 2
)

// ISteamUserStats013 vtable indices
const (
	susGetStatFloat                  = 0
	susGetStatInteger                = 1
	susSetStatFloat                  = 2
	susSetStatInteger                = 3
	susGetAchievement                = 5
	susSetAchievement                = 6
	susClearAchievement              = 7
	susGetAchievementAndUnlockTime   = 8
	susStoreStats                    = 9
	susGetAchievementDisplayAttr     = 11
	susGetNumAchievements            = 13
	susGetAchievementName            = 14
	susRequestUserStats              = 15
	susResetAllStats                 = 20
	susGetAchievementAchievedPercent = 36
)

// CallbackMessage matches Steam's CallbackMsg_t layout on 64-bit.
type CallbackMessage struct {
	User         int32
	ID           int32
	ParamPointer uintptr
	ParamSize    int32
}

// UserStatsReceived matches Steam's UserStatsReceived_t (callback ID 1101).
type UserStatsReceived struct {
	GameID      uint64
	Result      int32
	SteamIDUser uint64
}

// Achievement represents a Steam achievement and its current state.
type Achievement struct {
	ID            string  `json:"id"`
	Name          string  `json:"name"`
	Description   string  `json:"description"`
	IsUnlocked    bool    `json:"isUnlocked"`
	UnlockTime    uint32  `json:"unlockTime"`
	GlobalPercent float32 `json:"globalPercent"`
	Hidden        bool    `json:"hidden"`
	IconURL       string  `json:"iconUrl"`
	IconGrayURL   string  `json:"iconGrayUrl"`
}

// Client manages the connection to the local Steam client via steamclient64.dll / steamclient.so.
type Client struct {
	appID          uint32
	loader         *nativeLoader
	steamClient    uintptr
	pipe           int32
	user           int32
	steamUser      uintptr
	steamUserStats uintptr
	steamApps001   uintptr
	steamApps008   uintptr
	statsReceived  bool
	statsResult    int32
}

// Connect initializes the Steamworks bridge for the given AppID.
func (c *Client) Connect(appID uint32) error {
	installPath, err := GetSteamInstallPath()
	if err != nil {
		return err
	}

	loader, err := loadSteamClient(installPath, appID)
	if err != nil {
		return err
	}
	c.loader = loader
	c.appID = appID

	sc, err := loader.CreateInterface(steamClientInterface)
	if err != nil {
		return err
	}
	c.steamClient = sc

	pipe := int32(vtableCall(sc, scCreateSteamPipe))
	if pipe == 0 {
		return fmt.Errorf("CreateSteamPipe failed")
	}
	c.pipe = pipe

	user := int32(vtableCall(sc, scConnectToGlobalUser, uintptr(pipe)))
	if user == 0 {
		c.Disconnect()
		return fmt.Errorf("ConnectToGlobalUser failed (is Steam running?)")
	}
	c.user = user

	suName, suFree, err := goStringToC(steamUserInterface)
	if err != nil {
		c.Disconnect()
		return err
	}
	c.steamUser = vtableCall(sc, scGetISteamUser, uintptr(user), uintptr(pipe), suName)
	suFree()
	if c.steamUser == 0 {
		c.Disconnect()
		return fmt.Errorf("GetISteamUser(%s) returned null", steamUserInterface)
	}

	susName, susFree, err := goStringToC(steamUserStatsInterface)
	if err != nil {
		c.Disconnect()
		return err
	}
	c.steamUserStats = vtableCall(sc, scGetISteamUserStats, uintptr(user), uintptr(pipe), susName)
	susFree()
	if c.steamUserStats == 0 {
		c.Disconnect()
		return fmt.Errorf("GetISteamUserStats(%s) returned null", steamUserStatsInterface)
	}

	if sa1Name, sa1Free, err := goStringToC(steamApps001Interface); err == nil {
		c.steamApps001 = vtableCall(sc, scGetISteamApps, uintptr(user), uintptr(pipe), sa1Name)
		sa1Free()
	}
	if sa8Name, sa8Free, err := goStringToC(steamApps008Interface); err == nil {
		c.steamApps008 = vtableCall(sc, scGetISteamApps, uintptr(user), uintptr(pipe), sa8Name)
		sa8Free()
	}

	return nil
}

// Disconnect releases the Steam user and pipe.
func (c *Client) Disconnect() {
	if c.steamClient != 0 && c.pipe != 0 {
		if c.user != 0 {
			vtableCall(c.steamClient, scReleaseUser, uintptr(c.pipe), uintptr(c.user))
			c.user = 0
		}
		vtableCall(c.steamClient, scReleaseSteamPipe, uintptr(c.pipe))
		c.pipe = 0
	}
	c.steamApps008 = 0
	c.steamApps001 = 0
	c.steamUserStats = 0
	c.steamUser = 0
	c.steamClient = 0
	if c.loader != nil {
		c.loader.Unload()
		c.loader = nil
	}
	c.appID = 0
}

// getSteamID retrieves the current user's 64-bit SteamID.
func (c *Client) getSteamID() uint64 {
	var steamID uint64
	vtableCall(c.steamUser, suGetSteamID, uintptr(unsafe.Pointer(&steamID)))
	return steamID
}

// RequestStats requests user stats for the connected AppID and waits for UserStatsReceived_t.
func (c *Client) RequestStats(timeout time.Duration) error {
	c.statsReceived = false
	c.statsResult = 0

	steamID := c.getSteamID()
	vtableCall(c.steamUserStats, susRequestUserStats, uintptr(steamID))

	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		c.RunCallbacks()
		if c.statsReceived {
			if c.statsResult != 1 { // 1 = k_EResultOK
				return fmt.Errorf("UserStatsReceived failed with EResult=%d", c.statsResult)
			}
			return nil
		}
		time.Sleep(50 * time.Millisecond)
	}
	return fmt.Errorf("timed out waiting for UserStatsReceived_t")
}

// RunCallbacks polls and dispatches pending Steam callbacks.
func (c *Client) RunCallbacks() {
	if c.loader == nil || c.pipe == 0 {
		return
	}
	var msg CallbackMessage
	for c.loader.BGetCallback(c.pipe, &msg) {
		if msg.ID == callbackUserStatsReceived && msg.ParamPointer != 0 {
			res := (*UserStatsReceived)(unsafe.Pointer(msg.ParamPointer))
			if uint32(res.GameID) == c.appID || c.appID == 0 {
				c.statsReceived = true
				c.statsResult = res.Result
			}
		}
		c.loader.FreeLastCallback(c.pipe)
	}
}

// GetAchievements returns all achievements for the current AppID.
func (c *Client) GetAchievements() ([]Achievement, error) {
	if c.steamUserStats == 0 {
		return nil, fmt.Errorf("not connected")
	}

	count := uint32(vtableCall(c.steamUserStats, susGetNumAchievements))
	achievements := make([]Achievement, 0, count)

	nameKeyPtr, nameKeyFree, _ := goStringToC("name")
	defer nameKeyFree()
	descKeyPtr, descKeyFree, _ := goStringToC("desc")
	defer descKeyFree()
	hiddenKeyPtr, hiddenKeyFree, _ := goStringToC("hidden")
	defer hiddenKeyFree()

	for i := uint32(0); i < count; i++ {
		idPtr := vtableCall(c.steamUserStats, susGetAchievementName, uintptr(i))
		id := cStringToGo(idPtr)
		if id == "" {
			continue
		}

		idCPtr, idFree, err := goStringToC(id)
		if err != nil {
			continue
		}

		var unlocked byte
		var unlockTime uint32
		vtableCall(
			c.steamUserStats,
			susGetAchievementAndUnlockTime,
			idCPtr,
			uintptr(unsafe.Pointer(&unlocked)),
			uintptr(unsafe.Pointer(&unlockTime)),
		)

		namePtr := vtableCall(c.steamUserStats, susGetAchievementDisplayAttr, idCPtr, nameKeyPtr)
		descPtr := vtableCall(c.steamUserStats, susGetAchievementDisplayAttr, idCPtr, descKeyPtr)
		hiddenPtr := vtableCall(c.steamUserStats, susGetAchievementDisplayAttr, idCPtr, hiddenKeyPtr)

		var percent float32
		vtableCall(c.steamUserStats, susGetAchievementAchievedPercent, idCPtr, uintptr(unsafe.Pointer(&percent)))

		idFree()

		achievements = append(achievements, Achievement{
			ID:            id,
			Name:          cStringToGo(namePtr),
			Description:   cStringToGo(descPtr),
			IsUnlocked:    unlocked != 0,
			UnlockTime:    unlockTime,
			GlobalPercent: percent,
			Hidden:        cStringToGo(hiddenPtr) == "1",
		})
	}

	return achievements, nil
}

// SetAchievement marks an achievement as unlocked (call StoreStats to commit).
func (c *Client) SetAchievement(id string) error {
	idPtr, free, err := goStringToC(id)
	if err != nil {
		return err
	}
	defer free()
	if byte(vtableCall(c.steamUserStats, susSetAchievement, idPtr)) == 0 {
		return fmt.Errorf("SetAchievement(%q) failed", id)
	}
	return nil
}

// ClearAchievement marks an achievement as locked (call StoreStats to commit).
func (c *Client) ClearAchievement(id string) error {
	idPtr, free, err := goStringToC(id)
	if err != nil {
		return err
	}
	defer free()
	if byte(vtableCall(c.steamUserStats, susClearAchievement, idPtr)) == 0 {
		return fmt.Errorf("ClearAchievement(%q) failed", id)
	}
	return nil
}

// GetStatInt reads an integer stat.
func (c *Client) GetStatInt(name string) (int32, error) {
	namePtr, free, err := goStringToC(name)
	if err != nil {
		return 0, err
	}
	defer free()
	var val int32
	if byte(vtableCall(c.steamUserStats, susGetStatInteger, namePtr, uintptr(unsafe.Pointer(&val)))) == 0 {
		return 0, fmt.Errorf("GetStatInt(%q) failed", name)
	}
	return val, nil
}

// SetStatInt sets an integer stat (call StoreStats to commit).
func (c *Client) SetStatInt(name string, val int32) error {
	namePtr, free, err := goStringToC(name)
	if err != nil {
		return err
	}
	defer free()
	if byte(vtableCall(c.steamUserStats, susSetStatInteger, namePtr, uintptr(val))) == 0 {
		return fmt.Errorf("SetStatInt(%q) failed", name)
	}
	return nil
}

// GetStatFloat reads a float stat.
func (c *Client) GetStatFloat(name string) (float32, error) {
	namePtr, free, err := goStringToC(name)
	if err != nil {
		return 0, err
	}
	defer free()
	var val float32
	if byte(vtableCall(c.steamUserStats, susGetStatFloat, namePtr, uintptr(unsafe.Pointer(&val)))) == 0 {
		return 0, fmt.Errorf("GetStatFloat(%q) failed", name)
	}
	return val, nil
}

// SetStatFloat sets a float stat (call StoreStats to commit).
func (c *Client) SetStatFloat(name string, val float32) error {
	namePtr, free, err := goStringToC(name)
	if err != nil {
		return err
	}
	defer free()
	if byte(vtableCall(c.steamUserStats, susSetStatFloat, namePtr, uintptr(math.Float32bits(val)))) == 0 {
		return fmt.Errorf("SetStatFloat(%q) failed", name)
	}
	return nil
}

// StoreStats commits pending achievement and stat changes to Steam.
func (c *Client) StoreStats() error {
	if byte(vtableCall(c.steamUserStats, susStoreStats)) == 0 {
		return fmt.Errorf("StoreStats failed")
	}
	return nil
}

// ResetAllStats resets all user stats (and optionally achievements) for the current AppID.
func (c *Client) ResetAllStats(achievementsToo bool) error {
	var flag uintptr
	if achievementsToo {
		flag = 1
	}
	if byte(vtableCall(c.steamUserStats, susResetAllStats, flag)) == 0 {
		return fmt.Errorf("ResetAllStats failed")
	}
	return nil
}

// IsSubscribedApp checks whether the currently logged-in Steam account owns/is subscribed to appID.
func (c *Client) IsSubscribedApp(appID uint32) bool {
	if c.steamApps008 == 0 {
		return false
	}
	return byte(vtableCall(c.steamApps008, sa008IsSubscribedApp, uintptr(appID))) != 0
}

// GetAppName retrieves the official app name from the local Steam client cache via ISteamApps001::GetAppData.
func (c *Client) GetAppName(appID uint32) string {
	if c.steamApps001 == 0 {
		return ""
	}
	keyPtr, free, err := goStringToC("name")
	if err != nil {
		return ""
	}
	defer free()

	const bufLen = 1024
	buf := make([]byte, bufLen)
	ret := vtableCall(
		c.steamApps001,
		sa001GetAppData,
		uintptr(appID),
		keyPtr,
		uintptr(unsafe.Pointer(&buf[0])),
		uintptr(bufLen),
	)
	if int32(ret) == 0 {
		return ""
	}
	return cStringToGo(uintptr(unsafe.Pointer(&buf[0])))
}
