import { useMemo } from 'react';
import { Box } from '@mui/material';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Прогресс дня: сколько выполнено из активных привычек. */
export interface DayProgress {
    done: number;
    total: number;
}

interface MonthCalendarProps {
    /** Месяц, который показываем (любая дата внутри него). */
    month: Date;
    /** Выбранный день в формате YYYY-MM-DD. */
    selectedDate: string;
    /** Вызывается с YYYY-MM-DD при выборе дня. */
    onSelectDate: (dateKey: string) => void;
    /** Прогресс по дням: рисуется кольцом вокруг числа. */
    progressByDay?: Record<string, DayProgress>;
    todayKey: string;
}

function toKey(year: number, month: number, day: number): string {
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function keyToLabel(dateKey: string): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(new Date(year, month - 1, day));
}

function buildAriaLabel(dateKey: string, progress: DayProgress | undefined): string {
    const label = keyToLabel(dateKey);

    if (!progress || progress.total === 0) {
        return `${label}, no habits`;
    }

    return `${label}, ${progress.done} of ${progress.total} habits done`;
}

// Кольцо прогресса: окружность поверх ячейки, заполненная на долю done/total.
function ProgressRing({ progress, isSelected }: { progress: DayProgress; isSelected: boolean }) {
    const fraction = progress.total > 0 ? progress.done / progress.total : 0;
    // Радиус 16 -> длина окружности ~100.5
    const circumference = 100.5;

    return (
        <Box
            component="svg"
            viewBox="0 0 36 36"
            aria-hidden="true"
            sx={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
            }}
        >
            <circle
                cx="18"
                cy="18"
                r="16"
                fill="none"
                stroke={isSelected ? 'rgba(255, 255, 255, 0.25)' : 'rgba(148, 163, 184, 0.16)'}
                strokeWidth="2.5"
            />
            <circle
                cx="18"
                cy="18"
                r="16"
                fill="none"
                stroke={isSelected ? '#ffffff' : fraction === 1 ? '#34d399' : '#a78bfa'}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={`${fraction * circumference} ${circumference}`}
                transform="rotate(-90 18 18)"
            />
        </Box>
    );
}

// Сетка календаря на месяц: выбор дня, кольцо прогресса по привычкам.
export default function MonthCalendar({
    month,
    selectedDate,
    onSelectDate,
    progressByDay = {},
    todayKey,
}: MonthCalendarProps) {
    const cells = useMemo(() => {
        const year = month.getFullYear();
        const monthIndex = month.getMonth();
        const firstDay = new Date(year, monthIndex, 1);
        const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
        // Понедельник первый: воскресенье у getDay() идёт нулём.
        const leading = (firstDay.getDay() + 6) % 7;

        const result: (string | null)[] = Array.from({ length: leading }, () => null);
        for (let day = 1; day <= daysInMonth; day += 1) {
            result.push(toKey(year, monthIndex, day));
        }
        return result;
    }, [month]);

    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                gap: 0.5,
                textAlign: 'center',
            }}
        >
            {WEEKDAYS.map((day, index) => (
                <Box
                    key={`${day}-${index}`}
                    aria-hidden="true"
                    sx={{ color: '#64748b', fontSize: '0.85rem', fontWeight: 700, pb: 0.5 }}
                >
                    {day}
                </Box>
            ))}

            {cells.map((dateKey, index) => {
                if (dateKey === null) {
                    return <Box key={`empty-${index}`} />;
                }

                const day = Number(dateKey.slice(-2));
                const isSelected = dateKey === selectedDate;
                const isToday = dateKey === todayKey;
                const progress = progressByDay[dateKey];

                return (
                    <Box
                        key={dateKey}
                        component="button"
                        type="button"
                        onClick={() => onSelectDate(dateKey)}
                        aria-label={buildAriaLabel(dateKey, progress)}
                        aria-pressed={isSelected}
                        sx={{
                            position: 'relative',
                            aspectRatio: '1',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            p: 0,
                            borderRadius: 1.5,
                            border: '1px solid',
                            // Сегодня - кольцо, выбранный - заливка
                            borderColor: isSelected
                                ? 'transparent'
                                : isToday
                                  ? 'rgba(96, 165, 250, 0.55)'
                                  : 'transparent',
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                            fontSize: '0.9rem',
                            fontWeight: isSelected || isToday ? 800 : 500,
                            color: isSelected ? '#fff' : '#cbd5e1',
                            background: isSelected
                                ? 'linear-gradient(135deg, #3b82f6, #8b5cf6)'
                                : 'transparent',
                            transition: 'background 0.15s ease',
                            '&:focus-visible': {
                                outline: '2px solid #60a5fa',
                                outlineOffset: 1,
                            },
                            '&:hover': {
                                background: isSelected
                                    ? 'linear-gradient(135deg, #2563eb, #7c3aed)'
                                    : 'rgba(148, 163, 184, 0.12)',
                            },
                        }}
                    >
                        {progress && progress.total > 0 && (
                            <ProgressRing progress={progress} isSelected={isSelected} />
                        )}
                        <Box component="span" sx={{ position: 'relative' }}>
                            {day}
                        </Box>
                    </Box>
                );
            })}
        </Box>
    );
}
