import { Navigate, Outlet, useLocation } from 'react-router';
import { Box, CircularProgress } from '@mui/material';
import AppLayout from '../shared/components/AppLayout';
import { useAuth } from '../shared/providers/AuthProvider';

// Защищает кабинет: без сессии отправляет на /login,
// запоминая, куда пользователь хотел попасть.
export default function ProtectedRoute() {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return (
            <Box
                sx={{
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <CircularProgress />
            </Box>
        );
    }

    if (!isAuthenticated) {
        return (
            <Navigate
                to="/login"
                replace
                state={{ from: location.pathname }}
            />
        );
    }

    return (
        <AppLayout>
            <Outlet />
        </AppLayout>
    );
}
