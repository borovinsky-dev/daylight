import type { ReactNode } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { AuthProvider } from '../shared/providers/AuthProvider';
import { ProfileProvider } from '../shared/providers/ProfileProvider';
import { SelectedDateProvider } from '../shared/providers/SelectedDateProvider';
import { theme } from './theme';

interface ProvidersProps {
    children: ReactNode;
}

export default function Providers({ children }: ProvidersProps) {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <AuthProvider>
                <ProfileProvider>
                    <SelectedDateProvider>{children}</SelectedDateProvider>
                </ProfileProvider>
            </AuthProvider>
        </ThemeProvider>
    );
}
