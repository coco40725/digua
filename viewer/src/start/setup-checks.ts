export interface SetupCheck {
  id: string;
  name: string;
  available: boolean;
  found: string | null;
  purpose: string;
  hint: string | null;
}

const asText = (value: unknown) => (typeof value === 'string' ? value : null);

function parseCheck(value: unknown): SetupCheck | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const id = asText(fields.id);

  return id === null ? undefined : { id, name: asText(fields.name) ?? id, available: fields.available === true, found: asText(fields.found), purpose: asText(fields.purpose) ?? '', hint: asText(fields.hint) };
}

export function parseSetupChecks(text: string): SetupCheck[] {
  const fields = JSON.parse(text) as { checks?: unknown };
  const checks = Array.isArray(fields.checks) ? fields.checks : [];

  return checks.map(parseCheck).filter((check): check is SetupCheck => check !== undefined);
}

export function listMissingNames(checks: SetupCheck[]): string[] {
  return checks.filter((check) => !check.available).map((check) => check.name);
}
