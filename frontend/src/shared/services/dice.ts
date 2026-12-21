import { apiRequest } from './api'

export type DiceRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary'

export interface DiceRoll {
    value: number
    emoji: string
    rarity: DiceRarity
    created_at: string
}

export interface DiceDrop {
    value: number
    emoji: string
    rarity: DiceRarity
    count: number
}

export interface DiceState {
    date: string
    limit: number
    used: number
    remaining: number
    resets_at: string
    last_roll: DiceRoll | null
    drops: DiceDrop[]
}

export interface DiceRollResponse extends DiceState {
    roll: DiceRoll
}

// Локальный часовой пояс пользователя: по нему сервер считает сутки.
function timezoneHeader(): Record<string, string> {
    try {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
        return zone ? { 'X-Timezone': zone } : {}
    } catch {
        return {}
    }
}

// Состояние кубика на сегодня.
export async function getDiceToday(): Promise<DiceState> {
    return apiRequest<DiceState>('/entertainment/dice/today', {
        headers: timezoneHeader(),
    })
}

// Бросок: значение выбирает сервер.
export async function rollDice(): Promise<DiceRollResponse> {
    return apiRequest<DiceRollResponse>('/entertainment/dice/roll', {
        method: 'POST',
        headers: timezoneHeader(),
    })
}
