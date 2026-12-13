export type FieldErrors = Record<string, string[] | undefined>;

// One error type for the whole API. Throw it anywhere; errorHandler turns it into JSON.
export class HttpError extends Error {
  readonly status: number;
  readonly code?: string; // machine-readable reason, e.g. 'EVENT_STARTED'
  readonly errors?: FieldErrors; // field errors for 400s

  constructor(status: number, message: string, options: { code?: string; errors?: FieldErrors } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = options.code;
    this.errors = options.errors;
  }
}
