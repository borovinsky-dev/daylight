import type { SxProps, Theme } from '@mui/material/styles';

// Типизируем через SxProps, иначе TS расширяет литералы до string
// (например, textTransform: 'none' превращается в string и не проходит в sx).

export const cardSx: SxProps<Theme> = {
    width: '100%',
    maxWidth: 420,
    p: { xs: 3, sm: 4.5 },
    borderRadius: 4,
    color: '#f1f5f9',
    background: 'rgba(18, 25, 42, 0.82)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(148, 163, 184, 0.14)',
    boxShadow: '0 24px 80px rgba(0, 0, 0, 0.35)',
    animation: 'fadeUp 0.7s ease-out',

    '@keyframes fadeUp': {
        from: {
            opacity: 0,
            transform: 'translateY(20px)',
        },
        to: {
            opacity: 1,
            transform: 'translateY(0)',
        },
    },
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
    },
};

export const formSx: SxProps<Theme> = {
    display: 'flex',
    flexDirection: 'column',
    gap: 2.5,
};

export const dividerSx: SxProps<Theme> = {
    my: 2.5,
    borderColor: 'rgba(148, 163, 184, 0.18)',
};

export const subtitleSx: SxProps<Theme> = {
    color: '#94a3b8',
    fontSize: '0.95rem',
};

export const footerSx: SxProps<Theme> = {
    mt: 3.5,
    color: '#94a3b8',
};

export const fieldSx: SxProps<Theme> = {
    '& .MuiInputLabel-root': {
        color: '#94a3b8',
    },
    '& .MuiInputLabel-root.Mui-focused': {
        color: '#60a5fa',
    },
    '& .MuiOutlinedInput-root': {
        color: '#f1f5f9',
        borderRadius: 2.5,
        backgroundColor: 'rgba(255, 255, 255, 0.025)',
        transition: 'all 0.25s ease',

        '& fieldset': {
            borderColor: 'rgba(148, 163, 184, 0.2)',
        },
        '&:hover fieldset': {
            borderColor: 'rgba(96, 165, 250, 0.55)',
        },
        '&.Mui-focused fieldset': {
            borderColor: '#60a5fa',
            borderWidth: '1px',
        },
    },
};

export const buttonSx: SxProps<Theme> = {
    mt: 1,
    py: 1.5,
    borderRadius: 2.5,
    textTransform: 'none',
    fontSize: '1rem',
    fontWeight: 700,
    color: '#fff',
    background: 'linear-gradient(100deg, #3b82f6, #8b5cf6)',
    boxShadow: '0 8px 24px rgba(59, 130, 246, 0.2)',
    transition: 'all 0.3s ease',

    '&:hover': {
        background: 'linear-gradient(100deg, #2563eb, #7c3aed)',
        boxShadow: '0 10px 30px rgba(99, 102, 241, 0.35)',
        transform: 'translateY(-2px)',
    },
    '&:active': {
        transform: 'translateY(0)',
    },
};

export const linkSx: SxProps<Theme> = {
    color: '#60a5fa',
    fontWeight: 600,
    transition: 'color 0.2s ease',

    '&:hover': {
        color: '#a78bfa',
    },
};
