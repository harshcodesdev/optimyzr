import { Request, Response, NextFunction } from 'express';

export function engineAuth(req: Request, res: Response, next: NextFunction): void {
    const secret = req.headers['x-engine-secret'];
    if (!secret || secret !== process.env.ENGINE_SECRET) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
    }
    next();
}
