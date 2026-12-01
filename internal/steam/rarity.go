package steam

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"time"
)

type globalRarityResponse struct {
	AchievementPercentages struct {
		Achievements []struct {
			Name    string      `json:"name"`
			Percent interface{} `json:"percent"`
		} `json:"achievements"`
	} `json:"achievementpercentages"`
}

// FetchGlobalRarity queries the Steam Web API for global achievement unlock percentages.
// If the game has no rarity data or the request fails, it returns an empty map without failing.
func FetchGlobalRarity(appID uint32) (map[string]float64, error) {
	result := make(map[string]float64)
	if appID == 0 {
		return result, nil
	}

	url := fmt.Sprintf(
		"https://api.steampowered.com/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=%d",
		appID,
	)

	client := &http.Client{Timeout: 8 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return result, nil
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return result, nil
	}

	var parsed globalRarityResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return result, nil
	}

	for _, ach := range parsed.AchievementPercentages.Achievements {
		if ach.Name == "" {
			continue
		}
		switch v := ach.Percent.(type) {
		case float64:
			result[ach.Name] = v
		case string:
			if f, err := strconv.ParseFloat(v, 64); err == nil {
				result[ach.Name] = f
			} else {
				result[ach.Name] = -1
			}
		default:
			result[ach.Name] = -1
		}
	}

	return result, nil
}
