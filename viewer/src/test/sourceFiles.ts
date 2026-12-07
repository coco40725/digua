const RAW = import.meta.glob(['/src/**/*.ts', '/src/**/*.vue', '/src/**/*.css', '!/src/**/*.test.ts', '!/src/test/**', '!/src/**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface SourceFile {
  path: string;
  text: string;
}

export const sourceFiles = (): SourceFile[] =>
  Object.entries(RAW)
    .map(([path, text]) => ({ path: path.slice(1), text }))
    .sort((left, right) => left.path.localeCompare(right.path));

export interface VueBlocks {
  template: string;
  script: string;
  style: string;
}

export function splitVueBlocks(text: string): VueBlocks {
  const start = text.indexOf('<template>');
  const end = text.lastIndexOf('</template>');
  const collect = (tag: string) => [...text.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map((match) => match[1]).join('\n');

  return {
    template: start >= 0 && end > start ? text.slice(start + '<template>'.length, end) : '',
    script: collect('script'),
    style: collect('style'),
  };
}

export function readScript(file: SourceFile): string {
  if (file.path.endsWith('.vue')) {
    return splitVueBlocks(file.text).script;
  }

  return file.path.endsWith('.ts') ? file.text : '';
}
