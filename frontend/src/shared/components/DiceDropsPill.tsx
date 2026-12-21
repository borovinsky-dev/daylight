import { Box, Skeleton, Typography } from '@mui/material';
import { useDice } from '../providers/DiceProvider';
import { DICE_TEXT } from '../data/diceText';
import { mutedTextSx } from '../ui/common/layoutStyles';

const BORDER = '1px solid rgba(148, 163, 184, 0.14)';

// Капсула в верхней панели: что выпало сегодня, от самой редкой грани.
// На узких экранах остаются 2 самые редкие грани и "+N".
export default function DiceDropsPill() {
    const { state } = useDice();

    const drops = state?.drops ?? [];
    const visible = drops.slice(0, 2);
    const rest = drops.slice(2);

    const ariaLabel = drops.length
        ? `${DICE_TEXT.topBarLabel}: ${drops.map((drop) => `${drop.count} ${drop.rarity}`).join(', ')}`
        : `${DICE_TEXT.topBarLabel}: ${DICE_TEXT.topBarEmpty}`;

    let content;
    if (!state) {
        content = <Skeleton width={80} height={18} sx={{ bgcolor: 'rgba(148, 163, 184, 0.15)' }} />;
    } else if (drops.length === 0) {
        content = (
            <Typography noWrap sx={{ fontSize: '0.86rem', fontWeight: 600, color: '#f1f5f9' }}>
                {DICE_TEXT.topBarEmpty}
            </Typography>
        );
    } else {
        content = (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                {visible.map((drop) => (
                    <Typography
                        key={drop.value}
                        noWrap
                        title={drop.rarity}
                        sx={{ fontSize: '0.86rem', fontWeight: 600, color: '#f1f5f9' }}
                    >
                        {drop.emoji}×{drop.count}
                    </Typography>
                ))}
                {rest.length > 0 && (
                    <Typography
                        noWrap
                        sx={{ ...mutedTextSx, fontSize: '0.78rem', display: { xs: 'none', sm: 'block' } }}
                    >
                        {rest.map((drop) => `${drop.emoji}×${drop.count}`).join(' ')}
                    </Typography>
                )}
                {rest.length > 0 && (
                    <Typography sx={{ ...mutedTextSx, fontSize: '0.78rem', display: { xs: 'block', sm: 'none' } }}>
                        +{rest.length}
                    </Typography>
                )}
            </Box>
        );
    }

    return (
        <Box
            role="status"
            aria-label={ariaLabel}
            sx={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                minWidth: 0,
                maxWidth: { xs: 116, sm: 240, lg: 320 },
                px: { xs: 1, sm: 1.5 },
                py: 0.5,
                borderRadius: 999,
                background: 'rgba(148, 163, 184, 0.08)',
                border: BORDER,
                transition: 'border-color 0.2s ease',
                '&:hover': { borderColor: 'rgba(148, 163, 184, 0.26)' },
            }}
        >
            <Typography
                sx={{
                    fontSize: '0.68rem',
                    lineHeight: 1.2,
                    color: '#94a3b8',
                    display: { xs: 'none', sm: 'block' },
                }}
            >
                {DICE_TEXT.topBarLabel}
            </Typography>
            {content}
        </Box>
    );
}
