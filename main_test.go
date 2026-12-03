package main

import (
	"context"
	"encoding/json/v2"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/bril/antigravity-git-clone/internal/store"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func connectTestClient(t *testing.T, cfgStore *store.Store, cloneFn func(ctx context.Context, rawURL, destPath string) error) *mcp.ClientSession {
	t.Helper()

	ctx := context.Background()
	server := newMCPServer(cfgStore, cloneFn)
	client := mcp.NewClient(&mcp.Implementation{Name: "test-client", Version: "0.1.0"}, nil)

	t1, t2 := mcp.NewInMemoryTransports()
	if _, err := server.Connect(ctx, t1, nil); err != nil {
		t.Fatalf("server.Connect() error: %v", err)
	}
	session, err := client.Connect(ctx, t2, nil)
	if err != nil {
		t.Fatalf("client.Connect() error: %v", err)
	}
	t.Cleanup(func() {
		_ = session.Close()
	})
	return session
}

func TestServerResourcesAndTools(t *testing.T) {
	cfgStore := store.New(t.TempDir())
	parentDir := filepath.Join(t.TempDir(), "repos")

	session := connectTestClient(t, cfgStore, func(_ context.Context, _, destPath string) error {
		return os.MkdirAll(destPath, 0o755)
	})

	ctx := context.Background()

	// Verify UI resource metadata and embedded HTML.
	resList, err := session.ListResources(ctx, nil)
	if err != nil {
		t.Fatalf("ListResources() error: %v", err)
	}
	if len(resList.Resources) != 1 || resList.Resources[0].URI != appResourceURI {
		t.Fatalf("unexpected resources: %+v", resList.Resources)
	}
	if resList.Resources[0].MIMEType != appResourceMIME {
		t.Fatalf("MIMEType = %q, want %q", resList.Resources[0].MIMEType, appResourceMIME)
	}

	readRes, err := session.ReadResource(ctx, &mcp.ReadResourceParams{URI: appResourceURI})
	if err != nil {
		t.Fatalf("ReadResource() error: %v", err)
	}
	if len(readRes.Contents) != 1 || !strings.Contains(readRes.Contents[0].Text, "<html") {
		t.Fatalf("unexpected resource contents")
	}

	// Verify open_git_clone works with empty {} arguments.
	openRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name:      "open_git_clone",
		Arguments: map[string]any{},
	})
	if err != nil {
		t.Fatalf("CallTool(open_git_clone) error: %v", err)
	}
	if openRes.IsError {
		t.Fatalf("open_git_clone returned IsError=true")
	}

	// Verify app_clone_repo clones and persists defaultDir + recentDirs.
	cloneRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "app_clone_repo",
		Arguments: map[string]any{
			"url":       "https://github.com/org/sample.git",
			"parentDir": parentDir,
		},
	})
	if err != nil {
		t.Fatalf("CallTool(app_clone_repo) error: %v", err)
	}
	if cloneRes.IsError {
		t.Fatalf("app_clone_repo returned IsError=true: %+v", cloneRes.Content)
	}

	raw, err := json.Marshal(cloneRes.StructuredContent)
	if err != nil {
		t.Fatalf("Marshal structuredContent: %v", err)
	}
	var parsed map[string]any
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("Unmarshal structuredContent: %v", err)
	}
	wantPath := filepath.Join(parentDir, "sample")
	if parsed["path"] != wantPath || parsed["repoName"] != "sample" {
		t.Fatalf("unexpected structuredContent: %v", parsed)
	}

	// Verify open_git_clone now returns the persisted parentDir in defaultDir & recentDirs.
	openAfter, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name:      "open_git_clone",
		Arguments: map[string]any{},
	})
	if err != nil {
		t.Fatalf("CallTool(open_git_clone) after clone error: %v", err)
	}
	rawOpen, _ := json.Marshal(openAfter.StructuredContent)
	if !strings.Contains(string(rawOpen), parentDir) {
		t.Fatalf("expected persisted defaultDir %q in %s", parentDir, string(rawOpen))
	}

	// Verify app_create_dir and app_list_dirs.
	createRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "app_create_dir",
		Arguments: map[string]any{
			"parentPath": parentDir,
			"name":       "sub-team",
		},
	})
	if err != nil || createRes.IsError {
		t.Fatalf("app_create_dir failed: err=%v res=%+v", err, createRes)
	}

	listRes, err := session.CallTool(ctx, &mcp.CallToolParams{
		Name: "app_list_dirs",
		Arguments: map[string]any{
			"path": parentDir,
		},
	})
	if err != nil || listRes.IsError {
		t.Fatalf("app_list_dirs failed: err=%v res=%+v", err, listRes)
	}
	rawList, _ := json.Marshal(listRes.StructuredContent)
	if !strings.Contains(string(rawList), "sub-team") {
		t.Fatalf("expected created directory in list output: %s", string(rawList))
	}
}
