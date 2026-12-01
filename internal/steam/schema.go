package steam

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// StatDefinition describes a stat entry from UserGameStatsSchema_<appid>.bin.
type StatDefinition struct {
	ID            string  `json:"id"`
	DisplayName   string  `json:"displayName"`
	Type          string  `json:"type"` // "INT" or "FLOAT"
	IntValue      int32   `json:"intValue"`
	FloatValue    float32 `json:"floatValue"`
	MinValue      float64 `json:"minValue"`
	MaxValue      float64 `json:"maxValue"`
	IncrementOnly bool    `json:"incrementOnly"`
	Permission    int32   `json:"permission"`
}

// AchievementIconInfo holds icon filenames and hidden status from the schema.
type AchievementIconInfo struct {
	Icon     string
	IconGray string
	Hidden   bool
}

// GameSchema holds parsed stat definitions and achievement icon metadata.
type GameSchema struct {
	Stats            []StatDefinition
	AchievementIcons map[string]AchievementIconInfo
}

type kvNode struct {
	Type     byte
	Name     string
	StrVal   string
	IntVal   int32
	FloatVal float32
	UintVal  uint64
	Children []*kvNode
}

func (n *kvNode) child(name string) *kvNode {
	if n == nil {
		return nil
	}
	for _, c := range n.Children {
		if strings.EqualFold(c.Name, name) {
			return c
		}
	}
	return nil
}

func (n *kvNode) asString(def string) string {
	if n == nil {
		return def
	}
	switch n.Type {
	case 1:
		return n.StrVal
	case 2:
		return strconv.FormatInt(int64(n.IntVal), 10)
	case 3:
		return strconv.FormatFloat(float64(n.FloatVal), 'f', -1, 32)
	default:
		return def
	}
}

func (n *kvNode) asInt(def int32) int32 {
	if n == nil {
		return def
	}
	switch n.Type {
	case 2:
		return n.IntVal
	case 1:
		if v, err := strconv.ParseInt(n.StrVal, 10, 32); err == nil {
			return int32(v)
		}
	}
	return def
}

func (n *kvNode) asFloat(def float32) float32 {
	if n == nil {
		return def
	}
	switch n.Type {
	case 3:
		return n.FloatVal
	case 2:
		return float32(n.IntVal)
	case 1:
		if v, err := strconv.ParseFloat(n.StrVal, 32); err == nil {
			return float32(v)
		}
	}
	return def
}

func readNullTermString(r *bytes.Reader) (string, error) {
	var buf []byte
	for {
		b, err := r.ReadByte()
		if err != nil {
			return "", err
		}
		if b == 0 {
			return string(buf), nil
		}
		buf = append(buf, b)
	}
}

func parseBinaryKV(r *bytes.Reader) (*kvNode, error) {
	root := &kvNode{}
	for {
		t, err := r.ReadByte()
		if err != nil {
			return root, err
		}
		if t == 8 { // End
			break
		}
		name, err := readNullTermString(r)
		if err != nil {
			return nil, err
		}
		node := &kvNode{Type: t, Name: name}
		switch t {
		case 0: // None (object)
			sub, err := parseBinaryKV(r)
			if err != nil {
				return nil, err
			}
			node.Children = sub.Children
		case 1: // String
			s, err := readNullTermString(r)
			if err != nil {
				return nil, err
			}
			node.StrVal = s
		case 2, 4, 6: // Int32, Pointer, Color
			var v int32
			if err := binary.Read(r, binary.LittleEndian, &v); err != nil {
				return nil, err
			}
			node.IntVal = v
		case 3: // Float32
			var v float32
			if err := binary.Read(r, binary.LittleEndian, &v); err != nil {
				return nil, err
			}
			node.FloatVal = v
		case 7: // UInt64
			var v uint64
			if err := binary.Read(r, binary.LittleEndian, &v); err != nil {
				return nil, err
			}
			node.UintVal = v
		default:
			return nil, fmt.Errorf("unsupported binary KV type: %d", t)
		}
		root.Children = append(root.Children, node)
	}
	return root, nil
}

func getLocalizedText(node *kvNode, fallback string) string {
	if node == nil {
		return fallback
	}
	if node.Type == 1 && node.StrVal != "" {
		return node.StrVal
	}
	if eng := node.child("english"); eng != nil && eng.StrVal != "" {
		return eng.StrVal
	}
	for _, c := range node.Children {
		if c.Type == 1 && c.StrVal != "" && !strings.EqualFold(c.Name, "token") {
			return c.StrVal
		}
	}
	return fallback
}

// LoadGameSchema parses appcache/stats/UserGameStatsSchema_<appid>.bin if present.
func LoadGameSchema(steamInstallPath string, appID uint32) (*GameSchema, error) {
	schemaPath := filepath.Join(steamInstallPath, "appcache", "stats", fmt.Sprintf("UserGameStatsSchema_%d.bin", appID))
	data, err := os.ReadFile(schemaPath)
	if err != nil {
		return nil, err
	}

	root, err := parseBinaryKV(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}

	appNode := root.child(strconv.FormatUint(uint64(appID), 10))
	if appNode == nil {
		return nil, fmt.Errorf("app node %d not found in schema", appID)
	}
	statsNode := appNode.child("stats")
	if statsNode == nil {
		return nil, fmt.Errorf("stats node not found in schema")
	}

	schema := &GameSchema{
		AchievementIcons: make(map[string]AchievementIconInfo),
	}

	for _, stat := range statsNode.Children {
		statType := int32(0)
		if tNode := stat.child("type"); tNode != nil && tNode.Type == 1 {
			switch strings.ToUpper(tNode.StrVal) {
			case "INT":
				statType = 1
			case "FLOAT":
				statType = 2
			case "AVGRATE":
				statType = 3
			case "ACHIEVEMENTS":
				statType = 4
			case "GROUPACHIEVEMENTS":
				statType = 5
			}
		}
		if statType == 0 {
			if tInt := stat.child("type_int"); tInt != nil {
				statType = tInt.asInt(0)
			} else if tNode := stat.child("type"); tNode != nil {
				statType = tNode.asInt(0)
			}
		}

		switch statType {
		case 1: // Integer
			id := stat.child("name").asString("")
			if id == "" {
				continue
			}
			displayName := getLocalizedText(stat.child("display").child("name"), id)
			schema.Stats = append(schema.Stats, StatDefinition{
				ID:            id,
				DisplayName:   displayName,
				Type:          "INT",
				MinValue:      float64(stat.child("min").asInt(math.MinInt32)),
				MaxValue:      float64(stat.child("max").asInt(math.MaxInt32)),
				IncrementOnly: stat.child("incrementonly").asInt(0) != 0,
				Permission:    stat.child("permission").asInt(0),
			})
		case 2, 3: // Float / AverageRate
			id := stat.child("name").asString("")
			if id == "" {
				continue
			}
			displayName := getLocalizedText(stat.child("display").child("name"), id)
			schema.Stats = append(schema.Stats, StatDefinition{
				ID:            id,
				DisplayName:   displayName,
				Type:          "FLOAT",
				MinValue:      float64(stat.child("min").asFloat(-math.MaxFloat32)),
				MaxValue:      float64(stat.child("max").asFloat(math.MaxFloat32)),
				IncrementOnly: stat.child("incrementonly").asInt(0) != 0,
				Permission:    stat.child("permission").asInt(0),
			})
		case 4, 5: // Achievements / GroupAchievements
			for _, child := range stat.Children {
				if !strings.EqualFold(child.Name, "bits") {
					continue
				}
				for _, bit := range child.Children {
					id := bit.child("name").asString("")
					if id == "" {
						continue
					}
					disp := bit.child("display")
					schema.AchievementIcons[id] = AchievementIconInfo{
						Icon:     disp.child("icon").asString(""),
						IconGray: disp.child("icon_gray").asString(""),
						Hidden:   disp.child("hidden").asInt(0) != 0,
					}
				}
			}
		}
	}

	return schema, nil
}
