//go:build windows

package dirbrowser

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const windowsDrivesSentinel = "__drives__"

func isDrivesView(rawPath string) bool {
	return rawPath == windowsDrivesSentinel
}

func drivesListResult() ListResult {
	return ListResult{
		CurrentPath:  windowsDrivesSentinel,
		DisplayPath:  "此电脑（选择盘符）",
		AtRoot:       true,
		Selectable:   false,
		CanCreateDir: false,
		Dirs:         windowsDrives(),
	}
}

func resolveParent(cleanPath string) (string, bool) {
	parent := filepath.Dir(cleanPath)
	if parent == cleanPath {
		return windowsDrivesSentinel, false
	}
	return parent, false
}

func platformShortcuts(addIfExists func(label, candidate string)) {
	for _, drive := range windowsDrives() {
		addIfExists(drive.Name, drive.Path)
	}
}

func platformPathKey(p string) string {
	return strings.ToLower(p)
}

func windowsDrives() []Entry {
	var drives []Entry
	for letter := 'A'; letter <= 'Z'; letter++ {
		root := fmt.Sprintf("%c:\\", letter)
		if info, err := os.Stat(root); err == nil && info.IsDir() {
			drives = append(drives, Entry{Name: root, Path: root})
		}
	}
	return drives
}
