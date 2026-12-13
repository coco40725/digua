import type { TerminalPreset } from './terminal-protocol';

const INTERNAL_SKILL_FLAGS = new Set(['--plugin-dir', '--add-dir']);
const INTERNAL_SKILL_SUFFIXES = ['claude-plugin', 'agy-workspace', '/digua', '/target/release', '/target/debug'];

export interface TerminalCommandLabel {
  label: string;
  command: string;
  isAgent: boolean;
}

function isInternalSkillPath(value: string): boolean {
  const normalized = value.replaceAll('\\', '/').replace(/\/+$/, '');

  return INTERNAL_SKILL_SUFFIXES.some((suffix) => normalized.endsWith(suffix) || normalized.endsWith(`/${suffix}`));
}

/** 拿掉 `digua serve` 自動補上的內部 skill 路徑參數，讓標題列只顯示使用者關心的指令。 */
export function shortenTerminalCommand(rawCommand: string): string {
  const words = rawCommand.trim().split(/\s+/).filter((word) => word !== '');
  const kept: string[] = [];

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? '';
    const next = words[index + 1];

    if (INTERNAL_SKILL_FLAGS.has(word) && next !== undefined && isInternalSkillPath(next)) {
      index += 1;
      continue;
    }

    kept.push(word);
  }

  return kept.join(' ');
}

function readProgramName(command: string): string {
  return command.trim().split(/\s+/)[0] ?? '';
}

export function describeTerminalCommand(rawCommand: string, presets: readonly TerminalPreset[]): TerminalCommandLabel {
  const command = shortenTerminalCommand(rawCommand);
  const program = readProgramName(command);
  const matched = presets.find((preset) => program !== '' && readProgramName(preset.command) === program);

  if (matched !== undefined) {
    return {
      label: matched.label,
      command,
      isAgent: matched.id !== 'shell',
    };
  }

  return {
    label: command,
    command,
    isAgent: false,
  };
}

export function describeDirectoryName(directory: string): string {
  const trimmed = directory.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/).filter((part) => part !== '');

  return parts.at(-1) ?? directory;
}
