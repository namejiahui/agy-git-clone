# TODO

- [ ] **Windows Support**
  - Decide on a cross-platform launch mechanism in [mcp_config.json](mcp_config.json) (currently relies on `sh -c` and a binary path without `.exe`).
  - Restore Windows drive-letter browsing, case-insensitive path matching, and corresponding build/install scripts.

- [ ] **Clone UX Improvements**
  - Switch `app_clone_repo` from synchronous blocking to a background async job so slow networks or large repositories do not hit the host's ~60s MCP request timeout (`Request timed out`).
  - Stream `git clone --progress` output to display real-time download progress and speed in the UI.
  - Add a **Cancel** button to abort an in-progress clone at any time.

- [ ] **Error Handling & Cleanup**
  - Clean up partial destination directories when a clone fails, times out, or is canceled.
  - Improve user-facing error messages for common Git failures (authentication errors, network timeouts, invalid URLs).
