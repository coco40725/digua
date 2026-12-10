import type { CardModel, EdgeModel } from './card-model';
import type { Region } from './regions';

export interface LayoutGroup {
  id: string;
  region: Region;
  label: string;
  hint?: string;
  level: number;
  toggleKey?: string;
  caption?: string;
  depthKey?: string;
  anchorId?: string;
  children: (LayoutGroup | string)[];
}

export interface LayoutStructure {
  groups: LayoutGroup[];
  cards: CardModel[];
  edges: EdgeModel[];
}
