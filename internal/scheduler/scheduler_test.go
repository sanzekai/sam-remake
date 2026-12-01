package scheduler

import (
	"math/rand"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

type mockUnlocker struct {
	mu       sync.Mutex
	unlocked []string
}

func (m *mockUnlocker) UnlockAchievement(appID uint32, achievementID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.unlocked = append(m.unlocked, achievementID)
	return nil
}

func (m *mockUnlocker) RunCallbacks(appID uint32) {}

func (m *mockUnlocker) UnlockedCount() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.unlocked)
}

func TestCalculateDelaySeconds_JitterAndMultiPhase(t *testing.T) {
	rng := rand.New(rand.NewSource(42))
	cfg := SchedulerConfig{
		BaseDelayMinutes:     2,   // 120s
		RandomJitterSeconds:  15,  // [105, 135]
		MultiPhasePauseAfter: 3,   // pause at index 3, 6, ...
		MultiPhasePauseHours: 0.5, // +1800s
	}

	for i := 0; i < 10; i++ {
		d := CalculateDelaySeconds(i, cfg, rng)
		if i > 0 && i%3 == 0 {
			if d < 120-15+1800 || d > 120+15+1800 {
				t.Fatalf("index %d expected multi-phase delay in [1905, 1935], got %d", i, d)
			}
		} else {
			if d < 120-15 || d > 120+15 {
				t.Fatalf("index %d expected base+jitter in [105, 135], got %d", i, d)
			}
		}
	}
}

func TestScheduler_PersistenceAndResume(t *testing.T) {
	tmpDir := t.TempDir()
	stateFile := filepath.Join(tmpDir, "queue_state.json")

	s1, err := NewSchedulerWithPath(stateFile, &mockUnlocker{}, nil)
	if err != nil {
		t.Fatalf("NewSchedulerWithPath failed: %v", err)
	}

	items := []QueueItem{
		{AchievementID: "ACH_1", Name: "First", RarityPercent: 80.5},
		{AchievementID: "ACH_2", Name: "Second", RarityPercent: 40.0},
		{AchievementID: "ACH_3", Name: "Third", RarityPercent: 10.2},
	}
	cfg := SchedulerConfig{
		BaseDelayMinutes:     1,
		RandomJitterSeconds:  5,
		MultiPhasePauseAfter: 2,
		MultiPhasePauseHours: 1,
	}

	built, err := s1.BuildQueue(1213700, items, cfg)
	if err != nil {
		t.Fatalf("BuildQueue failed: %v", err)
	}
	if len(built) != 3 {
		t.Fatalf("expected 3 items, got %d", len(built))
	}

	if _, err := os.Stat(stateFile); err != nil {
		t.Fatalf("expected state file at %s: %v", stateFile, err)
	}

	// Reorder and remove one item
	if err := s1.ReorderQueue([]string{"ACH_3", "ACH_1", "ACH_2"}); err != nil {
		t.Fatalf("ReorderQueue failed: %v", err)
	}
	if err := s1.RemoveItem("ACH_2"); err != nil {
		t.Fatalf("RemoveItem failed: %v", err)
	}

	// Load into a fresh Scheduler instance to verify persistence
	s2, err := NewSchedulerWithPath(stateFile, &mockUnlocker{}, nil)
	if err != nil {
		t.Fatalf("reload failed: %v", err)
	}
	snap := s2.GetState()
	if snap.AppID != 1213700 || len(snap.Items) != 2 {
		t.Fatalf("unexpected reloaded snapshot: appID=%d len=%d", snap.AppID, len(snap.Items))
	}
	if snap.Items[0].AchievementID != "ACH_3" || snap.Items[1].AchievementID != "ACH_1" {
		t.Fatalf("unexpected reloaded order: %+v", snap.Items)
	}
}

func TestScheduler_WorkerUnlocksItems(t *testing.T) {
	tmpDir := t.TempDir()
	stateFile := filepath.Join(tmpDir, "queue_state.json")
	mock := &mockUnlocker{}

	s, err := NewSchedulerWithPath(stateFile, mock, nil)
	if err != nil {
		t.Fatalf("NewSchedulerWithPath failed: %v", err)
	}

	// BaseDelayMinutes=0, Jitter=0 -> minimum 1s per item
	_, err = s.BuildQueue(1213700, []QueueItem{
		{AchievementID: "ACH_FAST_1", Name: "Fast 1"},
	}, SchedulerConfig{BaseDelayMinutes: 0, RandomJitterSeconds: 0})
	if err != nil {
		t.Fatalf("BuildQueue failed: %v", err)
	}

	if err := s.StartQueue(1213700); err != nil {
		t.Fatalf("StartQueue failed: %v", err)
	}

	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		if mock.UnlockedCount() == 1 {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}

	if mock.UnlockedCount() != 1 {
		t.Fatalf("expected 1 unlocked achievement, got %d", mock.UnlockedCount())
	}
	snap := s.GetState()
	if snap.CompletedCount != 1 || snap.Running {
		t.Fatalf("expected completed=1 running=false, got completed=%d running=%v", snap.CompletedCount, snap.Running)
	}
}
