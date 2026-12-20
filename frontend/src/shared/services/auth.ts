import { apiRequest, setAccessToken } from './api'

export interface User {
    id: string
    email: string
    username: string
    interests: string[]
}

export interface TokenResponse {
    access_token: string
    expires_in: number
    user: User
}

export interface RegisterData {
    email: string
    username: string
    password: string
}

export interface LoginData {
    email: string
    password: string
}

export interface AccountUpdateData {
    username?: string
    email?: string
    interests?: string[]
}

export async function updateAccount(data: AccountUpdateData): Promise<User> {
    return apiRequest<User>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(data),
    })
}

// Допустимые интересы: список живёт на бэкенде в одном месте.
export async function getInterests(): Promise<string[]> {
    return apiRequest<string[]>('/auth/interests')
}

// null означает «не менять», [] очищает интересы.
export async function updateInterests(interests: string[]): Promise<User> {
    return updateAccount({ interests })
}


export async function register(data: RegisterData): Promise<User> {
    return apiRequest<User>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
    })
}

export async function login(data: LoginData): Promise<User> {
    // retry = false: неверный пароль не должен запускать авто-refresh.
    const result = await apiRequest<TokenResponse>(
        '/auth/login',
        {
            method: 'POST',
            body: JSON.stringify(data),
        },
        false,
    )

    setAccessToken(result.access_token)

    return result.user
}

export async function refresh(): Promise<User> {
    // retry = false: истёкший refresh-токен не должен запускать обновление по кругу.
    const result = await apiRequest<TokenResponse>(
        '/auth/refresh',
        { method: 'POST' },
        false,
    )

    setAccessToken(result.access_token)

    return result.user
}

export async function logout(): Promise<void> {
    try {
        await apiRequest<void>('/auth/logout', {
            method: 'POST',
        })
    } finally {
        setAccessToken(null)
    }
}
