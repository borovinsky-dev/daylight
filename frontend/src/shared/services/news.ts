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

// ── Personalization Lab: Debug API ───────────────────────────────────────

export interface SignalContribution {
    amount: number
    reason: string
    matched: string[]
    coefficient: number
    source: string | null
    kind: 'interest' | 'habit' | 'article_vote' | 'source' | 'topic' | null
}

export interface RankedArticleDebug {
    id: number
    title: string
    url: string
    source: string
    seen_at: string
    score: number
    position: number
    contributions: SignalContribution[]
    reasons: string[]
}

export interface SignalsDebug {
    interests: string[]
    interests_available: boolean
    interest_matches: Array<{ interest: string; article_ids: number[] }>
    habits: Array<{
        category: string
        marks: number
        max_marks: number
        weight: number
        mapping: string[]
        habits: string[]
    }>
    feedback: {
        like_count: number
        dislike_count: number
        source_prefs: Record<string, number>
        topic_prefs: Record<string, number>
        decay_half_life_days: number
    }
    events: Array<{
        article_url: string
        title: string
        vote: NewsVote
        category: string | null
        factor: number
        age_days: number
    }>
}

export interface DecayDebug {
    article_url: string
    vote: NewsVote
    age_days: number
    factor: number
    current_contribution: number
    original_contribution: number
}

export interface SimulationRequest {
    toggles: Record<string, boolean>
    age_days: number
}

export interface SimulationResponse {
    user_id: string
    toggles: Record<string, boolean>
    articles: RankedArticleDebug[]
    explanation: string
}

// Подробный рейтинг новостей с расшифровкой вкладов.
export async function getDebugRanking(limit = 20): Promise<RankedArticleDebug[]> {
    return apiRequest<RankedArticleDebug[]>(`/news/debug/ranking?limit=${limit}`)
}

// Сигналы пользователя: интересы, привычки, обратная связь.
export async function getDebugSignals(): Promise<SignalsDebug> {
    return apiRequest<SignalsDebug>('/news/debug/signals')
}

// Затухание голосов.
export async function getDebugDecay(): Promise<DecayDebug[]> {
    return apiRequest<DecayDebug[]>('/news/debug/decay')
}

// Симуляция: как отключение сигналов меняет рейтинг.
export async function postSimulation(
    toggles: Record<string, boolean>,
    age_days: number,
): Promise<SimulationResponse> {
    return apiRequest<SimulationResponse>('/news/debug/simulate', {
        method: 'POST',
        body: JSON.stringify({ toggles, age_days }),
    })
}
