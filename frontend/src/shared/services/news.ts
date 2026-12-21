import { apiRequest } from './api'

export type NewsVote = 'interesting' | 'not_interesting'

export interface NewsItem {
    id: number
    title: string
    url: string
    source: string
    // ISO-дата: когда GDELT увидел статью
    seen_at: string
    // Персонализация: релевантность и причины попадания в подборку
    score: number
    reasons: string[]
    // Голос пользователя по этой статье
    my_vote: NewsVote | null
}

export interface NewsList {
    items: NewsItem[]
    // false, если последнее обращение к GDELT закончилось ошибкой
    source_available: boolean
    // false, если identity-service недоступен: лента без интересов
    interests_available: boolean
    updated_at: string | null
}

// Лента новостей с news-service (limit: 1–50, по умолчанию 20).
// Персонализацию сервис считает сам: интересы берёт из identity-service,
// сигналы привычек - из calendar-service. Клиент её не диктует.
export async function getNews(limit = 20): Promise<NewsList> {
    return apiRequest<NewsList>(`/news?limit=${limit}`)
}

// Поставить или сменить голос по статье (идемпотентно).
export async function voteNews(articleId: number, vote: NewsVote): Promise<void> {
    await apiRequest(`/news/${articleId}/feedback`, {
        method: 'PUT',
        body: JSON.stringify({ vote }),
    })
}

// Отменить голос (идемпотентно).
export async function clearNewsVote(articleId: number): Promise<void> {
    await apiRequest(`/news/${articleId}/feedback`, { method: 'DELETE' })
}

// ── Панель персонализации ───────────────────────────────────────────────

export interface PersonalizationWeight {
    name: string
    // Сырая сумма голосов: +1 интересно, -1 не интересно
    raw: number
    // Сумма с затуханием по возрасту голосов
    decayed: number
    // Итоговый вклад в очки статьи (множитель и предел применены)
    applied: number
}

export interface HabitSignal {
    category: string
    marks: number
    habits: string[]
}

export interface VoteEvent {
    title: string
    source: string
    category: string | null
    vote: NewsVote
    at: string | null
    // Текущий вес голоса: 1.0 свежий, 0.5 через полураспад
    factor: number
}

export interface Personalization {
    interests: string[]
    interests_available: boolean
    habits: HabitSignal[]
    sources: PersonalizationWeight[]
    categories: PersonalizationWeight[]
    events: VoteEvent[]
    // Текущие константы ранжирования
    weights: Record<string, number>
}

// Что влияет на ленту сейчас: сигналы, веса и история голосов.
export async function getPersonalization(): Promise<Personalization> {
    return apiRequest<Personalization>('/news/personalization')
}
