import { extractSnapshot } from './extraction-run.ts';
import type { ExtractorRequest } from './snapshot/snapshot-model.ts';

const SUPPORTED_PROTOCOL_VERSION = 1;

void readStandardInput().then((requestText) => {
  process.exitCode = runExtractor(requestText);
});

async function readStandardInput(): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks).toString('utf8');
}

function runExtractor(requestText: string): number {
  const request = parseRequest(requestText);

  if (request === undefined) {
    process.stderr.write(`expected an extractor request with protocol_version ${SUPPORTED_PROTOCOL_VERSION} on stdin\n`);

    return 1;
  }

  try {
    process.stdout.write(JSON.stringify(extractSnapshot(request)));

    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);

    return 1;
  }
}

function parseRequest(requestText: string): ExtractorRequest | undefined {
  try {
    const request = JSON.parse(requestText) as Partial<ExtractorRequest>;
    const isValid = request.protocol_version === SUPPORTED_PROTOCOL_VERSION && typeof request.repository_root === 'string' && typeof request.revision === 'string';

    return isValid ? (request as ExtractorRequest) : undefined;
  } catch {
    return undefined;
  }
}
