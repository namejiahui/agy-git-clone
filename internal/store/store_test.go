package store

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestStoreLoadDefaultWhenMissing(t *testing.T) {
	s := New(t.TempDir())
	cfg, err := s.Load()
	if err != nil {
		t.Fatalf("Load() unexpected error: %v", err)
	}
	if cfg.DefaultDir != DefaultParentDir {
		t.Fatalf("DefaultDir = %q, want %q", cfg.DefaultDir, DefaultParentDir)
	}
}

func TestStoreSaveAndLoadRoundTrip(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "nested", "data")
	s := New(dir)

	want := Config{
		DefaultDir: "/tmp/my-repos",
		RecentDirs: []string{"/tmp/my-repos", "/tmp/other"},
	}
	if err := s.Save(want); err != nil {
		t.Fatalf("Save() unexpected error: %v", err)
	}

	got, err := s.Load()
	if err != nil {
		t.Fatalf("Load() unexpected error: %v", err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("Load() = %+v, want %+v", got, want)
	}
}

func TestStoreRecordDirDeduplicatesAndCaps(t *testing.T) {
	s := New(t.TempDir())

	dirs := []string{
		"/tmp/d1", "/tmp/d2", "/tmp/d3", "/tmp/d4",
		"/tmp/d5", "/tmp/d6", "/tmp/d7", "/tmp/d8",
		"/tmp/d9", "/tmp/d2",
	}
	for _, d := range dirs {
		if err := s.RecordDir(d); err != nil {
			t.Fatalf("RecordDir(%q) error: %v", d, err)
		}
	}

	cfg, err := s.Load()
	if err != nil {
		t.Fatalf("Load() error: %v", err)
	}
	if cfg.DefaultDir != "/tmp/d2" {
		t.Fatalf("DefaultDir = %q, want %q", cfg.DefaultDir, "/tmp/d2")
	}
	if len(cfg.RecentDirs) != maxRecentDirs {
		t.Fatalf("len(RecentDirs) = %d, want %d", len(cfg.RecentDirs), maxRecentDirs)
	}
	if cfg.RecentDirs[0] != "/tmp/d2" || cfg.RecentDirs[1] != "/tmp/d9" {
		t.Fatalf("unexpected RecentDirs order: %v", cfg.RecentDirs)
	}
}

func TestStoreLoadEmptyDefaultDirFallsBack(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, configFileName), []byte(`{"defaultDir":""}`), 0o644); err != nil {
		t.Fatalf("WriteFile() unexpected error: %v", err)
	}

	s := New(dir)
	cfg, err := s.Load()
	if err != nil {
		t.Fatalf("Load() unexpected error: %v", err)
	}
	if cfg.DefaultDir != DefaultParentDir {
		t.Fatalf("DefaultDir = %q, want %q", cfg.DefaultDir, DefaultParentDir)
	}
}

func TestStoreLoadInvalidJSON(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, configFileName), []byte(`{invalid`), 0o644); err != nil {
		t.Fatalf("WriteFile() unexpected error: %v", err)
	}

	s := New(dir)
	if _, err := s.Load(); err == nil {
		t.Fatal("Load() expected error for invalid JSON, got nil")
	}
}
