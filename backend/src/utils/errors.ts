export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    details?: unknown,
    isOperational = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

export class ConfigurationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 503, 'CONFIGURATION_MISSING', details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 404, 'NOT_FOUND', details);
  }
}

export class DuplicateRunError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 409, 'DUPLICATE_RESEARCH_RUN', details);
  }
}

export class ExternalApiError extends AppError {
  constructor(message: string, statusCode = 502, details?: unknown) {
    super(message, statusCode, 'EXTERNAL_API_ERROR', details);
  }
}

export class RateLimitError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED', details);
  }
}

export class StructuredOutputError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 502, 'INVALID_STRUCTURED_OUTPUT', details);
  }
}

export class InsufficientDataError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 422, 'INSUFFICIENT_PUBLIC_DATA', details);
  }
}
