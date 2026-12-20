import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type ReactNode,
} from 'react'

/** Дата в формате YYYY-MM-DD (локальный день пользователя). */
export function toDateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

interface SelectedDateContextType {
    // Хранится строкой YYYY-MM-DD, а не Date: так проще сравнивать и отправлять.
    selectedDate: string
    setSelectedDate: (date: string) => void
    resetToToday: () => void
}

const SelectedDateContext = createContext<SelectedDateContextType | null>(null)

// Общий выбранный день: его будут читать календарь, гороскоп, Таро и кубик.
export function SelectedDateProvider({ children }: { children: ReactNode }) {
    const [selectedDate, setSelectedDate] = useState(() => toDateKey(new Date()))

    const resetToToday = useCallback(() => setSelectedDate(toDateKey(new Date())), [])

    const value = useMemo(
        () => ({ selectedDate, setSelectedDate, resetToToday }),
        [selectedDate, resetToToday],
    )

    return (
        <SelectedDateContext.Provider value={value}>
            {children}
        </SelectedDateContext.Provider>
    )
}

export function useSelectedDate(): SelectedDateContextType {
    const context = useContext(SelectedDateContext)

    if (!context) {
        throw new Error('useSelectedDate must be used within SelectedDateProvider')
    }

    return context
}
