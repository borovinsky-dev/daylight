
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react'

import {
    login as loginRequest,
    logout as logoutRequest,
    refresh as refreshRequest,
    register as registerRequest,
    updateAccount as updateAccountRequest,
    updateInterests as updateInterestsRequest,
    type AccountUpdateData,
    type LoginData,
    type RegisterData,
    type User,
} from '../services/auth'
import { setRefreshHandler } from '../services/api'

interface AuthContextType {
    user: User | null
    isAuthenticated: boolean
    isLoading: boolean
    login: (data: LoginData) => Promise<void>
    register: (data: RegisterData) => Promise<User>
    updateAccount: (data: AccountUpdateData) => Promise<void>
    updateInterests: (interests: string[]) => Promise<void>
    logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

interface AuthProviderProps {
    children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
    const [user, setUser] = useState<User | null>(null)
    const [isLoading, setIsLoading] = useState(true)

    const initialized = useRef(false)

    // Восстанавливаем сессию при запуске приложения.
    useEffect(() => {
        if (initialized.current) return

        initialized.current = true

        async function initializeAuth() {
            try {
                const currentUser = await refreshRequest()
                setUser(currentUser)
            } catch {
                setUser(null)
            } finally {
                setIsLoading(false)
            }
        }

        void initializeAuth()
    }, [])

    // Авто-refresh: api.ts продлевает сессию при 401 и повторяет запрос.
    useEffect(() => {
        setRefreshHandler(async () => {
            try {
                setUser(await refreshRequest())
            } catch (refreshError) {
                setUser(null)
                throw refreshError
            }
        })

        return () => setRefreshHandler(null)
    }, [])

    // Авторизация.
    const login = useCallback(async (data: LoginData) => {
        const currentUser = await loginRequest(data)
        setUser(currentUser)
    }, [])

    // Регистрация.
    const register = useCallback(async (data: RegisterData) => {
        return registerRequest(data)
    }, [])

    // Изменение данных аккаунта (username, email).
    const updateAccount = useCallback(async (data: AccountUpdateData) => {
        const updatedUser = await updateAccountRequest(data)
        setUser(updatedUser)
    }, [])

    // Интересы: главный источник для новостей и профиля.
    const updateInterests = useCallback(async (interests: string[]) => {
        const updatedUser = await updateInterestsRequest(interests)
        setUser(updatedUser)
    }, [])

    // Выход.
    const logout = useCallback(async () => {
        try {
            await logoutRequest()
        } finally {
            setUser(null)
        }
    }, [])

    const value: AuthContextType = {
        user,
        isAuthenticated: user !== null,
        isLoading,
        login,
        register,
        updateAccount,
        updateInterests,
        logout,
    }

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}

// Хук для доступа к состоянию авторизации.
export function useAuth(): AuthContextType {
    const context = useContext(AuthContext)

    if (!context) {
        throw new Error('useAuth must be used within AuthProvider')
    }

    return context
}
