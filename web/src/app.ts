import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface DirEntry {
  name: string;
  path: string;
}

interface OpenToolData {
  defaultDir?: string;
  recentDirs?: string[];
  shortcuts?: DirEntry[];
}

interface CloneToolData {
  success?: boolean;
  path?: string;
  repoName?: string;
  error?: string;
}

interface ListDirsData {
  currentPath: string;
  parentPath?: string;
  atRoot: boolean;
  shortcuts?: DirEntry[];
  dirs: DirEntry[];
}

const formEl = document.getElementById('clone-form') as HTMLFormElement;
const urlInput = document.getElementById('git-url') as HTMLInputElement;
const parentDirInput = document.getElementById('parent-dir') as HTMLInputElement;
const browseBtn = document.getElementById('browse-btn') as HTMLButtonElement;
const quickDirsEl = document.getElementById('quick-dirs') as HTMLDivElement;
const previewBox = document.getElementById('preview-box') as HTMLDivElement;
const previewPath = document.getElementById('preview-path') as HTMLElement;
const cloneBtn = document.getElementById('clone-btn') as HTMLButtonElement;
const btnSpinner = document.getElementById('btn-spinner') as HTMLSpanElement;
const btnText = document.getElementById('btn-text') as HTMLSpanElement;

const resultBox = document.getElementById('result-box') as HTMLDivElement;
const resultHeader = document.getElementById('result-header') as HTMLDivElement;
const resultBody = document.getElementById('result-body') as HTMLDivElement;
const resultActions = document.getElementById('result-actions') as HTMLDivElement;
const clonedPathEl = document.getElementById('cloned-path') as HTMLElement;
const copyBtn = document.getElementById('copy-btn') as HTMLButtonElement;
const resultHint = document.getElementById('result-hint') as HTMLParagraphElement;

const dirModal = document.getElementById('dir-modal') as HTMLDivElement;
const modalCloseBtn = document.getElementById('modal-close-btn') as HTMLButtonElement;
const modalCancelBtn = document.getElementById('modal-cancel-btn') as HTMLButtonElement;
const modalSelectBtn = document.getElementById('modal-select-btn') as HTMLButtonElement;
const modalShortcutsEl = document.getElementById('modal-shortcuts') as HTMLDivElement;
const modalUpBtn = document.getElementById('modal-up-btn') as HTMLButtonElement;
const modalCurrentPathEl = document.getElementById('modal-current-path') as HTMLElement;
const modalHiddenCb = document.getElementById('modal-hidden-cb') as HTMLInputElement;
const modalNewFolderBtn = document.getElementById('modal-new-folder-btn') as HTMLButtonElement;
const newFolderForm = document.getElementById('new-folder-form') as HTMLFormElement;
const newFolderInput = document.getElementById('new-folder-input') as HTMLInputElement;
const newFolderCancel = document.getElementById('new-folder-cancel') as HTMLButtonElement;
const modalErrorEl = document.getElementById('modal-error') as HTMLDivElement;
const modalDirList = document.getElementById('modal-dir-list') as HTMLDivElement;

let lastClonedPath = '';
let userEditedParentDir = false;
let recentDirs: string[] = [];
let shortcuts: DirEntry[] = [];

let modalCurrentPath = '';
let modalParentPath = '';
let modalAtRoot = false;

function extractRepoNamePreview(rawUrl: string): string | null {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.startsWith('-')) {
    return null;
  }

  let pathPart = '';
  if (trimmed.includes('://')) {
    try {
      const parsed = new URL(trimmed);
      if (!parsed.host) return null;
      pathPart = parsed.pathname;
    } catch {
      return null;
    }
  } else {
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) return null;
    const hostPart = trimmed.slice(0, colonIdx);
    pathPart = trimmed.slice(colonIdx + 1);
    if (hostPart.includes('/') || !pathPart) return null;
  }

  const cleaned = pathPart.replace(/\/+$/, '');
  if (!cleaned) return null;
  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  const repo = segments[segments.length - 1].replace(/\.git$/, '');
  if (!repo || repo === '.' || repo === '..') return null;
  return repo;
}

function joinPathPreview(parentDir: string, repoName: string): string {
  const base = parentDir.trim().replace(/[\\/]+$/, '');
  if (!base) return repoName;
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  return `${base}${sep}${repoName}`;
}

function updatePreview(): void {
  const repo = extractRepoNamePreview(urlInput.value);
  const parent = parentDirInput.value.trim();
  if (!repo || !parent) {
    previewBox.hidden = true;
    previewPath.textContent = '';
    return;
  }
  previewPath.textContent = joinPathPreview(parent, repo);
  previewBox.hidden = false;
}

function formatDirChipLabel(path: string): string {
  if (path === '~' || path === '/') return path;
  const normalized = path.replace(/[\\/]+$/, '');
  const parts = normalized.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

function renderQuickDirs(): void {
  const items: Array<{ label: string; path: string }> = [];
  const seen = new Set<string>();

  for (const dir of recentDirs) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    items.push({ label: `最近: ${formatDirChipLabel(dir)}`, path: dir });
    if (items.length >= 4) break;
  }

  for (const sc of shortcuts) {
    if (!sc.path || seen.has(sc.path)) continue;
    seen.add(sc.path);
    items.push({ label: sc.name, path: sc.path });
    if (items.length >= 7) break;
  }

  quickDirsEl.replaceChildren();
  if (items.length === 0) {
    quickDirsEl.hidden = true;
    return;
  }

  const current = parentDirInput.value.trim();
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = item.path === current ? 'chip chip--active' : 'chip';
    btn.textContent = item.label;
    btn.title = item.path;
    btn.addEventListener('click', () => {
      userEditedParentDir = true;
      parentDirInput.value = item.path;
      updatePreview();
      renderQuickDirs();
    });
    quickDirsEl.appendChild(btn);
  }
  quickDirsEl.hidden = false;
}

function renderModalShortcuts(entries: DirEntry[]): void {
  modalShortcutsEl.replaceChildren();
  if (entries.length === 0) {
    modalShortcutsEl.hidden = true;
    return;
  }
  for (const entry of entries) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = entry.path === modalCurrentPath ? 'chip chip--active' : 'chip';
    btn.textContent = entry.name;
    btn.title = entry.path;
    btn.addEventListener('click', () => {
      void loadDirectory(entry.path);
    });
    modalShortcutsEl.appendChild(btn);
  }
  modalShortcutsEl.hidden = false;
}

function setLoading(loading: boolean): void {
  cloneBtn.disabled = loading;
  urlInput.disabled = loading;
  parentDirInput.disabled = loading;
  browseBtn.disabled = loading;
  btnSpinner.hidden = !loading;
  btnText.textContent = loading ? '正在克隆...' : '开始克隆';
}

function showSuccess(path: string, repoName: string): void {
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

async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for restricted iframe permissions
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

function extractTextContent(result: { content?: Array<{ type: string; text?: string }> }): string {
  if (!Array.isArray(result.content)) return '';
  return result.content
    .filter((item) => item.type === 'text' && typeof item.text === 'string')
    .map((item) => item.text as string)
    .join('\n')
    .trim();
}

function showModalError(message: string): void {
  if (!message) {
    modalErrorEl.hidden = true;
    modalErrorEl.textContent = '';
    return;
  }
  modalErrorEl.textContent = message;
  modalErrorEl.hidden = false;
}

function renderDirList(dirs: DirEntry[]): void {
  modalDirList.replaceChildren();
  if (dirs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'dir-empty';
    empty.textContent = '当前目录下没有子文件夹';
    modalDirList.appendChild(empty);
    return;
  }

  for (const dir of dirs) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'dir-item';
    row.setAttribute('role', 'option');
    row.title = dir.path;

    const icon = document.createElement('span');
    icon.textContent = '📁';
    icon.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.className = 'dir-item-name';
    name.textContent = dir.name;

    const chevron = document.createElement('span');
    chevron.className = 'dir-item-chevron';
    chevron.textContent = '›';
    chevron.setAttribute('aria-hidden', 'true');

    row.append(icon, name, chevron);
    row.addEventListener('click', () => {
      void loadDirectory(dir.path);
    });
    modalDirList.appendChild(row);
  }
}

async function loadDirectory(path: string, fallbackToHome = false): Promise<void> {
  showModalError('');
  modalDirList.replaceChildren();
  const loading = document.createElement('div');
  loading.className = 'dir-empty';
  loading.textContent = '正在读取目录...';
  modalDirList.appendChild(loading);

  try {
    const res = await app.callServerTool({
      name: 'app_list_dirs',
      arguments: {
        path,
        includeHidden: modalHiddenCb.checked,
      },
    });

    if (res.isError) {
      if (fallbackToHome && path !== '') {
        await loadDirectory('', false);
        return;
      }
      showModalError(extractTextContent(res) || '无法读取该目录');
      renderDirList([]);
      return;
    }

    const data = res.structuredContent as ListDirsData | undefined;
    if (!data) {
      showModalError('服务端未返回目录数据');
      renderDirList([]);
      return;
    }

    modalCurrentPath = data.currentPath;
    modalParentPath = data.parentPath || '';
    modalAtRoot = data.atRoot;
    if (Array.isArray(data.shortcuts)) {
      shortcuts = data.shortcuts;
      renderQuickDirs();
    }

    const isDriveList = modalCurrentPath === '__drives__';
    modalCurrentPathEl.textContent = isDriveList ? '此电脑（选择盘符）' : modalCurrentPath;
    modalCurrentPathEl.title = isDriveList ? '' : modalCurrentPath;
    modalUpBtn.disabled = modalAtRoot || !modalParentPath;
    modalNewFolderBtn.disabled = isDriveList;
    modalSelectBtn.disabled = isDriveList || !modalCurrentPath;

    renderModalShortcuts(shortcuts);
    renderDirList(data.dirs || []);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showModalError(message || '读取目录失败');
    renderDirList([]);
  }
}

function openDirModal(): void {
  newFolderForm.hidden = true;
  newFolderInput.value = '';
  dirModal.hidden = false;
  const startPath = parentDirInput.value.trim();
  void loadDirectory(startPath, true);
}

function closeDirModal(): void {
  dirModal.hidden = true;
  newFolderForm.hidden = true;
}

const app = new App({ name: 'Git Clone', version: '0.1.0' }, {});

// Register handlers before connect() so initial tool data and theme changes are never missed.
app.ontoolresult = (result) => {
  const data = result.structuredContent as OpenToolData | undefined;
  if (!data) return;

  if (Array.isArray(data.recentDirs)) {
    recentDirs = data.recentDirs;
  }
  if (Array.isArray(data.shortcuts)) {
    shortcuts = data.shortcuts;
  }
  if (data.defaultDir && !userEditedParentDir) {
    parentDirInput.value = data.defaultDir;
    updatePreview();
  }
  renderQuickDirs();
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

urlInput.addEventListener('input', updatePreview);
parentDirInput.addEventListener('input', () => {
  userEditedParentDir = true;
  updatePreview();
  renderQuickDirs();
});

browseBtn.addEventListener('click', openDirModal);
modalCloseBtn.addEventListener('click', closeDirModal);
modalCancelBtn.addEventListener('click', closeDirModal);
dirModal.addEventListener('click', (event) => {
  if (event.target === dirModal) {
    closeDirModal();
  }
});

modalUpBtn.addEventListener('click', () => {
  if (modalParentPath) {
    void loadDirectory(modalParentPath);
  }
});

modalHiddenCb.addEventListener('change', () => {
  void loadDirectory(modalCurrentPath);
});

modalNewFolderBtn.addEventListener('click', () => {
  newFolderForm.hidden = !newFolderForm.hidden;
  if (!newFolderForm.hidden) {
    newFolderInput.value = '';
    newFolderInput.focus();
  }
});

newFolderCancel.addEventListener('click', () => {
  newFolderForm.hidden = true;
  newFolderInput.value = '';
});

newFolderForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const folderName = newFolderInput.value.trim();
  if (!folderName) {
    showModalError('请输入新文件夹名称');
    newFolderInput.focus();
    return;
  }

  showModalError('');
  try {
    const res = await app.callServerTool({
      name: 'app_create_dir',
      arguments: {
        parentPath: modalCurrentPath,
        name: folderName,
      },
    });

    if (res.isError) {
      showModalError(extractTextContent(res) || '创建文件夹失败');
      return;
    }

    const created = res.structuredContent as DirEntry | undefined;
    newFolderForm.hidden = true;
    newFolderInput.value = '';
    await loadDirectory(created?.path || modalCurrentPath);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showModalError(message || '创建文件夹失败');
  }
});

modalSelectBtn.addEventListener('click', () => {
  if (!modalCurrentPath || modalCurrentPath === '__drives__') return;
  userEditedParentDir = true;
  parentDirInput.value = modalCurrentPath;
  updatePreview();
  renderQuickDirs();
  closeDirModal();
});

copyBtn.addEventListener('click', async () => {
  if (!lastClonedPath) return;
  const ok = await copyToClipboard(lastClonedPath);
  copyBtn.textContent = ok ? '已复制' : '复制失败';
  window.setTimeout(() => {
    copyBtn.textContent = '复制路径';
  }, 1800);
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
      recentDirs = [parentDir, ...recentDirs.filter((d) => d !== parentDir)].slice(0, 8);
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
  if (!parentDirInput.value) {
    parentDirInput.value = '~/projects';
  }
  updatePreview();

  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

void init();
