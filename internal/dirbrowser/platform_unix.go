//go:build !windows

package dirbrowser

import "path/filepath"

func isDrivesView(_ string) bool {
	return false
}

func drivesListResult() ListResult {
	return ListResult{}
}

func resolveParent(cleanPath string) (string, bool) {
	parent := filepath.Dir(cleanPath)
	if parent == cleanPath {
		return "", true
	}
	return parent, false
}

func platformShortcuts(_ func(label, candidate string)) {}

func platformPathKey(p string) string {
	return p
}
