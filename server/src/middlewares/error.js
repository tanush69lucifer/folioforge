const { ZodError } = require('zod');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

/** 404 for unknown API routes */
function notFound(req, res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
}

/** Central error handler -> { success:false, error:{ code, message, details? } }. Never leaks stack traces. */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = 500;
  let body = { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' };

  if (err instanceof ApiError) {
    status = err.status;
    body = { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) };
  } else if (err instanceof ZodError) {
    status = 400;
    body = {
      code: 'VALIDATION_ERROR',
      message: 'Some fields are invalid',
      details: err.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
    };
  } else if (err?.name === 'CastError') {
    status = 400;
    body = { code: 'INVALID_ID', message: 'Invalid identifier' };
  } else if (err?.code === 11000) {
    status = 409;
    body = { code: 'DUPLICATE', message: `${Object.keys(err.keyValue || {}).join(', ') || 'Value'} already exists` };
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    body = { code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
  }

  if (status >= 500) console.error('[error]', err);
  else if (env.NODE_ENV === 'development') console.warn(`[${status}] ${body.code}: ${body.message}`);

  res.status(status).json({ success: false, error: body });
}

module.exports = { notFound, errorHandler };
