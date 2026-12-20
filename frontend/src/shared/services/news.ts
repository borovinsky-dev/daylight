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
