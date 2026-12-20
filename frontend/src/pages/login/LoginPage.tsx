import { useState, type SyntheticEvent } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { Alert, Box, Button, Link, TextField } from '@mui/material';
import { AuthLayout } from '../../shared/ui/auth/AuthLayout.tsx';
import { useAuth } from '../../shared/providers/AuthProvider';
import {
    buttonSx,
    fieldSx,
    formSx,
    linkSx,
} from '../../shared/ui/auth/authStyles';

export default function LoginPage() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Куда вернуть пользователя после входа: страница, с которой его
    // выкинуло на /login, или Dashboard по умолчанию.
    const from = (location.state as { from?: string } | null)?.from ?? '/dashboard';

    async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();

        setError(null);
        setIsSubmitting(true);

        try {
            await login({
                email,
                password,
            });
            navigate(from, { replace: true });
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : 'Something went wrong.',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <AuthLayout
            subtitle="Welcome back. Your day starts here."
            footer={
                <>
                    Don&apos;t have an account?{' '}
                    <Link
                        component={RouterLink}
                        to="/register"
                        underline="none"
                        sx={linkSx}
                    >
                        Sign up
                    </Link>
                </>
            }
        >
            <Box component="form" onSubmit={handleSubmit} sx={formSx}>
                {error && <Alert severity="error">{error}</Alert>}

                <TextField
                    label="Email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    fullWidth
                    required
                    autoComplete="email"
                    sx={fieldSx}
                />

                <TextField
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    fullWidth
                    required
                    autoComplete="current-password"
                    sx={fieldSx}
                />

                <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    fullWidth
                    disabled={isSubmitting}
                    sx={buttonSx}
                >
                    {isSubmitting ? 'Signing in...' : 'Sign in'}
                </Button>
            </Box>
        </AuthLayout>
    );
}
