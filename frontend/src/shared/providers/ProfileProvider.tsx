import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { isBirthDateValid, type ProfileData } from '../utils/profile';

// Личные данные (имя, дата рождения) пока хранятся на клиенте (localStorage).
// Интересы - на сервере (identity-service), здесь только кэш для мгновенной загрузки.

interface ProfileContextType {
    profile: ProfileData | null;
    isComplete: boolean;
    isLoaded: boolean;
    saveProfile: (data: ProfileData) => void;
    clearProfile: () => void;
}

const ProfileContext = createContext<ProfileContextType | null>(null);

const STORAGE_PREFIX = 'daylight.profile.';

function storageKey(userKey: string): string {
    return `${STORAGE_PREFIX}${userKey}`;
}

function readProfile(userKey: string): ProfileData | null {
    try {
        const raw = localStorage.getItem(storageKey(userKey));
        return raw ? (JSON.parse(raw) as ProfileData) : null;
    } catch {
        return null;
    }
}

function writeProfile(userKey: string, data: ProfileData): void {
    try {
        localStorage.setItem(storageKey(userKey), JSON.stringify(data));
    } catch {
        // Хранилище недоступно (приватный режим): профиль живёт до перезагрузки.
    }
}

interface ProfileProviderProps {
    children: ReactNode;
}

export function ProfileProvider({ children }: ProfileProviderProps) {
    const { user, updateInterests } = useAuth();
    const userKey = user?.id ?? null;
    const serverInterestsKey = (user?.interests ?? []).join(',');

    const [profile, setProfile] = useState<ProfileData | null>(null);
    const [isLoaded, setIsLoaded] = useState(false);

    // Подгружаем кэш профиля при входе пользователя.
    useEffect(() => {
        if (!userKey) {
            setProfile(null);
            setIsLoaded(true);
            return;
        }

        setProfile(readProfile(userKey));
        setIsLoaded(true);
    }, [userKey]);

    // Интересы: источник правды - сервер. Локальный кэш только для
    // мгновенной загрузки, плюс одноразовая миграция старых локальных данных.
    // Зависимости - стабильные ключи, а не объекты: иначе эффект зациклится.
    useEffect(() => {
        if (!userKey) {
            return;
        }

        const cached = readProfile(userKey);
        const serverInterests = serverInterestsKey
            ? serverInterestsKey.split(',')
            : [];

        // На сервере пусто, а локально есть старые интересы: отправляем их на сервер.
        if (serverInterests.length === 0 && cached?.interests?.length) {
            void updateInterests(cached.interests).catch(() => {
                // Не удалось: локальная копия останется до следующей попытки.
            });
            return;
        }

        // Сервер - источник правды: обновляем локальную копию и чистим лишнее.
        const merged: ProfileData = {
            ...(cached ?? {}),
            interests: serverInterests,
        };
        writeProfile(userKey, merged);
        setProfile((current) =>
            current ? { ...current, interests: serverInterests } : merged,
        );
    }, [userKey, serverInterestsKey, updateInterests]);

    const saveProfile = useCallback(
        (data: ProfileData) => {
            if (!userKey) return;
            writeProfile(userKey, data);
            setProfile(data);
        },
        [userKey],
    );

    const clearProfile = useCallback(() => {
        if (userKey) {
            try {
                localStorage.removeItem(storageKey(userKey));
            } catch {
                // ignore
            }
        }
        setProfile(null);
    }, [userKey]);

    const isComplete = useMemo(
        () => Boolean(profile?.birthDate && isBirthDateValid(profile.birthDate)),
        [profile],
    );

    const value: ProfileContextType = {
        profile,
        isComplete,
        isLoaded,
        saveProfile,
        clearProfile,
    };

    return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextType {
    const context = useContext(ProfileContext);

    if (!context) {
        throw new Error('useProfile must be used within ProfileProvider');
    }

    return context;
}
