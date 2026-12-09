import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import { diguaBinary } from './paths';

export interface RunningServer {
  url: string;
  stop: () => void;
}

function readFirstLine(child: ChildProcess): Promise<string> {
  return new Promise((resolve, reject) => {
    const lines = createInterface({ input: child.stdout ?? process.stdin });

    lines.once('line', (line) => resolve(line.trim()));
    child.once('exit', (code) => reject(new Error(`digua serve exited with ${code ?? 'a signal'} before printing its URL`)));
  });
}

export async function startServe(args: readonly string[], env: NodeJS.ProcessEnv): Promise<RunningServer> {
  const child = spawn(diguaBinary, ['serve', '--port', '0', ...args], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  const url = await readFirstLine(child);

  return { url, stop: () => child.kill() };
}
