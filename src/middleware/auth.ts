import { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'node:crypto';

export function engineAuth(req: Request, res: Response, next: NextFunction): void {
    const secret = req.headers['x-engine-secret'];
    const expected = process.env.ENGINE_SECRET;
    if (typeof secret !== 'string' || !expected || Buffer.byteLength(secret) !== Buffer.byteLength(expected)
        || !timingSafeEqual(Buffer.from(secret), Buffer.from(expected))) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    next();
}
