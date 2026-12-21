const API_BASE_URL = '/api'

// Access token существует только в памяти приложения.
let accessToken: string | null = null

// Автоматическое продление сессии: access-токен живёт 15 минут,
// refresh-токен лежит в httpOnly-cookie и обновляется одним запросом.
let refreshHandler: (() => Promise<void>) | null = null
let refreshPromise: Promise<void> | null = null

export function setAccessToken(token: string | null): void {
    accessToken = token
}

// AuthProvider регистрирует здесь обновление токена.
export function setRefreshHandler(handler: (() => Promise<void>) | null): void {
    refreshHandler = handler
}

// Параллельные 401 ждут один общий refresh вместо нескольких запросов.
function refreshSession(): Promise<void> {
    if (!refreshHandler) {
        return Promise.reject(new Error('Session expired'))
    }

    refreshPromise ??= refreshHandler().finally(() => {
        refreshPromise = null
    })

    return refreshPromise
}

async function send(path: string, options: RequestInit): Promise<Response> {
    const headers = new Headers(options.headers)

    // Добавляем JSON Content-Type, если передаём тело запроса.
    if (
        options.body &&
        !headers.has('Content-Type') &&
        !(options.body instanceof FormData)
    ) {
        headers.set('Content-Type', 'application/json')
    }

    // Добавляем JWT только тогда, когда он существует.
    if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`)
    }

    return fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
        credentials: 'include',
    })
}

export async function apiRequest<T>(
    path: string,
    options: RequestInit = {},
    retry = true,
): Promise<T> {
    let response = await send(path, options)

    // Access-токен истёк: молча обновляем сессию и повторяем запрос один раз.
    if (response.status === 401 && retry && refreshHandler) {
        try {
            await refreshSession()
        } catch {
            // Сессия закончилась: AuthProvider сбросит пользователя,
            // а исходная ошибка 401 останется понятной.
            throw new Error('Session expired. Please sign in again.')
        }

        response = await send(path, options)
    }

    if (!response.ok) {
        let message = `HTTP error: ${response.status}`
        let body: unknown = null

        try {
            body = await response.json()
            const errorData = body as { detail?: string }
            message = errorData.detail ?? message
        } catch {
            // Ответ не содержит JSON.
        }

        // Статус и тело нужны экранам, которые реагируют на 429 и resets_at.
        throw Object.assign(new Error(message), { status: response.status, body })
    }

    // Например, logout возвращает HTTP 204 без тела.
    if (response.status === 204) {
        return undefined as T
    }

    return response.json() as Promise<T>
}
