import { useEffect, useState } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../../shared/ui/common/layoutStyles';
import { formatToday } from '../../../shared/data/dashboardContent';
import { getHoroscope } from '../../../shared/services/horoscope';
import type { HoroscopeInfo } from '../../../shared/utils/profile';

interface HoroscopeCardProps {
    horoscope: HoroscopeInfo | null;
    onOpenProfile: () => void;
}

export default function HoroscopeCard({ horoscope, onOpenProfile }: HoroscopeCardProps) {
    const [text, setText] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const sign = horoscope?.zodiac ?? null;

    // Прогноз подгружается с бэкенда при смене знака (он же кэш на день).
    useEffect(() => {
        if (!sign) {
            setText(null);
            return;
        }

        let cancelled = false;
        setIsLoading(true);
        setError(null);

        getHoroscope(sign)
            .then((result) => {
                if (!cancelled) setText(result.horoscope);
            })
            .catch((loadError: unknown) => {
                if (!cancelled) {
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : 'Could not load the horoscope.',
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, [sign]);

    return (
        <Box sx={glassCardSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <AutoAwesomeRounded sx={{ fontSize: 18, color: '#a78bfa' }} />
                <Typography sx={sectionTitleSx}>Horoscope</Typography>
            </Box>

            <Typography sx={{ color: '#cbd5e1', fontSize: '0.85rem', mb: 2 }}>
                {formatToday()}
            </Typography>

            {horoscope ? (
                <>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                        <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                                fontSize: '2rem',
                                lineHeight: 1,
                                color: '#a78bfa',
                                filter: 'drop-shadow(0 0 10px rgba(167, 139, 250, 0.5))',
                            }}
                        >
                            {horoscope.emoji}
                        </Box>
                        <Box>
                            <Typography sx={{ fontWeight: 700 }}>{horoscope.zodiac}</Typography>
                            <Typography sx={{ color: '#94a3b8', fontSize: '0.78rem' }}>
                                {horoscope.element} sign
                            </Typography>
                        </Box>
                    </Box>

                    {isLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
                            <CircularProgress size={20} />
                        </Box>
                    ) : (
                        <Typography sx={mutedTextSx}>
                            {error ?? text ?? 'No horoscope yet.'}
                        </Typography>
                    )}
                </>
            ) : (
                <>
                    <Typography sx={mutedTextSx}>
                        Add your birth date to see your sign and today’s horoscope.
                    </Typography>
                    <Box
                        component="button"
                        onClick={onOpenProfile}
                        sx={{
                            mt: 2,
                            alignSelf: 'flex-start',
                            border: 'none',
                            cursor: 'pointer',
                            borderRadius: 2,
                            px: 1.5,
                            py: 0.75,
                            fontWeight: 600,
                            fontSize: '0.8rem',
                            color: '#fff',
                            background: 'linear-gradient(100deg, #3b82f6, #8b5cf6)',
                        }}
                    >
                        Complete profile
                    </Box>
                </>
            )}
        </Box>
    );
}
