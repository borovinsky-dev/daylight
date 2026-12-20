import type { SxProps, Theme } from '@mui/material/styles';

// Общие стили карточек кабинета, в тон auth-экранам.

export const glassCardSx: SxProps<Theme> = {
    p: { xs: 2, sm: 2.5 },
    borderRadius: 4,
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    color: '#f1f5f9',
    background: 'rgba(18, 25, 42, 0.78)',
    backdropFilter: 'blur(18px)',
    border: '1px solid rgba(148, 163, 184, 0.14)',
    boxShadow: '0 18px 60px rgba(0, 0, 0, 0.28)',
    transition: 'border-color 0.25s ease, transform 0.25s ease, box-shadow 0.25s ease',

    '&:hover': {
        borderColor: 'rgba(96, 165, 250, 0.32)',
        boxShadow: '0 22px 70px rgba(0, 0, 0, 0.35)',
    },
};

export const sectionTitleSx: SxProps<Theme> = {
    fontSize: '0.78rem',
    fontWeight: 700,
    letterSpacing: '0.12em',
    textTransform: 'uppercase',
    color: '#94a3b8',
};

export const mutedTextSx: SxProps<Theme> = {
    color: '#94a3b8',
    fontSize: '0.9rem',
    lineHeight: 1.6,
};
