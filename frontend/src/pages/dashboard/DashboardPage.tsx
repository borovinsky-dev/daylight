import { useEffect, useState } from 'react';
import { Box } from '@mui/material';
import { useAuth } from '../../shared/providers/AuthProvider';
import { useProfile } from '../../shared/providers/ProfileProvider';
import { getZodiac } from '../../shared/utils/profile';
import ProfileDialog from './components/ProfileDialog';
import HoroscopeCard from './components/HoroscopeCard';
import TarotCardWidget from './components/TarotCardWidget';
import DiceWidget from './components/DiceWidget';
import NewsTile from './components/NewsTile';
import CalendarPreview from './components/CalendarPreview';

export default function DashboardPage() {
    const { user } = useAuth();
    const { profile, isComplete, isLoaded } = useProfile();

    const [isProfileOpen, setIsProfileOpen] = useState(false);

    // После входа или регистрации профиль открывается сразу,
    // но фон не блокируется: диалог можно закрыть и пользоваться Dashboard.
    useEffect(() => {
        if (!isLoaded) return;

        const key = `daylight.news.onboarding.${user?.id ?? 'guest'}`;

        if (!isComplete && !localStorage.getItem(key)) {
            setIsProfileOpen(true);
            localStorage.setItem(key, '1');
        }
    }, [isLoaded, isComplete, user?.id]);

    const horoscope = profile?.birthDate ? getZodiac(profile.birthDate) : null;

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                minHeight: 'calc(100vh - 150px)',
            }}
        >
            {/* Сетка на всю оставшуюся высоту, чтобы всё влезало на один экран */}
            <Box
                sx={{
                    display: 'grid',
                    gap: 1.5,
                    flexGrow: 1,
                    minHeight: 0,
                    gridTemplateColumns: {
                        xs: '1fr',
                        sm: 'repeat(2, 1fr)',
                        lg: 'repeat(3, 1fr)',
                    },
                    gridTemplateRows: {
                        sm: 'auto',
                        lg: 'repeat(2, minmax(0, 1fr))',
                    },
                }}
            >
                <HoroscopeCard horoscope={horoscope} onOpenProfile={() => setIsProfileOpen(true)} />
                <CalendarPreview />
                <TarotCardWidget />
                <DiceWidget />
                <Box sx={{ gridColumn: { xs: 'auto', lg: 'span 2' }, minHeight: 0 }}>
                    <NewsTile />
                </Box>
            </Box>

            <ProfileDialog open={isProfileOpen} onClose={() => setIsProfileOpen(false)} />
        </Box>
    );
}
