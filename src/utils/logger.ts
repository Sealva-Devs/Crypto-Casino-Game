import fs from 'fs';
import path from 'path';

const logsDir = path.resolve(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type LoggerConfig = {
  minLevel: LogLevel;
  filePath: string;
};

const levelOrder: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const configState: LoggerConfig = {
  minLevel: (process.env.MB_LOG_LEVEL as LogLevel) || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  filePath: path.join(logsDir, 'app.log'),
};

export function config(next?: Partial<LoggerConfig>) {
  if (next?.minLevel) configState.minLevel = next.minLevel;
  if (next?.filePath) configState.filePath = next.filePath;
}

function shouldLog(level: LogLevel) {
  return levelOrder[level] >= levelOrder[configState.minLevel];
}

function formatLine(level: LogLevel, tagName: string | null, args: unknown[]) {
  const ts = new Date().toISOString();
  const prefix = `[${ts}] [${level.toUpperCase()}]${tagName ? ` [${tagName}]` : ''}`;
  const msg = args
    .map((a) => {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return a.stack || a.message;
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(' ');
  return `${prefix} ${msg}`.trim();
}

function writeToFile(line: string) {
  try {
    fs.appendFileSync(configState.filePath, `${line}\n`, { encoding: 'utf8' });
  } catch {
    // Intentionally swallow file logging errors to avoid breaking app flow
  }
}

function createTaggedLogger(tagName: string | null) {
  return {
    flush: async () => {
      // We write synchronously per log call; keep API compatibility.
    },
    debug: (...args: unknown[]) => {
      if (!shouldLog('debug')) return;
      const line = formatLine('debug', tagName, args);
      console.debug(line);
      writeToFile(line);
    },
    info: (...args: unknown[]) => {
      if (!shouldLog('info')) return;
      const line = formatLine('info', tagName, args);
      console.info(line);
      writeToFile(line);
    },
    warn: (...args: unknown[]) => {
      if (!shouldLog('warn')) return;
      const line = formatLine('warn', tagName, args);
      console.warn(line);
      writeToFile(line);
    },
    error: (...args: unknown[]) => {
      if (!shouldLog('error')) return;
      const line = formatLine('error', tagName, args);
      console.error(line);
      writeToFile(line);
    },
  };
}

export function tag(name: string) {
  return createTaggedLogger(name);
}

export const httpLog = tag('HTTP');

export function createMorganStream() {
  return {
    write: (msg: string) => {
      const line = msg.trim();
      if (!line) return;
      httpLog.info(line);
    },
  };
}

export const log = createTaggedLogger(null);

