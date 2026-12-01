package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"sync"
	"time"
)

const (
	StatusPending   = "PENDING"
	StatusUpNext    = "UP_NEXT"
	StatusCompleted = "COMPLETED"
	StatusFailed    = "FAILED"
)

// QueueItem represents a single scheduled achievement unlock.
type QueueItem struct {
	AchievementID   string  `json:"achievementId"`
	Name            string  `json:"name"`
	Description     string  `json:"description"`
	RarityPercent   float64 `json:"rarityPercent"`
	PlannedDelaySec int     `json:"plannedDelaySec"`
	TargetTimestamp int64   `json:"targetTimestamp"`
	Status          string  `json:"status"`
	Error           string  `json:"error,omitempty"`
}

// SchedulerConfig controls timing, jitter, and multi-phase pauses.
type SchedulerConfig struct {
	BaseDelayMinutes     int     `json:"baseDelayMinutes"`
	RandomJitterSeconds  int     `json:"randomJitterSeconds"`
	MultiPhasePauseAfter int     `json:"multiPhasePauseAfter"`
	MultiPhasePauseHours float64 `json:"multiPhasePauseHours"`
}

// QueueSnapshot is the full serializable & observable state of the scheduler.
type QueueSnapshot struct {
	AppID            uint32          `json:"appId"`
	Config           SchedulerConfig `json:"config"`
	Items            []QueueItem     `json:"items"`
	Running          bool            `json:"running"`
	Paused           bool            `json:"paused"`
	CurrentItemID    string          `json:"currentItemId"`
	RemainingSeconds int64           `json:"remainingSeconds"`
	ETATimestamp     int64           `json:"etaTimestamp"`
	CompletedCount   int             `json:"completedCount"`
	TotalCount       int             `json:"totalCount"`
}

// SteamUnlocker abstracts the Steamworks unlock & callback operations for testability.
type SteamUnlocker interface {
	UnlockAchievement(appID uint32, achievementID string) error
	RunCallbacks(appID uint32)
}

// EventEmitter is called whenever the queue state ticks or changes.
type EventEmitter func(snapshot QueueSnapshot)

// Scheduler manages the timed achievement unlock queue with persistence.
type Scheduler struct {
	mu        sync.Mutex
	statePath string
	unlocker  SteamUnlocker
	emit      EventEmitter
	rng       *rand.Rand

	appID   uint32
	config  SchedulerConfig
	items   []QueueItem
	running bool
	paused  bool

	cancel context.CancelFunc
}

// DefaultStatePath returns os.UserConfigDir()/sam-remake/queue_state.json.
func DefaultStatePath() (string, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(cfgDir, "sam-remake", "queue_state.json"), nil
}

// NewScheduler creates a Scheduler backed by the default queue_state.json path.
func NewScheduler(unlocker SteamUnlocker, emit EventEmitter) (*Scheduler, error) {
	p, err := DefaultStatePath()
	if err != nil {
		return nil, err
	}
	return NewSchedulerWithPath(p, unlocker, emit)
}

// NewSchedulerWithPath creates a Scheduler using a custom state file path and loads any saved state.
func NewSchedulerWithPath(statePath string, unlocker SteamUnlocker, emit EventEmitter) (*Scheduler, error) {
	s := &Scheduler{
		statePath: statePath,
		unlocker:  unlocker,
		emit:      emit,
		rng:       rand.New(rand.NewSource(time.Now().UnixNano())),
		config: SchedulerConfig{
			BaseDelayMinutes:     5,
			RandomJitterSeconds:  30,
			MultiPhasePauseAfter: 5,
			MultiPhasePauseHours: 1,
		},
	}
	_ = s.loadLocked()
	return s, nil
}

// CalculateDelaySeconds computes the delay in seconds for item at itemIndex (0-based among pending items),
// applying random jitter (+/- RandomJitterSeconds) and multi-phase pause if configured.
func CalculateDelaySeconds(itemIndex int, cfg SchedulerConfig, rng *rand.Rand) int {
	baseSec := cfg.BaseDelayMinutes * 60
	jitter := 0
	if cfg.RandomJitterSeconds > 0 && rng != nil {
		jitter = rng.Intn(2*cfg.RandomJitterSeconds+1) - cfg.RandomJitterSeconds
	}
	delay := baseSec + jitter

	if cfg.MultiPhasePauseAfter > 0 && cfg.MultiPhasePauseHours > 0 &&
		itemIndex > 0 && itemIndex%cfg.MultiPhasePauseAfter == 0 {
		delay += int(cfg.MultiPhasePauseHours * 3600)
	}

	if delay < 1 {
		delay = 1
	}
	return delay
}

// BuildQueue initializes a new queue for the given AppID and items, calculates planned delays, and persists it.
func (s *Scheduler) BuildQueue(appID uint32, items []QueueItem, cfg SchedulerConfig) ([]QueueItem, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.stopWorkerLocked()

	s.appID = appID
	s.config = cfg
	s.running = false
	s.paused = false

	built := make([]QueueItem, 0, len(items))
	for i, it := range items {
		it.Status = StatusPending
		it.Error = ""
		it.TargetTimestamp = 0
		it.PlannedDelaySec = CalculateDelaySeconds(i, cfg, s.rng)
		built = append(built, it)
	}
	s.items = built

	if err := s.saveLocked(); err != nil {
		return nil, err
	}
	snap := s.snapshotLocked(time.Now().Unix())
	s.emitAsync(snap)
	return append([]QueueItem(nil), s.items...), nil
}

// ReorderQueue reorders pending items according to orderedIDs and recalculates planned delays.
func (s *Scheduler) ReorderQueue(orderedIDs []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		return fmt.Errorf("cannot reorder queue while running; pause first")
	}

	byID := make(map[string]QueueItem, len(s.items))
	for _, it := range s.items {
		byID[it.AchievementID] = it
	}

	reordered := make([]QueueItem, 0, len(s.items))
	seen := make(map[string]bool, len(s.items))

	for _, id := range orderedIDs {
		if it, ok := byID[id]; ok && !seen[id] {
			seen[id] = true
			reordered = append(reordered, it)
		}
	}
	for _, it := range s.items {
		if !seen[it.AchievementID] {
			reordered = append(reordered, it)
		}
	}

	pendingIdx := 0
	for i := range reordered {
		if reordered[i].Status == StatusPending || reordered[i].Status == StatusUpNext {
			reordered[i].Status = StatusPending
			reordered[i].PlannedDelaySec = CalculateDelaySeconds(pendingIdx, s.config, s.rng)
			pendingIdx++
		}
	}

	s.items = reordered
	if err := s.saveLocked(); err != nil {
		return err
	}
	s.emitAsync(s.snapshotLocked(time.Now().Unix()))
	return nil
}

// RemoveItem removes an achievement from the queue when not actively running.
func (s *Scheduler) RemoveItem(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		return fmt.Errorf("cannot remove item while running; pause first")
	}

	filtered := make([]QueueItem, 0, len(s.items))
	for _, it := range s.items {
		if it.AchievementID != id {
			filtered = append(filtered, it)
		}
	}
	s.items = filtered

	if err := s.saveLocked(); err != nil {
		return err
	}
	s.emitAsync(s.snapshotLocked(time.Now().Unix()))
	return nil
}

// StartQueue begins or resumes executing the queue for appID.
func (s *Scheduler) StartQueue(appID uint32) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if s.running {
		return nil
	}
	if len(s.items) == 0 {
		return fmt.Errorf("queue is empty")
	}
	if s.appID != 0 && appID != 0 && s.appID != appID {
		return fmt.Errorf("queue belongs to AppID %d, not %d", s.appID, appID)
	}
	if s.appID == 0 {
		s.appID = appID
	}

	// Schedule chained timestamps for all remaining pending/up_next items.
	now := time.Now().Unix()
	cursor := now
	hasPending := false
	for i := range s.items {
		if s.items[i].Status == StatusCompleted || s.items[i].Status == StatusFailed {
			continue
		}
		if s.items[i].PlannedDelaySec < 1 {
			s.items[i].PlannedDelaySec = 1
		}
		cursor += int64(s.items[i].PlannedDelaySec)
		s.items[i].TargetTimestamp = cursor
		if !hasPending {
			s.items[i].Status = StatusUpNext
			hasPending = true
		} else {
			s.items[i].Status = StatusPending
		}
	}

	if !hasPending {
		return fmt.Errorf("no pending items remaining in queue")
	}

	s.running = true
	s.paused = false
	_ = s.saveLocked()

	ctx, cancel := context.WithCancel(context.Background())
	s.cancel = cancel

	s.emitAsync(s.snapshotLocked(now))
	go s.runWorker(ctx, s.appID)
	return nil
}

// PauseQueue pauses the running worker without clearing remaining items.
func (s *Scheduler) PauseQueue() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.stopWorkerLocked()
	s.running = false
	s.paused = true

	for i := range s.items {
		if s.items[i].Status == StatusUpNext {
			s.items[i].Status = StatusPending
		}
		s.items[i].TargetTimestamp = 0
	}

	if err := s.saveLocked(); err != nil {
		return err
	}
	s.emitAsync(s.snapshotLocked(time.Now().Unix()))
	return nil
}

// ClearQueue stops any active worker and removes all queued items.
func (s *Scheduler) ClearQueue() error {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.stopWorkerLocked()
	s.running = false
	s.paused = false
	s.items = nil

	if err := s.saveLocked(); err != nil {
		return err
	}
	s.emitAsync(s.snapshotLocked(time.Now().Unix()))
	return nil
}

// GetState returns a consistent snapshot of the current queue state.
func (s *Scheduler) GetState() QueueSnapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.snapshotLocked(time.Now().Unix())
}

func (s *Scheduler) stopWorkerLocked() {
	if s.cancel != nil {
		s.cancel()
		s.cancel = nil
	}
}

func (s *Scheduler) runWorker(ctx context.Context, appID uint32) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if s.unlocker != nil {
				s.unlocker.RunCallbacks(appID)
			}

			s.mu.Lock()
			if !s.running {
				s.mu.Unlock()
				return
			}

			now := time.Now().Unix()
			upNextIdx := -1
			for i := range s.items {
				if s.items[i].Status == StatusUpNext {
					upNextIdx = i
					break
				}
			}

			if upNextIdx == -1 {
				s.running = false
				s.paused = false
				_ = s.saveLocked()
				snap := s.snapshotLocked(now)
				s.mu.Unlock()
				s.emitAsync(snap)
				return
			}

			if now >= s.items[upNextIdx].TargetTimestamp {
				achID := s.items[upNextIdx].AchievementID
				// Unlock outside or inside? Keep state consistent; unlock call is fast.
				var err error
				if s.unlocker != nil {
					err = s.unlocker.UnlockAchievement(appID, achID)
				}
				if err != nil {
					s.items[upNextIdx].Status = StatusFailed
					s.items[upNextIdx].Error = err.Error()
				} else {
					s.items[upNextIdx].Status = StatusCompleted
					s.items[upNextIdx].Error = ""
				}

				// Promote next pending item to UP_NEXT
				nextFound := false
				for j := upNextIdx + 1; j < len(s.items); j++ {
					if s.items[j].Status == StatusPending {
						s.items[j].Status = StatusUpNext
						nextFound = true
						break
					}
				}
				if !nextFound {
					s.running = false
					s.paused = false
				}
				_ = s.saveLocked()
			}

			snap := s.snapshotLocked(now)
			s.mu.Unlock()
			s.emitAsync(snap)
		}
	}
}

func (s *Scheduler) snapshotLocked(now int64) QueueSnapshot {
	itemsCopy := make([]QueueItem, len(s.items))
	copy(itemsCopy, s.items)

	var currentID string
	var remaining int64
	var eta int64
	completed := 0

	var pendingDelaySum int64
	for _, it := range itemsCopy {
		if it.Status == StatusCompleted {
			completed++
			continue
		}
		if it.Status == StatusFailed {
			continue
		}
		if it.Status == StatusUpNext {
			currentID = it.AchievementID
			if it.TargetTimestamp > now {
				remaining = it.TargetTimestamp - now
			}
		}
		if it.TargetTimestamp > eta {
			eta = it.TargetTimestamp
		}
		pendingDelaySum += int64(it.PlannedDelaySec)
	}

	if eta == 0 && pendingDelaySum > 0 {
		eta = now + pendingDelaySum
	}

	return QueueSnapshot{
		AppID:            s.appID,
		Config:           s.config,
		Items:            itemsCopy,
		Running:          s.running,
		Paused:           s.paused,
		CurrentItemID:    currentID,
		RemainingSeconds: remaining,
		ETATimestamp:     eta,
		CompletedCount:   completed,
		TotalCount:       len(itemsCopy),
	}
}

func (s *Scheduler) emitAsync(snap QueueSnapshot) {
	if s.emit != nil {
		s.emit(snap)
	}
}

func (s *Scheduler) saveLocked() error {
	if s.statePath == "" {
		return nil
	}
	dir := filepath.Dir(s.statePath)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	snap := s.snapshotLocked(time.Now().Unix())
	// Never persist running=true across restarts; mark paused if items remain.
	snap.Running = false
	if len(snap.Items) > 0 && snap.CompletedCount < snap.TotalCount {
		snap.Paused = true
	}
	data, err := json.MarshalIndent(snap, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(s.statePath, data, 0o644)
}

func (s *Scheduler) loadLocked() error {
	if s.statePath == "" {
		return nil
	}
	data, err := os.ReadFile(s.statePath)
	if err != nil {
		return err
	}
	var snap QueueSnapshot
	if err := json.Unmarshal(data, &snap); err != nil {
		return err
	}
	s.appID = snap.AppID
	s.config = snap.Config
	s.items = snap.Items
	s.running = false
	s.paused = snap.Paused
	for i := range s.items {
		if s.items[i].Status == StatusUpNext {
			s.items[i].Status = StatusPending
		}
		s.items[i].TargetTimestamp = 0
	}
	return nil
}
