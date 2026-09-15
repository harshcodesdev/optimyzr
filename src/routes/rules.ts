import { Router, Request, Response } from 'express';
import { prisma } from '../db';
import { z } from 'zod';

const router = Router();

const ConditionSchema = z.object({
    field: z.string(),
    operator: z.enum(['gt', 'lt', 'gte', 'lte', 'eq', 'neq']),
    value: z.union([z.number(), z.string()]),
    period: z.enum(['7d', '14d', '30d']).optional(),
});

const ConditionGroupSchema = z.object({
    operator: z.enum(['AND', 'OR']),
    conditions: z.array(ConditionSchema),
});

const ActionSchema = z.object({
    type: z.enum([
        'PAUSE_KEYWORD', 'ENABLE_KEYWORD', 'PAUSE_CAMPAIGN',
        'CHANGE_KEYWORD_BID', 'CHANGE_CAMPAIGN_BUDGET',
        'ADD_NEGATIVE_KEYWORD', 'SEND_ALERT',
    ]),
    params: z.record(z.any()),
});

const RuleSchema = z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    conditions: ConditionGroupSchema,
    actions: z.array(ActionSchema),
    scope: z.object({
        all: z.boolean().optional(),
        campaignIds: z.array(z.string()).optional(),
    }),
    frequency: z.enum(['HOURLY', 'DAILY', 'WEEKLY']),
    accountId: z.string(),
});

// GET /api/rules
router.get('/', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.query;
        if (!accountId) return res.status(400).json({ error: 'accountId required' });

        const rules = await prisma.rule.findMany({
            where: { accountId: accountId as string },
            orderBy: { createdAt: 'desc' },
            include: {
                executions: {
                    orderBy: { executedAt: 'desc' },
                    take: 1,
                    select: { executedAt: true, status: true, entitiesAffected: true },
                },
                _count: {
                    select: { executions: true },
                },
            },
        });

        const mappedRules = rules.map((r: any) => ({
            ...r,
            conditions: r.conditions,
            actions: r.actions,
            scope: r.scope,
            created_at: r.createdAt,
            updated_at: r.updatedAt,
            is_active: r.isActive,
            account_id: r.accountId,
            execution_count: r._count.executions,
            last_execution_at: r.executions[0]?.executedAt || null,
            last_execution_status: r.executions[0]?.status || null,
            last_entities_affected: r.executions[0]?.entitiesAffected || 0,
        }));

        res.json(mappedRules);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rules/:id
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const rule = await prisma.rule.findUnique({
            where: { id: req.params.id },
            include: {
                executions: {
                    orderBy: { executedAt: 'desc' },
                    take: 20,
                    select: { id: true, executedAt: true, status: true, entitiesAffected: true, error: true, isDryRun: true },
                },
            },
        });
        if (!rule) return res.status(404).json({ error: 'Rule not found' });

        // Map camelCase Prisma fields to snake_case for frontend compatibility if needed
        const mappedRule = {
            ...rule,
            created_at: rule.createdAt,
            updated_at: rule.updatedAt,
            is_active: rule.isActive,
            account_id: rule.accountId,
            executions: rule.executions.map((e: any) => ({
                ...e,
                executed_at: e.executedAt,
                entities_affected: e.entitiesAffected,
                is_dry_run: e.isDryRun
            }))
        };
        res.json(mappedRule);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/rules
router.post('/', async (req: Request, res: Response) => {
    try {
        const parsed = RuleSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

        const { name, description, conditions, actions, scope, frequency, accountId } = parsed.data;

        const rule = await prisma.rule.create({
            data: {
                name,
                description,
                conditions: conditions as any,
                actions: actions as any,
                scope: scope as any,
                frequency,
                accountId,
            },
        });

        res.status(201).json({ ...rule, account_id: rule.accountId, is_active: rule.isActive, created_at: rule.createdAt, updated_at: rule.updatedAt });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PUT /api/rules/:id
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const parsed = RuleSchema.partial().safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

        const { name, description, conditions, actions, scope, frequency } = parsed.data;

        const rule = await prisma.rule.update({
            where: { id: req.params.id },
            data: {
                ...(name !== undefined && { name }),
                ...(description !== undefined && { description }),
                ...(conditions !== undefined && { conditions: conditions as any }),
                ...(actions !== undefined && { actions: actions as any }),
                ...(scope !== undefined && { scope: scope as any }),
                ...(frequency !== undefined && { frequency }),
            },
        });

        res.json({ ...rule, account_id: rule.accountId, is_active: rule.isActive, created_at: rule.createdAt, updated_at: rule.updatedAt });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/rules/:id/toggle
router.patch('/:id/toggle', async (req: Request, res: Response) => {
    try {
        const existingRule = await prisma.rule.findUnique({
            where: { id: req.params.id },
            select: { isActive: true },
        });

        if (!existingRule) return res.status(404).json({ error: 'Rule not found' });

        const rule = await prisma.rule.update({
            where: { id: req.params.id },
            data: { isActive: !existingRule.isActive },
        });

        res.json({ ...rule, account_id: rule.accountId, is_active: rule.isActive, created_at: rule.createdAt, updated_at: rule.updatedAt });
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/rules/:id
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        await prisma.rule.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    } catch (err: any) {
        if (err.code === 'P2025') return res.status(404).json({ error: 'Rule not found' });
        res.status(500).json({ error: err.message });
    }
});

// POST /api/rules/:id/preview - dry run
router.post('/:id/preview', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;
        const { evaluateRule } = await import('../rule-engine/evaluator');
        const result = await evaluateRule(req.params.id, accountId, true);
        res.json(result);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/rules/:id/run - live run
router.post('/:id/run', async (req: Request, res: Response) => {
    try {
        const { accountId } = req.body;
        const { evaluateRule } = await import('../rule-engine/evaluator');
        const result = await evaluateRule(req.params.id, accountId, false);
        res.json(result);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/rules/:id/executions
router.get('/:id/executions', async (req: Request, res: Response) => {
    try {
        const executions = await prisma.ruleExecution.findMany({
            where: { ruleId: req.params.id },
            orderBy: { executedAt: 'desc' },
            take: 50,
        });

        const mappedExecutions = executions.map((e: any) => ({
            ...e,
            executed_at: e.executedAt,
            entities_affected: e.entitiesAffected,
            is_dry_run: e.isDryRun,
            rule_id: e.ruleId
        }));

        res.json(mappedExecutions);
    } catch (err: any) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
