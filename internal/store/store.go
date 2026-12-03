package store

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
)

const (
	// DefaultParentDir is used when no previous directory has been saved.
	DefaultParentDir = "~/projects"
	configFileName   = "config.json"
)

// Config stores persisted user preferences for the Git Clone plugin.
type Config struct {
	DefaultDir string `json:"defaultDir"`
}

// Store manages reading and writing Config in the plugin data directory.
type Store struct {
	path string
}

// New creates a Store backed by config.json inside dataDir.
func New(dataDir string) *Store {
	return &Store{
		path: filepath.Join(dataDir, configFileName),
	}
}

// Load reads the persisted Config, falling back to DefaultParentDir if absent.
func (s *Store) Load() (Config, error) {
	data, err := os.ReadFile(s.path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Config{DefaultDir: DefaultParentDir}, nil
		}
		return Config{}, err
	}

	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Config{}, err
	}
	if cfg.DefaultDir == "" {
		cfg.DefaultDir = DefaultParentDir
	}
	return cfg, nil
}

// Save persists Config atomically to config.json.
func (s *Store) Save(cfg Config) error {
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}

	data, err := json.MarshalIndent(cfg, "", "  ")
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
	if err := os.Chmod(tmpName, 0o644); err != nil {
		return err
	}
	if err := os.Rename(tmpName, s.path); err != nil {
		return err
	}
	cleanup = false
	return nil
}
