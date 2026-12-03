package dirbrowser

import (
	"os"
	"path/filepath"
	"testing"
)

func TestListFiltersFilesAndHiddenDirs(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "alpha"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, "Beta"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(root, ".hidden"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "file.txt"), []byte("hi"), 0o644); err != nil {
		t.Fatal(err)
	}

	res, err := List(root, false)
	if err != nil {
		t.Fatalf("List(includeHidden=false) error: %v", err)
	}
	if res.CurrentPath != root {
		t.Fatalf("CurrentPath = %q, want %q", res.CurrentPath, root)
	}
	if len(res.Dirs) != 2 || res.Dirs[0].Name != "alpha" || res.Dirs[1].Name != "Beta" {
		t.Fatalf("unexpected Dirs: %+v", res.Dirs)
	}

	resHidden, err := List(root, true)
	if err != nil {
		t.Fatalf("List(includeHidden=true) error: %v", err)
	}
	if len(resHidden.Dirs) != 3 {
		t.Fatalf("expected 3 dirs with hidden enabled, got %+v", resHidden.Dirs)
	}
}

func TestListEmptyDefaultsToHome(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("no home directory")
	}

	res, err := List("", false)
	if err != nil {
		t.Fatalf("List(\"\") error: %v", err)
	}
	if res.CurrentPath != home {
		t.Fatalf("CurrentPath = %q, want %q", res.CurrentPath, home)
	}
}

func TestCreateDir(t *testing.T) {
	parent := t.TempDir()

	entry, err := CreateDir(parent, "new-workspace")
	if err != nil {
		t.Fatalf("CreateDir() error: %v", err)
	}
	wantPath := filepath.Join(parent, "new-workspace")
	if entry.Path != wantPath || entry.Name != "new-workspace" {
		t.Fatalf("unexpected entry: %+v", entry)
	}
	if info, err := os.Stat(wantPath); err != nil || !info.IsDir() {
		t.Fatalf("created directory missing: %v", err)
	}

	if _, err := CreateDir(parent, "../escape"); err == nil {
		t.Fatal("expected error for path separator in folder name")
	}
	if _, err := CreateDir(parent, ""); err == nil {
		t.Fatal("expected error for empty folder name")
	}
}
