import { useState, type SyntheticEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Box, Button, Link, TextField } from '@mui/material';
import { AuthLayout } from '../../shared/ui/auth/AuthLayout.tsx';
import { useAuth } from '../../shared/providers/AuthProvider';
import {
    buttonSx,
    fieldSx,
    formSx,
    linkSx,
} from '../../shared/ui/auth/authStyles';

export default function RegisterPage() {
    const { register, login } = useAuth();
    const navigate = useNavigate();

    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();

        setError(null);
        setIsSubmitting(true);

        try {
            await register({
                username,
                email,
                password,
            });

            // Регистрация не выдаёт токены, поэтому сразу же входим,
            // чтобы пользователь попал на Dashboard, а не обратно на форму.
            await login({ email, password });
            navigate('/dashboard', { replace: true });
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
            subtitle="Create your account and get started."
            footer={
                <>
                    Already have an account?{' '}
                    <Link
                        component={RouterLink}
                        to="/login"
                        underline="none"
                        sx={linkSx}
                    >
                        Sign in
                    </Link>
                </>
            }
        >
            <Box component="form" onSubmit={handleSubmit} sx={formSx}>
                {error && <Alert severity="error">{error}</Alert>}

                <TextField
                    label="Username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    fullWidth
                    required
                    autoComplete="username"
                    sx={fieldSx}
                />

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
                    autoComplete="new-password"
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
                    {isSubmitting ? 'Creating account...' : 'Create account'}
                </Button>
            </Box>
        </AuthLayout>
    );
}
