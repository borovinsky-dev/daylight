import { useCallback, useEffect, useRef, useState } from 'react';import { getHabits, setMark as setMarkRequest } from '../services/habits';

export interface TodayHabit {
    id: string;
    name: string;
    category: string | null;
    done: boolean;
}

export type TodayHabitsStatus = 'loading' | 'ready' | 'error';

// Точка интеграции с сервисом привычек: те же функции API-слоя,
// что использует страница календаря (shared/services/habits.ts).
export const habitsApi = {
    // GET /habits?date=YYYY-MM-DD -> привычки, активные в этот день
    async fetchHabits(date: string): Promise<TodayHabit[]> {
        const habits = await getHabits(date);
        return habits.map(({ id, name, category, done }) => ({ id, name, category, done }));
    },
    // PUT /habits/{id}/marks/{date}, если done = true; DELETE, если false
    async setMark(habitId: string, date: string, done: boolean): Promise<void> {
        await setMarkRequest(habitId, date, done);
    },
};

// Страница календаря вызывает notifyHabitsChanged() после своих изменений
// и подписывается на это событие (см. useHabitsChanged), чтобы данные
// в топбаре и календаре не расходились.
const CHANGED_EVENT = 'daylight:habits-changed';

export function notifyHabitsChanged(source?: string) {
    window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: { source } }));
}

export function useHabitsChanged(onChanged: () => void) {
    useEffect(() => {
        const handler = () => onChanged();
        window.addEventListener(CHANGED_EVENT, handler);
        return () => window.removeEventListener(CHANGED_EVENT, handler);
    }, [onChanged]);
}

// Привычки на выбранный день (топбару всегда нужен сегодняшний) и отметка в один клик.
export function useTodayHabits(date: string) {
    const [habits, setHabits] = useState<TodayHabit[]>([]);
    const [status, setStatus] = useState<TodayHabitsStatus>('loading');
    const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
    const [actionError, setActionError] = useState<string | null>(null);

    const requestId = useRef(0);
    // Ленивая инициализация: Math.random не должен вызываться на каждом рендере.
    const [instanceId] = useState(() => Math.random().toString(36).slice(2));
    const errorTimer = useRef<number | undefined>(undefined);

    const load = useCallback(
        async (silent: boolean) => {
            const id = ++requestId.current;
            if (!silent) setStatus('loading');

            try {
                const items = await habitsApi.fetchHabits(date);
                if (id !== requestId.current) return;
                setHabits(items);
                setStatus('ready');
            } catch {
                if (id !== requestId.current) return;
                // Тихое обновление не затирает то, что уже показано.
                if (!silent) setStatus('error');
            }
        },
        [date],
    );

    useEffect(() => {
        void load(false);
    }, [load]);

    // Обновляем данные при возврате на вкладку и при изменениях из других мест.
    useEffect(() => {
        const onChanged = (event: Event) => {
            const source = (event as CustomEvent<{ source?: string }>).detail?.source;
            if (source !== instanceId) void load(true);
        };
        const onVisible = () => {
            if (document.visibilityState === 'visible') void load(true);
        };

        window.addEventListener(CHANGED_EVENT, onChanged);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            window.removeEventListener(CHANGED_EVENT, onChanged);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [load]);

    useEffect(() => () => window.clearTimeout(errorTimer.current), []);

    const reload = useCallback(() => load(false), [load]);

    // Отметка ставится сразу и откатывается, если сервер вернул ошибку.
    const toggle = useCallback(
        async (habitId: string) => {
            const habit = habits.find((item) => item.id === habitId);
            if (!habit || pendingIds.has(habitId)) return;

            const done = !habit.done;
            setActionError(null);
            setPendingIds((prev) => new Set(prev).add(habitId));
            setHabits((prev) => prev.map((item) => (item.id === habitId ? { ...item, done } : item)));

            try {
                await habitsApi.setMark(habitId, date, done);
                notifyHabitsChanged(instanceId);
            } catch {
                setHabits((prev) =>
                    prev.map((item) => (item.id === habitId ? { ...item, done: !done } : item)),
                );
                setActionError("Couldn't save. Try again.");
                window.clearTimeout(errorTimer.current);
                errorTimer.current = window.setTimeout(() => setActionError(null), 4000);
            } finally {
                setPendingIds((prev) => {
                    const next = new Set(prev);
                    next.delete(habitId);
                    return next;
                });
            }
        },
        [habits, pendingIds, date],
    );

    return { habits, status, pendingIds, actionError, toggle, reload };
}
