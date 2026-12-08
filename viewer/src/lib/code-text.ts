const ROUTE_PATTERN = /^((GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+)?(\/|https?:\/\/)/;

export function isRouteText(text: string): boolean {
  return ROUTE_PATTERN.test(text);
}

const WORD_BREAK = /(?<=[_./])|(?<=[a-z0-9])(?=[A-Z])/;

export function splitAtWordBreaks(text: string): string[] {
  return text.split(WORD_BREAK).filter((part) => part !== '');
}
