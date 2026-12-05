# antigravity-git-clone

[English](README.md) | 中文

一个用于 [Antigravity](https://antigravity.google/) 的 MCP App 插件，提供交互式界面将远程 Git 仓库克隆到本地目录。

![Git Clone 演示](assets/demo.gif)

## 开发背景

在使用 Antigravity App 的过程中，我遇到想拉下来阅读或二次开发的开源项目，本来希望能直接从远程仓库地址新建一个本地项目。但目前 Antigravity App 本身不支持直接通过远程 Git URL 新建项目，因此写了这个插件来衔接这部分。

### 已知局限

但受限于当前 Antigravity App 插件 API 所提供的能力，这个插件还是没能达到我期望的效果。目前的折中方式是：

1. 提供交互式的界面来选择要克隆的目录。
2. 记住默认父目录与最近使用过的目录。
3. 克隆完成后返回本地路径，并提供一键**复制路径**按钮，方便在 **Projects** 面板直接添加并打开。

## 安装

### 方式一：通过 `agy` 命令安装（推荐）

```bash
agy plugin install https://github.com/namejiahui/agy-git-clone
```

然后在 Antigravity 的插件管理（Customizations / Plugins）中启用 **Git Clone** 即可（首次启动会自动从 GitHub Releases 下载对应平台的二进制文件）。

### 方式二：从 Releases 手动下载安装

1. 前往 [Releases](https://github.com/namejiahui/agy-git-clone/releases) 下载对应平台的 **`.tar.gz` 压缩包**（文件名格式为 `git-clone-<os>-<arch>.tar.gz`，例如 `git-clone-linux-amd64.tar.gz` 或 `git-clone-darwin-arm64.tar.gz`；**不要**下载单独的 `git-clone-server-*` 二进制文件，那是给方式一自动拉取用的）。
2. 将压缩包解压到 `~/.gemini/config/plugins/git-clone`。
3. 在 Antigravity 的插件管理（Customizations / Plugins）中启用 **Git Clone**。

## 开源协议

[MIT](LICENSE)
