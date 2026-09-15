import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import dns from 'dns';

dotenv.config();
dns.setDefaultResultOrder('ipv4first');
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const connectionString = (process.env.DATABASE_URL || '').split('?')[0];

const pool = new Pool({
    connectionString,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: { rejectUnauthorized: false },
});

async function migrate() {
    console.log('🚀 Running database migrations...');

    const client = await pool.connect();
    try {
        // Create migrations tracking table
        await client.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT UNIQUE NOT NULL,
        applied_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

        const migrationsDir = path.join(__dirname, 'migrations');
        const files = fs.readdirSync(migrationsDir)
            .filter(f => f.endsWith('.sql'))
            .sort();

        for (const file of files) {
            const { rowCount } = await client.query(
                'SELECT 1 FROM _migrations WHERE filename = $1',
                [file]
            );

            if (rowCount && rowCount > 0) {
                console.log(`  ⏭  Skipping ${file} (already applied)`);
                continue;
            }

            console.log(`  ✅ Applying ${file}...`);
            const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

            await client.query('BEGIN');
            await client.query(sql);
            await client.query(
                'INSERT INTO _migrations (filename) VALUES ($1)',
                [file]
            );
            await client.query('COMMIT');
            console.log(`     Done.`);
        }

        console.log('✨ All migrations applied successfully!');
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Migration failed:', err);
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

migrate();
