package gitclone

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseRepoName(t *testing.T) {
	tests := []struct {
		name    string
		url     string
		want    string
		wantErr bool
	}{
		{
			name: "https with .git",
			url:  "https://github.com/modelcontextprotocol/go-sdk.git",
			want: "go-sdk",
		},
		{
			name: "https without .git",
			url:  "https://github.com/modelcontextprotocol/go-sdk",
			want: "go-sdk",
		},
		{
			name: "https with trailing slash",
			url:  "https://github.com/modelcontextprotocol/go-sdk/",
			want: "go-sdk",
		},
		{
			name: "http url",
			url:  "http://example.com/team/my-repo.git",
			want: "my-repo",
		},
		{
			name: "ssh scheme",
			url:  "ssh://git@github.com/org/awesome.git",
			want: "awesome",
		},
		{
			name: "git scheme",
			url:  "git://example.com/repo.git",
			want: "repo",
		},
		{
			name: "scp-like git@ with .git",
			url:  "git@github.com:user/my-project.git",
			want: "my-project",
		},
		{
			name: "scp-like git@ without .git",
			url:  "git@gitlab.com:group/subgroup/service",
			want: "service",
		},
		{
			name: "whitespace trimmed",
			url:  "  https://github.com/org/trimmed.git  ",
			want: "trimmed",
		},
		{
			name:    "empty url",
			url:     "   ",
			wantErr: true,
		},
		{
			name:    "flag injection",
			url:     "--upload-pack=evil",
			wantErr: true,
		},
		{
			name:    "unsupported scheme",
			url:     "file:///tmp/repo.git",
			wantErr: true,
		},
		{
			name:    "missing repo path",
			url:     "https://github.com/",
			wantErr: true,
		},
		{
			name:    "malformed scp",
			url:     "git@github.com:",
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ParseRepoName(tc.url)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("ParseRepoName(%q) expected error, got %q", tc.url, got)
				}
				return
			}
			if err != nil {
				t.Fatalf("ParseRepoName(%q) unexpected error: %v", tc.url, err)
			}
			if got != tc.want {
				t.Fatalf("ParseRepoName(%q) = %q, want %q", tc.url, got, tc.want)
			}
		})
	}
}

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

func TestCloneWithRunnerSuccess(t *testing.T) {
	parent := filepath.Join(t.TempDir(), "nested-parent")
	var gotURL, gotDest string

	res, err := CloneWithRunner(context.Background(), "https://github.com/org/demo.git", parent, func(_ context.Context, rawURL, destPath string) error {
		gotURL = rawURL
		gotDest = destPath
		return os.MkdirAll(destPath, 0o755)
	})
	if err != nil {
		t.Fatalf("CloneWithRunner() unexpected error: %v", err)
	}

	wantDest := filepath.Join(parent, "demo")
	if gotURL != "https://github.com/org/demo.git" || gotDest != wantDest {
		t.Fatalf("runner got (%q, %q), want (%q, %q)", gotURL, gotDest, "https://github.com/org/demo.git", wantDest)
	}
	if !res.Success || res.Path != wantDest || res.RepoName != "demo" {
		t.Fatalf("unexpected result: %+v", res)
	}
}

func TestCloneWithRunnerConflictNonEmptyDir(t *testing.T) {
	parent := t.TempDir()
	existing := filepath.Join(parent, "demo")
	if err := os.MkdirAll(existing, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(existing, "README.md"), []byte("hi"), 0o644); err != nil {
		t.Fatal(err)
	}

	called := false
	_, err := CloneWithRunner(context.Background(), "git@github.com:org/demo.git", parent, func(_ context.Context, _, _ string) error {
		called = true
		return nil
	})
	if err == nil {
		t.Fatal("expected conflict error, got nil")
	}
	if !strings.Contains(err.Error(), "not empty") {
		t.Fatalf("unexpected error message: %v", err)
	}
	if called {
		t.Fatal("runner should not be called when destination is non-empty")
	}
}

func TestCloneWithRunnerPropagatesRunnerError(t *testing.T) {
	parent := t.TempDir()
	_, err := CloneWithRunner(context.Background(), "https://github.com/org/demo.git", parent, func(_ context.Context, _, _ string) error {
		return errors.New("git clone failed: auth error")
	})
	if err == nil || !strings.Contains(err.Error(), "auth error") {
		t.Fatalf("expected runner error, got: %v", err)
	}
}
