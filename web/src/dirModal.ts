import type { App } from '@modelcontextprotocol/ext-apps';
import { renderChips, requireEl } from './dom';
import { extractTextContent, type DirEntry, type ListDirsData } from './types';

const template = document.createElement('template');
template.innerHTML = `
  <dialog class="dir-dialog" aria-labelledby="dir-modal-title">
    <div class="modal-panel">
      <header class="modal-header">
        <h2 id="dir-modal-title">选择目标父目录</h2>
        <button type="button" class="icon-btn" data-role="close" aria-label="关闭">✕</button>
      </header>

      <div class="modal-shortcuts" data-role="shortcuts" hidden></div>

      <div class="modal-toolbar">
        <button type="button" class="btn-secondary btn-sm" data-role="up">上一级</button>
        <code class="modal-path" data-role="path" title=""></code>
        <label class="toggle-hidden">
          <input type="checkbox" data-role="hidden-cb" />
          <span>隐藏目录</span>
        </label>
        <button type="button" class="btn-secondary btn-sm" data-role="new-toggle">+ 新建</button>
      </div>

      <form class="new-folder-bar" data-role="new-form" hidden>
        <input
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="输入新文件夹名称"
          data-role="new-input"
        />
        <button type="submit" class="btn-primary btn-sm" data-role="new-submit">创建</button>
        <button type="button" class="btn-secondary btn-sm" data-role="new-cancel">取消</button>
      </form>

      <div class="modal-error" data-role="error" hidden></div>
      <div class="dir-list" data-role="list" aria-label="子目录列表"></div>

      <footer class="modal-footer">
        <button type="button" class="btn-secondary" data-role="cancel">取消</button>
        <button type="button" class="btn-primary" data-role="select">选择当前目录</button>
      </footer>
    </div>
  </dialog>
`;

export interface DirSelectDetail {
  path: string;
}

export interface ShortcutsChangeDetail {
  shortcuts: DirEntry[];
}

export class DirBrowserModal extends HTMLElement {
  #app?: App;
  #shortcuts: DirEntry[] = [];

  #dialog!: HTMLDialogElement;
  #shortcutsEl!: HTMLDivElement;
  #upBtn!: HTMLButtonElement;
  #pathEl!: HTMLElement;
  #hiddenCb!: HTMLInputElement;
  #newToggleBtn!: HTMLButtonElement;
  #newForm!: HTMLFormElement;
  #newInput!: HTMLInputElement;
  #newSubmitBtn!: HTMLButtonElement;
  #errorEl!: HTMLDivElement;
  #listEl!: HTMLDivElement;
  #selectBtn!: HTMLButtonElement;

  #currentPath = '';
  #parentPath = '';
  #atRoot = false;
  #selectable = true;
  #creating = false;
  #requestSeq = 0;
  #initialized = false;

  set app(value: App | undefined) {
    this.#app = value;
  }

  set shortcuts(value: DirEntry[]) {
    this.#shortcuts = Array.isArray(value) ? value : [];
    if (this.#initialized && this.#dialog.open) {
      this.#renderShortcuts();
    }
  }

  get shortcuts(): DirEntry[] {
    return this.#shortcuts;
  }

  connectedCallback(): void {
    if (this.#initialized) return;
    this.#initialized = true;

    this.appendChild(template.content.cloneNode(true));

    this.#dialog = requireEl<HTMLDialogElement>(this, 'dialog');
    this.#shortcutsEl = requireEl<HTMLDivElement>(this, '[data-role="shortcuts"]');
    this.#upBtn = requireEl<HTMLButtonElement>(this, '[data-role="up"]');
    this.#pathEl = requireEl<HTMLElement>(this, '[data-role="path"]');
    this.#hiddenCb = requireEl<HTMLInputElement>(this, '[data-role="hidden-cb"]');
    this.#newToggleBtn = requireEl<HTMLButtonElement>(this, '[data-role="new-toggle"]');
    this.#newForm = requireEl<HTMLFormElement>(this, '[data-role="new-form"]');
    this.#newInput = requireEl<HTMLInputElement>(this, '[data-role="new-input"]');
    this.#newSubmitBtn = requireEl<HTMLButtonElement>(this, '[data-role="new-submit"]');
    this.#errorEl = requireEl<HTMLDivElement>(this, '[data-role="error"]');
    this.#listEl = requireEl<HTMLDivElement>(this, '[data-role="list"]');
    this.#selectBtn = requireEl<HTMLButtonElement>(this, '[data-role="select"]');

    requireEl<HTMLButtonElement>(this, '[data-role="close"]').addEventListener('click', () => this.close());
    requireEl<HTMLButtonElement>(this, '[data-role="cancel"]').addEventListener('click', () => this.close());
    requireEl<HTMLButtonElement>(this, '[data-role="new-cancel"]').addEventListener('click', () => {
      this.#newForm.hidden = true;
      this.#newInput.value = '';
    });

    // Click on native ::backdrop (the <dialog> margin area outside .modal-panel) closes the modal.
    this.#dialog.addEventListener('click', (event) => {
      if (event.target === this.#dialog) {
        this.close();
      }
    });

    this.#dialog.addEventListener('close', () => {
      this.#requestSeq++;
      this.#newForm.hidden = true;
    });

    this.#upBtn.addEventListener('click', () => {
      if (this.#parentPath) {
        void this.#loadDirectory(this.#parentPath);
      }
    });

    this.#hiddenCb.addEventListener('change', () => {
      void this.#loadDirectory(this.#currentPath);
    });

    this.#newToggleBtn.addEventListener('click', () => {
      this.#newForm.hidden = !this.#newForm.hidden;
      if (!this.#newForm.hidden) {
        this.#newInput.value = '';
        this.#newInput.focus();
      }
    });

    this.#newForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.#handleCreateFolder();
    });

    this.#selectBtn.addEventListener('click', () => {
      if (!this.#selectable || !this.#currentPath) return;
      this.dispatchEvent(
        new CustomEvent<DirSelectDetail>('dir-select', {
          detail: { path: this.#currentPath },
          bubbles: true,
        }),
      );
      this.close();
    });
  }

  open(initialPath: string): void {
    this.#newForm.hidden = true;
    this.#newInput.value = '';
    if (!this.#dialog.open) {
      this.#dialog.showModal();
    }
    void this.#loadDirectory(initialPath.trim(), true);
  }

  close(): void {
    if (this.#dialog.open) {
      this.#dialog.close();
    }
  }

  #showError(message: string): void {
    if (!message) {
      this.#errorEl.hidden = true;
      this.#errorEl.textContent = '';
      return;
    }
    this.#errorEl.textContent = message;
    this.#errorEl.hidden = false;
  }

  #renderShortcuts(): void {
    const items = this.#shortcuts.map((entry) => ({
      label: entry.name,
      path: entry.path,
    }));
    renderChips(this.#shortcutsEl, items, this.#currentPath, (path) => {
      void this.#loadDirectory(path);
    });
  }

  #renderDirList(dirs: DirEntry[]): void {
    this.#listEl.replaceChildren();
    if (dirs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dir-empty';
      empty.textContent = '当前目录下没有子文件夹';
      this.#listEl.appendChild(empty);
      return;
    }

    for (const dir of dirs) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'dir-item';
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
        void this.#loadDirectory(dir.path);
      });
      this.#listEl.appendChild(row);
    }
  }

  async #loadDirectory(path: string, fallbackToHome = false): Promise<void> {
    if (!this.#app) return;
    const seq = ++this.#requestSeq;
    this.#showError('');
    this.#listEl.replaceChildren();

    const loading = document.createElement('div');
    loading.className = 'dir-empty';
    loading.textContent = '正在读取目录...';
    this.#listEl.appendChild(loading);

    try {
      const res = await this.#app.callServerTool({
        name: 'app_list_dirs',
        arguments: {
          path,
          includeHidden: this.#hiddenCb.checked,
        },
      });
      if (seq !== this.#requestSeq || !this.#dialog.open) return;

      if (res.isError) {
        if (fallbackToHome && path !== '') {
          await this.#loadDirectory('', false);
          return;
        }
        this.#showError(extractTextContent(res) || '无法读取该目录');
        this.#renderDirList([]);
        return;
      }

      const data = res.structuredContent as ListDirsData | undefined;
      if (!data) {
        this.#showError('服务端未返回目录数据');
        this.#renderDirList([]);
        return;
      }

      this.#currentPath = data.currentPath;
      this.#parentPath = data.parentPath || '';
      this.#atRoot = Boolean(data.atRoot);
      this.#selectable = data.selectable !== false;
      const canCreateDir = data.canCreateDir !== false;

      if (Array.isArray(data.shortcuts)) {
        this.#shortcuts = data.shortcuts;
        this.dispatchEvent(
          new CustomEvent<ShortcutsChangeDetail>('shortcuts-change', {
            detail: { shortcuts: data.shortcuts },
            bubbles: true,
          }),
        );
      }

      const displayPath = data.displayPath || this.#currentPath;
      this.#pathEl.textContent = displayPath;
      this.#pathEl.title = this.#selectable ? this.#currentPath : '';
      this.#upBtn.disabled = this.#atRoot || !this.#parentPath;
      this.#newToggleBtn.disabled = !canCreateDir;
      this.#selectBtn.disabled = !this.#selectable || !this.#currentPath;

      this.#renderShortcuts();
      this.#renderDirList(Array.isArray(data.dirs) ? data.dirs : []);
    } catch (err) {
      if (seq !== this.#requestSeq || !this.#dialog.open) return;
      const message = err instanceof Error ? err.message : String(err);
      this.#showError(message || '读取目录失败');
      this.#renderDirList([]);
    }
  }

  #setCreating(creating: boolean): void {
    this.#creating = creating;
    this.#newInput.disabled = creating;
    this.#newSubmitBtn.disabled = creating;
  }

  async #handleCreateFolder(): Promise<void> {
    if (!this.#app || this.#creating) return;
    const folderName = this.#newInput.value.trim();
    if (!folderName) {
      this.#showError('请输入新文件夹名称');
      this.#newInput.focus();
      return;
    }

    this.#showError('');
    this.#setCreating(true);
    try {
      const res = await this.#app.callServerTool({
        name: 'app_create_dir',
        arguments: {
          parentPath: this.#currentPath,
          name: folderName,
        },
      });
      if (!this.#dialog.open) return;

      if (res.isError) {
        this.#showError(extractTextContent(res) || '创建文件夹失败');
        return;
      }

      const created = res.structuredContent as DirEntry | undefined;
      this.#newForm.hidden = true;
      this.#newInput.value = '';
      await this.#loadDirectory(created?.path || this.#currentPath);
    } catch (err) {
      if (!this.#dialog.open) return;
      const message = err instanceof Error ? err.message : String(err);
      this.#showError(message || '创建文件夹失败');
    } finally {
      this.#setCreating(false);
    }
  }
}

if (!customElements.get('dir-browser-modal')) {
  customElements.define('dir-browser-modal', DirBrowserModal);
}
