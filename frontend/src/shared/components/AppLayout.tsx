import { useState, type ReactNode } from 'react';
import { Box } from '@mui/material';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

interface AppLayoutProps {
    children: ReactNode;
}

// Каркас кабинета: верхняя панель с аккаунтом и контент.
// Сайдбар плавающий и не занимает места в раскладке.
export default function AppLayout({ children }: AppLayoutProps) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <TopBar onOpenSidebar={() => setIsSidebarOpen(true)} />

            <Sidebar
                open={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
            />

            <Box
                component="main"
                sx={{
                    flexGrow: 1,
                    minWidth: 0,
                    // Слева на десктопе оставляем место под плавающий сайдбар
                    // (8 px на единицу: 12 = 96 px). Меняйте md, чтобы сдвинуть контент.
                    pl: { xs: 2, sm: 3, md: 12 },
                    pr: { xs: 2, sm: 3, lg: 4 },
                    py: { xs: 2, sm: 3 },
                    position: 'relative',
                }}
            >
                {children}
            </Box>
        </Box>
    );
}