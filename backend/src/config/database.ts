import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface DatabaseHealth {
  connected: boolean;
  readyState: number;
  stateLabel: string;
  error?: string;
}

const READY_STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let lastConnectionError: string | undefined;

export async function connectDatabase(uriOverride?: string): Promise<boolean> {
  const uri = (uriOverride ?? env.MONGODB_URI).trim();
  if (!uri) {
    lastConnectionError = 'MONGODB_URI is not configured in environment variables.';
    logger.warn('MongoDB URI missing; database persistence unavailable', {
      error: lastConnectionError,
    });
    return false;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    lastConnectionError = undefined;
    logger.info('Connected to MongoDB');
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown MongoDB connection error';
    lastConnectionError = message;
    logger.error('Failed to connect to MongoDB', { error: message });
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseHealth(): DatabaseHealth {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    readyState,
    stateLabel: READY_STATES[readyState] ?? 'unknown',
    error: readyState === 1 ? undefined : lastConnectionError,
  };
}
