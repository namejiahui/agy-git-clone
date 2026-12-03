package store

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

const (
	configFileName = "config.json"
	maxRecentDirs  = 8
)

var commonProjectDirs = []string{
	"projects", "Projects",
	"workspace", "workspaces",
	"code", "Code",
	"src", "dev", "repos",
}

// Config stores persisted user preferences for the Git Clone plugin.
type Config struct {
	DefaultDir string   `json:"defaultDir"`
	RecentDirs []string `json:"recentDirs,omitempty"`
}

// Store manages reading and writing Config in the plugin data directory.
type Store struct {
	mu   sync.Mutex
	path string
}

// New creates a Store backed by config.json inside dataDir.
func New(dataDir string) *Store {
	return &Store{
		path: filepath.Join(dataDir, configFileName),
	}
}

// ResolveDefaultParentDir returns the first existing common project folder under
// the user's home directory, falling back to the home directory itself.
func ResolveDefaultParentDir() string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return "."
	}
	for _, name := range commonProjectDirs {
		candidate := filepath.Join(home, name)
		if info, err := os.Stat(candidate); err == nil && info.IsDir() {
			return candidate
		}
	}
	return home
}

// Load reads the persisted Config, falling back to ResolveDefaultParentDir if absent.
func (s *Store) Load() (Config, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.loadLocked()
}

// Save persists Config atomically to config.json.
func (s *Store) Save(cfg Config) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.saveLocked(cfg)
}

// RecordDir updates DefaultDir and prepends dir to RecentDirs (deduplicated, capped).
func (s *Store) RecordDir(dir string) error {
	trimmed := strings.TrimSpace(dir)
	if trimmed == "" {
		return nil
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	cfg, err := s.loadLocked()
	if err != nil {
		return err
	}
	cfg.DefaultDir = trimmed

	recent := make([]string, 0, maxRecentDirs)
	recent = append(recent, trimmed)
	for _, existing := range cfg.RecentDirs {
		if existing == "" || samePath(existing, trimmed) {
			continue
		}
		recent = append(recent, existing)
		if len(recent) >= maxRecentDirs {
			break
		}
	}
	cfg.RecentDirs = recent
	return s.saveLocked(cfg)
}

func (s *Store) loadLocked() (Config, error) {
	data, err := os.ReadFile(s.path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Config{DefaultDir: ResolveDefaultParentDir()}, nil
		}
		return Config{}, err
	}

	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Config{}, err
	}
	if cfg.DefaultDir == "" {
		cfg.DefaultDir = ResolveDefaultParentDir()
	}
	return cfg, nil
}

func (s *Store) saveLocked(cfg Config) error {
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}

	data, err := json.Marshal(cfg, jsontext.WithIndent("  "))
	if err != nil {
		return err
	}
	data = append(data, '\n')

	tmp, err := os.CreateTemp(dir, "config-*.json")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	cleanup := true
	defer func() {
		if cleanup {
			_ = os.Remove(tmpName)
		}
	}()

	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	if err := os.Rename(tmpName, s.path); err != nil {
		return err
	}
	cleanup = false
	return nil
}
