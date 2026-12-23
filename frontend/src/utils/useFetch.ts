import { useCallback, useEffect, useState } from 'react';

export function useFetch<T>(fn: () => Promise<T>, deps: unknown[] = []) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await fn();
            setData(result);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => { void load(); }, [load]);

    return { data, loading, error, reload: load };
}

export function formatDays(age: number): string {
    if (age < 1) return 'today';
    if (age < 30) return `${Math.round(age)}d`;
    const m = Math.floor(age / 30);
    return `${m}mo ${Math.round(age % 30)}d`;
}
