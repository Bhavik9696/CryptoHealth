/**
 * Express application setup.
 * Configures security middleware, health checks, and API routes.
 */
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { env } = require('./config/env');
const { generalLimiter } = require('./middleware/rateLimiter');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const hospitalRoutes = require('./routes/hospital.routes');
const doctorRoutes = require('./routes/doctor.routes');
const patientLinkRoutes = require('./routes/patientLink.routes');
const reportRoutes = require('./routes/report.routes');
const auditRoutes = require('./routes/audit.routes');
const verificationRoutes = require('./routes/verification.routes');
const sharingRoutes = require('./routes/sharing.routes');
const patientRoutes = require('./routes/patient.routes');
const { grantRouter, tokenRouter } = require('./routes/accessGrant.routes');

const app = express();

app.disable('x-powered-by');
if (env.TRUST_PROXY_HOPS) app.set('trust proxy', env.TRUST_PROXY_HOPS);
app.use(helmet());
app.use(cors({
  origin: env.FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Issuer-Verified'],
}));
morgan.token('safe-path', req => (req.originalUrl || req.url).split('?')[0].replace(/([a-f0-9]{96}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})/ig, '[redacted]'));
app.use(morgan(':method :safe-path :status :response-time ms'));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Crypto Health API is running',
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Readiness is separate from liveness and is not rate-limited by patient traffic.
let readiness;
let readinessExpires = 0;
app.get('/api/ready', async (_req, res) => {
  if (Date.now() < readinessExpires) return res.status(readiness ? 200 : 503).json({ ready: readiness });
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !env.SUPABASE_SECRET_KEY || !env.MASTER_ENCRYPTION_KEY) {
    return res.status(503).json({ ready: false });
  }
  try {
    const { supabaseAdmin } = require('./config/supabase');
    const result = await Promise.race([
      Promise.all([
        supabaseAdmin.from('profiles').select('id', { head: true }).limit(1).abortSignal(AbortSignal.timeout(3000)),
        supabaseAdmin.storage.getBucket(env.STORAGE_BUCKET),
      ]),
      new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('readiness timeout')), 3500); timer.unref(); }),
    ]);
    readiness = !result[0].error && !result[1].error && result[1].data?.public === false;
  } catch { readiness = false; }
  readinessExpires = Date.now() + 15000;
  return res.status(readiness ? 200 : 503).json({ ready: readiness });
});
app.use(generalLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/patient-links', patientLinkRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/access-grants', grantRouter);
app.use('/api/access-tokens', tokenRouter);
app.use('/api/audit', auditRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/sharing', sharingRoutes);
app.use('/api/patients', patientRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

app.use(errorHandler);

module.exports = app;
