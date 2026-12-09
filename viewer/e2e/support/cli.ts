import { execFileSync } from 'node:child_process';
import { diguaBinary } from './paths';

export function runDigua(args: readonly string[], env: NodeJS.ProcessEnv): string {
  return execFileSync(diguaBinary, args, { encoding: 'utf8', env: { ...process.env, ...env } });
}
