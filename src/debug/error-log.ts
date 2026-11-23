// On-device error log (design.md 5.6). Kept in localStorage so it survives a crash and restart.
export interface LogEntry {
  time: string;
  message: string;
  stack?: string;
}

const KEY = 'errorLog';
const MAX = 50;
const listeners = new Set<() => void>();

export function readLog(): LogEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function clearLog() {
  localStorage.removeItem(KEY);
  for (const l of listeners) l();
}

export function onLogChange(fn: () => void) {
  listeners.add(fn);
}

function add(err: unknown) {
  const e = err instanceof Error ? err : new Error(String(err));
  const log = [...readLog(), { time: new Date().toISOString(), message: e.message, stack: e.stack }].slice(-MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    // storage full or blocked: the console still has it
  }
  for (const l of listeners) l();
}

export function installErrorLog() {
  addEventListener('error', (e) => add(e.error ?? e.message));
  addEventListener('unhandledrejection', (e) => add(e.reason));
}
