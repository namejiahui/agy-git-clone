package main

import (
	"context"
	_ "embed"
	"encoding/json/v2"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/bril/antigravity-git-clone/internal/dirbrowser"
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

//go:embed plugin.json
var embeddedPluginJSON []byte

var appVersion = readPluginVersion()

func readPluginVersion() string {
	var meta struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(embeddedPluginJSON, &meta); err == nil && meta.Version != "" {
		return meta.Version
	}
	return "0.0.0-dev"
}

type openGitCloneInput struct{}

type openGitCloneOutput struct {
	DefaultDir string             `json:"defaultDir"`
	RecentDirs []string           `json:"recentDirs,omitempty"`
	Shortcuts  []dirbrowser.Entry `json:"shortcuts,omitempty"`
}

type cloneRepoInput struct {
	URL       string `json:"url" jsonschema:"Git repository URL to clone"`
	ParentDir string `json:"parentDir,omitempty" jsonschema:"Optional target parent directory"`
}

type cloneRepoOutput struct {
	Success    bool     `json:"success"`
	Path       string   `json:"path"`
	RepoName   string   `json:"repoName"`
	ParentDir  string   `json:"parentDir"`
	RecentDirs []string `json:"recentDirs,omitempty"`
}

type listDirsInput struct {
	Path          string `json:"path,omitempty" jsonschema:"Directory path to inspect"`
	IncludeHidden bool   `json:"includeHidden,omitempty" jsonschema:"Whether to include hidden directories"`
}

type createDirInput struct {
	ParentPath string `json:"parentPath" jsonschema:"Parent directory path"`
	Name       string `json:"name" jsonschema:"New folder name"`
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
		Version: appVersion,
	}, nil)

	registerUIResource(server)
	registerTools(server, cfgStore, runner)
	return server
}

func registerUIResource(server *mcp.Server) {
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
}

func registerTools(server *mcp.Server, cfgStore *store.Store, runner gitclone.CommandRunner) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        "open_git_clone",
		Title:       "Git Clone",
		Description: "Open the Git Clone assistant view with the remembered default directory and shortcuts.",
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
		out := openGitCloneOutput{
			DefaultDir: cfg.DefaultDir,
			RecentDirs: cfg.RecentDirs,
			Shortcuts:  dirbrowser.Shortcuts(),
		}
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
	}, func(ctx context.Context, _ *mcp.CallToolRequest, in cloneRepoInput) (*mcp.CallToolResult, cloneRepoOutput, error) {
		parentDir := strings.TrimSpace(in.ParentDir)
		if parentDir == "" {
			cfg, err := cfgStore.Load()
			if err != nil {
				return nil, cloneRepoOutput{}, fmt.Errorf("load config: %w", err)
			}
			parentDir = cfg.DefaultDir
		}

		cloneCtx, cancel := context.WithTimeout(ctx, cloneTimeout)
		defer cancel()

		res, err := gitclone.CloneWithRunner(cloneCtx, in.URL, parentDir, runner)
		if err != nil {
			return nil, cloneRepoOutput{}, err
		}

		normalizedParent := filepath.Dir(res.Path)
		var recentDirs []string
		if cfg, err := cfgStore.RecordDir(normalizedParent); err != nil {
			log.Printf("warning: failed to persist recent dir %q: %v", normalizedParent, err)
		} else {
			recentDirs = cfg.RecentDirs
		}

		out := cloneRepoOutput{
			Success:    res.Success,
			Path:       res.Path,
			RepoName:   res.RepoName,
			ParentDir:  normalizedParent,
			RecentDirs: recentDirs,
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: fmt.Sprintf("Cloned %s into %s", res.RepoName, res.Path)},
			},
		}, out, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "app_list_dirs",
		Title:       "List Directories",
		Description: "List subdirectories for the built-in folder picker.",
		Meta: mcp.Meta{
			"ui": map[string]any{
				"visibility": []string{"app"},
			},
		},
	}, func(_ context.Context, _ *mcp.CallToolRequest, in listDirsInput) (*mcp.CallToolResult, dirbrowser.ListResult, error) {
		res, err := dirbrowser.List(in.Path, in.IncludeHidden)
		if err != nil {
			return nil, dirbrowser.ListResult{}, err
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: fmt.Sprintf("Listed %d directories in %s", len(res.Dirs), res.CurrentPath)},
			},
		}, res, nil
	})

	mcp.AddTool(server, &mcp.Tool{
		Name:        "app_create_dir",
		Title:       "Create Directory",
		Description: "Create a new folder inside the selected directory.",
		Meta: mcp.Meta{
			"ui": map[string]any{
				"visibility": []string{"app"},
			},
		},
	}, func(_ context.Context, _ *mcp.CallToolRequest, in createDirInput) (*mcp.CallToolResult, dirbrowser.Entry, error) {
		entry, err := dirbrowser.CreateDir(in.ParentPath, in.Name)
		if err != nil {
			return nil, dirbrowser.Entry{}, err
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{
				&mcp.TextContent{Text: fmt.Sprintf("Created directory %s", entry.Path)},
			},
		}, entry, nil
	})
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
