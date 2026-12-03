import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

interface OpenToolData {
  defaultDir?: string;
}

interface CloneToolData {
  success?: boolean;
  path?: string;
  repoName?: string;
  error?: string;
}

const formEl = document.getElementById('clone-form') as HTMLFormElement;
const urlInput = document.getElementById('git-url') as HTMLInputElement;
const parentDirInput = document.getElementById('parent-dir') as HTMLInputElement;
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

let lastClonedPath = '';
let userEditedParentDir = false;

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
  const base = parentDir.trim().replace(/\/+$/, '');
  if (!base) return repoName;
  return `${base}/${repoName}`;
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

function setLoading(loading: boolean): void {
  cloneBtn.disabled = loading;
  urlInput.disabled = loading;
  parentDirInput.disabled = loading;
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

const app = new App({ name: 'Git Clone', version: '0.1.0' }, {});

// Register handlers before connect() so initial tool data and theme changes are never missed.
app.ontoolresult = (result) => {
  const data = result.structuredContent as OpenToolData | undefined;
  if (data?.defaultDir && !userEditedParentDir) {
    parentDirInput.value = data.defaultDir;
    updatePreview();
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

urlInput.addEventListener('input', updatePreview);
parentDirInput.addEventListener('input', () => {
  userEditedParentDir = true;
  updatePreview();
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
    showError('请输入目标父目录。');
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
