export function describeSourceLink(url: string): string {
  const host = URL.canParse(url) ? new URL(url).hostname.toLowerCase() : '';

  if (host.includes('github')) {
    return '在 GitHub 打開';
  }

  return host.includes('gitlab') ? '在 GitLab 打開' : '打開原始碼';
}
