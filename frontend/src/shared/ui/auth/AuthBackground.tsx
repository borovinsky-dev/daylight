import type { ReactNode } from 'react';
import { Box } from '@mui/material';

import {
    AutoAwesomeRounded,
    CalendarMonthRounded,
    CasinoRounded,
    CheckCircleOutlineRounded,
    NewspaperRounded,
} from '@mui/icons-material';

interface GhostTile {
    icon: ReactNode;
    top?: string;
    bottom?: string;
    left?: string;
    right?: string;
    rotate: number; // базовый наклон, градусы
    dx: number; // размах дрейфа по X, px
    dy: number; // размах дрейфа по Y, px
    duration: number; // секунды
    delay: number; // секунды, может быть отрицательным
    iconAnimation?: string; // собственная анимация иконки
    tall?: boolean; // вытянутая плитка, как карта Таро
}

const iconSx = { fontSize: 38 };

// Плитки напоминают о разделах кабинета: календарь, привычки,
// развлечения (кубик, Таро, знак зодиака) и новости.
const tiles: GhostTile[] = [
    {
        icon: <CalendarMonthRounded sx={iconSx} />,
        top: '13%',
        left: '7%',
        rotate: -6,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: 0,
    },
    {
        icon: <CheckCircleOutlineRounded sx={iconSx} />,
        top: '46%',
        left: '4%',
        rotate: 5,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: -3,
        iconAnimation: 'iconPop 3.5s ease-in-out infinite',
    },
    {
        icon: <CasinoRounded sx={iconSx} />,
        bottom: '12%',
        left: '12%',
        rotate: -10,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: -5,
        iconAnimation: 'diceRoll 6s ease-in-out infinite',
    },
    {
        icon: <NewspaperRounded sx={iconSx} />,
        top: '12%',
        right: '9%',
        rotate: 7,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: -2,
    },
    {
        icon: (
            <Box component="span" sx={{ fontSize: 40, lineHeight: 1 }}>
                {'♌︎'}
            </Box>
        ),
        top: '44%',
        right: '5%',
        rotate: -5,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: -6,
        iconAnimation: 'iconPop 5s ease-in-out infinite',
    },
    {
        icon: <AutoAwesomeRounded sx={iconSx} />,
        bottom: '9%',
        right: '11%',
        rotate: 8,
        dx: 50,
        dy: 50,
        duration: 5,
        delay: -4,
        iconAnimation: 'twinkle 2.8s ease-in-out infinite',
        tall: true,
    },
];

const orbSx = {
    position: 'absolute',
    width: { xs: 360, md: 560 },
    height: { xs: 360, md: 560 },
    borderRadius: '50%',
    filter: 'blur(70px)',
    willChange: 'transform',
};

export function AuthBackground() {
    return (
        <Box
            aria-hidden="true"
            sx={{
                position: 'fixed',
                inset: 0,
                overflow: 'hidden',
                pointerEvents: 'none',
                zIndex: 0,

                '@keyframes driftA': {
                    from: { transform: 'translate(0, 0) scale(1)' },
                    to: { transform: 'translate(90px, 60px) scale(1.15)' },
                },
                '@keyframes driftB': {
                    from: { transform: 'translate(0, 0) scale(1.1)' },
                    to: { transform: 'translate(-80px, -70px) scale(0.95)' },
                },
                '@keyframes driftC': {
                    from: { transform: 'translate(0, 0) scale(1)' },
                    to: { transform: 'translate(-50px, 70px) scale(1.2)' },
                },

                // Плитка плавает по диагонали и покачивается
                '@keyframes floatTile': {
                    from: {
                        transform:
                            'translate(calc(var(--dx) * -1), calc(var(--dy) * -1)) rotate(calc(var(--r) - 6deg))',
                    },
                    to: {
                        transform:
                            'translate(var(--dx), var(--dy)) rotate(calc(var(--r) + 6deg))',
                    },
                },
                // Рамка и свечение плитки мягко разгораются
                '@keyframes tileGlow': {
                    from: {
                        borderColor: 'rgba(148, 163, 184, 0.14)',
                        boxShadow: '0 0 0 rgba(96, 165, 250, 0)',
                        color: 'rgba(148, 163, 184, 0.45)',
                    },
                    to: {
                        borderColor: 'rgba(96, 165, 250, 0.4)',
                        boxShadow: '0 0 26px rgba(96, 165, 250, 0.2)',
                        color: 'rgba(147, 197, 253, 0.85)',
                    },
                },
                // Кубик периодически прокручивается
                '@keyframes diceRoll': {
                    '0%, 55%': { transform: 'rotate(0deg)' },
                    '80%, 100%': { transform: 'rotate(360deg)' },
                },
                // Звёзды мерцают
                '@keyframes twinkle': {
                    '0%, 100%': { transform: 'scale(1)', opacity: 0.6 },
                    '50%': { transform: 'scale(1.3)', opacity: 1 },
                },
                // Лёгкая пульсация (галочка, знак зодиака)
                '@keyframes iconPop': {
                    '0%, 100%': { transform: 'scale(1)' },
                    '50%': { transform: 'scale(1.18)' },
                },

                '@media (prefers-reduced-motion: reduce)': {
                    '&, & *': { animation: 'none !important' },
                },
            }}
        >
            {/* Сетка, проявляется к центру */}
            <Box
                sx={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage:
                        'linear-gradient(rgba(148, 163, 184, 0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.06) 1px, transparent 1px)',
                    backgroundSize: '56px 56px',
                    maskImage:
                        'radial-gradient(ellipse at center, #000 15%, transparent 72%)',
                    WebkitMaskImage:
                        'radial-gradient(ellipse at center, #000 15%, transparent 72%)',
                }}
            />

            {/* Синее пятно, слева сверху */}
            <Box
                sx={[
                    orbSx,
                    {
                        top: '-8%',
                        left: '-6%',
                        background:
                            'radial-gradient(circle, rgba(59, 130, 246, 0.38), transparent 70%)',
                        animation: 'driftA 18s ease-in-out infinite alternate',
                    },
                ]}
            />

            {/* Фиолетовое пятно, справа снизу */}
            <Box
                sx={[
                    orbSx,
                    {
                        bottom: '-10%',
                        right: '-6%',
                        background:
                            'radial-gradient(circle, rgba(139, 92, 246, 0.34), transparent 70%)',
                        animation: 'driftB 22s ease-in-out infinite alternate',
                    },
                ]}
            />

            {/* Тёплый акцент, слабый, справа сверху */}
            <Box
                sx={[
                    orbSx,
                    {
                        top: '4%',
                        right: '14%',
                        width: { xs: 220, md: 320 },
                        height: { xs: 220, md: 320 },
                        background:
                            'radial-gradient(circle, rgba(242, 163, 58, 0.16), transparent 70%)',
                        animation: 'driftC 26s ease-in-out infinite alternate',
                    },
                ]}
            />

            {/* Призрачные плитки кабинета: только на широких экранах */}
            {tiles.map((tile, index) => (
                <Box
                    key={index}
                    sx={{
                        position: 'absolute',
                        top: tile.top,
                        bottom: tile.bottom,
                        left: tile.left,
                        right: tile.right,
                        display: { xs: 'none', lg: 'flex' },
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: tile.tall ? 72 : 92,
                        height: tile.tall ? 112 : 92,
                        borderRadius: 3,
                        border: '1px solid rgba(148, 163, 184, 0.14)',
                        background: 'rgba(148, 163, 184, 0.04)',
                        color: 'rgba(148, 163, 184, 0.45)',
                        '--r': `${tile.rotate}deg`,
                        '--dx': `${tile.dx}px`,
                        '--dy': `${tile.dy}px`,
                        transform: 'rotate(var(--r))',
                        willChange: 'transform',
                        animation: `floatTile ${tile.duration}s ease-in-out ${tile.delay}s infinite alternate, tileGlow ${tile.duration * 0.7}s ease-in-out ${tile.delay}s infinite alternate`,
                    }}
                >
                    <Box
                        sx={{
                            display: 'flex',
                            animation: tile.iconAnimation,
                        }}
                    >
                        {tile.icon}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}
