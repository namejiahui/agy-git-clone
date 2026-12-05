# antigravity-git-clone

English | [中文](README.zh-CN.md)

An [Antigravity](https://antigravity.google/) MCP App plugin for cloning remote Git repositories into a local directory via an interactive UI.

![Git Clone Demo](assets/demo.gif)

## Why This Exists

While using the Antigravity App, I come across open-source repositories I want to clone locally to read or build on, and I originally hoped to create a new local project directly from a remote Git URL. Since Antigravity App does not currently support creating a project straight from a remote repository, I built this plugin to bridge that part of the workflow.

### Known Limitation

However, due to the capabilities currently exposed by the Antigravity App plugin API, this plugin still falls short of the experience I originally wanted. As a workaround, it:

1. Provides an interactive UI to choose the target directory for cloning.
2. Remembers your default and recent parent directories.
3. Returns the local path with a one-click **Copy Path** button so you can add and open it from the **Projects** panel.

## Installation

### Option 1: Install via `agy` CLI (Recommended)

```bash
agy plugin install https://github.com/namejiahui/agy-git-clone
```

Then enable **Git Clone** in Antigravity's Plugins / Customizations manager (the server binary is downloaded automatically from GitHub Releases on first launch).

### Option 2: Manual Install from Releases

1. Download the release archive for your platform from [Releases](https://github.com/namejiahui/agy-git-clone/releases) and extract it to `~/.gemini/config/plugins/git-clone`.
2. Enable **Git Clone** in Antigravity's Plugins / Customizations manager.

## License

[MIT](LICENSE)
