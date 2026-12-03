package gitclone

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"strings"
)

// Result describes a successful git clone operation.
type Result struct {
	Success  bool   `json:"success"`
	Path     string `json:"path"`
	RepoName string `json:"repoName"`
}

var allowedSchemes = map[string]bool{
	"https": true,
	"http":  true,
	"ssh":   true,
	"git":   true,
}

// ParseRepoName validates a Git URL and extracts the repository name.
func ParseRepoName(rawURL string) (string, error) {
	u := strings.TrimSpace(rawURL)
	if u == "" {
		return "", errors.New("git URL is required")
	}
	if strings.HasPrefix(u, "-") {
		return "", errors.New("invalid git URL: must not start with '-'")
	}
	if strings.ContainsAny(u, "\x00\r\n") {
		return "", errors.New("invalid git URL: contains control characters")
	}

	var rawPath string
	if strings.Contains(u, "://") {
		parsed, err := url.Parse(u)
		if err != nil {
			return "", fmt.Errorf("invalid git URL: %w", err)
		}
		scheme := strings.ToLower(parsed.Scheme)
		if !allowedSchemes[scheme] {
			return "", fmt.Errorf("unsupported URL scheme %q (expected https, http, ssh, git, or git@host:path)", parsed.Scheme)
		}
		if parsed.Host == "" {
			return "", errors.New("invalid git URL: missing host")
		}
		rawPath = parsed.Path
	} else {
		// SCP-like syntax: [user@]host:path/to/repo.git
		colonIdx := strings.Index(u, ":")
		if colonIdx <= 0 {
			return "", errors.New("invalid git URL: expected https://, http://, ssh://, git://, or git@host:path")
		}
		hostPart := u[:colonIdx]
		rawPath = u[colonIdx+1:]
		if strings.Contains(hostPart, "/") || rawPath == "" {
			return "", errors.New("invalid SCP-like git URL")
		}
		if atIdx := strings.Index(hostPart, "@"); atIdx >= 0 {
			user := hostPart[:atIdx]
			host := hostPart[atIdx+1:]
			if user == "" || host == "" {
				return "", errors.New("invalid SCP-like git URL: missing user or host")
			}
		}
	}

	cleaned := strings.TrimRight(rawPath, "/")
	if cleaned == "" {
		return "", errors.New("invalid git URL: missing repository path")
	}
	base := path.Base(cleaned)
	repoName := strings.TrimSuffix(base, ".git")
	if repoName == "" || repoName == "." || repoName == ".." || strings.ContainsAny(repoName, "/\\") {
		return "", fmt.Errorf("invalid repository name extracted from URL %q", rawURL)
	}
	return repoName, nil
}

// ExpandAndCleanDir expands a leading ~ to the user's home directory and returns an absolute cleaned path.
func ExpandAndCleanDir(dir string) (string, error) {
	d := strings.TrimSpace(dir)
	if d == "" {
		return "", errors.New("parent directory is required")
	}
	if d == "~" || strings.HasPrefix(d, "~/") || strings.HasPrefix(d, "~\\") {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve home directory: %w", err)
		}
		if d == "~" {
			d = home
		} else {
			d = filepath.Join(home, d[2:])
		}
	}
	abs, err := filepath.Abs(d)
	if err != nil {
		return "", fmt.Errorf("resolve directory %q: %w", dir, err)
	}
	return filepath.Clean(abs), nil
}

// CheckDestination verifies that destPath does not already exist as a file or non-empty directory.
func CheckDestination(destPath string) error {
	info, err := os.Stat(destPath)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("check destination %q: %w", destPath, err)
	}
	if !info.IsDir() {
		return fmt.Errorf("destination %q already exists and is not a directory", destPath)
	}
	entries, err := os.ReadDir(destPath)
	if err != nil {
		return fmt.Errorf("read destination %q: %w", destPath, err)
	}
	if len(entries) > 0 {
		return fmt.Errorf("destination directory %q already exists and is not empty", destPath)
	}
	return nil
}

// CommandRunner executes git clone for a validated URL and destination path.
type CommandRunner func(ctx context.Context, rawURL, destPath string) error

// DefaultRunner invokes the system `git` binary directly without a shell.
func DefaultRunner(ctx context.Context, rawURL, destPath string) error {
	cmd := exec.CommandContext(ctx, "git", "clone", "--", rawURL, destPath)
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")

	var stderr bytes.Buffer
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(stderr.String())
		if msg != "" {
			return fmt.Errorf("git clone failed: %s", msg)
		}
		return fmt.Errorf("git clone failed: %w", err)
	}
	return nil
}

// Clone validates the URL and destination, ensures the parent directory exists, and runs git clone.
func Clone(ctx context.Context, rawURL, parentDir string) (Result, error) {
	return CloneWithRunner(ctx, rawURL, parentDir, DefaultRunner)
}

// CloneWithRunner executes Clone using the provided CommandRunner.
func CloneWithRunner(ctx context.Context, rawURL, parentDir string, runner CommandRunner) (Result, error) {
	repoName, err := ParseRepoName(rawURL)
	if err != nil {
		return Result{}, err
	}

	cleanParent, err := ExpandAndCleanDir(parentDir)
	if err != nil {
		return Result{}, err
	}

	destPath := filepath.Join(cleanParent, repoName)
	if err := CheckDestination(destPath); err != nil {
		return Result{}, err
	}

	if err := os.MkdirAll(cleanParent, 0o755); err != nil {
		return Result{}, fmt.Errorf("create parent directory %q: %w", cleanParent, err)
	}

	if err := runner(ctx, strings.TrimSpace(rawURL), destPath); err != nil {
		return Result{}, err
	}

	return Result{
		Success:  true,
		Path:     destPath,
		RepoName: repoName,
	}, nil
}
