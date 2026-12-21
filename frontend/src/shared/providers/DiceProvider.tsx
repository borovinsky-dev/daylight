import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { useAuth } from './AuthProvider';
import {
    getDiceToday,
    rollDice as rollRequest,
    type DiceRoll,
    type DiceRollResponse,
    type DiceState,
} from '../services/dice';

// Кубик дня: состояние живёт на сервере, здесь только кэш ответа,
// чтобы карточка и топбар видели одни и те же данные.

interface DiceContextType {
    state: DiceState | null;
    lastRoll: DiceRoll | null;
    isLoading: boolean;
    isRolling: boolean;
    roll: () => Promise<DiceRollResponse | null>;
    reload: () => Promise<void>;
}

const DiceContext = createContext<DiceContextType | null>(null);

interface DiceProviderProps {
    children: ReactNode;
}

export function DiceProvider({ children }: DiceProviderProps) {
    const { isAuthenticated, user } = useAuth();

    const [state, setState] = useState<DiceState | null>(null);
    const [lastRoll, setLastRoll] = useState<DiceRoll | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isRolling, setIsRolling] = useState(false);

    // Смена пользователя (включая выход) сбрасывает чужие данные кубика.
    const userIdRef = useRef<string | null>(null);

    const reload = useCallback(async () => {
        setIsLoading(true);
        try {
            const next = await getDiceToday();
            setState(next);
            setLastRoll(next.last_roll);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        const userId = user?.id ?? null;

        if (userIdRef.current !== userId) {
            userIdRef.current = userId;
            setState(null);
            setLastRoll(null);
        }

        if (!isAuthenticated) return;

        void reload().catch(() => {
            // Ошибку показывает карточка, состояние остаётся прежним.
        });
    }, [isAuthenticated, user?.id, reload]);

    const roll = useCallback(async (): Promise<DiceRollResponse | null> => {
        if (isRolling || !state || state.remaining === 0) return null;

        setIsRolling(true);
        try {
            const response = await rollRequest();
            setState(response);
            setLastRoll(response.roll);
            return response;
        } finally {
            setIsRolling(false);
        }
    }, [isRolling, state]);

    const value = useMemo(
        () => ({ state, lastRoll, isLoading, isRolling, roll, reload }),
        [state, lastRoll, isLoading, isRolling, roll, reload],
    );

    return <DiceContext.Provider value={value}>{children}</DiceContext.Provider>;
}

export function useDice(): DiceContextType {
    const context = useContext(DiceContext);

    if (!context) {
        throw new Error('useDice must be used within DiceProvider');
    }

    return context;
}
