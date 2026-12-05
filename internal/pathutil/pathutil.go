package pathutil

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// ExpandAndCleanDir expands a leading ~ to the user's home directory and returns an absolute cleaned path.
func ExpandAndCleanDir(dir string) (string, error) {
	d := strings.TrimSpace(dir)
	if d == "" {
		return "", errors.New("parent directory is required")
	}
	if rest, ok := cutTildePrefix(d); ok {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve home directory: %w", err)
		}
		if rest == "" {
			d = home
		} else {
			d = filepath.Join(home, rest)
		}
	}
	abs, err := filepath.Abs(d)
	if err != nil {
		return "", fmt.Errorf("resolve directory %q: %w", dir, err)
	}
	return filepath.Clean(abs), nil
}

func cutTildePrefix(p string) (string, bool) {
	if p == "~" {
		return "", true
	}
	if rest, ok := strings.CutPrefix(p, "~/"); ok {
		return rest, true
	}
	return strings.CutPrefix(p, `~\`)
}
