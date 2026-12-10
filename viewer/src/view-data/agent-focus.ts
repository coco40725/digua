export const AGENT_FOCUS_VERSION = 1;

export interface AgentFocusRequest {
  seeds?: string[];
  show?: string[];
  expand?: string[];
  select?: string[];
}

export interface FocusPick {
  card: string;
  member?: string;
}

export type FocusRole = 'seed' | 'show' | 'expand' | 'select';

export interface UnresolvedTarget {
  target: string;
  role: FocusRole;
  reason: 'missing' | 'ambiguous';
}

export interface AgentFocus {
  version: number;
  name: string;
  created_at: string;
  head: string;
  request: AgentFocusRequest;
  cards: string[];
  members: string[];
  selected: FocusPick[];
  unresolved: UnresolvedTarget[];
  unreached: string[];
  truncated: boolean;
  node_limit: number;
  cut_at: string[];
}

function isAgentFocus(parsed: unknown): parsed is AgentFocus {
  if (typeof parsed !== 'object' || parsed === null) {
    return false;
  }

  const candidate = parsed as Partial<AgentFocus>;

  return Array.isArray(candidate.cards) && Array.isArray(candidate.members) && Array.isArray(candidate.selected) && typeof candidate.name === 'string';
}

export function parseAgentFocus(json: string): AgentFocus | undefined {
  const parsed: unknown = JSON.parse(json);

  if (parsed === null) {
    return undefined;
  }

  if (!isAgentFocus(parsed) || parsed.version !== AGENT_FOCUS_VERSION) {
    throw new Error(`focus.json is not a focus of version ${AGENT_FOCUS_VERSION}`);
  }

  return parsed;
}

export function readAgentFocusTime(focus: Pick<AgentFocus, 'created_at'>): number {
  const time = Date.parse(focus.created_at);

  return Number.isNaN(time) ? 0 : time;
}
