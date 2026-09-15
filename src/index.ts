import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import dns from 'dns';

// --- SYSTEM-LEVEL NETWORK FIXES ---
// 1. Fix for Node 17+ / Linux IPv6 resolution issues (causes gRPC UNIMPLEMENTED and Prisma connection timeouts)
// Forces Node to prefer IPv4 over broken IPv6 routes
dns.setDefaultResultOrder('ipv4first');

// 2. Fix for Aiven PostgreSQL self-signed certificate chain (`SELF_SIGNED_CERT_IN_CHAIN`)
// Disables strict TLS validation globally for the Node process to allow pg-pool and Prisma to connect
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

dotenv.config();



import { engineAuth } from './middleware/auth';
import accountsRouter from './routes/accounts';
import campaignsRouter from './routes/campaigns';
import metricsRouter from './routes/metrics';
import rulesRouter from './routes/rules';
import insightsRouter from './routes/insights';
import investigatorRouter from './routes/investigator';
import ngramsRouter from './routes/ngrams';
import pacingRouter from './routes/pacing';
import alertsRouter from './routes/alerts';
import searchTermsRouter from './routes/search-terms';
import { startScheduler } from './workers/scheduler';

const app = express();
const PORT = process.env.PORT || 4000;

// Security & utility middleware
app.use(helmet());
app.use(compression());
app.use(morgan('dev'));

// CORS — dynamically allow origins for local network testing
app.use(cors({
    origin: function (origin, callback) {
        // Allow all local origins in dev (localhost, 127.0.0.1, 10.x.x.x, 192.168.x.x)
        if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1') || origin.match(/^https?:\/\/(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/)) {
            callback(null, true);
        } else {
            // Production fallback
            callback(null, process.env.WEB_URL || 'http://localhost:3000');
        }
    },
    credentials: true,
}));

// Rate limiting
app.use(rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 500,
    message: 'Too many requests from this IP',
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check (no auth required)
app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
    });
});

// All API routes protected by engine secret
app.use('/api', engineAuth);
app.use('/api/accounts', accountsRouter);
app.use('/api/campaigns', campaignsRouter);
app.use('/api/metrics', metricsRouter);
app.use('/api/rules', rulesRouter);
app.use('/api/insights', insightsRouter);
app.use('/api/investigator', investigatorRouter);
app.use('/api/ngrams', ngramsRouter);
app.use('/api/pacing', pacingRouter);
app.use('/api/alerts', alertsRouter);
app.use('/api/search-terms', searchTermsRouter);

// 404 handler
app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`🚀 AdsPilot Engine running on http://localhost:${PORT}`);
    // Start cron scheduler
    startScheduler();
});

export default app;
