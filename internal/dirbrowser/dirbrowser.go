package dirbrowser

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/bril/antigravity-git-clone/internal/gitclone"
)

const windowsDrivesSentinel = "__drives__"

// Entry represents a selectable directory or shortcut.
type Entry struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

// ListResult contains the contents and navigation metadata for a directory.
type ListResult struct {
	CurrentPath  string  `json:"currentPath"`
	DisplayPath  string  `json:"displayPath,omitempty"`
	ParentPath   string  `json:"parentPath,omitempty"`
	AtRoot       bool    `json:"atRoot"`
	Selectable   bool    `json:"selectable"`
	CanCreateDir bool    `json:"canCreateDir"`
	Shortcuts    []Entry `json:"shortcuts"`
	Dirs         []Entry `json:"dirs"`
}

// Shortcuts returns common existing directories under the user's home directory.
func Shortcuts() []Entry {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return nil
	}

	var shortcuts []Entry
	seen := make(map[string]bool)
	addIfExists := func(label, candidate string) {
		info, err := os.Stat(candidate)
		if err != nil || !info.IsDir() {
			return
		}
		key := platformPathKey(candidate)
		if seen[key] {
			return
		}
		seen[key] = true
		shortcuts = append(shortcuts, Entry{Name: label, Path: candidate})
	}

	addIfExists("Home (~)", home)

	commonNames := []string{
		"projects", "Projects",
		"workspace", "workspaces",
		"code", "Code",
		"src", "dev", "repos",
		"Desktop", "Documents",
	}
	for _, name := range commonNames {
		addIfExists(name, filepath.Join(home, name))
	}

	platformShortcuts(addIfExists)
	return shortcuts
}

// List enumerates subdirectories inside rawPath (or the user's home directory when empty).
func List(rawPath string, includeHidden bool) (ListResult, error) {
	trimmed := strings.TrimSpace(rawPath)
	if isDrivesView(trimmed) {
		return drivesListResult(), nil
	}

	target := trimmed
	if target == "" {
		home, err := os.UserHomeDir()
		if err != nil || home == "" {
			target = string(filepath.Separator)
		} else {
			target = home
		}
	}

	cleanPath, err := gitclone.ExpandAndCleanDir(target)
	if err != nil {
		return ListResult{}, err
	}

	info, err := os.Stat(cleanPath)
	if err != nil {
		return ListResult{}, fmt.Errorf("cannot access %q: %w", cleanPath, err)
	}
	if !info.IsDir() {
		return ListResult{}, fmt.Errorf("%q is not a directory", cleanPath)
	}

	entries, err := os.ReadDir(cleanPath)
	if err != nil {
		return ListResult{}, fmt.Errorf("read directory %q: %w", cleanPath, err)
	}

	dirs := make([]Entry, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if !includeHidden && strings.HasPrefix(name, ".") {
			continue
		}
		if !isDirOrSymlinkDir(cleanPath, entry) {
			continue
		}
		dirs = append(dirs, Entry{
			Name: name,
			Path: filepath.Join(cleanPath, name),
		})
	}

	sort.Slice(dirs, func(i, j int) bool {
		return strings.ToLower(dirs[i].Name) < strings.ToLower(dirs[j].Name)
	})

	parentPath, atRoot := resolveParent(cleanPath)
	return ListResult{
		CurrentPath:  cleanPath,
		ParentPath:   parentPath,
		AtRoot:       atRoot,
		Selectable:   true,
		CanCreateDir: true,
		Shortcuts:    Shortcuts(),
		Dirs:         dirs,
	}, nil
}

// CreateDir creates a single subdirectory named name inside parentPath.
func CreateDir(parentPath, name string) (Entry, error) {
	trimmedName := strings.TrimSpace(name)
	if trimmedName == "" || trimmedName == "." || trimmedName == ".." {
		return Entry{}, errors.New("invalid folder name")
	}
	if strings.ContainsAny(trimmedName, "/\\\x00") {
		return Entry{}, errors.New("folder name must not contain path separators")
	}

	cleanParent, err := gitclone.ExpandAndCleanDir(parentPath)
	if err != nil {
		return Entry{}, err
	}
	info, err := os.Stat(cleanParent)
	if err != nil {
		return Entry{}, fmt.Errorf("parent directory %q is not accessible: %w", cleanParent, err)
	}
	if !info.IsDir() {
		return Entry{}, fmt.Errorf("%q is not a directory", cleanParent)
	}

	target := filepath.Join(cleanParent, trimmedName)
	if existing, err := os.Stat(target); err == nil {
		if existing.IsDir() {
			return Entry{Name: trimmedName, Path: target}, nil
		}
		return Entry{}, fmt.Errorf("%q already exists and is not a directory", target)
	}

	if err := os.Mkdir(target, 0o755); err != nil {
		return Entry{}, fmt.Errorf("create folder %q: %w", target, err)
	}
	return Entry{Name: trimmedName, Path: target}, nil
}

func isDirOrSymlinkDir(parent string, entry fs.DirEntry) bool {
	if entry.IsDir() {
		return true
	}
	if entry.Type()&fs.ModeSymlink == 0 {
		return false
	}
	info, err := os.Stat(filepath.Join(parent, entry.Name()))
	return err == nil && info.IsDir()
}
