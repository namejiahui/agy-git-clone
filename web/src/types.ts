export interface DirEntry {
  name: string;
  path: string;
}

export interface OpenToolData {
  defaultDir?: string;
  recentDirs?: string[];
  shortcuts?: DirEntry[];
}

export interface CloneToolData {
  success?: boolean;
  path?: string;
  repoName?: string;
  parentDir?: string;
  recentDirs?: string[];
}

export interface ListDirsData {
  currentPath: string;
  displayPath?: string;
  parentPath?: string;
  atRoot: boolean;
  selectable?: boolean;
  canCreateDir?: boolean;
  dirs?: DirEntry[];
}

export interface ToolTextResult {
  content?: Array<{ type: string; text?: string }>;
}

export function extractTextContent(result: ToolTextResult): string {
  if (!Array.isArray(result.content)) return '';
  return result.content
    .filter((item) => item.type === 'text' && typeof item.text === 'string')
    .map((item) => item.text as string)
    .join('\n')
    .trim();
}
