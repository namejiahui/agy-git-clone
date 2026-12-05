export type Locale = 'en' | 'zh';

function detectLocale(): Locale {
  const primary = (navigator.languages?.[0] || navigator.language || '').toLowerCase();
  return primary.startsWith('zh') ? 'zh' : 'en';
}

export const locale: Locale = detectLocale();

const messages = {
  en: {
    subtitle: 'Enter a repository URL and choose a target parent directory to clone.',
    gitUrlLabel: 'Git Repository URL',
    gitUrlPlaceholder: 'https://github.com/owner/repo.git or git@github.com:owner/repo.git',
    parentDirLabel: 'Target Parent Directory',
    parentDirPlaceholder: 'Choose or enter target parent directory',
    browseBtn: 'Browse…',
    quickDirsAria: 'Common and recent directories',
    cloneBtnIdle: 'Clone',
    cloneBtnLoading: 'Cloning...',
    copyPath: 'Copy Path',
    copied: 'Copied',
    copyFailed: 'Copy failed',
    resultHintPrefix: 'Open it from the ',
    resultHintSuffix: ' panel on the left.',
    recentChipPrefix: 'Recent: ',
    cloneSuccessBody: 'Repository cloned to local directory:',
    cloneFailedHeader: 'Clone Failed',
    errMissingUrl: 'Please enter a Git repository URL.',
    errMissingParentDir: 'Please choose or enter a target parent directory.',
    errUnknown: 'Unknown error',
    errNoClonePath: 'Server did not return a cloned path.',
    errToolCall: 'Failed to call server tool.',
    modalTitle: 'Select Target Parent Directory',
    modalCloseAria: 'Close',
    modalUp: 'Up',
    modalHidden: 'Hidden',
    modalNewToggle: '+ New',
    modalNewPlaceholder: 'Enter new folder name',
    modalNewSubmit: 'Create',
    modalCancel: 'Cancel',
    modalFilterPlaceholder: 'Filter current directory...',
    modalFilterAria: 'Filter current directory',
    modalListAria: 'Subdirectories',
    modalSelect: 'Select Current Directory',
    modalEmptyDirs: 'No subdirectories in this folder',
    modalNoMatch: 'No matching folders',
    modalLoading: 'Loading directories...',
    modalErrList: 'Unable to read this directory',
    modalErrNoData: 'Server did not return directory data',
    modalErrRead: 'Failed to read directory',
    modalErrEmptyName: 'Please enter a new folder name',
    modalErrCreate: 'Failed to create folder',
    cloneSuccessHeader: (repo: string) => `Cloned: ${repo}`,
    errHostConnect: (msg: string) => `Failed to connect to Antigravity host: ${msg}`,
  },
  zh: {
    subtitle: '输入仓库地址，点选或浏览目标父目录即可克隆',
    gitUrlLabel: 'Git 仓库地址',
    gitUrlPlaceholder: 'https://github.com/owner/repo.git 或 git@github.com:owner/repo.git',
    parentDirLabel: '目标父目录',
    parentDirPlaceholder: '选择或输入目标父目录',
    browseBtn: '浏览…',
    quickDirsAria: '常用与最近目录',
    cloneBtnIdle: '开始克隆',
    cloneBtnLoading: '正在克隆...',
    copyPath: '复制路径',
    copied: '已复制',
    copyFailed: '复制失败',
    resultHintPrefix: '可直接切到左侧 ',
    resultHintSuffix: ' 面板打开该目录。',
    recentChipPrefix: '最近: ',
    cloneSuccessBody: '仓库已克隆到本地目录：',
    cloneFailedHeader: '克隆失败',
    errMissingUrl: '请输入 Git 仓库地址。',
    errMissingParentDir: '请选择或输入目标父目录。',
    errUnknown: '未知错误',
    errNoClonePath: '服务端未返回克隆路径',
    errToolCall: '调用服务端工具失败',
    modalTitle: '选择目标父目录',
    modalCloseAria: '关闭',
    modalUp: '上一级',
    modalHidden: '隐藏目录',
    modalNewToggle: '+ 新建',
    modalNewPlaceholder: '输入新文件夹名称',
    modalNewSubmit: '创建',
    modalCancel: '取消',
    modalFilterPlaceholder: '过滤当前目录...',
    modalFilterAria: '过滤当前目录',
    modalListAria: '子目录列表',
    modalSelect: '选择当前目录',
    modalEmptyDirs: '当前目录下没有子文件夹',
    modalNoMatch: '没有匹配的文件夹',
    modalLoading: '正在读取目录...',
    modalErrList: '无法读取该目录',
    modalErrNoData: '服务端未返回目录数据',
    modalErrRead: '读取目录失败',
    modalErrEmptyName: '请输入新文件夹名称',
    modalErrCreate: '创建文件夹失败',
    cloneSuccessHeader: (repo: string) => `克隆成功：${repo}`,
    errHostConnect: (msg: string) => `无法连接到 Antigravity 宿主：${msg}`,
  },
} as const;

export type MessageKey = keyof typeof messages.en;
export const t = messages[locale];

export function applyTranslations(root: ParentNode): void {
  if (root === document) {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = el.dataset.i18n as MessageKey | undefined;
    if (!key) continue;
    const val = t[key];
    if (typeof val === 'string') el.textContent = val;
  }
  for (const el of root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]')) {
    const key = el.dataset.i18nPlaceholder as MessageKey | undefined;
    if (!key) continue;
    const val = t[key];
    if (typeof val === 'string') el.placeholder = val;
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-aria]')) {
    const key = el.dataset.i18nAria as MessageKey | undefined;
    if (!key) continue;
    const val = t[key];
    if (typeof val === 'string') el.setAttribute('aria-label', val);
  }
}
