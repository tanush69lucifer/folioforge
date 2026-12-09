/** Operational error with an HTTP status and machine-readable code. */
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
  static badRequest(msg, details) { return new ApiError(400, 'VALIDATION_ERROR', msg, details); }
  static unauthorized(msg = 'Authentication required') { return new ApiError(401, 'UNAUTHENTICATED', msg); }
  static forbidden(msg = 'You do not have permission to do this') { return new ApiError(403, 'FORBIDDEN', msg); }
  static notFound(msg = 'Not found', code = 'NOT_FOUND') { return new ApiError(404, code, msg); }
  static conflict(code, msg, details) { return new ApiError(409, code, msg, details); }
  static tooMany(code, msg, details) { return new ApiError(429, code, msg, details); }
}

module.exports = ApiError;
