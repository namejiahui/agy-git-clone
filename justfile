plugin_dir := env_var("HOME") / ".gemini/config/plugins/git-clone"

default:
    @just --list

# Typecheck frontend and run Go tests + vet
check:
    pnpm --dir web typecheck
    go test -race ./...
    go vet ./...

# Build frontend bundle and Go MCP server binary
build:
    pnpm --dir web build
    mkdir -p bin
    go build -o bin/git-clone-server .

# Build and install plugin to ~/.gemini/config/plugins/git-clone
install: build
    mkdir -p "{{plugin_dir}}/bin" "{{plugin_dir}}/assets" "{{plugin_dir}}/scripts"
    cp plugin.json "{{plugin_dir}}/plugin.json"
    cp mcp_config.json "{{plugin_dir}}/mcp_config.json"
    cp assets/logo.svg "{{plugin_dir}}/assets/logo.svg"
    cp scripts/start.sh "{{plugin_dir}}/scripts/start.sh"
    chmod +x "{{plugin_dir}}/scripts/start.sh"
    cp bin/git-clone-server "{{plugin_dir}}/bin/git-clone-server.tmp"
    chmod +x "{{plugin_dir}}/bin/git-clone-server.tmp"
    mv -f "{{plugin_dir}}/bin/git-clone-server.tmp" "{{plugin_dir}}/bin/git-clone-server"
    @echo "Installed to {{plugin_dir}}"
