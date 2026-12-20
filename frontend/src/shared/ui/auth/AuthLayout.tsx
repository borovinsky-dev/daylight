import type { ReactNode } from 'react';
import { Box, Divider, Paper, Typography } from '@mui/material';
import { Logo } from '../logo/Logo';
import { AuthBackground } from './AuthBackground.tsx';
import { cardSx, dividerSx, footerSx, subtitleSx } from './authStyles';

interface AuthLayoutProps {
    subtitle: string;
    children: ReactNode;
    footer: ReactNode;
}

export function AuthLayout({ subtitle, children, footer }: AuthLayoutProps) {
    return (
        <>
            <AuthBackground />

            <Box
                component="main"
                sx={{
                    position: 'relative',
                    zIndex: 1,
                    minHeight: '100vh',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    px: 2,
                    py: 4,
                }}
            >
                <Paper elevation={0} sx={cardSx}>
                    <Box sx={{ mb: 4, textAlign: 'center' }}>
                        <Box component="h1" sx={{ m: 0 }}>
                            <Logo />
                        </Box>

                        <Divider sx={dividerSx} />

                        <Typography sx={subtitleSx}>{subtitle}</Typography>
                    </Box>

                    {children}

                    <Typography
                        variant="body2"

                        sx={{
                            ...footerSx,
                            textAlign: 'center',
                        }}
                    >
                        {footer}
                    </Typography>
                </Paper>
            </Box>
        </>
    );
}
