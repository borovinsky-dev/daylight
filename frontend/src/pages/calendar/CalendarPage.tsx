import { useCallback, useEffect, useMemo, useState, type SyntheticEvent } from 'react';
import {
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    IconButton,
    MenuItem,
    Skeleton,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import ChevronLeftRounded from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined';
import EditRounded from '@mui/icons-material/EditRounded';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import TodayRounded from '@mui/icons-material/TodayRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import MonthCalendar, { type DayProgress } from '../../shared/ui/common/MonthCalendar';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../shared/ui/common/layoutStyles';
import { useSelectedDate, toDateKey } from '../../shared/providers/SelectedDateProvider';
import { notifyHabitsChanged, useHabitsChanged } from '../../shared/components/useTodayHabits';
import {
    HABIT_CATEGORIES,
    archiveHabit,
    createHabit,
    getHabits,
    getHistory,
    setMark,
    updateHabit,
    type Habit,
    type HabitCategory,
} from '../../shared/services/habits';

const CATEGORY_COLORS: Record<HabitCategory, string> = {
    sport: '#f2a33a',
    health: '#34d399',
    technology: '#60a5fa',
    science: '#a78bfa',
    culture: '#f472b6',
    education: '#facc15',
    finance: '#22d3ee',
    nature: '#4ade80',
    creativity: '#fb7185',
    social: '#c084fc',
    career: '#38bdf8',
    mindfulness: '#a3e635',
    travel: '#fdba74',
    cooking: '#e879f9',
};

// Готовые привычки для пустого состояния: одно нажатие.
const QUICK_HABITS: { name: string; category: HabitCategory }[] = [
    { name: 'Walk 20 minutes', category: 'sport' },
    { name: 'Read 20 pages', category: 'culture' },
    { name: 'Drink water', category: 'health' },
    { name: 'Learn something new', category: 'science' },
];

function monthBounds(month: Date): { from: string; to: string } {
    const from = new Date(month.getFullYear(), month.getMonth(), 1);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    return { from: toDateKey(from), to: toDateKey(to) };
}

function formatDayLabel(dateKey: string): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(new Date(year, month - 1, day));
}

// Даты по выбранный день включительно, на days вперёд: для подписей недели.
function lastWeekLabels(dateKey: string, days: number): string[] {
    const [year, month, day] = dateKey.split('-').map(Number);
    return Array.from({ length: days }, (_, index) => {
        const current = new Date(year, month - 1, day - (days - 1 - index));
        return `${current.getMonth() + 1}/${current.getDate()}`;
    });
}

// Состояние одной карточки привычки (отметка/редактирование/архив).
interface HabitRowProps {
    habit: Habit;
    date: string;
    isPending: boolean;
    error: string | null;
    onToggle: (habit: Habit) => void;
    onRename: (habit: Habit, name: string) => void;
    onCategory: (habit: Habit, category: HabitCategory | null) => void;
    onArchive: (habit: Habit) => void;
}

function HabitRow({
    habit,
    date,
    isPending,
    error,
    onToggle,
    onRename,
    onCategory,
    onArchive,
}: HabitRowProps) {
    const [isEditing, setIsEditing] = useState(false);
    const [draftName, setDraftName] = useState(habit.name);
    const [draftCategory, setDraftCategory] = useState<HabitCategory | ''>(
        habit.category ?? '',
    );

    useEffect(() => {
        // Синхронизация после ответа сервера.
        setDraftName(habit.name);
        setDraftCategory(habit.category ?? '');
    }, [habit.name, habit.category]);

    function save() {
        const name = draftName.trim();
        if (name && name !== habit.name) onRename(habit, name);
        const category = draftCategory === '' ? null : draftCategory;
        if (category !== habit.category) onCategory(habit, category);
        setIsEditing(false);
    }

    const weekLabels = useMemo(
        () => lastWeekLabels(date, habit.week.length),
        [habit.week.length, date],
    );

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                p: 1.25,
                borderRadius: 2.5,
                border: '1px solid',
                borderColor: habit.done
                    ? 'rgba(96, 165, 250, 0.45)'
                    : 'rgba(148, 163, 184, 0.14)',
                background: habit.done
                    ? 'rgba(59, 130, 246, 0.12)'
                    : 'rgba(148, 163, 184, 0.04)',
                transition: 'all 0.2s ease',
                flexWrap: 'wrap',
            }}
        >
            <Checkbox
                checked={habit.done}
                disabled={isPending}
                onChange={() => onToggle(habit)}
                slotProps={{
                    input: {
                        'aria-checked': habit.done,
                        'aria-label': `${habit.done ? 'Mark as not done' : 'Mark as done'}: ${habit.name}`,
                    },
                }}
                size="small"
                sx={{
                    color: '#64748b',
                    '&.Mui-checked': { color: '#60a5fa' },
                    p: 0.5,
                }}
            />

            {isEditing ? (
                <>
                    <TextField
                        value={draftName}
                        onChange={(event) => setDraftName(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') save();
                            if (event.key === 'Escape') setIsEditing(false);
                        }}
                        size="small"
                        autoFocus
                        slotProps={{ htmlInput: { maxLength: 60, 'aria-label': 'Habit name' } }}
                        sx={{ flexGrow: 1, minWidth: 140 }}
                    />
                    <TextField
                        select
                        value={draftCategory}
                        onChange={(event) =>
                            setDraftCategory(event.target.value as HabitCategory | '')
                        }
                        size="small"
                        slotProps={{ htmlInput: { 'aria-label': 'Habit category' } }}
                        sx={{ width: 130 }}
                    >
                        <MenuItem value="">No category</MenuItem>
                        {HABIT_CATEGORIES.map((category) => (
                            <MenuItem key={category} value={category}>
                                {category}
                            </MenuItem>
                        ))}
                    </TextField>
                    <IconButton
                        onClick={save}
                        size="small"
                        aria-label={`Save "${habit.name}"`}
                        sx={{ color: '#34d399' }}
                    >
                        <CheckRounded fontSize="small" />
                    </IconButton>
                    <IconButton
                        onClick={() => setIsEditing(false)}
                        size="small"
                        aria-label="Cancel editing"
                        sx={{ color: '#94a3b8' }}
                    >
                        <CloseRounded fontSize="small" />
                    </IconButton>
                </>
            ) : (
                <>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography
                            sx={{
                                fontSize: '0.88rem',
                                fontWeight: 600,
                                textDecoration: habit.done ? 'line-through' : 'none',
                                color: habit.done ? '#94a3b8' : '#f1f5f9',
                            }}
                        >
                            {habit.name}
                        </Typography>
                        {habit.category && (
                            <Chip
                                label={habit.category}
                                size="small"
                                sx={{
                                    mt: 0.5,
                                    height: 18,
                                    fontSize: '0.65rem',
                                    color: CATEGORY_COLORS[habit.category],
                                    background: 'rgba(148, 163, 184, 0.1)',
                                }}
                            />
                        )}
                    </Box>

                    {/* Последние 7 дней */}
                    <Box
                        aria-hidden="true"
                        sx={{ display: 'flex', gap: '3px', alignItems: 'center' }}
                    >
                        {habit.week.map((done, index) => (
                            <Tooltip key={index} title={weekLabels[index]}>
                                <Box
                                    sx={{
                                        width: 10,
                                        height: 18,
                                        borderRadius: 0.75,
                                        background: done
                                            ? 'linear-gradient(180deg, #3b82f6, #8b5cf6)'
                                            : 'rgba(148, 163, 184, 0.12)',
                                    }}
                                />
                            </Tooltip>
                        ))}
                    </Box>

                    {habit.streak > 0 && (
                        <Tooltip title="Current streak">
                            <Chip
                                icon={
                                    <LocalFireDepartmentRounded
                                        sx={{ fontSize: '14px !important' }}
                                    />
                                }
                                label={habit.streak}
                                size="small"
                                sx={{
                                    height: 22,
                                    fontSize: '0.7rem',
                                    color: '#f2a33a',
                                    background: 'rgba(242, 163, 58, 0.12)',
                                    '& .MuiChip-icon': { color: '#f2a33a' },
                                }}
                            />
                        </Tooltip>
                    )}

                    <Tooltip title="Rename or change category">
                        <IconButton
                            onClick={() => setIsEditing(true)}
                            aria-label={`Edit "${habit.name}"`}
                            size="small"
                            sx={{ color: '#64748b', '&:hover': { color: '#60a5fa' } }}
                        >
                            <EditRounded fontSize="small" />
                        </IconButton>
                    </Tooltip>

                    <Tooltip title="Archive habit">
                        <IconButton
                            onClick={() => onArchive(habit)}
                            aria-label={`Archive "${habit.name}"`}
                            size="small"
                            sx={{ color: '#64748b', '&:hover': { color: '#f87171' } }}
                        >
                            <ArchiveOutlined fontSize="small" />
                        </IconButton>
                    </Tooltip>
                </>
            )}

            {error && (
                <Typography
                    role="alert"
                    sx={{ width: '100%', fontSize: '0.72rem', color: '#f87171' }}
                >
                    {error}
                </Typography>
            )}
        </Box>
    );
}

// Calendar + Habits: данные из calendar-service через api-gateway.
export default function CalendarPage() {
    const { selectedDate, setSelectedDate, resetToToday } = useSelectedDate();

    const [visibleMonth, setVisibleMonth] = useState(() => {
        const [year, month] = selectedDate.split('-').map(Number);
        return new Date(year, month - 1, 1);
    });

    const [habits, setHabits] = useState<Habit[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    const [history, setHistory] = useState<Record<string, DayProgress>>({});
    const [historyError, setHistoryError] = useState<string | null>(null);

    // habitId -> запрос отметки идёт (повторные нажатия блокируются)
    const [pendingIds, setPendingIds] = useState<string[]>([]);
    const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

    const [newHabit, setNewHabit] = useState('');
    const [newCategory, setNewCategory] = useState<HabitCategory | ''>('');
    const [isCreating, setIsCreating] = useState(false);
    const [createError, setCreateError] = useState<string | null>(null);

    const today = toDateKey(new Date());

    // ── Загрузка привычек выбранного дня ──────────────────────────────────
    // silent: обновление по событию, без скелетона и сброса уже показанного.
    const loadHabits = useCallback(async (date: string, options?: { silent?: boolean }) => {
        if (!options?.silent) setIsLoading(true);
        setLoadError(null);
        try {
            setHabits(await getHabits(date));
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : 'Could not load habits.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadHabits(selectedDate);
    }, [selectedDate, loadHabits]);

    // ── История месяца ────────────────────────────────────────────────────
    const loadHistory = useCallback(async (month: Date) => {
        setHistoryError(null);
        const { from, to } = monthBounds(month);
        try {
            const days = await getHistory(from, to);
            setHistory(
                Object.fromEntries(
                    days.map((day) => [day.date, { done: day.done, total: day.total }]),
                ),
            );
        } catch (error) {
            // Календарь остаётся рабочим без индикаторов.
            setHistoryError(
                error instanceof Error ? error.message : 'Could not load the month history.',
            );
        }
    }, []);

    useEffect(() => {
        void loadHistory(visibleMonth);
    }, [visibleMonth, loadHistory]);

    // Тихая перезагрузка по событию из топбара (без скелетона и сброса дня).
    useHabitsChanged(
        useCallback(() => {
            void loadHabits(selectedDate, { silent: true });
            void loadHistory(visibleMonth);
        }, [loadHabits, loadHistory, selectedDate, visibleMonth]),
    );

    // ── Действия с отметками ───────────────────────────────────────────────
    async function toggleHabit(habit: Habit) {
        // Пока запрос идёт, повторные нажатия игнорируются: гонки нет.
        if (pendingIds.includes(habit.id)) return;

        const nextDone = !habit.done;
        setPendingIds((prev) => [...prev, habit.id]);
        setRowErrors((prev) => {
            const next = { ...prev };
            delete next[habit.id];
            return next;
        });

        // Оптимистично меняем состояние.
        setHabits((prev) =>
            prev.map((item) =>
                item.id === habit.id ? { ...item, done: nextDone } : item,
            ),
        );

        try {
            const result = await setMark(habit.id, selectedDate, nextDone);
            setHabits((prev) =>
                prev.map((item) => (item.id === habit.id ? result.habit : item)),
            );
            setHistory((prev) => ({ ...prev, [result.day.date]: result.day }));
            // Капсула в топбаре подхватит изменение.
            notifyHabitsChanged();
        } catch (error) {
            // Откат с сообщением.
            setHabits((prev) =>
                prev.map((item) =>
                    item.id === habit.id ? { ...item, done: habit.done } : item,
                ),
            );
            setRowErrors((prev) => ({
                ...prev,
                [habit.id]: error instanceof Error ? error.message : 'Could not update.',
            }));
        } finally {
            setPendingIds((prev) => prev.filter((id) => id !== habit.id));
        }
    }

    // ── Создание ──────────────────────────────────────────────────────────
    async function create(name: string, category: HabitCategory | null) {
        setIsCreating(true);
        setCreateError(null);
        try {
            await createHabit({
                name,
                category,
                start_date: selectedDate,
            });
            setNewHabit('');
            setNewCategory('');
            await loadHabits(selectedDate);
            await loadHistory(visibleMonth);
            notifyHabitsChanged();
        } catch (error) {
            setCreateError(error instanceof Error ? error.message : 'Could not create the habit.');
        } finally {
            setIsCreating(false);
        }
    }

    function handleAdd(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!newHabit.trim() || isCreating) return;
        void create(newHabit, newCategory === '' ? null : newCategory);
    }

    // ── Редактирование/архив ──────────────────────────────────────────────
    async function rename(habit: Habit, name: string) {
        try {
            const updated = await updateHabit(habit.id, { name });
            setHabits((prev) => prev.map((item) => (item.id === habit.id ? updated : item)));
            notifyHabitsChanged();
        } catch (error) {
            setRowErrors((prev) => ({
                ...prev,
                [habit.id]: error instanceof Error ? error.message : 'Could not rename.',
            }));
        }
    }

    async function changeCategory(habit: Habit, category: HabitCategory | null) {
        try {
            const updated = await updateHabit(habit.id, { category });
            setHabits((prev) => prev.map((item) => (item.id === habit.id ? updated : item)));
            notifyHabitsChanged();
        } catch (error) {
            setRowErrors((prev) => ({
                ...prev,
                [habit.id]: error instanceof Error ? error.message : 'Could not update.',
            }));
        }
    }

    async function archive(habit: Habit) {
        try {
            await archiveHabit(habit.id, selectedDate);
            setHabits((prev) => prev.filter((item) => item.id !== habit.id));
            await loadHistory(visibleMonth);
            notifyHabitsChanged();
        } catch (error) {
            setRowErrors((prev) => ({
                ...prev,
                [habit.id]: error instanceof Error ? error.message : 'Could not archive.',
            }));
        }
    }

    // ── Навигация ─────────────────────────────────────────────────────────
    function shiftMonth(delta: number) {
        setVisibleMonth(
            (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1),
        );
    }

    function selectDate(dateKey: string) {
        setSelectedDate(dateKey);
        const [year, month] = dateKey.split('-').map(Number);
        setVisibleMonth((prev) =>
            prev.getFullYear() === year && prev.getMonth() === month - 1
                ? prev
                : new Date(year, month - 1, 1),
        );
    }

    const monthLabel = useMemo(
        () =>
            new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
                visibleMonth,
            ),
        [visibleMonth],
    );

    const doneCount = habits.filter((habit) => habit.done).length;

    return (
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <CalendarMonthRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                <Typography sx={sectionTitleSx}>Calendar & habits</Typography>
            </Box>

            <Box
                sx={{
                    display: 'grid',
                    gap: 1.5,
                    // Узкий экран: сначала календарь, потом привычки.
                    gridTemplateColumns: { xs: '1fr', lg: 'minmax(320px, 5fr) 7fr' },
                    alignItems: 'start',
                }}
            >
                {/* Календарь месяца */}
                <Box sx={glassCardSx}>
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            mb: 1,
                        }}
                    >
                        <IconButton
                            size="small"
                            onClick={() => shiftMonth(-1)}
                            aria-label="Previous month"
                            sx={{ color: '#94a3b8' }}
                        >
                            <ChevronLeftRounded fontSize="small" />
                        </IconButton>

                        <Typography sx={{ fontWeight: 700, fontSize: '0.92rem' }}>
                            {monthLabel}
                        </Typography>

                        <IconButton
                            size="small"
                            onClick={() => shiftMonth(1)}
                            aria-label="Next month"
                            sx={{ color: '#94a3b8' }}
                        >
                            <ChevronRightRounded fontSize="small" />
                        </IconButton>
                    </Box>

                    <MonthCalendar
                        month={visibleMonth}
                        selectedDate={selectedDate}
                        onSelectDate={selectDate}
                        progressByDay={history}
                        todayKey={today}
                    />

                    {historyError ? (
                        <Box
                            role="alert"
                            sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.5 }}
                        >
                            <Typography sx={{ ...mutedTextSx, fontSize: '0.75rem', color: '#f87171' }}>
                                {historyError}
                            </Typography>
                            <Button size="small" onClick={() => void loadHistory(visibleMonth)}>
                                Try again
                            </Button>
                        </Box>
                    ) : (
                        <Box
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                mt: 1.5,
                                pt: 1.5,
                                borderTop: '1px solid rgba(148, 163, 184, 0.12)',
                            }}
                        >
                            <Button
                                size="small"
                                startIcon={<TodayRounded fontSize="small" />}
                                onClick={() => {
                                    resetToToday();
                                    const now = new Date();
                                    setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                                }}
                                sx={{
                                    textTransform: 'none',
                                    fontWeight: 600,
                                    color: '#60a5fa',
                                    '&:hover': { background: 'rgba(96, 165, 250, 0.08)' },
                                }}
                            >
                                Today
                            </Button>

                            <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem' }}>
                                The ring shows how many habits you completed each day.
                            </Typography>
                        </Box>
                    )}
                </Box>

                {/* Привычки на выбранный день */}
                <Box sx={glassCardSx}>
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                            mb: 1.5,
                            flexWrap: 'wrap',
                        }}
                    >
                        <Box>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.95rem' }}>
                                {formatDayLabel(selectedDate)}
                            </Typography>
                            <Typography sx={{ ...mutedTextSx, fontSize: '0.75rem' }}>
                                {habits.length === 0
                                    ? 'No habits yet'
                                    : `${doneCount} of ${habits.length} done`}
                            </Typography>
                        </Box>

                        <Chip
                            label={selectedDate === today ? 'Today' : selectedDate}
                            size="small"
                            sx={{
                                fontSize: '0.7rem',
                                color: selectedDate === today ? '#fff' : '#94a3b8',
                                background:
                                    selectedDate === today
                                        ? 'linear-gradient(100deg, #3b82f6, #8b5cf6)'
                                        : 'rgba(148, 163, 184, 0.1)',
                            }}
                        />
                    </Box>

                    {/* Добавление привычки */}
                    <Box component="form" onSubmit={handleAdd} sx={{ mb: 2 }}>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <TextField
                                value={newHabit}
                                onChange={(event) => setNewHabit(event.target.value)}
                                placeholder="New habit, e.g. Read 20 pages"
                                size="small"
                                fullWidth
                                slotProps={{ htmlInput: { maxLength: 60, 'aria-label': 'New habit name' } }}
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        borderRadius: 2.5,
                                        '& fieldset': { borderColor: 'rgba(148, 163, 184, 0.2)' },
                                        '&:hover fieldset': {
                                            borderColor: 'rgba(96, 165, 250, 0.55)',
                                        },
                                    },
                                }}
                            />
                            <Button
                                type="submit"
                                variant="contained"
                                aria-label="Add habit"
                                disabled={!newHabit.trim() || isCreating}
                                sx={{
                                    minWidth: 44,
                                    px: 1.5,
                                    borderRadius: 2.5,
                                    color: '#fff',
                                    background: 'linear-gradient(100deg, #3b82f6, #8b5cf6)',
                                    '&:hover': {
                                        background: 'linear-gradient(100deg, #2563eb, #7c3aed)',
                                    },
                                }}
                            >
                                {isCreating ? <CircularProgress size={18} /> : <AddRounded />}
                            </Button>
                        </Box>

                        {/* Категория чипами (необязательна) */}
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                            {HABIT_CATEGORIES.map((category) => {
                                const isSelected = newCategory === category;
                                return (
                                    <Chip
                                        key={category}
                                        label={category}
                                        size="small"
                                        onClick={() =>
                                            setNewCategory(isSelected ? '' : category)
                                        }
                                        aria-pressed={isSelected}
                                        sx={{
                                            fontSize: '0.7rem',
                                            fontWeight: 600,
                                            color: isSelected ? '#fff' : '#94a3b8',
                                            background: isSelected
                                                ? `${CATEGORY_COLORS[category]}33`
                                                : 'rgba(148, 163, 184, 0.08)',
                                            border: '1px solid',
                                            borderColor: isSelected
                                                ? CATEGORY_COLORS[category]
                                                : 'rgba(148, 163, 184, 0.2)',
                                        }}
                                    />
                                );
                            })}
                        </Box>

                        {createError && (
                            <Typography
                                role="alert"
                                sx={{ mt: 1, fontSize: '0.75rem', color: '#f87171' }}
                            >
                                {createError}
                            </Typography>
                        )}
                    </Box>

                    {isLoading ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            {[0, 1, 2].map((index) => (
                                <Skeleton
                                    key={index}
                                    variant="rounded"
                                    height={64}
                                    sx={{ borderRadius: 2.5 }}
                                />
                            ))}
                        </Box>
                    ) : loadError ? (
                        <Box sx={{ py: 2, textAlign: 'center' }}>
                            <Typography sx={{ ...mutedTextSx, color: '#f87171' }}>
                                {loadError}
                            </Typography>
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => void loadHabits(selectedDate)}
                                sx={{ mt: 1 }}
                            >
                                Try again
                            </Button>
                        </Box>
                    ) : habits.length === 0 ? (
                        <Box>
                            <Typography sx={{ ...mutedTextSx, fontSize: '0.85rem', mb: 1.5 }}>
                                No habits for this day. Add your first one above, or start with
                                one of these:
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                {QUICK_HABITS.map((quick) => (
                                    <Chip
                                        key={quick.name}
                                        label={quick.name}
                                        onClick={() => void create(quick.name, quick.category)}
                                        disabled={isCreating}
                                        icon={<AddRounded sx={{ fontSize: '14px !important' }} />}
                                        sx={{
                                            color: '#cbd5e1',
                                            background: 'rgba(148, 163, 184, 0.08)',
                                            border: '1px solid rgba(148, 163, 184, 0.2)',
                                            '&:hover': {
                                                background: 'rgba(96, 165, 250, 0.12)',
                                                borderColor: 'rgba(96, 165, 250, 0.45)',
                                            },
                                        }}
                                    />
                                ))}
                            </Box>
                        </Box>
                    ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            {habits.map((habit) => (
                                <HabitRow
                                    key={habit.id}
                                    habit={habit}
                                    date={selectedDate}
                                    isPending={pendingIds.includes(habit.id)}
                                    error={rowErrors[habit.id] ?? null}
                                    onToggle={(current) => void toggleHabit(current)}
                                    onRename={(current, name) => void rename(current, name)}
                                    onCategory={(current, category) =>
                                        void changeCategory(current, category)
                                    }
                                    onArchive={(current) => void archive(current)}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    );
}
