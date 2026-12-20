import { apiRequest } from './api'

// Должно совпадать с HABIT_CATEGORIES в calendar-service (app/core/categories.py).
export const HABIT_CATEGORIES = [
    'sport',
    'health',
    'technology',
    'science',
    'culture',
    'education',
    'finance',
    'nature',
    'creativity',
    'social',
    'career',
    'mindfulness',
    'travel',
    'cooking',
] as const

export type HabitCategory = (typeof HABIT_CATEGORIES)[number]

export interface Habit {
    id: string
    name: string
    category: HabitCategory | null
    done: boolean
    streak: number
    // Последние 7 дней по выбранный включительно
    week: boolean[]
}

export interface DaySummary {
    date: string
    done: number
    total: number
}

export interface HabitMarkResult {
    habit: Habit
    day: DaySummary
}

export interface HistoryDay {
    date: string
    done: number
    total: number
}

export interface HabitCreateData {
    name: string
    category?: HabitCategory | null
    start_date?: string
}

export interface HabitUpdateData {
    name?: string
    category?: HabitCategory | null
}

// ── Привычки ─────────────────────────────────────────────────────────────

export async function getHabits(date: string): Promise<Habit[]> {
    return apiRequest<Habit[]>(`/habits?date=${date}`)
}

export async function createHabit(data: HabitCreateData): Promise<Habit> {
    return apiRequest<Habit>('/habits', {
        method: 'POST',
        body: JSON.stringify(data),
    })
}

export async function updateHabit(id: string, data: HabitUpdateData): Promise<Habit> {
    return apiRequest<Habit>(`/habits/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
    })
}

// Удаление = архивирование с указанного дня.
export async function archiveHabit(id: string, date: string): Promise<Habit> {
    return apiRequest<Habit>(`/habits/${id}?date=${date}`, { method: 'DELETE' })
}

// ── Отметки ──────────────────────────────────────────────────────────────

export async function setMark(
    habitId: string,
    date: string,
    done: boolean,
): Promise<HabitMarkResult> {
    return apiRequest<HabitMarkResult>(`/habits/${habitId}/marks/${date}`, {
        method: done ? 'PUT' : 'DELETE',
    })
}

// ── История месяца ───────────────────────────────────────────────────────

export async function getHistory(from: string, to: string): Promise<HistoryDay[]> {
    const result = await apiRequest<{ days: HistoryDay[] }>(
        `/habits/history?from=${from}&to=${to}`,
    )
    return result.days
}
