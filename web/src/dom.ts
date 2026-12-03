export interface ChipItem {
  label: string;
  path: string;
}

export function requireEl<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Required element not found: ${selector}`);
  }
  return el;
}

export function renderChips(
  container: HTMLElement,
  items: ChipItem[],
  activePath: string,
  onSelect: (path: string) => void,
): void {
  container.replaceChildren();
  if (items.length === 0) {
    container.hidden = true;
    return;
  }

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = item.path === activePath ? 'chip chip--active' : 'chip';
    btn.textContent = item.label;
    btn.title = item.path;
    btn.addEventListener('click', () => onSelect(item.path));
    container.appendChild(btn);
  }
  container.hidden = false;
}
