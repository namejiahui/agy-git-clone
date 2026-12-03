package main

import (
	"context"
	_ "embed"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/bril/antigravity-git-clone/internal/gitclone"
	"github.com/bril/antigravity-git-clone/internal/store"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

const (
	appResourceURI  = "ui://git-clone/app.html"
	appResourceMIME = "text/html;profile=mcp-app"
	cloneTimeout    = 5 * time.Minute
)

//go:embed web/dist/app.html
var embeddedAppHTML string

type openGitCloneInput struct{}

type openGitCloneOutput struct {
	DefaultDir string `json:"defaultDir"`
}

type cloneRepoInput struct {
	URL       string `json:"url" jsonschema:"Git repository URL to clone"`
	ParentDir string `json:"parentDir,omitempty" jsonschema:"Optional target parent directory"`
}

func defaultDataDir() string {
	if base, err := os.UserConfigDir(); err == nil && base != "" {
		return filepath.Join(base, "antigravity-git-clone")
	}
	return filepath.Join(os.TempDir(), "antigravity-git-clone")
}

func loadAppHTML() (string, error) {
	if override := strings.TrimSpace(os.Getenv("GIT_CLONE_APP_HTML")); override != "" {
		data, err := os.ReadFile(override)
		if err != nil {
			return "", fmt.Errorf("read GIT_CLONE_APP_HTML (%s): %w", override, err)
		}
		return string(data), nil
	}
	return embeddedAppHTML, nil
}

func newMCPServer(cfgStore *store.Store, runner gitclone.CommandRunner) *mcp.Server {
	server := mcp.NewServer(&mcp.Implementation{
		Name:    "git-clone",
		Version: "0.1.0",
	}, nil)

	server.AddResource(&mcp.Resource{
		URI:         appResourceURI,
		Name:        "Git Clone UI",
		Description: "Interactive UI for cloning Git repositories",
		MIMEType:    appResourceMIME,
		Meta: mcp.Meta{
			"ui": map[string]any{
				"prefersBorder": false,
			},
		},
	}, func(_ context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
		html, err := loadAppHTML()
		if err != nil {
			return nil, err
		}
		return &mcp.ReadResourceResult{
			Contents: []*mcp.ResourceContents{
				{
					URI:      req.Params.URI,
					MIMEType: appResourceMIME,
					Text:     html,
				},
			},
		}, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "open_git_clone",
		Title:       "Git Clone",
		Description: "Open the Git Clone assistant view with the remembered default directory.",
		Meta: mcp.Meta{
			"ui": map[string]any{
				"resourceUri": appResourceURI,
			},
			"com.google.antigravity/ui": map[string]any{
				"entrypoints": []map[string]any{
					{
						"type":  "global",
						"title": "Git Clone",
					},
				},
			},
		},
	}, func(_ context.Context, _ *mcp.CallToolRequest, _ openGitCloneInput) (*mcp.CallToolResult, openGitCloneOutput, error) {
		cfg, err := cfgStore.Load()
		if err != nil {
			return nil, openGitCloneOutput{}, fmt.Errorf("load config: %w", err)
		}
		out := openGitCloneOutput{DefaultDir: cfg.DefaultDir}
		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: fmt.Sprintf("Git Clone ready (default directory: %s)", cfg.DefaultDir)},
			},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "app_clone_repo",
		Title:       "Clone Repository",
		Description: "Clone a Git repository into the target parent directory.",
		Meta: mcp.Meta{
			"ui": map[string]any{
				"visibility": []string{"app"},
			},
		},
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in cloneRepoInput) (*mcp.CallToolResult, gitclone.Result, error) {
		parentDir := strings.TrimSpace(in.ParentDir)
		if parentDir == "" {
			cfg, err := cfgStore.Load()
			if err != nil {
				return nil, gitclone.Result{}, fmt.Errorf("load config: %w", err)
			}
			parentDir = cfg.DefaultDir
		}

		cloneCtx, cancel := context.WithTimeout(ctx, cloneTimeout)
		defer cancel()

		res, err := gitclone.CloneWithRunner(cloneCtx, in.URL, parentDir, runner)
		if err != nil {
			return nil, gitclone.Result{}, err
		}

		if err := cfgStore.Save(store.Config{DefaultDir: parentDir}); err != nil {
			log.Printf("warning: failed to persist defaultDir %q: %v", parentDir, err)
		}

		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: fmt.Sprintf("Cloned %s into %s", res.RepoName, res.Path)},
			},
		}, res, nil
	})

	return server
}

func main() {
	dataDir := flag.String("data_dir", defaultDataDir(), "Directory for persisted plugin state")
	flag.Parse()

	cfgStore := store.New(*dataDir)
	server := newMCPServer(cfgStore, gitclone.DefaultRunner)

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := server.Run(ctx, &mcp.StdioTransport{}); err != nil {
		log.Fatalf("mcp server exited with error: %v", err)
	}
}
