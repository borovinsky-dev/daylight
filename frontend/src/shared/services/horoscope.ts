import { apiRequest } from './api'

export type HoroscopePeriod = 'daily' | 'weekly' | 'monthly'

export interface HoroscopeResponse {
    sign: string
    period: HoroscopePeriod
    date: string
    horoscope: string
    // true, если внешний API был недоступен и текст собран локально
    fallback: boolean
}

// Прогноз с entertainment-service (кэшируется на бэкенде по периоду).
export async function getHoroscope(
    sign: string,
    period: HoroscopePeriod = 'daily',
): Promise<HoroscopeResponse> {
    const query = new URLSearchParams({ sign: sign.toLowerCase() })

    return apiRequest<HoroscopeResponse>(`/entertainment/horoscope/${period}?${query}`)
}
