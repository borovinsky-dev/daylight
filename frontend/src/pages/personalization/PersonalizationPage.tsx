import { useEffect, useState } from 'react';
import { Alert, Box, Chip, Skeleton, Typography } from '@mui/material';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import ThumbUpRounded from '@mui/icons-material/ThumbUpRounded';
import ThumbDownRounded from '@mui/icons-material/ThumbDownRounded';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../shared/ui/common/layoutStyles';
import { getPersonalization, type Personalization } from '../../shared/services/news';

// Цвета шкалы: плюс тянет вверх, минус вниз.
const POSITIVE = '#34d399';
const NEGATIVE = '#f87171';
const TRACK = 'rgba(148, 163, 184, 0.16)';

function formatTime(value: string | null): string {
    if (!value) return 'unknown time';
    return new Date(value).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

// Горизонтальная полоса веса от -max до +max с нулём в центре.
function WeightBar({ value, max, capped }: { value: number; max: number; capped?: boolean }) {
    const share = Math.min(Math.abs(value) / max, 1) * 50;
    const positive = value >= 0;

    return (
        <Box sx={{ position: 'relative', height: 10, flex: 1, borderRadius: 999, background: TRACK }}>
            <Box
                sx={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: positive ? '50%' : `${50 - share}%`,
                    width: `${share}%`,
                    borderRadius: 999,
                    background: positive ? POSITIVE : NEGATIVE,
                    transition: 'width 400ms ease, left 400ms ease',
                }}
            />
            {capped && (
                <Box
                    aria-label="Reached the cap"
                    sx={{
                        position: 'absolute',
                        top: -2,
                        bottom: -2,
                        width: 2,
                        borderRadius: 1,
                        background: '#f1f5f9',
                        left: positive ? '100%' : 0,
                    }}
                />
            )}
        </Box>
    );
}

interface WeightListProps {
    title: string;
    rows: Personalization['sources'];
    max: number;
    cap: number;
    empty: string;
}

// Список весов: сырое значение, затухшее и полоса вклада.
function WeightList({ title, rows, max, cap, empty }: WeightListProps) {
    return (
        <Box sx={{ ...glassCardSx, p: 2 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1.5 }}>{title}</Typography>

            {rows.length === 0 ? (
                <Typography sx={mutedTextSx}>{empty}</Typography>
            ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {rows.map((row) => (
                        <Box key={row.name}>
                            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                                <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                                    {row.name}
                                </Typography>
                                <Box sx={{ flexGrow: 1 }} />
                                <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem' }}>
                                    raw {row.raw > 0 ? '+' : ''}
                                    {row.raw.toFixed(1)}
                                    {row.decayed !== row.raw &&
                                        ` · now ${row.decayed > 0 ? '+' : ''}${row.decayed.toFixed(2)}`}
                                    {` · ${row.applied > 0 ? '+' : ''}${row.applied.toFixed(2)} pts`}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                                <WeightBar
                                    value={row.applied}
                                    max={max}
                                    capped={Math.abs(row.applied) >= cap}
                                />
                            </Box>
                        </Box>
                    ))}
                </Box>
            )}
        </Box>
    );
}

// Personalization: что влияет на ленту и как веса меняются во времени.
export default function PersonalizationPage() {
    const [data, setData] = useState<Personalization | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getPersonalization()
            .then(setData)
            .catch((loadError: unknown) =>
                setError(loadError instanceof Error ? loadError.message : 'Could not load signals.'),
            );
    }, []);

    const weights = data?.weights ?? {};
    const sourceCap = weights.source_vote_cap ?? 2;
    const topicCap = weights.topic_vote_cap ?? 1.5;

    return (
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <InsightsRounded sx={{ fontSize: 18, color: '#a78bfa' }} />
                <Typography sx={sectionTitleSx}>Personalization</Typography>
                <Box sx={{ flexGrow: 1 }} />
                {data && (
                    <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem' }}>
                        half-life {weights.vote_half_life_days ?? 30} days
                    </Typography>
                )}
            </Box>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {!data && !error && (
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } }}>
                    {[0, 1, 2, 3].map((index) => (
                        <Skeleton key={index} variant="rectangular" height={140} sx={{ borderRadius: 4 }} />
                    ))}
                </Box>
            )}

            {data && (
                <Box
                    sx={{
                        display: 'grid',
                        gap: 1.5,
                        gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                    }}
                >
                    {/* Что вообще участвует в ранжировании */}
                    <Box sx={{ ...glassCardSx, p: 2 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1.5 }}>
                            Ranking weights
                        </Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                            {[
                                ['Interest match', weights.interest_match_weight ?? 2],
                                ['Habit match', weights.habit_match_weight ?? 1.5],
                                ['Like article', weights.article_interesting_bonus ?? 2],
                                ['Dislike article', weights.article_not_interesting_penalty ?? -5],
                                ['Source vote', weights.source_vote_weight ?? 0.5],
                                ['Topic vote', weights.topic_vote_weight ?? 0.5],
                            ].map(([label, value]) => (
                                <Box key={String(label)} sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <Typography sx={{ ...mutedTextSx, fontSize: '0.8rem' }}>{label}</Typography>
                                    <Typography sx={{ fontSize: '0.8rem', fontWeight: 700 }}>
                                        {Number(value) > 0 ? '+' : ''}
                                        {Number(value)}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                        <Typography sx={{ ...mutedTextSx, fontSize: '0.7rem', mt: 1 }}>
                            Votes fade with age: half weight after {weights.vote_half_life_days ?? 30} days.
                        </Typography>
                    </Box>

                    {/* Интересы и привычки: входные сигналы */}
                    <Box sx={{ ...glassCardSx, p: 2 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1.5 }}>
                            Your signals
                        </Typography>

                        <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem', mb: 0.75 }}>
                            Interests ({data.interests.length})
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                            {data.interests.length === 0 ? (
                                <Typography sx={{ ...mutedTextSx, fontSize: '0.8rem' }}>
                                    No interests selected yet.
                                </Typography>
                            ) : (
                                data.interests.map((interest) => (
                                    <Chip
                                        key={interest}
                                        label={interest}
                                        size="small"
                                        sx={{ height: 22, fontSize: '0.7rem', textTransform: 'capitalize' }}
                                    />
                                ))
                            )}
                        </Box>

                        <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem', mb: 0.75 }}>
                            Habits ({data.habits.length})
                        </Typography>
                        {data.habits.length === 0 ? (
                            <Typography sx={mutedTextSx}>No habit activity in the last days.</Typography>
                        ) : (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                                {data.habits.map((habit) => (
                                    <Chip
                                        key={habit.category}
                                        label={`${habit.category} · ${habit.marks}`}
                                        size="small"
                                        sx={{ height: 22, fontSize: '0.7rem', textTransform: 'capitalize' }}
                                    />
                                ))}
                            </Box>
                        )}
                    </Box>

                    <WeightList
                        title="By source"
                        rows={data.sources}
                        max={sourceCap}
                        cap={sourceCap}
                        empty="Vote on a few stories and sources will appear here."
                    />

                    <WeightList
                        title="By topic"
                        rows={data.categories}
                        max={topicCap}
                        cap={topicCap}
                        empty="Topic weights build up from your votes."
                    />

                    {/* Время: каждому голосу - его текущий вес */}
                    <Box sx={{ ...glassCardSx, p: 2, gridColumn: { xs: 'auto', md: 'span 2' } }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1.5 }}>
                            Your taste over time
                        </Typography>

                        {data.events.length === 0 ? (
                            <Typography sx={mutedTextSx}>
                                No votes yet: every signal starts at zero.
                            </Typography>
                        ) : (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                {data.events.map((event, index) => {
                                    const liked = event.vote === 'interesting';

                                    return (
                                        <Box
                                            key={`${event.source}-${index}`}
                                            sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                                        >
                                            {liked ? (
                                                <ThumbUpRounded sx={{ fontSize: 16, color: POSITIVE }} />
                                            ) : (
                                                <ThumbDownRounded sx={{ fontSize: 16, color: NEGATIVE }} />
                                            )}
                                            <Typography noWrap sx={{ fontSize: '0.8rem', minWidth: 0 }}>
                                                {event.title}
                                            </Typography>
                                            <Box sx={{ flexGrow: 1 }} />
                                            <Box sx={{ width: 60 }}>
                                                <Box
                                                    sx={{
                                                        height: 6,
                                                        borderRadius: 999,
                                                        background: liked ? POSITIVE : NEGATIVE,
                                                        width: `${Math.max(event.factor, 0.03) * 100}%`,
                                                    }}
                                                />
                                            </Box>
                                            <Typography sx={{ ...mutedTextSx, fontSize: '0.7rem', width: 86, textAlign: 'right' }}>
                                                {Math.round(event.factor * 100)}% · {formatTime(event.at)}
                                            </Typography>
                                        </Box>
                                    );
                                })}
                            </Box>
                        )}

                        <Typography sx={{ ...mutedTextSx, fontSize: '0.7rem', mt: 1.5 }}>
                            Bar length is the vote's weight today: a fresh vote is 100%, after
                            {' '}{weights.vote_half_life_days ?? 30} days it is 50%.
                        </Typography>
                    </Box>
                </Box>
            )}

            {!data && error && (
                <Typography sx={{ ...mutedTextSx, mt: 2 }}>
                    Signals will appear after the service is reachable again.
                </Typography>
            )}
        </Box>
    );
}
