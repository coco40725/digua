export interface SetupCheck {
  id: string;
  name: string;
  required: boolean;
  passed: boolean;
  found: string | null;
  hint: string | null;
}

const asText = (value: unknown) => (typeof value === 'string' ? value : null);

function parseCheck(value: unknown): SetupCheck | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const fields = value as Record<string, unknown>;
  const id = asText(fields.id);

  return id === null ? undefined : { id, name: asText(fields.name) ?? id, required: fields.required === true, passed: fields.passed === true, found: asText(fields.found), hint: asText(fields.hint) };
}

export function parseSetupChecks(text: string): SetupCheck[] {
  const fields = JSON.parse(text) as { checks?: unknown };
  const checks = Array.isArray(fields.checks) ? fields.checks : [];

  return checks.map(parseCheck).filter((check): check is SetupCheck => check !== undefined);
}

export function listFailedChecks(checks: SetupCheck[]): SetupCheck[] {
  const failed = checks.filter((check) => !check.passed);

  return [...failed.filter((check) => check.required), ...failed.filter((check) => !check.required)];
}
