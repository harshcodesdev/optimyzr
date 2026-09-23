import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import 'dotenv/config';
import { validateEnvironment } from './config';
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
const PORT = Number(process.env.PORT || 4000);

// Security & utility middleware
app.use(helmet());
app.use(compression());
app.use(morgan('dev'));

// Only the configured browser origin may read credentialed responses.
app.use(cors({ origin: process.env.WEB_URL || 'http://localhost:3000', credentials: true }));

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
    res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
    validateEnvironment(process.env);
    const server = app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
        console.log(`Optimyzr engine listening on port ${PORT}`);
        if (process.env.ENABLE_SCHEDULER === 'true') startScheduler();
    });
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
        process.on(signal, () => {
            const deadline = setTimeout(() => process.exit(1), 10000);
            deadline.unref();
            server.close(async () => {
                const { prisma } = await import('./db');
                await prisma.$disconnect();
                process.exit(0);
            });
        });
    }
}

export default app;
