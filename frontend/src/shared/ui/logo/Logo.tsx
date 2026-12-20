import { Box, Typography } from '@mui/material';
import logoUrl from '../../../assets/logo/logo.png';

interface LogoProps {
    size?: number;
}

export function Logo({ size = 90 }: LogoProps) {
    return (
        <Box
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1.5,
                animation: 'glowPulse 3s ease-in-out infinite',

                '@keyframes glowPulse': {
                    '0%, 100%': {
                        filter:
                            'drop-shadow(0 0 8px rgba(96, 165, 250, 0.45)) drop-shadow(0 0 20px rgba(96, 165, 250, 0.25))',
                    },
                    '50%': {
                        filter:
                            'drop-shadow(0 0 14px rgba(139, 92, 246, 0.7)) drop-shadow(0 0 34px rgba(139, 92, 246, 0.45))',
                    },
                },
                '@media (prefers-reduced-motion: reduce)': {
                    animation: 'none',
                    filter: 'drop-shadow(0 0 10px rgba(96, 165, 250, 0.45))',
                },
            }}
        >
            {/* alt пустой: рядом есть текстовое название, картинка декоративная */}
            <Box
                component="img"
                src={logoUrl}
                alt=""
                sx={{ height: size, width: 'auto', display: 'block' }}
            />

            <Typography
                component="span"
                variant="h4"

                sx={{
                    display: 'block',
                    fontWeight: 800,
                    fontSize: '2.6rem',
                    lineHeight: 1.3,
                    transform: 'translateY(8px)',
                    letterSpacing: '-1.5px',
                    background: 'linear-gradient(90deg, #60a5fa, #a78bfa)',
                    backgroundClip: 'text',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                }}
            >
                Daylight
            </Typography>
        </Box>
    );
}
