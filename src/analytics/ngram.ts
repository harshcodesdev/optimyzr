interface SearchTermRow {
    search_term: string;
    clicks: number;
    impressions: number;
    cost_micros: bigint | number;
    conversions: number;
    ctr: number;
}

export interface NGram {
    phrase: string;
    n: number;
    occurrences: number;
    clicks: number;
    impressions: number;
    cost_micros: number;
    conversions: number;
    ctr: number;
    cpa: number;
    cvr: number;
    signal: 'WASTE' | 'HERO' | 'OPPORTUNITY' | 'INFORMATIONAL';
}

interface NGramAccumulator {
    phrase: string;
    occurrences: number;
    clicks: number;
    impressions: number;
    cost_micros: number;
    conversions: number;
}

export function extractNGrams(
    searchTerms: SearchTermRow[],
    n: 1 | 2 | 3,
    minImpressions: number = 10
): NGramAccumulator[] {
    const ngramMap = new Map<string, NGramAccumulator>();

    for (const term of searchTerms) {
        const words = term.search_term
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '')
            .split(/\s+/)
            .filter(w => w.length > 1);

        for (let i = 0; i <= words.length - n; i++) {
            const phrase = words.slice(i, i + n).join(' ');

            if (!ngramMap.has(phrase)) {
                ngramMap.set(phrase, {
                    phrase,
                    occurrences: 0,
                    clicks: 0,
                    impressions: 0,
                    cost_micros: 0,
                    conversions: 0,
                });
            }

            const acc = ngramMap.get(phrase)!;
            acc.occurrences++;
            acc.clicks += Number(term.clicks || 0);
            acc.impressions += Number(term.impressions || 0);
            acc.cost_micros += Number(term.cost_micros || 0);
            acc.conversions += Number(term.conversions || 0);
        }
    }

    return Array.from(ngramMap.values()).filter(ng => ng.impressions >= minImpressions);
}

export function classifyNGrams(
    ngrams: NGramAccumulator[],
    accountAvgCpa: number,
    accountAvgCvr: number
): NGram[] {
    return ngrams.map(acc => {
        const ctr = acc.impressions > 0 ? acc.clicks / acc.impressions : 0;
        const cvr = acc.clicks > 0 ? acc.conversions / acc.clicks : 0;
        const cpa = acc.conversions > 0 ? (acc.cost_micros / 1_000_000) / acc.conversions : 0;
        const costDollars = acc.cost_micros / 1_000_000;

        let signal: NGram['signal'] = 'INFORMATIONAL';

        // 🔴 WASTE: CPA > 3× account avg, conversions < 1, cost > $20
        if ((acc.conversions === 0 || cpa > accountAvgCpa * 3) && acc.conversions < 1 && costDollars > 20) {
            signal = 'WASTE';
        }
        // 🟢 HERO: CVR > 2× account avg, clicks > 50, above-average performance
        else if (cvr > accountAvgCvr * 2 && acc.clicks > 50) {
            signal = 'HERO';
        }
        // 🟡 OPPORTUNITY: High impressions, low CTR (< 1%)
        else if (acc.impressions > 1000 && ctr < 0.01) {
            signal = 'OPPORTUNITY';
        }

        return {
            phrase: acc.phrase,
            n: acc.phrase.split(' ').length,
            occurrences: acc.occurrences,
            clicks: acc.clicks,
            impressions: acc.impressions,
            cost_micros: acc.cost_micros,
            conversions: acc.conversions,
            ctr,
            cpa,
            cvr,
            signal,
        };
    }).sort((a, b) => {
        const signalOrder = { WASTE: 0, HERO: 1, OPPORTUNITY: 2, INFORMATIONAL: 3 };
        if (signalOrder[a.signal] !== signalOrder[b.signal]) {
            return signalOrder[a.signal] - signalOrder[b.signal];
        }
        return b.cost_micros - a.cost_micros;
    });
}
