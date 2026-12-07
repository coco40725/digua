import type { Region } from './regions';

export interface LayoutGroup {
  id: string;
  region: Region;
  label: string;
  level: number;
  toggleKey?: string;
  caption?: string;
  children: (LayoutGroup | string)[];
}
