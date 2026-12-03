package pathutil

import (
	"os"
	"path/filepath"
	"testing"
)

func TestExpandAndCleanDir(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Fatalf("UserHomeDir() error: %v", err)
	}

	got, err := ExpandAndCleanDir("~/projects/../projects/sub")
	if err != nil {
		t.Fatalf("ExpandAndCleanDir() error: %v", err)
	}
	want := filepath.Join(home, "projects", "sub")
	if got != want {
		t.Fatalf("ExpandAndCleanDir() = %q, want %q", got, want)
	}

	if _, err := ExpandAndCleanDir("   "); err == nil {
		t.Fatal("ExpandAndCleanDir() expected error for empty string")
	}
}
