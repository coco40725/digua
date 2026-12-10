import type { SourceContext } from './source-context.ts';

export interface Collector<Target> {
  collect(target: Target, context: SourceContext): void;
}
