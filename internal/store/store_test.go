package store

import (
	"os"
	"path/filepath"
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

	want := Config{DefaultDir: "/tmp/my-repos"}
	if err := s.Save(want); err != nil {
		t.Fatalf("Save() unexpected error: %v", err)
	}

	got, err := s.Load()
	if err != nil {
		t.Fatalf("Load() unexpected error: %v", err)
	}
	if got != want {
		t.Fatalf("Load() = %+v, want %+v", got, want)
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
