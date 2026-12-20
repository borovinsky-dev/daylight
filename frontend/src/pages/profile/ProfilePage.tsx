import { Avatar, Box, Chip, Link as MuiLink, Paper, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import PersonRounded from '@mui/icons-material/PersonRounded';
import { Link } from 'react-router';
import ProfileForm from '../../shared/components/ProfileForm';
import { useProfile } from '../../shared/providers/ProfileProvider';
import { useAuth } from '../../shared/providers/AuthProvider';
import { getAge, getZodiac, isBirthDateValid } from '../../shared/utils/profile';
import { sectionTitleSx } from '../../shared/ui/common/layoutStyles';

const cardSx: SxProps<Theme> = {
    p: { xs: 2.5, sm: 3.5 },
    borderRadius: 4,
    color: '#f1f5f9',
    background: 'rgba(18, 25, 42, 0.78)',
    backdropFilter: 'blur(18px)',
    border: '1px solid rgba(148, 163, 184, 0.14)',
    boxShadow: '0 18px 60px rgba(0, 0, 0, 0.28)',
};

const cardTitleSx = { fontWeight: 700, fontSize: '0.85rem', mb: 2 };

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
    return (
        <Box
            sx={{
                flex: 1,
                p: 2,
                borderRadius: 3,
                background: 'rgba(148, 163, 184, 0.06)',
                border: '1px solid rgba(148, 163, 184, 0.1)',
            }}
        >
            <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8', letterSpacing: 0.6, mb: 0.5 }}>
                {label.toUpperCase()}
            </Typography>
            <Typography
                sx={{ fontSize: '1.35rem', fontWeight: 700, color: accent ? '#a78bfa' : '#f1f5f9' }}
            >
                {value}
            </Typography>
        </Box>
    );
}

// My profile: личные данные (имя, фамилия, дата рождения).
// Данные аккаунта (login, email, username) живут в Settings.
export default function ProfilePage() {
    const { profile } = useProfile();
    const { user } = useAuth();

    const hasDate = !!profile?.birthDate && isBirthDateValid(profile.birthDate);
    const age = hasDate ? getAge(profile!.birthDate!) : null;
    const zodiac = hasDate ? getZodiac(profile!.birthDate!) : null;

    const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
    const initials = name
        ? name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
        : '?';
    // Интересы живут на сервере: источник правды - user из /auth/me.
    const interests = user?.interests ?? [];

    return (
        <Box sx={{ maxWidth: 980, mx: 'auto', pr: { xs: 0, md: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <PersonRounded sx={{ fontSize: 18, color: '#60a5fa' }} />
                <Typography sx={sectionTitleSx}>My profile</Typography>
            </Box>

            <Box
                sx={{
                    display: 'grid',
                    gap: 3,
                    gridTemplateColumns: { xs: '1fr', md: '1.35fr 1fr' },
                    alignItems: 'start',
                }}
            >
                {/* Левая колонка: форма */}
                <Paper elevation={0} sx={cardSx}>
                    <Typography sx={cardTitleSx}>Personal details</Typography>
                    <ProfileForm />
                </Paper>

                {/* Правая колонка: сводка и интересы */}
                <Box sx={{ display: 'grid', gap: 3 }}>
                    <Paper elevation={0} sx={{ ...cardSx, position: 'relative', overflow: 'hidden' }}>
                        {/* мягкое свечение сверху */}
                        <Box
                            sx={{
                                position: 'absolute',
                                inset: '-60px -40px auto -40px',
                                height: 160,
                                pointerEvents: 'none',
                                background:
                                    'radial-gradient(ellipse at 30% 0%, rgba(59,130,246,0.28), transparent 65%), radial-gradient(ellipse at 80% 0%, rgba(139,92,246,0.24), transparent 65%)',
                            }}
                        />

                        <Box sx={{ position: 'relative' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                                <Avatar
                                    sx={{
                                        width: 60,
                                        height: 60,
                                        fontWeight: 700,
                                        fontSize: '1.2rem',
                                        color: '#fff',
                                        background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
                                        boxShadow: '0 8px 24px rgba(99, 102, 241, 0.4)',
                                    }}
                                >
                                    {initials}
                                </Avatar>
                                <Box>
                                    <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>
                                        {name || 'Your name'}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                        {hasDate ? 'Profile complete' : 'Add your birth date'}
                                    </Typography>
                                </Box>
                            </Box>

                            {hasDate && zodiac && age !== null ? (
                                <Box sx={{ display: 'flex', gap: 1.5 }}>
                                    <Stat label="Age" value={String(age)} />
                                    <Stat
                                        label="Zodiac"
                                        value={`${zodiac.emoji} ${zodiac.zodiac}`}
                                        accent
                                    />
                                </Box>
                            ) : (
                                <Box
                                    sx={{
                                        p: 2,
                                        borderRadius: 3,
                                        textAlign: 'center',
                                        border: '1px dashed rgba(148, 163, 184, 0.25)',
                                        color: '#94a3b8',
                                        fontSize: '0.85rem',
                                    }}
                                >
                                    Your age and zodiac sign will appear here.
                                </Box>
                            )}
                        </Box>
                    </Paper>

                    <Paper elevation={0} sx={cardSx}>
                        <Typography sx={cardTitleSx}>Interests</Typography>

                        {interests.length > 0 ? (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                                {interests.map((interest) => (
                                    <Chip
                                        key={interest}
                                        label={interest}
                                        size="small"
                                        sx={{
                                            color: '#c7d2fe',
                                            background: 'rgba(99, 102, 241, 0.16)',
                                            border: '1px solid rgba(129, 140, 248, 0.3)',
                                        }}
                                    />
                                ))}
                            </Box>
                        ) : (
                            <Typography sx={{ fontSize: '0.85rem', color: '#94a3b8', mb: 2 }}>
                                No interests yet.
                            </Typography>
                        )}

                        <MuiLink
                            component={Link}
                            to="/news"
                            underline="hover"
                            sx={{ fontSize: '0.8rem', color: '#60a5fa' }}
                        >
                            Manage on the News page →
                        </MuiLink>
                    </Paper>
                </Box>
            </Box>
        </Box>
    );
}