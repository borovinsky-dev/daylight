import { apiRequest } from './api'

export interface TarotCard {
    id: string
    name: string
    arcana: string
    suit: string | null
    meaning: string
    tags: string[]
    image_id: string
}

export interface TarotReadingCard {
    position: number
    is_revealed: boolean
    revealed_at: string | null
    // Положение карты скрыто, пока она не открыта
    is_reversed: boolean | null
    card: TarotCard | null
    interpretation: string | null
}

export interface TarotReading {
    id: string
    week_start: string
    created_at: string
    cards: TarotReadingCard[]
    analysis: string | null
}

// Недельный расклад: создаётся на бэкенде при первом запросе.
export async function getWeeklyReading(): Promise<TarotReading> {
    return apiRequest<TarotReading>('/entertainment/tarot/reading')
}

// Открывает одну карту по позиции (0, 1 или 2).
export async function revealCard(position: number): Promise<TarotReading> {
    return apiRequest<TarotReading>('/entertainment/tarot/reading/reveal', {
        method: 'POST',
        body: JSON.stringify({ position }),
    })
}
