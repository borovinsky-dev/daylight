import { createTheme } from '@mui/material/styles';

// Общая тема приложения: тёмная палитра, акценты из макета Daylight.
export const theme = createTheme({
    palette: {
        mode: 'dark',
        background: {
            default: '#090d18',
            paper: '#12192a',
        },
        primary: {
            main: '#90caf9',
        },
    },
    typography: {
        fontFamily: 'Inter, Arial, sans-serif',
    },
});
