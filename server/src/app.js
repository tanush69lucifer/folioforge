const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const swaggerUi = require('swagger-ui-express');
const env = require('./config/env');
const routes = require('./routes');
const openapi = require('./docs/openapi');
const { notFound, errorHandler } = require('./middlewares/error');

function compressFilter(req, res) {
  if (req.path.endsWith('/stream') || String(req.headers.accept || '').includes('text/event-stream')) return false;
  return compression.filter(req, res);
}

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' }, contentSecurityPolicy: false }));
  const allowed = env.CLIENT_URL.split(',').map((s) => s.trim());
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.includes(origin)), credentials: true }));
  // gzip responses over 1 KB; never the live progress stream (SSE must not be buffered)
  app.use(compression({ filter: compressFilter }));
  app.use(express.json({ limit: '200kb' }));
  app.use(mongoSanitize());
  if (env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/', (req, res) => res.json({ success: true, data: { name: 'FolioForge API', docs: '/api/docs', base: '/api/v1' } }));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'FolioForge API' }));
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
  app.use('/api/v1', routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp, compressFilter };
