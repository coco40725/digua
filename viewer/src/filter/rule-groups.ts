interface RuleEntry {
  name: string;
  note?: string;
}

export interface RuleRow {
  names: string[];
  note: string;
}

export interface RuleGroup {
  name: string;
  sharedNote: string;
  ruleRows: RuleRow[];
}

const FLAT_LIMIT = 12;
const SHARED_NOTE_MINIMUM = 3;
const NEGATIONS = new Set(['no', 'not']);
const WRAPPED_NOTE = /[（(].*[）)]$/;

const toRow = (rule: RuleEntry): RuleRow => ({ names: [rule.name], note: rule.note ?? '' });

function findSharedSuffix(notes: readonly string[]): string {
  const [first = ''] = notes;
  const start = [...first.split('').keys()].find((index) => notes.every((note) => note.endsWith(first.slice(index))));
  const suffix = start === undefined ? '' : first.slice(start);

  return WRAPPED_NOTE.exec(suffix)?.[0] ?? '';
}

function buildGroup(name: string, rules: readonly RuleEntry[]): RuleGroup {
  const ruleRows = rules.map(toRow);
  const suffix = rules.length < SHARED_NOTE_MINIMUM ? '' : findSharedSuffix(ruleRows.map((row) => row.note));

  if (suffix === '') return { name, sharedNote: '', ruleRows };

  return { name, sharedNote: suffix.slice(1, -1), ruleRows: ruleRows.map((row) => ({ ...row, note: row.note.slice(0, -suffix.length) })) };
}

function readTopic(rule: RuleEntry): string {
  const [first = ''] = rule.name.split('-');

  return first === rule.name || NEGATIONS.has(first) ? '' : first;
}

export function groupRules(rules: readonly RuleEntry[]): RuleGroup[] {
  if (rules.length <= FLAT_LIMIT) return rules.length === 0 ? [] : [buildGroup('', rules)];

  const rulesByTopic = new Map<string, RuleEntry[]>();

  for (const rule of rules) {
    const topic = readTopic(rule);

    rulesByTopic.set(topic, [...(rulesByTopic.get(topic) ?? []), rule]);
  }

  const topics = [...rulesByTopic].filter(([topic, members]) => topic !== '' && members.length > 1).sort(([, one], [, other]) => other.length - one.length);
  const grouped = new Set(topics.flatMap(([, members]) => members));
  const rest = rules.filter((rule) => !grouped.has(rule));
  const groups = topics.map(([topic, members]) => buildGroup(topic, members));

  return rest.length === 0 ? groups : [...groups, buildGroup('', rest)];
}

export function filterRuleGroups(groups: readonly RuleGroup[], query: string): RuleGroup[] {
  const needle = query.trim().toLowerCase();

  if (needle === '') return [...groups];

  return groups
    .map((group) => ({ ...group, ruleRows: group.ruleRows.filter((row) => [...row.names, row.note].some((text) => text.toLowerCase().includes(needle))) }))
    .filter((group) => group.ruleRows.length > 0);
}
