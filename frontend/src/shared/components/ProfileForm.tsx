import { useMemo, useState, type SyntheticEvent } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from 'dayjs';
import 'dayjs/locale/en';
import { useProfile } from '../providers/ProfileProvider';
import {
    getAge,
    getZodiac,
    isBirthDateValid,
    type ProfileData,
} from '../utils/profile';
import { mutedTextSx } from '../ui/common/layoutStyles';

interface ProfileFormProps {
    onCancel?: () => void;
    onSaved?: () => void;
}

// Поля профиля: имя, фамилия и дата рождения (возраст и знак зодиака
// считаются на лету). Логин и email живут в аккаунте, интересы на News.
export default function ProfileForm({ onCancel, onSaved }: ProfileFormProps) {
    const { profile, saveProfile } = useProfile();

    const [firstName, setFirstName] = useState(profile?.firstName ?? '');
    const [lastName, setLastName] = useState(profile?.lastName ?? '');
    const [birthDate, setBirthDate] = useState(profile?.birthDate ?? '');
    const [error, setError] = useState<string | null>(null);
    const [isSaved, setIsSaved] = useState(false);

    const zodiac = useMemo(() => {
        if (!birthDate || !isBirthDateValid(birthDate)) return null;
        return getZodiac(birthDate);
    }, [birthDate]);

    const age = useMemo(() => {
        if (!birthDate || !isBirthDateValid(birthDate)) return null;
        return getAge(birthDate);
    }, [birthDate]);

    function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
        event.preventDefault();

        if (birthDate && !isBirthDateValid(birthDate)) {
            setError('Enter a valid birth date (in the past).');
            return;
        }

        setError(null);

        const data: ProfileData = {
            firstName: firstName.trim() || undefined,
            lastName: lastName.trim() || undefined,
            birthDate: birthDate || null,
            // Интересы теперь на сервере и редактируются на News page.
            interests: profile?.interests ?? [],
        };

        saveProfile(data);
        setIsSaved(true);
        window.setTimeout(() => setIsSaved(false), 2500);
        onSaved?.();
    }

    const fieldSx = {
        '& .MuiOutlinedInput-root': { borderRadius: 2.5 },
        '& .MuiInputLabel-root': { color: '#94a3b8' },
        '& .MuiInputLabel-root.Mui-focused': { color: '#60a5fa' },
    };

    return (
        <Box component="form" onSubmit={handleSubmit} noValidate>
            <Box
                sx={{
                    display: 'grid',
                    gap: 2,
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                }}
            >
                <TextField
                    label="First name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    fullWidth
                    autoComplete="given-name"
                    slotProps={{ inputLabel: { sx: { color: '#94a3b8' } } }}
                    sx={fieldSx}
                />
                <TextField
                    label="Last name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    fullWidth
                    autoComplete="family-name"
                    slotProps={{ inputLabel: { sx: { color: '#94a3b8' } } }}
                    sx={fieldSx}
                />
            </Box>

            {/* Календарь на английском независимо от языка браузера */}
            <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="en">
                <DatePicker
                    label="Birth date"
                    value={birthDate ? dayjs(birthDate) : null}
                    onChange={(value) =>
                        setBirthDate(value && value.isValid() ? value.format('YYYY-MM-DD') : '')
                    }
                    format="MM/DD/YYYY"
                    minDate={dayjs('1900-01-01')}
                    maxDate={dayjs()}
                    openTo="year"
                    views={['year', 'month', 'day']}
                    slotProps={{
                        textField: {
                            fullWidth: true,
                            helperText:
                                age !== null && zodiac
                                    ? `Age: ${age} · Zodiac: ${zodiac}`
                                    : 'Used for your age and zodiac sign',
                            sx: { mt: 2, ...fieldSx },
                            slotProps: {
                                inputLabel: { sx: { color: '#94a3b8' } },
                                formHelperText: {
                                    sx: { color: zodiac ? '#a78bfa' : '#64748b' },
                                },
                            },
                        },
                        desktopPaper: {
                            sx: {
                                bgcolor: '#0f172a',
                                backgroundImage: 'none',
                                border: '1px solid rgba(148, 163, 184, 0.2)',
                                borderRadius: 3,
                            },
                        },
                    }}
                />
            </LocalizationProvider>

            {error && (
                <Alert severity="error" sx={{ mt: 2 }}>
                    {error}
                </Alert>
            )}

            {isSaved && (
                <Alert severity="success" sx={{ mt: 1.5 }}>
                    Profile saved.
                </Alert>
            )}

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 3 }}>
                {onCancel && (
                    <Button
                        type="button"
                        onClick={onCancel}
                        sx={{ textTransform: 'none', color: '#94a3b8' }}
                    >
                        Cancel
                    </Button>
                )}

                <Button
                    type="submit"
                    variant="contained"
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
                    Save profile
                </Button>
            </Box>

            <Typography sx={{ ...mutedTextSx, fontSize: '0.72rem', mt: 2 }}>
                Login and email are account details and can’t be changed here.
                Interests are managed on the News page.
            </Typography>
        </Box>
    );
}