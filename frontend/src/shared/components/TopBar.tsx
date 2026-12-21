import { useEffect, useState, type MouseEvent } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
    Avatar,
    Badge,
    Box,
    ButtonBase,
    Divider,
    IconButton,
    ListItemIcon,
    Menu,
    MenuItem,
    Typography,
} from '@mui/material';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import MenuRounded from '@mui/icons-material/MenuRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import { useAuth } from '../providers/AuthProvider';
import { useProfile } from '../providers/ProfileProvider';
import { toDateKey } from '../providers/SelectedDateProvider';
import { mutedTextSx } from '../ui/common/layoutStyles';
import logo from '../../assets/logo/logo.png';
import TodayHabitsPill from './TodayHabitsPill';
import DiceDropsPill from './DiceDropsPill';

interface TopBarProps {
    onOpenSidebar: () => void;
}

// Верхняя панель на всех страницах кабинета: кнопка меню (мобильные)
// и аккаунт с выпадающим меню в правом углу.
// Панель «плавающая»: с отступом от краёв и закруглёнными углами.
export default function TopBar({ onOpenSidebar }: TopBarProps) {
    const { user, logout } = useAuth();
    const { isComplete } = useProfile();
    const navigate = useNavigate();

    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
    const [now, setNow] = useState(() => new Date());

    // Часы в шапке тикают раз в секунду.
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const timeLabel = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });

    const dateLabel = now.toLocaleDateString('en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
    });

    // В аккаунте показываем username: имя и фамилия это персональные данные
    // из My profile, они здесь не отображаются.
    const displayName = user?.username ?? 'there';

    function openMenu(event: MouseEvent<HTMLElement>) {
        setMenuAnchor(event.currentTarget);
    }

    function closeMenu() {
        setMenuAnchor(null);
    }

    async function handleLogout() {
        closeMenu();
        await logout();
    }

    return (
        <Box
            component="header"
            sx={{
                position: 'sticky',
                top: 12,
                zIndex: (theme) => theme.zIndex.appBar,
                mt: 1.5,
                mx: { xs: 1.5, sm: 2, lg: 3 },
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                px: { xs: 2, sm: 3, lg: 3.5 },
                py: 1,
                borderRadius: 5,
                background: 'rgba(12, 17, 30, 0.72)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(148, 163, 184, 0.14)',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
            }}
        >
            {/* Слева: кнопка меню (мобильные) и логотип со ссылкой на дашборд */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <IconButton
                    onClick={onOpenSidebar}
                    aria-label="Open navigation"
                    sx={{
                        display: { xs: 'inline-flex', md: 'none' },
                        color: '#94a3b8',
                        border: '1px solid rgba(148, 163, 184, 0.16)',
                        borderRadius: 2.5,
                    }}
                >
                    <MenuRounded />
                </IconButton>

                <ButtonBase
                    component={RouterLink}
                    to="/dashboard"
                    aria-label="Go to dashboard"
                    sx={{ display: 'flex', alignItems: 'center', borderRadius: 2 }}
                >
                    <Box
                        component="img"
                        src={logo}
                        alt="Daylight"
                        sx={{ height: 50, width: 'auto', display: 'block' }}
                    />
                </ButtonBase>
            </Box>

            {/* Навигация назад/вперёд по истории браузера (на телефоне скрыта: не хватает места) */}
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.5 }}>
                <IconButton
                    onClick={() => navigate(-1)}
                    aria-label="Go back"
                    size="small"
                    sx={{ color: '#94a3b8', '&:hover': { color: '#f1f5f9' } }}
                >
                    <ArrowBackRounded fontSize="small" />
                </IconButton>

                <IconButton
                    onClick={() => navigate(1)}
                    aria-label="Go forward"
                    size="small"
                    sx={{ color: '#94a3b8', '&:hover': { color: '#f1f5f9' } }}
                >
                    <ArrowForwardRounded fontSize="small" />
                </IconButton>
            </Box>

            {/* Ближайшая привычка на сегодня: всегда сегодняшний день, а не выбранный в календаре */}
            <TodayHabitsPill date={toDateKey(now)} />

            {/* Награды кубика за сегодня: тоже всегда сегодняшний день */}
            <DiceDropsPill />

            <Box sx={{ flexGrow: 1 }} />

            {/* Текущее время и дата */}
            <Box
                aria-live="off"
                sx={{
                    display: { xs: 'none', sm: 'flex' },
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    mr: 1.5,
                    lineHeight: 1.2,
                }}
            >
                <Typography
                    component="time"
                    sx={{
                        fontWeight: 700,
                        fontSize: '0.92rem',
                        fontVariantNumeric: 'tabular-nums',
                        color: '#f1f5f9',
                    }}
                >
                    {timeLabel}
                </Typography>
                <Typography sx={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    {dateLabel}
                </Typography>
            </Box>

            <ButtonBase
                onClick={openMenu}
                aria-haspopup="menu"
                aria-expanded={Boolean(menuAnchor)}
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    py: 0.75,
                    pl: 0.75,
                    pr: 2,
                    borderRadius: 999,
                    background: 'rgba(148, 163, 184, 0.08)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                    transition: 'background 0.2s ease, border-color 0.2s ease',
                    '&:hover': {
                        background: 'rgba(148, 163, 184, 0.14)',
                        borderColor: 'rgba(148, 163, 184, 0.26)',
                    },
                }}
            >
                <Badge
                    overlap="circular"
                    variant="dot"
                    invisible={isComplete}
                    anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
                    sx={{
                        '& .MuiBadge-badge': {
                            background: '#f59e0b',
                            boxShadow: '0 0 0 2px rgba(12, 17, 30, 1)',
                        },
                    }}
                >
                    <Avatar
                        sx={{
                            width: 40,
                            height: 40,
                            fontWeight: 700,
                            fontSize: '1rem',
                            background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
                        }}
                    >
                        {displayName.charAt(0).toUpperCase()}
                    </Avatar>
                </Badge>

                <Typography
                    sx={{
                        fontWeight: 600,
                        fontSize: '0.95rem',
                        maxWidth: 180,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        display: { xs: 'none', sm: 'block' },
                    }}
                >
                    {displayName}
                </Typography>

                <ExpandMoreRounded
                    fontSize="medium"
                    sx={{
                        color: '#94a3b8',
                        transition: 'transform 0.2s ease',
                        transform: menuAnchor ? 'rotate(180deg)' : 'none',
                    }}
                />
            </ButtonBase>

            <Menu
                anchorEl={menuAnchor}
                open={Boolean(menuAnchor)}
                onClose={closeMenu}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{
                    paper: {
                        sx: {
                            mt: 1,
                            minWidth: 220,
                            borderRadius: 3,
                            background: 'rgba(12, 17, 30, 0.96)',
                            backdropFilter: 'blur(18px)',
                            border: '1px solid rgba(148, 163, 184, 0.14)',
                            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.4)',
                        },
                    },
                }}
            >
                <Box sx={{ px: 2, py: 1.25 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', lineHeight: 1.25 }}>
                        {displayName}
                    </Typography>
                    <Typography
                        sx={{
                            ...mutedTextSx,
                            fontSize: '0.75rem',
                            lineHeight: 1.25,
                            wordBreak: 'break-all',
                        }}
                    >
                        {user?.email}
                    </Typography>
                </Box>

                <Divider sx={{ borderColor: 'rgba(148, 163, 184, 0.14)' }} />

                <MenuItem
                    component={RouterLink}
                    to="/settings"
                    onClick={closeMenu}
                    sx={{ py: 1 }}
                >
                    <ListItemIcon sx={{ color: '#94a3b8' }}>
                        <SettingsRounded fontSize="small" />
                    </ListItemIcon>
                    <Typography sx={{ fontSize: '0.88rem' }}>Settings</Typography>
                </MenuItem>

                <MenuItem onClick={handleLogout} sx={{ py: 1 }}>
                    <ListItemIcon sx={{ color: '#94a3b8' }}>
                        <LogoutRounded fontSize="small" />
                    </ListItemIcon>
                    <Typography sx={{ fontSize: '0.88rem' }}>Sign out</Typography>
                </MenuItem>
            </Menu>
        </Box>
    );
}