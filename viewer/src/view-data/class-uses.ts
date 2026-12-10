import type { SystemClass, SystemUse } from './architecture';
import { readRawClass } from './raw/relations';

export function listClassUses(cls: SystemClass): readonly SystemUse[] {
  return readRawClass(cls).uses ?? [];
}
