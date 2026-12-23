import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import {
    Box,
    Drawer,
    List,
    ListItemButton,
    ListItemIcon,
    Typography,
} from '@mui/material';
import DashboardRounded from '@mui/icons-material/DashboardRounded';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import NewspaperRounded from '@mui/icons-material/NewspaperRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';

// Плавающая панель навигации: свёрнута до иконок, раскрывается при наведении.
const RAIL_WIDTH = 64;
const EXPANDED_WIDTH = 188;
const OFFSET = 16;

interface NavItem {
    label: string;
    to: string;
    icon: ReactNode;
}

const navItems: NavItem[] = [
    { label: 'Dashboard', to: '/dashboard', icon: <DashboardRounded fontSize="small" /> },
    { label: 'Calendar', to: '/calendar', icon: <CalendarMonthRounded fontSize="small" /> },
    { label: 'News', to: '/news', icon: <NewspaperRounded fontSize="small" /> },
    {
        label: 'Overview',
        to: '/personalization',
        icon: <InsightsRounded fontSize="small" />,
    },
    {
        label: 'Lab',
        to: '/personalization-lab',
        icon: <ScienceRounded fontSize="small" />,
    },
    { label: 'My profile', to: '/profile', icon: <PersonRounded fontSize="small" /> },
];

interface SidebarProps {
    open: boolean;
    onClose: () => void;
}

const buttonSx = (active: boolean) => ({
    mb: 0.5,
    borderRadius: 2,
    py: 1,
    px: '14px',
    color: active ? '#f1f5f9' : '#94a3b8',
    transition: 'all 0.2s ease',
    '&.Mui-selected': {
        background:
            'linear-gradient(100deg, rgba(59, 130, 246, 0.22), rgba(139, 92, 246, 0.22))',
        boxShadow: 'inset 2px 0 0 #60a5fa',
    },
    '&.Mui-selected:hover': {
        background:
            'linear-gradient(100deg, rgba(59, 130, 246, 0.3), rgba(139, 92, 246, 0.3))',
    },
    '&:hover': {
        color: '#f1f5f9',
        background: 'rgba(148, 163, 184, 0.08)',
    },
});

const labelSx = (active: boolean) => ({
    ml: 2,
    fontSize: '0.85rem',
    fontWeight: active ? 700 : 500,
    whiteSpace: 'nowrap',
    opacity: 'var(--label-opacity, 1)',
    transition: 'opacity 0.2s ease',
});

export default function Sidebar({ open, onClose }: SidebarProps) {
    const panelSx = {
        background: 'rgba(12, 17, 30, 0.92)',
        backdropFilter: 'blur(18px)',
        border: '1px solid rgba(148, 163, 184, 0.12)',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
    };

    function renderItems(onNavigate?: () => void) {
        return (
            <List dense disablePadding sx={{ width: '100%' }}>
                {navItems.map((item) => (
                    <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={onNavigate}
                        style={{ textDecoration: 'none', color: 'inherit' }}
                    >
                        {({ isActive }) => (
                            <ListItemButton selected={isActive} sx={buttonSx(isActive)}>
                                <ListItemIcon
                                    sx={{ minWidth: 0, color: isActive ? '#60a5fa' : 'inherit' }}
                                >
                                    {item.icon}
                                </ListItemIcon>
                                <Typography sx={labelSx(isActive)}>{item.label}</Typography>
                            </ListItemButton>
                        )}
                    </NavLink>
                ))}
            </List>
        );
    }

    return (
        <>
            {/* Десктоп: колонка со значками, при наведении выдвигается */}
            <Box
                component="aside"
                sx={{
                    display: { xs: 'none', md: 'block' },
                    position: 'fixed',
                    top: '50%',
                    left: OFFSET,
                    transform: 'translateY(-50%)',
                    zIndex: (theme) => theme.zIndex.drawer,
                    borderRadius: '32px',
                    overflow: 'hidden',
                    px: 1,
                    py: 2.5,
                    boxSizing: 'border-box',
                    width: RAIL_WIDTH,
                    '--label-opacity': 0,
                    transition: 'width 0.25s ease',
                    '&:hover': { width: EXPANDED_WIDTH, '--label-opacity': 1 },
                    ...panelSx,
                }}
            >
                <Box sx={{ width: EXPANDED_WIDTH - 16 }}>{renderItems()}</Box>
            </Box>

            {/* Мобильные: выезжающий Drawer */}
            <Drawer
                anchor="left"
                open={open}
                onClose={onClose}
                sx={{ display: { xs: 'block', md: 'none' } }}
                slotProps={{
                    paper: {
                        sx: {
                            ...panelSx,
                            width: EXPANDED_WIDTH,
                            boxSizing: 'border-box',
                            p: 1,
                        },
                    },
                }}
            >
                {renderItems(onClose)}
            </Drawer>
        </>
    );
}
