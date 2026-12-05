import type { App } from '@modelcontextprotocol/ext-apps';
import { renderChips, requireEl } from './dom';
import { applyTranslations, t } from './i18n';
import { extractTextContent, type DirEntry, type ListDirsData } from './types';

const template = document.createElement('template');
template.innerHTML = `
  <dialog class="dir-dialog" aria-labelledby="dir-modal-title">
    <div class="modal-panel">
      <header class="modal-header">
        <h2 id="dir-modal-title" data-i18n="modalTitle">Select Target Parent Directory</h2>
        <button type="button" class="icon-btn" data-role="close" data-i18n-aria="modalCloseAria" aria-label="Close">✕</button>
      </header>

      <div class="modal-shortcuts" data-role="shortcuts" hidden></div>

      <div class="modal-toolbar">
        <button type="button" class="btn-secondary btn-sm" data-role="up" data-i18n="modalUp">Up</button>
        <code class="modal-path" data-role="path" title=""></code>
        <label class="toggle-hidden">
          <input type="checkbox" data-role="hidden-cb" />
          <span data-i18n="modalHidden">Hidden</span>
        </label>
        <button type="button" class="btn-secondary btn-sm" data-role="new-toggle" data-i18n="modalNewToggle">+ New</button>
      </div>

      <form class="new-folder-bar" data-role="new-form" hidden>
        <input
          type="text"
          autocomplete="off"
          spellcheck="false"
          data-i18n-placeholder="modalNewPlaceholder"
          placeholder="Enter new folder name"
          data-role="new-input"
        />
        <button type="submit" class="btn-primary btn-sm" data-role="new-submit" data-i18n="modalNewSubmit">Create</button>
        <button type="button" class="btn-secondary btn-sm" data-role="new-cancel" data-i18n="modalCancel">Cancel</button>
      </form>

      <div class="dir-filter-bar">
        <input
          type="search"
          autocomplete="off"
          spellcheck="false"
          data-i18n-placeholder="modalFilterPlaceholder"
          data-i18n-aria="modalFilterAria"
          placeholder="Filter current directory..."
          aria-label="Filter current directory"
          data-role="filter"
        />
      </div>

      <div class="modal-error" data-role="error" hidden></div>
      <div class="dir-list" data-role="list" data-i18n-aria="modalListAria" aria-label="Subdirectories"></div>

      <footer class="modal-footer">
        <button type="button" class="btn-secondary" data-role="cancel" data-i18n="modalCancel">Cancel</button>
        <button type="button" class="btn-primary" data-role="select" data-i18n="modalSelect">Select Current Directory</button>
      </footer>
    </div>
  </dialog>
`;

export interface DirSelectDetail {
  path: string;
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
  #filterInput!: HTMLInputElement;
  #errorEl!: HTMLDivElement;
  #listEl!: HTMLDivElement;
  #selectBtn!: HTMLButtonElement;

  #currentPath = '';
  #parentPath = '';
  #dirs: DirEntry[] = [];
  #atRoot = false;
  #selectable = true;
  #creating = false;
  #requestSeq = 0;
  #initialized = false;
  #pointerDownOnBackdrop = false;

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
    applyTranslations(this);

    this.#dialog = requireEl<HTMLDialogElement>(this, 'dialog');
    this.#shortcutsEl = requireEl<HTMLDivElement>(this, '[data-role="shortcuts"]');
    this.#upBtn = requireEl<HTMLButtonElement>(this, '[data-role="up"]');
    this.#pathEl = requireEl<HTMLElement>(this, '[data-role="path"]');
    this.#hiddenCb = requireEl<HTMLInputElement>(this, '[data-role="hidden-cb"]');
    this.#newToggleBtn = requireEl<HTMLButtonElement>(this, '[data-role="new-toggle"]');
    this.#newForm = requireEl<HTMLFormElement>(this, '[data-role="new-form"]');
    this.#newInput = requireEl<HTMLInputElement>(this, '[data-role="new-input"]');
    this.#newSubmitBtn = requireEl<HTMLButtonElement>(this, '[data-role="new-submit"]');
    this.#filterInput = requireEl<HTMLInputElement>(this, '[data-role="filter"]');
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
    // Guard with pointerdown so dragging text from inside the panel onto the backdrop doesn't close it.
    this.#dialog.addEventListener('pointerdown', (event) => {
      this.#pointerDownOnBackdrop = event.target === this.#dialog;
    });
    this.#dialog.addEventListener('click', (event) => {
      if (this.#pointerDownOnBackdrop && event.target === this.#dialog) {
        this.close();
      }
      this.#pointerDownOnBackdrop = false;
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

    this.#filterInput.addEventListener('input', () => {
      this.#renderDirList();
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
    this.#filterInput.value = '';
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

  #renderDirList(): void {
    this.#listEl.replaceChildren();
    const query = this.#filterInput.value.trim().toLowerCase();
    const filtered = query
      ? this.#dirs.filter((dir) => dir.name.toLowerCase().includes(query))
      : this.#dirs;

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dir-empty';
      empty.textContent = this.#dirs.length === 0 ? t.modalEmptyDirs : t.modalNoMatch;
      this.#listEl.appendChild(empty);
      return;
    }

    for (const dir of filtered) {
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
    this.#filterInput.value = '';
    this.#dirs = [];
    this.#listEl.replaceChildren();

    const loading = document.createElement('div');
    loading.className = 'dir-empty';
    loading.textContent = t.modalLoading;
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
        this.#showError(extractTextContent(res) || t.modalErrList);
        this.#renderDirList();
        return;
      }

      const data = res.structuredContent as ListDirsData | undefined;
      if (!data) {
        this.#showError(t.modalErrNoData);
        this.#renderDirList();
        return;
      }

      this.#currentPath = data.currentPath;
      this.#parentPath = data.parentPath || '';
      this.#atRoot = Boolean(data.atRoot);
      this.#selectable = data.selectable !== false;
      const canCreateDir = data.canCreateDir !== false;

      const displayPath = data.displayPath || this.#currentPath;
      this.#pathEl.textContent = displayPath;
      this.#pathEl.title = this.#selectable ? this.#currentPath : '';
      this.#upBtn.disabled = this.#atRoot || !this.#parentPath;
      this.#newToggleBtn.disabled = !canCreateDir;
      this.#selectBtn.disabled = !this.#selectable || !this.#currentPath;

      this.#renderShortcuts();
      this.#dirs = Array.isArray(data.dirs) ? data.dirs : [];
      this.#renderDirList();
    } catch (err) {
      if (seq !== this.#requestSeq || !this.#dialog.open) return;
      const message = err instanceof Error ? err.message : String(err);
      this.#showError(message || t.modalErrRead);
      this.#renderDirList();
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
      this.#showError(t.modalErrEmptyName);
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
        this.#showError(extractTextContent(res) || t.modalErrCreate);
        return;
      }

      const created = res.structuredContent as DirEntry | undefined;
      this.#newForm.hidden = true;
      this.#newInput.value = '';
      await this.#loadDirectory(created?.path || this.#currentPath);
    } catch (err) {
      if (!this.#dialog.open) return;
      const message = err instanceof Error ? err.message : String(err);
      this.#showError(message || t.modalErrCreate);
    } finally {
      this.#setCreating(false);
    }
  }
}

if (!customElements.get('dir-browser-modal')) {
  customElements.define('dir-browser-modal', DirBrowserModal);
}
