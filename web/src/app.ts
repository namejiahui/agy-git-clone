import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { copyToClipboard } from './clipboard';
import {
  DirBrowserModal,
  type DirSelectDetail,
  type ShortcutsChangeDetail,
} from './dirModal';
import { renderChips, requireEl, type ChipItem } from './dom';
import {
  extractTextContent,
  type CloneToolData,
  type DirEntry,
  type OpenToolData,
} from './types';

const MAX_RECENT_CHIPS = 4;
const MAX_TOTAL_CHIPS = 7;
const MAX_RECENT_DIRS = 8;
const COPY_FEEDBACK_MS = 1800;

const formEl = requireEl<HTMLFormElement>(document, '#clone-form');
const urlInput = requireEl<HTMLInputElement>(document, '#git-url');
const parentDirInput = requireEl<HTMLInputElement>(document, '#parent-dir');
const browseBtn = requireEl<HTMLButtonElement>(document, '#browse-btn');
const quickDirsEl = requireEl<HTMLDivElement>(document, '#quick-dirs');
const cloneBtn = requireEl<HTMLButtonElement>(document, '#clone-btn');
const btnSpinner = requireEl<HTMLSpanElement>(document, '#btn-spinner');
const btnText = requireEl<HTMLSpanElement>(document, '#btn-text');

const resultBox = requireEl<HTMLDivElement>(document, '#result-box');
const resultHeader = requireEl<HTMLDivElement>(document, '#result-header');
const resultBody = requireEl<HTMLDivElement>(document, '#result-body');
const resultActions = requireEl<HTMLDivElement>(document, '#result-actions');
const clonedPathEl = requireEl<HTMLElement>(document, '#cloned-path');
const copyBtn = requireEl<HTMLButtonElement>(document, '#copy-btn');
const resultHint = requireEl<HTMLParagraphElement>(document, '#result-hint');

const dirModal = requireEl<DirBrowserModal>(document, '#dir-modal');

let lastClonedPath = '';
let userEditedParentDir = false;
let recentDirs: string[] = [];
let shortcuts: DirEntry[] = [];
let copyTimer: number | undefined;

function formatDirChipLabel(path: string): string {
  if (path === '~' || path === '/') return path;
  const normalized = path.replace(/[\\/]+$/, '');
  const parts = normalized.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

function renderQuickDirs(): void {
  const items: ChipItem[] = [];
  const seen = new Set<string>();

  for (const dir of recentDirs) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    items.push({ label: `最近: ${formatDirChipLabel(dir)}`, path: dir });
    if (items.length >= MAX_RECENT_CHIPS) break;
  }

  for (const sc of shortcuts) {
    if (!sc.path || seen.has(sc.path)) continue;
    seen.add(sc.path);
    items.push({ label: sc.name, path: sc.path });
    if (items.length >= MAX_TOTAL_CHIPS) break;
  }

  renderChips(quickDirsEl, items, parentDirInput.value.trim(), (selectedPath) => {
    userEditedParentDir = true;
    parentDirInput.value = selectedPath;
    renderQuickDirs();
  });
}

function setLoading(loading: boolean): void {
  cloneBtn.disabled = loading;
  urlInput.disabled = loading;
  parentDirInput.disabled = loading;
  browseBtn.disabled = loading;
  btnSpinner.hidden = !loading;
  btnText.textContent = loading ? '正在克隆...' : '开始克隆';
}

function clearCopyTimer(): void {
  if (copyTimer !== undefined) {
    window.clearTimeout(copyTimer);
    copyTimer = undefined;
  }
}

function showSuccess(path: string, repoName: string): void {
  clearCopyTimer();
  lastClonedPath = path;
  resultBox.className = 'result result--success';
  resultHeader.textContent = `克隆成功：${repoName}`;
  resultBody.textContent = '仓库已克隆到本地目录：';
  clonedPathEl.textContent = path;
  copyBtn.textContent = '复制路径';
  resultActions.hidden = false;
  resultHint.hidden = false;
  resultBox.hidden = false;
}

function showError(message: string): void {
  lastClonedPath = '';
  resultBox.className = 'result result--error';
  resultHeader.textContent = '克隆失败';
  resultBody.textContent = message;
  resultActions.hidden = true;
  resultHint.hidden = true;
  resultBox.hidden = false;
}

const app = new App({ name: 'Git Clone', version: '0.1.0' }, {});
dirModal.app = app;

dirModal.addEventListener('shortcuts-change', (event) => {
  shortcuts = (event as CustomEvent<ShortcutsChangeDetail>).detail.shortcuts;
  renderQuickDirs();
});

dirModal.addEventListener('dir-select', (event) => {
  const { path } = (event as CustomEvent<DirSelectDetail>).detail;
  userEditedParentDir = true;
  parentDirInput.value = path;
  renderQuickDirs();
});

// Register handlers before connect() so initial tool data and theme changes are never missed.
app.ontoolresult = (result) => {
  const data = result.structuredContent as OpenToolData | undefined;
  if (!data) return;

  if (Array.isArray(data.recentDirs)) {
    recentDirs = data.recentDirs;
  }
  if (Array.isArray(data.shortcuts)) {
    shortcuts = data.shortcuts;
    dirModal.shortcuts = shortcuts;
  }
  if (data.defaultDir && !userEditedParentDir) {
    parentDirInput.value = data.defaultDir;
  }
  renderQuickDirs();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

parentDirInput.addEventListener('input', () => {
  userEditedParentDir = true;
  renderQuickDirs();
});
browseBtn.addEventListener('click', () => {
  dirModal.open(parentDirInput.value);
});

copyBtn.addEventListener('click', async () => {
  if (!lastClonedPath) return;
  const ok = await copyToClipboard(lastClonedPath);
  copyBtn.textContent = ok ? '已复制' : '复制失败';
  clearCopyTimer();
  copyTimer = window.setTimeout(() => {
    copyBtn.textContent = '复制路径';
    copyTimer = undefined;
  }, COPY_FEEDBACK_MS);
});

formEl.addEventListener('submit', async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  const parentDir = parentDirInput.value.trim();

  if (!url) {
    showError('请输入 Git 仓库地址。');
    urlInput.focus();
    return;
  }
  if (!parentDir) {
    showError('请选择或输入目标父目录。');
    parentDirInput.focus();
    return;
  }

  resultBox.hidden = true;
  setLoading(true);

  try {
    const res = await app.callServerTool({
      name: 'app_clone_repo',
      arguments: { url, parentDir },
    });

    const data = res.structuredContent as CloneToolData | undefined;
    if (res.isError) {
      const msg = data?.error || extractTextContent(res) || '未知错误';
      showError(msg);
      return;
    }

    if (data?.path) {
      recentDirs = [parentDir, ...recentDirs.filter((d) => d !== parentDir)].slice(0, MAX_RECENT_DIRS);
      renderQuickDirs();
      showSuccess(data.path, data.repoName || 'repository');
    } else {
      showError(extractTextContent(res) || '服务端未返回克隆路径');
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showError(message || '调用服务端工具失败');
  } finally {
    setLoading(false);
  }
});

async function init(): Promise<void> {
  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showError(`无法连接到 Antigravity 宿主：${message || '未知错误'}`);
  }
}

void init();
