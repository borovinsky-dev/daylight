// Утилиты профиля: возраст и знак зодиака, считаются на клиенте.

// Данные профиля, которые пользователь заполняет сам.
// Логин и email сюда не входят: это данные аккаунта из регистрации (auth).
export interface ProfileData {
    firstName?: string;
    lastName?: string;
    birthDate?: string | null;
    interests: string[];
}

export interface HoroscopeInfo {
    zodiac: string;
    element: 'Fire' | 'Earth' | 'Air' | 'Water';
    emoji: string;
}

// Знаки зодиака по границам дат (без учёта года).
const ZODIAC_SIGNS: {
    sign: string;
    element: HoroscopeInfo['element'];
    emoji: string;
    from: [number, number];
    to: [number, number];
}[] = [
    { sign: 'Capricorn', element: 'Earth', emoji: '♑', from: [12, 22], to: [1, 19] },
    { sign: 'Aquarius', element: 'Air', emoji: '♒', from: [1, 20], to: [2, 18] },
    { sign: 'Pisces', element: 'Water', emoji: '♓', from: [2, 19], to: [3, 20] },
    { sign: 'Aries', element: 'Fire', emoji: '♈', from: [3, 21], to: [4, 19] },
    { sign: 'Taurus', element: 'Earth', emoji: '♉', from: [4, 20], to: [5, 20] },
    { sign: 'Gemini', element: 'Air', emoji: '♊', from: [5, 21], to: [6, 20] },
    { sign: 'Cancer', element: 'Water', emoji: '♋', from: [6, 21], to: [7, 22] },
    { sign: 'Leo', element: 'Fire', emoji: '♌', from: [7, 23], to: [8, 22] },
    { sign: 'Virgo', element: 'Earth', emoji: '♍', from: [8, 23], to: [9, 22] },
    { sign: 'Libra', element: 'Air', emoji: '♎', from: [9, 23], to: [10, 22] },
    { sign: 'Scorpio', element: 'Water', emoji: '♏', from: [10, 23], to: [11, 21] },
    { sign: 'Sagittarius', element: 'Fire', emoji: '♐', from: [11, 22], to: [12, 21] },
];

/** Рассчитывает знак зодиака по дате в формате ISO (YYYY-MM-DD). */
export function getZodiac(birthDate: string): HoroscopeInfo | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
    if (!match) return null;

    const month = Number(match[2]);
    const day = Number(match[3]);

    for (const entry of ZODIAC_SIGNS) {
        const [fromMonth, fromDay] = entry.from;
        const [toMonth, toDay] = entry.to;
        if (month === fromMonth && day >= fromDay) {
            return { zodiac: entry.sign, element: entry.element, emoji: entry.emoji };
        }
        if (month === toMonth && day <= toDay) {
            return { zodiac: entry.sign, element: entry.element, emoji: entry.emoji };
        }
    }

    return null;
}

/** Возраст в полных годах по ISO-строке даты рождения. */
export function getAge(birthDate: string): number | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const today = new Date();
    let age = today.getFullYear() - year;
    const monthDiff = today.getMonth() + 1 - month;
    const dayDiff = today.getDate() - day;
    if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
        age -= 1;
    }

    return age >= 0 && age <= 150 ? age : null;
}

/** Проверяет корректность даты рождения (реальная дата, не в будущем). */
export function isBirthDateValid(birthDate: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
    if (!match) return false;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
        return false;
    }

    const date = new Date(year, month - 1, day);

    // Отсекаем несуществующие даты, например 31 февраля.
    if (date.getMonth() !== month - 1 || date.getDate() !== day) {
        return false;
    }

    return date.getTime() < Date.now();
}
