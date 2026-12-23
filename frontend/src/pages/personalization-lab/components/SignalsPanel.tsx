import { Box, Chip, CircularProgress, LinearProgress, Typography } from '@mui/material';
import ThumbUpRounded from '@mui/icons-material/ThumbUpRounded';
import ThumbDownRounded from '@mui/icons-material/ThumbDownRounded';
import { getDebugSignals } from '../../../shared/services/news';
import type { SignalsDebug } from '../../../shared/services/news';
import { glassCardSx, mutedTextSx } from '../../../shared/ui/common/layoutStyles';
import { useFetch } from '../../../utils/useFetch';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box sx={{ ...glassCardSx, p: 2 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', mb: 1.5, color: '#f1f5f9' }}>
                {title}
            </Typography>
            {children}
        </Box>
    );
}

// Signals: анализ пользовательских сигналов — интересы, привычки, обратная связь.
export default function SignalsPanel() {
    const { data, loading, error } = useFetch<SignalsDebug>(() => getDebugSignals(), []);

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress size={28} />
            </Box>
        );
    }

    if (error) {
        return <Typography sx={mutedTextSx}>Ошибка: {error}. Возможно, DEBUG=false в настройках.</Typography>;
    }

    if (!data) return null;

    const { interests, interest_matches, habits, feedback } = data;
    const totalVotes = feedback.like_count + feedback.dislike_count;

    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 1.5 }}>

            {/* Интересы */}
            <Section title={`Interests (${interests.length})`}>
                {interests.length === 0 ? (
                    <Typography sx={mutedTextSx}>Нет выбранных интересов.</Typography>
                ) : (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                        {interests.map(int => (
                            <Chip
                                key={int} label={int} size="small"
                                sx={{ textTransform: 'capitalize', height: 22, fontSize: '0.72rem' }}
                            />
                        ))}
                    </Box>
                )}
                {interest_matches.length > 0 && (
                    <Box sx={{ mt: 1 }}>
                        <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 0.5 }}>
                            Совпадений в новостях: {interest_matches.length}
                        </Typography>
                        {interest_matches.slice(0, 5).map(m => (
                            <Typography key={m.interest} sx={{ fontSize: 11, color: '#a78bfa' }}>
                                · {m.interest} → {m.article_ids.length} статей
                            </Typography>
                        ))}
                    </Box>
                )}
            </Section>

            {/* Привычки */}
            <Section title={`Habits (${habits.length})`}>
                {habits.length === 0 ? (
                    <Typography sx={mutedTextSx}>Нет данных о привычках за последние дни.</Typography>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {habits.map(h => (
                            <Box key={h.category}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
                                    <Typography sx={{ fontSize: 12, textTransform: 'capitalize' }}>
                                        {h.category}
                                    </Typography>
                                    <Typography sx={{ ...mutedTextSx, fontSize: 11 }}>
                                        {h.marks}/{h.max_marks} = {(h.weight * 100).toFixed(0)}%
                                    </Typography>
                                </Box>
                                <LinearProgress
                                    variant="determinate"
                                    value={h.weight * 100}
                                    sx={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.08)',
                                         '& .MuiLinearProgress-bar': { background: '#34d399' } }}
                                />
                                {h.habits.length > 0 && (
                                    <Typography sx={{ ...mutedTextSx, fontSize: 10, mt: 0.25 }}>
                                        {h.habits.join(', ')}
                                    </Typography>
                                )}
                            </Box>
                        ))}
                    </Box>
                )}
            </Section>

            {/* Обратная связь */}
            <Section title={`Feedback (${totalVotes})`}>
                <Box sx={{ display: 'flex', gap: 3, mb: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <ThumbUpRounded sx={{ fontSize: 16, color: '#4ade80' }} />
                        <Typography sx={{ fontWeight: 700, color: '#4ade80' }}>{feedback.like_count}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <ThumbDownRounded sx={{ fontSize: 16, color: '#f87171' }} />
                        <Typography sx={{ fontWeight: 700, color: '#f87171' }}>{feedback.dislike_count}</Typography>
                    </Box>
                </Box>
                {Object.entries(feedback.source_prefs).length > 0 && (
                    <Box>
                        <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 0.5 }}>По источникам:</Typography>
                        {Object.entries(feedback.source_prefs).slice(0, 5).map(([src, v]) => (
                            <Typography key={src} sx={{ fontSize: 11, color: '#94a3b8' }}>
                                · {src}: {v >= 0 ? '+' : ''}{v.toFixed(1)}
                            </Typography>
                        ))}
                    </Box>
                )}
                {Object.entries(feedback.topic_prefs).length > 0 && (
                    <Box sx={{ mt: 1 }}>
                        <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 0.5 }}>По темам:</Typography>
                        {Object.entries(feedback.topic_prefs).slice(0, 5).map(([cat, v]) => (
                            <Typography key={cat} sx={{ fontSize: 11, color: '#94a3b8' }}>
                                · {cat}: {v >= 0 ? '+' : ''}{v.toFixed(1)}
                            </Typography>
                        ))}
                    </Box>
                )}
            </Section>

            {/* История голосов */}
            <Section title={`History (${data.events.length})`}>
                {data.events.length === 0 ? (
                    <Typography sx={mutedTextSx}>Голосов пока нет.</Typography>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 200, overflowY: 'auto' }}>
                        {[...data.events].reverse().map((e, i) => {
                            const liked = e.vote === 'interesting';
                            return (
                                <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    {liked
                                        ? <ThumbUpRounded sx={{ fontSize: 13, color: '#4ade80', flexShrink: 0 }} />
                                        : <ThumbDownRounded sx={{ fontSize: 13, color: '#f87171', flexShrink: 0 }} />}
                                    <Typography noWrap sx={{ fontSize: 11, flex: 1, minWidth: 0 }}>{e.title}</Typography>
                                    <Typography sx={{ ...mutedTextSx, fontSize: 10, flexShrink: 0 }}>
                                        {(e.factor * 100).toFixed(0)}%
                                    </Typography>
                                </Box>
                            );
                        })}
                    </Box>
                )}
            </Section>
        </Box>
    );
}
