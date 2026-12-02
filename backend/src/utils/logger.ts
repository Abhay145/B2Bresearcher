import { env } from '../config/env.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface LogContext {
  requestId?: string;
  researchRunId?: string;
  prospectId?: string;
  stage?: string;
  provider?: string;
  [key: string]: unknown;
}

class StructuredLogger {
  private shouldLog(level: LogLevel): boolean {
    if (env.NODE_ENV === 'test' && level !== 'error') {
      return false;
    }
    return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[env.LOG_LEVEL];
  }

  private emit(level: LogLevel, message: string, context?: LogContext): void {
    if (!this.shouldLog(level)) return;
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...(context ?? {}),
    };
    const serialized = JSON.stringify(entry);
    if (level === 'error') {
      console.error(serialized);
    } else if (level === 'warn') {
      console.warn(serialized);
    } else {
      console.log(serialized);
    }
  }

  debug(message: string, context?: LogContext): void {
    this.emit('debug', message, context);
  }

  info(message: string, context?: LogContext): void {
    this.emit('info', message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.emit('warn', message, context);
  }

  error(message: string, context?: LogContext): void {
    this.emit('error', message, context);
  }
}

export const logger = new StructuredLogger();
