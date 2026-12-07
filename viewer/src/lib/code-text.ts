const ROUTE_PATTERN = /^((GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+)?(\/|https?:\/\/)/;

export function isRouteText(text: string): boolean {
  return ROUTE_PATTERN.test(text);
}
