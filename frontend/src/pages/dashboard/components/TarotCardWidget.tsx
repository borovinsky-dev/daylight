import { useCallback, useEffect, useState } from 'react';
import { Box, Button, ButtonBase, CircularProgress, Divider, Typography } from '@mui/material';
import StyleRounded from '@mui/icons-material/StyleRounded';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../../shared/ui/common/layoutStyles';
import {
    getWeeklyReading,
    revealCard,
    type TarotReading,
    type TarotReadingCard,
} from '../../../shared/services/tarot';

// Пропорции карт из public/images/tarot (1144x1919).
const CARD_ASPECT = '1144 / 1919';

// Рубашки: card_backs_1/2/3.png (card_backs.png это общий лист, не используем).
const CARD_BACKS = [
    '/images/tarot/card_backs_1.png',
    '/images/tarot/card_backs_2.png',
    '/images/tarot/card_backs_3.png',
];

function cardImage(card: TarotReadingCard): string {
    return card.card ? `/images/tarot/${card.card.image_id}` : CARD_BACKS[card.position];
}

// Расклад недели с бэкенда (entertainment-service через API Gateway):
// карты открываются по одной, общий анализ приходит после третьей.
export default function TarotCardWidget() {
    const [reading, setReading] = useState<TarotReading | null>(null);
    const [pending, setPending] = useState<number[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const isBusy = pending.length > 0;

    const load = useCallback(async () => {
        try {
            setError(null);
            setReading(await getWeeklyReading());
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : 'Could not load your reading.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    // Расклад на неделю подгружается один раз при открытии Dashboard.
    useEffect(() => {
        void load();
    }, [load]);

    // Открыть одну карту или все оставшиеся подряд.
    async function reveal(positions: number[]) {
        if (isBusy || positions.length === 0) return;

        setPending(positions);

        try {
            // API открывает одну карту за запрос, остальные - по очереди.
            let updated = reading;
            for (const position of positions) {
                updated = await revealCard(position);
            }
            if (updated) setReading(updated);
        } catch (revealError) {
            setError(
                revealError instanceof Error ? revealError.message : 'Could not reveal the card.',
            );
        } finally {
            setPending([]);
        }
    }

    const cards = reading?.cards ?? [];
    const hiddenPositions = cards.filter((card) => !card.is_revealed).map((card) => card.position);
    const allRevealed = cards.length === 3 && hiddenPositions.length === 0;

    return (
        <Box sx={glassCardSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <StyleRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                <Typography sx={sectionTitleSx}>Tarot spread</Typography>
            </Box>

            {isLoading ? (
                <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularProgress size={28} />
                </Box>
            ) : (
                <>
                    {/* Карты: одинаковая ширина и пропорция у всех трёх */}
                    <Box
                        aria-live="polite"
                        sx={{
                            flexGrow: 1,
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'center',
                            gap: 1.5,
                            minHeight: 168,
                            px: 0.5,
                            pt: 1.5,
                            pb: 1,
                        }}
                    >
                        {[0, 1, 2].map((position) => {
                            const card = cards[position];
                            const isFlipping = pending.includes(position);

                            return (
                                <Box
                                    key={position}
                                    sx={{
                                        position: 'relative',
                                        flex: '1 1 0',
                                        minWidth: 0,
                                        maxWidth: 140,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 0.75,

                                        // Разделитель между картами: абсолютно, чтобы
                                        // не отнимать ширину у картинки
                                        ...(position > 0 && {
                                            '&::before': {
                                                content: '""',
                                                position: 'absolute',
                                                left: -7,
                                                top: 0,
                                                bottom: 0,
                                                width: '1px',
                                                background: 'rgba(148, 163, 184, 0.16)',
                                            },
                                        }),
                                    }}
                                >
                                    <ButtonBase
                                        onClick={() => void reveal([position])}
                                        disabled={!card || card.is_revealed || isBusy}
                                        aria-label={
                                            card?.card
                                                ? `${card.card.name} card`
                                                : `Reveal card ${position + 1}`
                                        }
                                        sx={{
                                            display: 'block',
                                            width: '100%',
                                            aspectRatio: CARD_ASPECT,
                                            overflow: 'hidden',
                                            boxShadow: '0 8px 22px rgba(0, 0, 0, 0.38)',
                                            border: '1px solid rgba(148, 163, 184, 0.3)',
                                            cursor: card?.is_revealed ? 'default' : 'pointer',
                                            transition: 'transform 0.3s ease, opacity 0.3s ease',
                                            transform: isFlipping ? 'rotateY(90deg)' : 'rotateY(0deg)',
                                            opacity: isFlipping ? 0.4 : 1,
                                            transitionDelay: `${position * 60}ms`,
                                            '&:hover img': {
                                                transform: card?.is_revealed ? 'none' : 'scale(1.04)',
                                            },
                                        }}
                                    >
                                        {card && (
                                            <Box
                                                component="img"
                                                src={cardImage(card)}
                                                alt={card.card?.name ?? `Hidden card ${position + 1}`}
                                                loading="lazy"
                                                sx={{
                                                    display: 'block',
                                                    width: '100%',
                                                    height: '100%',
                                                    objectFit: 'cover',
                                                    transition: 'transform 0.3s ease',
                                                    // Перевёрнутая карта - как в реальном раскладе
                                                    ...(card.is_revealed &&
                                                        card.is_reversed && {
                                                            transform: 'rotate(180deg)',
                                                        }),
                                                }}
                                            />
                                        )}
                                    </ButtonBase>

                                    <Typography
                                        sx={{
                                            fontSize: '0.66rem',
                                            fontWeight: 700,
                                            lineHeight: 1.2,
                                            textAlign: 'center',
                                            color: '#e2e8f0',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                            maxWidth: '100%',
                                        }}
                                    >
                                        {card?.card
                                            ? `${card.card.name}${card.is_reversed ? ' (reversed)' : ''}`
                                            : 'Hidden'}
                                    </Typography>

                                    <Typography
                                        sx={{
                                            ...mutedTextSx,
                                            fontSize: '0.6rem',
                                            lineHeight: 1.3,
                                            textAlign: 'center',
                                            maxWidth: '100%',
                                            overflow: 'hidden',
                                            display: '-webkit-box',
                                            WebkitBoxOrient: 'vertical',
                                            WebkitLineClamp: 2,
                                        }}
                                    >
                                        {card?.interpretation ?? 'Tap to reveal.'}
                                    </Typography>
                                </Box>
                            );
                        })}
                    </Box>

                    {/* Разделитель между раскладом и описанием */}
                    <Divider sx={{ my: 1.25, borderColor: 'rgba(148, 163, 184, 0.14)' }} />

                    {/* Общий вывод недели от бэкенда */}
                    <Box>
                        <Typography
                            sx={{
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                letterSpacing: '0.1em',
                                textTransform: 'uppercase',
                                color: '#94a3b8',
                                mb: 0.5,
                            }}
                        >
                            Week ahead
                        </Typography>
                        <Typography sx={{ ...mutedTextSx, fontSize: '0.76rem', lineHeight: 1.5 }}>
                            {error ??
                                reading?.analysis ??
                                (hiddenPositions.length > 0
                                    ? `Reveal ${hiddenPositions.length} more card${hiddenPositions.length > 1 ? 's' : ''} to see the full picture of your week.`
                                    : 'Your week is fully revealed.')}
                        </Typography>
                    </Box>

                    <Button
                        onClick={() => void reveal(hiddenPositions)}
                        disabled={isBusy || allRevealed || cards.length === 0}
                        sx={{
                            mt: 1.25,
                            borderRadius: 2.5,
                            textTransform: 'none',
                            fontWeight: 600,
                            color: '#cbd5e1',
                            border: '1px solid rgba(148, 163, 184, 0.25)',
                            '&:hover': {
                                borderColor: 'rgba(96, 165, 250, 0.5)',
                                background: 'rgba(96, 165, 250, 0.08)',
                            },
                        }}
                    >
                        {allRevealed ? 'All cards revealed' : 'Draw all cards'}
                    </Button>
                </>
            )}
        </Box>
    );
}
