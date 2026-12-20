import { startTransition, useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Link, Skeleton, Typography } from '@mui/material';
import NewspaperRounded from '@mui/icons-material/NewspaperRounded';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../shared/ui/common/layoutStyles';
import { getNews, type NewsList } from '../../shared/services/news';
import { getInterests } from '../../shared/services/auth';
import { useAuth } from '../../shared/providers/AuthProvider';
import NewsVoteButtons from '../../shared/components/NewsVoteButtons';

const PAGE_LIMIT = 50;

function formatTime(value: string | null): string {
    if (!value) return '';
    return new Date(value).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

// News: настоящая лента из GDELT через news-service.
// Интересы живут на сервере и редактируются здесь же.
export default function NewsPage() {
    const { user, updateInterests } = useAuth();
    const interestsKey = (user?.interests ?? []).join(',');

    const [list, setList] = useState<NewsList | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Редактор интересов
    const [available, setAvailable] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        getInterests()
            .then(setAvailable)
            .catch(() => setAvailable([]));
    }, []);

    const load = useCallback(async () => {
        // Скелетоны только при первой загрузке (loading сбрасывается после неё):
        // при перезапросе после голоса карточки обновляются плавно через transition.
        setError(null);
        try {
            const next = await getNews(PAGE_LIMIT);
            startTransition(() => setList(next));
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : 'Could not load news.');
        } finally {
            setLoading(false);
        }
    }, []);

    // Перезапрашиваем ленту при смене интересов: сервис пересчитывает ранжирование.
    useEffect(() => {
        void load();
    }, [load, interestsKey]);

    const toggleInterest = async (interest: string) => {
        const current = user?.interests ?? [];
        const next = current.includes(interest)
            ? current.filter((item) => item !== interest)
            : [...current, interest];

        setSaving(true);
        setSaveError(null);
        try {
            await updateInterests(next);
        } catch (saveFailure) {
            setSaveError(
                saveFailure instanceof Error ? saveFailure.message : 'Could not save interests.',
            );
        } finally {
            setSaving(false);
        }
    };

    const items = list?.items ?? [];
    const sourceAvailable = list?.source_available ?? true;
    const interestsAvailable = list?.interests_available ?? true;
    const updatedAt = list?.updated_at ?? null;

    return (
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <NewspaperRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                <Typography sx={sectionTitleSx}>News</Typography>
            </Box>

            <Box sx={{ ...glassCardSx, mb: 2, p: 2 }}>
                <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1 }}>
                    Your interests
                </Typography>

                {available.length === 0 ? (
                    <Typography sx={mutedTextSx}>Interest list is unavailable.</Typography>
                ) : (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {available.map((interest) => {
                            const selected = (user?.interests ?? []).includes(interest);

                            return (
                                <Chip
                                    key={interest}
                                    label={interest}
                                    clickable
                                    onClick={() => void toggleInterest(interest)}
                                    disabled={saving}
                                    color={selected ? 'primary' : 'default'}
                                    variant={selected ? 'filled' : 'outlined'}
                                    sx={{ textTransform: 'capitalize' }}
                                />
                            );
                        })}
                        {saving && <CircularProgress size={20} sx={{ alignSelf: 'center' }} />}
                    </Box>
                )}

                {saveError && (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                        {saveError}
                    </Alert>
                )}
            </Box>

            {interestsAvailable === false && (
                <Typography sx={{ ...mutedTextSx, mb: 2 }}>
                    Personalization is unavailable right now. Showing news without interests.
                </Typography>
            )}

            {loading ? (
                <Box
                    sx={{
                        display: 'grid',
                        gap: 1.5,
                        gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                    }}
                >
                    {[0, 1, 2, 3].map((index) => (
                        <Skeleton
                            key={index}
                            variant="rectangular"
                            height={120}
                            sx={{ borderRadius: 4 }}
                        />
                    ))}
                </Box>
            ) : items.length === 0 && !sourceAvailable ? (
                <Box sx={{ ...glassCardSx, alignItems: 'center', py: 4 }}>
                    <Typography sx={mutedTextSx} color="error.main">
                        News source is unavailable. Try again later.
                    </Typography>
                    <Button variant="outlined" onClick={() => void load()} sx={{ mt: 2 }}>
                        Try again
                    </Button>
                </Box>
            ) : (
                <>
                    {sourceAvailable === false && updatedAt && (
                        <Typography sx={{ ...mutedTextSx, mb: 2 }}>
                            News source is unavailable. Showing news saved at{' '}
                            {formatTime(updatedAt)}.
                        </Typography>
                    )}

                    {items.length === 0 ? (
                        <Typography sx={mutedTextSx}>No news yet.</Typography>
                    ) : (
                        <Box
                            sx={{
                                display: 'grid',
                                gap: 1.5,
                                gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                            }}
                        >
                            {items.map((item) => (
                                <Box
                                    key={item.id}
                                    sx={{
                                        ...glassCardSx,
                                        p: 2,
                                        // Плавная смена порядка и приглушение «не интересно».
                                        transition: 'opacity 300ms ease, transform 300ms ease',
                                        // «Не интересно» не скрывает статью, а приглушает.
                                        opacity: item.my_vote === 'not_interesting' ? 0.55 : 1,
                                    }}
                                >
                                    <Link
                                        href={item.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        underline="none"
                                        sx={{
                                            color: '#f1f5f9',
                                            fontWeight: 700,
                                            fontSize: '0.95rem',
                                            lineHeight: 1.35,
                                            '&:hover': { color: '#60a5fa' },
                                        }}
                                    >
                                        {item.title}
                                    </Link>

                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.25 }}>
                                        <Chip
                                            label={item.source}
                                            size="small"
                                            sx={{
                                                height: 20,
                                                fontSize: '0.68rem',
                                                color: '#94a3b8',
                                                background: 'rgba(148, 163, 184, 0.1)',
                                            }}
                                        />
                                        <NewsVoteButtons
                                            articleId={item.id}
                                            vote={item.my_vote}
                                            onChanged={() => void load()}
                                        />
                                        <Box sx={{ flexGrow: 1 }} />
                                        <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem' }}>
                                            {new Date(item.seen_at).toLocaleString('en-US', {
                                                month: 'short',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </Typography>
                                    </Box>
                                    {item.reasons.length > 0 && (
                                        <Typography
                                            sx={{ ...mutedTextSx, fontSize: '0.7rem', mt: 0.75 }}
                                        >
                                            {item.reasons.join(' · ')}
                                        </Typography>
                                    )}
                                </Box>
                            ))}
                        </Box>
                    )}
                </>
            )}

            {error && items.length === 0 && sourceAvailable && (
                <Box sx={{ ...glassCardSx, alignItems: 'center', py: 4 }}>
                    <Typography sx={mutedTextSx} color="error.main">
                        {error}
                    </Typography>
                    <Button variant="outlined" onClick={() => void load()} sx={{ mt: 2 }}>
                        Try again
                    </Button>
                </Box>
            )}
        </Box>
    );
}
