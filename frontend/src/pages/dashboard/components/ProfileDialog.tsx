import { Backdrop, Box, Dialog, DialogContent, DialogTitle, IconButton } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import ProfileForm from '../../../shared/components/ProfileForm';

interface ProfileDialogProps {
    open: boolean;
    onClose: () => void;
}

// Диалог «My profile» с заблюренным фоном. Фон остаётся кликабельным,
// поэтому диалог можно закрыть и продолжить пользоваться Dashboard.
export default function ProfileDialog({ open, onClose }: ProfileDialogProps) {
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="sm"
            slots={{ backdrop: Backdrop }}
            slotProps={{
                backdrop: {
                    sx: {
                        backgroundColor: 'rgba(6, 9, 16, 0.72)',
                        backdropFilter: 'blur(14px)',
                    },
                },
                paper: {
                    sx: {
                        borderRadius: 4,
                        color: '#f1f5f9',
                        background: 'rgba(18, 25, 42, 0.92)',
                        border: '1px solid rgba(148, 163, 184, 0.16)',
                        boxShadow: '0 24px 80px rgba(0, 0, 0, 0.45)',
                    },
                },
            }}
        >
            <DialogTitle sx={{ pb: 0.5, position: 'relative', pr: 6 }}>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        fontWeight: 700,
                        fontSize: '1.15rem',
                    }}
                >
                    <PersonRounded sx={{ color: '#60a5fa' }} />
                    My profile
                </Box>

                <IconButton
                    onClick={onClose}
                    aria-label="Close"
                    sx={{ position: 'absolute', top: 16, right: 16, color: '#94a3b8' }}
                >
                    <CloseRounded />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ pt: 1 }}>
                {/* После сохранения диалог закрывается сам: при первой
                    регистрации не нужно закрывать его вручную. */}
                <ProfileForm onCancel={onClose} onSaved={onClose} />
            </DialogContent>
        </Dialog>
    );
}
