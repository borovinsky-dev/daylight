import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Box, Button, IconButton, Typography } from '@mui/material';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { glassCardSx, sectionTitleSx } from '../../../shared/ui/common/layoutStyles';
import MonthCalendar, { type DayProgress } from '../../../shared/ui/common/MonthCalendar';
import { useSelectedDate, toDateKey } from '../../../shared/providers/SelectedDateProvider';
import { useHabitsChanged } from '../../../shared/components/useTodayHabits';
import { getHistory } from '../../../shared/services/habits';

function monthBounds(month: Date): { from: string; to: string } {
    return {
        from: toDateKey(new Date(month.getFullYear(), month.getMonth(), 1)),
        to: toDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0)),
    };
}

// Мини-календарь с прогрессом привычек: данные те же, что на странице Calendar.
export default function CalendarPreview() {
    const navigate = useNavigate();
    const { selectedDate, setSelectedDate } = useSelectedDate();

    const [visibleMonth, setVisibleMonth] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });
    const [progress, setProgress] = useState<Record<string, DayProgress>>({});

    const today = toDateKey(new Date());

    const loadHistory = useCallback(async (month: Date) => {
        const { from, to } = monthBounds(month);
        try {
            const days = await getHistory(from, to);
            setProgress(
                Object.fromEntries(
                    days.map((day) => [day.date, { done: day.done, total: day.total }]),
                ),
            );
        } catch {
            // Плитка молча живёт без индикаторов: ошибки показывает страница Calendar.
            setProgress({});
        }
    }, []);

    useEffect(() => {
        void loadHistory(visibleMonth);
    }, [visibleMonth, loadHistory]);

    // Обновляем кольца, когда привычки меняются в календаре или в топбаре.
    useHabitsChanged(
        useCallback(() => {
            void loadHistory(visibleMonth);
        }, [loadHistory, visibleMonth]),
    );

    const monthLabel = useMemo(
        () =>
            new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
                visibleMonth,
            ),
        [visibleMonth],
    );

    function selectDate(dateKey: string) {
        setSelectedDate(dateKey);
        navigate('/calendar');
    }

    return (
        <Box sx={glassCardSx}>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    mb: 1,
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CalendarMonthRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                    <Typography sx={sectionTitleSx}>{monthLabel}</Typography>
                </Box>

                <Box sx={{ display: 'flex' }}>
                    <IconButton
                        size="small"
                        aria-label="Previous month"
                        onClick={() =>
                            setVisibleMonth(
                                (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1),
                            )
                        }
                        sx={{ color: '#94a3b8' }}
                    >
                        <ChevronLeftRounded fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        aria-label="Next month"
                        onClick={() =>
                            setVisibleMonth(
                                (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1),
                            )
                        }
                        sx={{ color: '#94a3b8' }}
                    >
                        <ChevronRightRounded fontSize="small" />
                    </IconButton>
                </Box>
            </Box>

            <MonthCalendar
                month={visibleMonth}
                selectedDate={selectedDate}
                onSelectDate={selectDate}
                progressByDay={progress}
                todayKey={today}
            />

            <Button
                component={RouterLink}
                to="/calendar"
                size="small"
                sx={{
                    mt: 1.5,
                    alignSelf: 'flex-start',
                    textTransform: 'none',
                    fontWeight: 600,
                    color: '#60a5fa',
                    '&:hover': { background: 'rgba(96, 165, 250, 0.08)' },
                }}
            >
                Open calendar →
            </Button>
        </Box>
    );
}
