const TEST_DIRECTORY = /(^|\/)(tests?|__tests__|specs?|__mocks__|testing)\//i;
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/i;

export function isTestLocation(path: string | undefined): boolean {
  return path !== undefined && (TEST_DIRECTORY.test(path) || TEST_FILE.test(path));
}
