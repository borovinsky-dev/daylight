import { useEffect, useState } from 'react';
import { Box, Button, Chip, Link, Skeleton, Typography } from '@mui/material';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../../shared/ui/common/layoutStyles';
import { getNews, type NewsList } from '../../../shared/services/news';
import { useAuth } from '../../../shared/providers/AuthProvider';
import NewsVoteButtons from '../../../shared/components/NewsVoteButtons';

const LOAD_LIMIT = 5;

interface TileCardProps {
    item: NewsList['items'][number];
    onChanged: () => void;
}

function TileCard({ item, onChanged }: TileCardProps) {
    return (
        <Box
            sx={{
                p: 1,
                borderRadius: 2.5,
                border: '1px solid rgba(148, 163, 184, 0.12)',
                background: 'rgba(148, 163, 184, 0.04)',
                '&:hover': { borderColor: 'rgba(96, 165, 250, 0.3)' },
                transition: 'opacity 300ms ease, border-color 180ms ease',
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
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    lineHeight: 1.3,
                    display: 'block',
                    mb: 0.5,
                    '&:hover': { color: '#60a5fa' },
                }}
            >
                {item.title}
            </Link>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Chip
                    label={item.source}
                    size="small"
                    sx={{
                        height: 18,
                        fontSize: '0.65rem',
                        color: '#94a3b8',
                        background: 'rgba(148, 163, 184, 0.1)',
                    }}
                />
                <NewsVoteButtons
                    articleId={item.id}
                    vote={item.my_vote}
                    onChanged={onChanged}
                />
                <Box sx={{ flexGrow: 1 }} />
                <Typography sx={{ ...mutedTextSx, fontSize: '0.65rem' }}>
                    {new Date(item.seen_at).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                    })}
                </Typography>
            </Box>
            {item.reasons.length > 0 && (
                <Typography sx={{ ...mutedTextSx, fontSize: '0.65rem', mt: 0.5 }}>
                    {item.reasons.join(' · ')}
                </Typography>
            )}
        </Box>
    );
}

// Компактная плитка «For you» для Dashboard: настоящие новости из GDELT через news-service.
export default function NewsTile() {
    const [list, setList] = useState<NewsList | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const { user } = useAuth();
    // Лента перезапрашивается, когда меняются интересы на сервере.
    const interestsKey = (user?.interests ?? []).join(',');

    // Счётчик перезапросов: голос меняет порядок на сервере.
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;
        // Скелетоны только при первой загрузке: после голоса плитка
        // обновляется плавно, без исчезновения контента.
        if (list === null) setLoading(true);
        setError(null);

        getNews(LOAD_LIMIT)
            .then((result) => {
                if (!cancelled) setList(result);
            })
            .catch((loadError: unknown) => {
                if (!cancelled) {
                    setError(
                        loadError instanceof Error ? loadError.message : 'Could not load news.',
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
        // list намеренно не в зависимостях: он нужен только для решения о скелетонах.
    }, [interestsKey, reloadKey]);

    const items = list?.items ?? [];
    const sourceAvailable = list?.source_available ?? true;
    const updatedAt = list?.updated_at ? new Date(list.updated_at) : null;

    if (loading) {
        return (
            <Box sx={glassCardSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                    <Typography sx={sectionTitleSx}>For you</Typography>
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {[0, 1, 2].map((index) => (
                        <Skeleton
                            key={index}
                            variant="rectangular"
                            width="100%"
                            height={72}
                            sx={{ borderRadius: 2 }}
                        />
                    ))}
                </Box>
            </Box>
        );
    }

    if (items.length === 0 && !sourceAvailable) {
        return (
            <Box sx={glassCardSx}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                    <Typography sx={sectionTitleSx}>For you</Typography>
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 2 }}>
                    <Typography sx={mutedTextSx} color="error.main">
                        News source is unavailable. Try again later.
                    </Typography>
                    <Button
                        variant="outlined"
                        onClick={() => void location.reload()}
                        sx={{ mt: 1 }}
                    >
                        Try again
                    </Button>
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={glassCardSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <Typography sx={sectionTitleSx}>For you</Typography>
            </Box>

            {sourceAvailable === false && updatedAt ? (
                <Typography sx={{ ...mutedTextSx, mb: 1 }}>
                    News source is unavailable. Showing news saved at{' '}
                    {updatedAt.toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                    })}.
                </Typography>
            ) : null}

            {items.length === 0 ? (
                <Typography sx={{ ...mutedTextSx, py: 1 }}>
                    No news yet.
                </Typography>
            ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    {items.map((item) => (
                        <TileCard
                            key={item.id}
                            item={item}
                            onChanged={() => setReloadKey((key) => key + 1)}
                        />
                    ))}
                </Box>
            )}

            {error && items.length === 0 ? (
                <Box sx={{ py: 1 }}>
                    <Typography sx={mutedTextSx} color="error.main">
                        {error}
                    </Typography>
                    <Button
                        variant="outlined"
                        onClick={() => void location.reload()}
                        sx={{ mt: 0.5 }}
                    >
                        Try again
                    </Button>
                </Box>
            ) : null}
        </Box>
    );
}
