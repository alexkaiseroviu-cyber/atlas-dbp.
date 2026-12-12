export const TABS = [
  { id: 'library', label: 'Library' },
  { id: 'scan', label: 'Scan' },
  { id: 'editor', label: 'Editor' },
  { id: 'export', label: 'Export' },
  { id: 'settings', label: 'Settings' },
] as const;

export type TabId = (typeof TABS)[number]['id'];
