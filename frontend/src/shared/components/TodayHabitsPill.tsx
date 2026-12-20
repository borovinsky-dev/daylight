import { useState, type MouseEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Box, ButtonBase, IconButton, Popover, Skeleton, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import { mutedTextSx } from '../ui/common/layoutStyles';
import { useTodayHabits } from './useTodayHabits';

const ACCENT = '#60a5fa';
const DONE = '#34d399';
const TRACK = 'rgba(148, 163, 184, 0.22)';
const BORDER = '1px solid rgba(148, 163, 184, 0.14)';

interface ProgressRingProps {
    done: number;
    total: number;
    // Подпись в центре кольца (на узких экранах, где нет текста).
    caption?: string;
}

function ProgressRing({ done, total, caption }: ProgressRingProps) {
    const radius = 14;
    const circumference = 2 * Math.PI * radius;
    const filled = total > 0 ? (done / total) * circumference : 0;
    const complete = total > 0 && done === total;

    return (
        <Box aria-hidden="true" sx={{ position: 'relative', width: 36, height: 36, flexShrink: 0 }}>
            <svg width="36" height="36" viewBox="0 0 36 36">
                <circle
                    cx="18"
                    cy="18"
                    r={radius}
                    fill="none"
                    stroke={TRACK}
                    strokeWidth="3.5"
                    strokeDasharray={total > 0 ? undefined : '2 5'}
                />
                {filled > 0 && (
                    <circle
                        cx="18"
                        cy="18"
                        r={radius}
                        fill="none"
                        stroke={complete ? DONE : ACCENT}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={`${filled} ${circumference}`}
                        transform="rotate(-90 18 18)"
                        style={{ transition: 'stroke-dasharray 0.5s ease, stroke 0.3s ease' }}
                    />
                )}
            </svg>
            {caption && (
                <Typography
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.6rem',
                        fontWeight: 700,
                        color: '#e2e8f0',
                        fontVariantNumeric: 'tabular-nums',
                    }}
                >
                    {caption}
                </Typography>
            )}
        </Box>
    );
}

interface TodayHabitsPillProps {
    // Сегодняшний день пользователя, YYYY-MM-DD (не выбранный в календаре).
    date: string;
}

// Капсула в верхней панели: ближайшая невыполненная привычка на сегодня,
// отметка в один клик и список всех привычек дня во всплывающем окне.
export default function TodayHabitsPill({ date }: TodayHabitsPillProps) {
    const navigate = useNavigate();
    const { habits, status, pendingIds, actionError, toggle, reload } = useTodayHabits(date);
    const [open, setOpen] = useState(false);
    // Якорь поповера: элемент контейнера, известен только после клика.
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);

    const total = habits.length;
    const doneCount = habits.filter((habit) => habit.done).length;
    const next = habits.find((habit) => !habit.done);
    const complete = status === 'ready' && total > 0 && !next;

    let label = 'Today';
    let name = '';
    if (status === 'error') {
        label = 'Habits';
        name = "Couldn't load";
    } else if (total === 0) {
        name = 'Add your first habit';
    } else if (complete) {
        label = `Today · ${doneCount} of ${total}`;
        name = 'All done for today';
    } else {
        label = `Next up · ${doneCount} of ${total} done`;
        name = next?.name ?? '';
    }

    function handleQuickAction(event: MouseEvent) {
        event.stopPropagation();
        if (status === 'error') void reload();
        else if (total === 0) navigate('/calendar');
        else if (next) void toggle(next.id);
    }

    const quickLabel =
        status === 'error'
            ? 'Try loading habits again'
            : total === 0
              ? 'Add a habit'
              : `Mark "${next?.name}" as done`;

    const QuickIcon = status === 'error' ? ReplayRounded : total === 0 ? AddRounded : CheckRounded;

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                minWidth: 0,
                flexShrink: { xs: 0, sm: 1 },
                ml: { xs: 0.5, sm: 1.5 },
                maxWidth: { sm: 340, md: 380 },
                borderRadius: 999,
                background: 'rgba(148, 163, 184, 0.08)',
                border: BORDER,
                transition: 'border-color 0.2s ease',
                '&:hover': { borderColor: 'rgba(148, 163, 184, 0.26)' },
            }}
        >
            <ButtonBase
                onClick={(event) => {
                    setAnchor(event.currentTarget);
                    setOpen(true);
                }}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-label="Today's habits"
                sx={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: 1.25,
                    py: 0.5,
                    pl: 0.75,
                    pr: { xs: 0.75, sm: 1 },
                    borderRadius: 999,
                    textAlign: 'left',
                }}
            >
                <ProgressRing
                    done={doneCount}
                    total={total}
                    caption={total > 0 ? `${doneCount}/${total}` : undefined}
                />

                <Box sx={{ display: { xs: 'none', sm: 'block' }, minWidth: 0, maxWidth: 230 }}>
                    {status === 'loading' ? (
                        <>
                            <Skeleton width={90} height={14} sx={{ bgcolor: 'rgba(148, 163, 184, 0.15)' }} />
                            <Skeleton width={140} height={18} sx={{ bgcolor: 'rgba(148, 163, 184, 0.15)' }} />
                        </>
                    ) : (
                        <>
                            <Typography
                                aria-live="polite"
                                sx={{
                                    fontSize: '0.68rem',
                                    lineHeight: 1.2,
                                    color: actionError ? '#f87171' : '#94a3b8',
                                }}
                            >
                                {actionError ?? label}
                            </Typography>
                            <Typography
                                noWrap
                                sx={{ fontSize: '0.86rem', fontWeight: 600, lineHeight: 1.35, color: '#f1f5f9' }}
                            >
                                {name}
                            </Typography>
                        </>
                    )}
                </Box>
            </ButtonBase>

            {status !== 'loading' && !complete && (
                <IconButton
                    onClick={handleQuickAction}
                    aria-label={quickLabel}
                    sx={{
                        display: { xs: 'none', sm: 'inline-flex' },
                        mr: 0.5,
                        width: 30,
                        height: 30,
                        color: '#cbd5e1',
                        border: '1.5px solid rgba(148, 163, 184, 0.4)',
                        '&:hover': { color: '#fff', borderColor: ACCENT, background: 'rgba(96, 165, 250, 0.12)' },
                    }}
                >
                    <QuickIcon sx={{ fontSize: 18 }} />
                </IconButton>
            )}

            {complete && (
                <Box
                    aria-hidden="true"
                    sx={{
                        display: { xs: 'none', sm: 'flex' },
                        alignItems: 'center',
                        justifyContent: 'center',
                        mr: 0.5,
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        background: DONE,
                        color: '#0b1020',
                    }}
                >
                    <CheckRounded sx={{ fontSize: 18 }} />
                </Box>
            )}

            <Popover
                open={open}
                anchorEl={anchor}
                onClose={() => setOpen(false)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                slotProps={{
                    paper: {
                        sx: {
                            mt: 1,
                            width: 320,
                            maxWidth: 'calc(100vw - 32px)',
                            p: 1,
                            borderRadius: 3,
                            background: 'rgba(12, 17, 30, 0.96)',
                            backdropFilter: 'blur(18px)',
                            border: BORDER,
                            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.4)',
                        },
                    },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', px: 1.25, pt: 0.5, pb: 0.75 }}>
                    <Typography sx={{ ...mutedTextSx, fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em' }}>
                        TODAY
                    </Typography>
                    {total > 0 && (
                        <Typography sx={{ ...mutedTextSx, fontSize: '0.7rem' }}>
                            {doneCount} of {total} done
                        </Typography>
                    )}
                </Box>

                {status === 'error' && (
                    <Box sx={{ px: 1.25, py: 1 }}>
                        <Typography sx={{ ...mutedTextSx, fontSize: '0.85rem', mb: 1 }}>
                            Habits are unavailable right now.
                        </Typography>
                        <ButtonBase
                            onClick={() => void reload()}
                            sx={{ color: ACCENT, fontSize: '0.85rem', fontWeight: 600, borderRadius: 1 }}
                        >
                            Try again
                        </ButtonBase>
                    </Box>
                )}

                {status === 'ready' && total === 0 && (
                    <Typography sx={{ ...mutedTextSx, fontSize: '0.85rem', px: 1.25, py: 1 }}>
                        No habits yet.
                    </Typography>
                )}

                {status === 'ready' &&
                    habits.map((habit) => (
                        <ButtonBase
                            key={habit.id}
                            role="checkbox"
                            aria-checked={habit.done}
                            disabled={pendingIds.has(habit.id)}
                            onClick={() => void toggle(habit.id)}
                            sx={{
                                width: '100%',
                                justifyContent: 'flex-start',
                                gap: 1.25,
                                px: 1.25,
                                py: 1,
                                borderRadius: 2,
                                textAlign: 'left',
                                '&:hover': { background: 'rgba(148, 163, 184, 0.1)' },
                                '&.Mui-disabled': { opacity: 0.6 },
                            }}
                        >
                            <Box
                                sx={{
                                    width: 18,
                                    height: 18,
                                    flexShrink: 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '5px',
                                    border: habit.done ? 'none' : '1.5px solid #4b5b86',
                                    background: habit.done ? DONE : 'transparent',
                                }}
                            >
                                {habit.done && <CheckRounded sx={{ fontSize: 14, color: '#0b1020' }} />}
                            </Box>
                            <Typography
                                noWrap
                                sx={{
                                    flex: 1,
                                    minWidth: 0,
                                    fontSize: '0.88rem',
                                    color: habit.done ? '#94a3b8' : '#e2e8f0',
                                    textDecoration: habit.done ? 'line-through' : 'none',
                                }}
                            >
                                {habit.name}
                            </Typography>
                            {habit.category && (
                                <Typography sx={{ fontSize: '0.7rem', color: '#f2a33a' }}>{habit.category}</Typography>
                            )}
                        </ButtonBase>
                    ))}

                {actionError && (
                    <Typography sx={{ fontSize: '0.78rem', color: '#f87171', px: 1.25, pt: 0.5 }}>
                        {actionError}
                    </Typography>
                )}

                <Box sx={{ borderTop: BORDER, mt: 0.75, pt: 0.5 }}>
                    <ButtonBase
                        component={RouterLink}
                        to="/calendar"
                        onClick={() => setOpen(false)}
                        sx={{
                            display: 'flex',
                            gap: 0.5,
                            px: 1.25,
                            py: 0.75,
                            borderRadius: 1.5,
                            color: ACCENT,
                            fontSize: '0.85rem',
                            fontWeight: 600,
                        }}
                    >
                        Open calendar
                        <ArrowForwardRounded sx={{ fontSize: 16 }} />
                    </ButtonBase>
                </Box>
            </Popover>
        </Box>
    );
}
