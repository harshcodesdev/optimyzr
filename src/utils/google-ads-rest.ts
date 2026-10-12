/**
 * Google Ads REST API client
 * Replaces the gRPC-based google-ads-api package.
 * Uses the Google Ads REST API — no gRPC, no extra dependencies.
 * https://developers.google.com/google-ads/api/rest/reference/rest
 */

import { decrypt } from './crypto';

const BASE_URL = `https://googleads.googleapis.com/${process.env.GOOGLE_ADS_API_VERSION || 'v23'}`;
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

// ─── OAuth: exchange refresh token for access token ──────────────────────────

async function getAccessToken(refreshToken: string): Promise<string> {
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            client_id: process.env.GOOGLE_ADS_CLIENT_ID!,
            client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET!,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
        }),
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(`Token refresh failed: ${JSON.stringify(err)}`);
    }
    const data = await res.json();
    return data.access_token as string;
}

// ─── Core request helper ──────────────────────────────────────────────────────

interface RequestOptions {
    method?: 'GET' | 'POST';
    body?: unknown;
    loginCustomerId?: string;
}

async function adsRequest<T = unknown>(
    path: string,
    accessToken: string,
    opts: RequestOptions = {}
): Promise<T> {
    const headers: Record<string, string> = {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': process.env.GOOGLE_ADS_DEVELOPER_TOKEN!,
        'Content-Type': 'application/json',
    };
    if (opts.loginCustomerId) {
        headers['login-customer-id'] = opts.loginCustomerId;
    }

    const res = await fetch(`${BASE_URL}${path}`, {
        method: opts.method ?? 'GET',
        headers,
        body: opts.body ? JSON.stringify(opts.body) : undefined,
    });

    if (!res.ok) {
        const rawText = await res.text();
        let errMsg: string;
        try {
            const parsed = JSON.parse(rawText);
            errMsg = parsed?.error?.message ?? parsed?.message ?? rawText.slice(0, 200);
        } catch {
            errMsg = rawText.slice(0, 200);
        }
        throw new Error(`Google Ads API ${res.status}: ${errMsg}`);
    }
    return res.json() as Promise<T>;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Lists all Google Ads accounts accessible with this refresh token.
 * Equivalent to client.listAccessibleCustomers() in the gRPC client.
 */
export async function listAccessibleCustomers(refreshToken: string): Promise<string[]> {
    const token = await getAccessToken(refreshToken);
    const data = await adsRequest<{ resourceNames?: string[] }>(
        '/customers:listAccessibleCustomers',
        token
    );
    return data.resourceNames ?? [];
}

/**
 * Fetches basic details (name, currency, timezone) for a customer.
 */
export async function getCustomerInfo(
    customerId: string,
    refreshToken: string,
    loginCustomerId?: string
): Promise<{ id: string; name: string; currency: string; timezone: string }> {
    const token = await getAccessToken(refreshToken);
    const cid = customerId.replace(/-/g, '');
    const result = await runGAQL<{
        customer: { id: string; descriptiveName: string; currencyCode: string; timeZone: string };
    }>(
        cid,
        'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.time_zone FROM customer LIMIT 1',
        token,
        loginCustomerId
    );
    const row = result[0]?.customer;
    return {
        id: cid,
        name: row?.descriptiveName ?? `Account ${cid}`,
        currency: row?.currencyCode ?? 'USD',
        timezone: row?.timeZone ?? 'America/New_York',
    };
}

/**
 * Runs a GAQL query against a customer and returns parsed rows.
 * https://developers.google.com/google-ads/api/rest/reference/rest/v18/customers/search
 */
export async function runGAQL<T = Record<string, unknown>>(
    customerId: string,
    gaqlQuery: string,
    accessToken: string,
    loginCustomerId?: string
): Promise<T[]> {
    const cid = customerId.replace(/-/g, '');
    const loginCid = (loginCustomerId ?? process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? '').replace(/-/g, '');

    const rows: T[] = [];
    let pageToken: string | undefined;
    do {
        const data = await adsRequest<{ results?: T[]; nextPageToken?: string }>(
            `/customers/${cid}/googleAds:search`, accessToken, {
                method: 'POST',
                body: { query: gaqlQuery, ...(pageToken ? { pageToken } : {}) },
                loginCustomerId: loginCid || undefined,
            }
        );
        rows.push(...(data.results ?? []));
        pageToken = data.nextPageToken;
    } while (pageToken);
    return rows;
}

// ─── Convenience: get a customer object bound to a DB account ─────────────────

export interface AdsCustomer {
    customerId: string;
    accessToken: string;
    loginCustomerId?: string;
    /** Run a GAQL query, returns rows */
    query<T = Record<string, unknown>>(gaql: string): Promise<T[]>;
}

export async function getCustomerForAccount(accountId: string): Promise<AdsCustomer> {
    const { prisma } = await import('../db');
    const account = await prisma.googleAdsAccount.findUnique({
        where: { id: accountId }
    });
    if (!account) throw new Error(`Account ${accountId} not found`);

    const google_customer_id = account.googleCustomerId;
    const refresh_token = account.refreshToken;
    const decrypted = decrypt(refresh_token);
    const accessToken = await getAccessToken(decrypted);
    const loginCid = (process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ?? '').replace(/-/g, '') || undefined;

    return {
        customerId: google_customer_id,
        accessToken,
        loginCustomerId: loginCid,
        query<T>(gaql: string) {
            return runGAQL<T>(google_customer_id, gaql, accessToken, loginCid);
        },
    };
}
