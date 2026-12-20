import { useState, type SyntheticEvent } from 'react';
import { Alert, Box, Button, Paper, TextField, Typography } from '@mui/material';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import { useAuth } from '../../shared/providers/AuthProvider';
import { mutedTextSx, sectionTitleSx } from '../../shared/ui/common/layoutStyles';

// Settings: данные аккаунта (login, email) и смена username.
// Пока можно менять только username; личные данные живут в My profile.
export default function SettingsPage() {
    const { user, updateAccount } = useAuth();

    const [username, setUsername] = useState(user?.username ?? '');
    const [error, setError] = useState<string | null>(null);
    const [isSaved, setIsSaved] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();

        const trimmed = username.trim();

        if (trimmed === user?.username) {
            setIsSaved(false);
            setError(null);
            return;
        }

        if (trimmed.length < 3) {
            setError('Username must be at least 3 characters.');
            return;
        }

        setError(null);
        setIsSaved(false);
        setIsSubmitting(true);

        try {
            await updateAccount({ username: trimmed });
            setIsSaved(true);
            window.setTimeout(() => setIsSaved(false), 2500);
        } catch (error) {
            setError(
                error instanceof Error ? error.message : 'Something went wrong.',
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    const infoRowSx = {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 2,
        py: 1,
    };

    return (
        <Box sx={{ maxWidth: 560 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <SettingsRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                <Typography sx={sectionTitleSx}>Settings</Typography>
            </Box>

            <Paper
                elevation={0}
                sx={{
                    p: { xs: 2.5, sm: 3.5 },
                    borderRadius: 4,
                    color: '#f1f5f9',
                    background: 'rgba(18, 25, 42, 0.78)',
                    backdropFilter: 'blur(18px)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                    boxShadow: '0 18px 60px rgba(0, 0, 0, 0.28)',
                }}
            >
                <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', mb: 1 }}>
                    Account
                </Typography>

                <Box sx={infoRowSx}>
                    <Typography sx={{ color: '#94a3b8', fontSize: '0.82rem' }}>
                        Login
                    </Typography>
                    <Typography sx={{ fontWeight: 600, fontSize: '0.88rem' }}>
                        {user?.username}
                    </Typography>
                </Box>
                <Box sx={{ ...infoRowSx, pt: 0 }}>
                    <Typography sx={{ color: '#94a3b8', fontSize: '0.82rem' }}>
                        Email
                    </Typography>
                    <Typography
                        sx={{ fontWeight: 600, fontSize: '0.88rem', wordBreak: 'break-all' }}
                    >
                        {user?.email}
                    </Typography>
                </Box>

                <Box component="form" onSubmit={handleSubmit} noValidate sx={{ mt: 2 }}>
                    <TextField
                        label="Username"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        fullWidth
                        autoComplete="username"
                        helperText="This is your login name shown across the app."
                        slotProps={{
                            inputLabel: { sx: { color: '#94a3b8' } },
                            formHelperText: { sx: { color: '#64748b' } },
                        }}
                        sx={{
                            '& .MuiOutlinedInput-root': { borderRadius: 2.5 },
                            '& .MuiInputLabel-root.Mui-focused': { color: '#60a5fa' },
                        }}
                    />

                    {error && (
                        <Alert severity="error" sx={{ mt: 1.5 }}>
                            {error}
                        </Alert>
                    )}

                    {isSaved && (
                        <Alert severity="success" sx={{ mt: 1.5 }}>
                            Username updated.
                        </Alert>
                    )}

                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={isSubmitting}
                            sx={{
                                px: 3,
                                borderRadius: 2.5,
                                textTransform: 'none',
                                fontWeight: 700,
                                color: '#fff',
                                background: 'linear-gradient(100deg, #3b82f6, #8b5cf6)',
                                '&:hover': {
                                    background: 'linear-gradient(100deg, #2563eb, #7c3aed)',
                                },
                            }}
                        >
                            {isSubmitting ? 'Saving...' : 'Save changes'}
                        </Button>
                    </Box>
                </Box>

                <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem', mt: 2 }}>
                    Name, surname and birth date are edited in My profile.
                </Typography>
            </Paper>
        </Box>
    );
}
