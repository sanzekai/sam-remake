package idler

import (
	"fmt"
	"os"
	"os/exec"
	"sort"
	"strconv"
	"sync"
	"time"
)

const MaxConcurrentIdlers = 10

// IdlerSession represents an active headless idle worker process.
type IdlerSession struct {
	AppID       uint32 `json:"appId"`
	StartTime   int64  `json:"startTime"`
	DurationSec int64  `json:"durationSec"`
	PID         int    `json:"pid"`
}

type workerEntry struct {
	appID     uint32
	startTime int64
	cmd       *exec.Cmd
}

// Manager spawns and tracks headless --idle-worker sub-processes.
type Manager struct {
	mu      sync.Mutex
	workers map[uint32]*workerEntry
}

// NewManager creates a new multi-game idler Manager.
func NewManager() *Manager {
	return &Manager{
		workers: make(map[uint32]*workerEntry),
	}
}

// StartIdleGame spawns a hidden sub-process running `--idle-worker --appid <id>`.
func (m *Manager) StartIdleGame(appID uint32) error {
	if appID == 0 {
		return fmt.Errorf("invalid AppID: 0")
	}

	m.mu.Lock()
	defer m.mu.Unlock()

	if _, exists := m.workers[appID]; exists {
		return nil
	}
	if len(m.workers) >= MaxConcurrentIdlers {
		return fmt.Errorf("maximum concurrent idlers (%d) reached", MaxConcurrentIdlers)
	}

	exePath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("failed to resolve executable path: %w", err)
	}

	cmd := exec.Command(exePath, "--idle-worker", "--appid", strconv.FormatUint(uint64(appID), 10))
	configureProc(cmd)

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to start idle worker for AppID %d: %w", appID, err)
	}

	entry := &workerEntry{
		appID:     appID,
		startTime: time.Now().Unix(),
		cmd:       cmd,
	}
	m.workers[appID] = entry

	// Reap process when it exits unexpectedly or on stop.
	go func(id uint32, c *exec.Cmd) {
		_ = c.Wait()
		m.mu.Lock()
		if cur, ok := m.workers[id]; ok && cur.cmd == c {
			delete(m.workers, id)
		}
		m.mu.Unlock()
	}(appID, cmd)

	return nil
}

// StopIdleGame terminates the idle worker for the given AppID.
func (m *Manager) StopIdleGame(appID uint32) error {
	m.mu.Lock()
	entry, exists := m.workers[appID]
	if !exists {
		m.mu.Unlock()
		return nil
	}
	delete(m.workers, appID)
	m.mu.Unlock()

	if entry.cmd != nil && entry.cmd.Process != nil {
		_ = entry.cmd.Process.Kill()
	}
	return nil
}

// StopAllIdle terminates all running idle workers.
func (m *Manager) StopAllIdle() error {
	m.mu.Lock()
	entries := make([]*workerEntry, 0, len(m.workers))
	for id, e := range m.workers {
		entries = append(entries, e)
		delete(m.workers, id)
	}
	m.mu.Unlock()

	for _, e := range entries {
		if e.cmd != nil && e.cmd.Process != nil {
			_ = e.cmd.Process.Kill()
		}
	}
	return nil
}

// GetActiveIdlers returns all currently active idle sessions sorted by AppID.
func (m *Manager) GetActiveIdlers() []IdlerSession {
	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now().Unix()
	list := make([]IdlerSession, 0, len(m.workers))
	for _, e := range m.workers {
		pid := 0
		if e.cmd != nil && e.cmd.Process != nil {
			pid = e.cmd.Process.Pid
		}
		dur := now - e.startTime
		if dur < 0 {
			dur = 0
		}
		list = append(list, IdlerSession{
			AppID:       e.appID,
			StartTime:   e.startTime,
			DurationSec: dur,
			PID:         pid,
		})
	}

	sort.Slice(list, func(i, j int) bool {
		return list[i].AppID < list[j].AppID
	})
	return list
}

// ActiveCount returns the number of currently running idle workers.
func (m *Manager) ActiveCount() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return len(m.workers)
}
