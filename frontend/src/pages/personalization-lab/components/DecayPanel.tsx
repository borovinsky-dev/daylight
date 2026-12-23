import { Box, CircularProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { getDebugDecay } from '../../../shared/services/news';
import type { DecayDebug } from '../../../shared/services/news';
import { useFetch } from '../../../utils/useFetch';
import { glassCardSx, mutedTextSx } from '../../../shared/ui/common/layoutStyles';

function DecayRow({ item, idx }: { item: DecayDebug; idx: number }) {
    const color = item.vote === 'interesting' ? '#4ade80' : '#f87171';
    return (
        <TableRow>
            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>{idx + 1}</TableCell>
            <TableCell sx={{ fontSize: 11, color: '#94a3b8' }}>{item.article_url}</TableCell>
            <TableCell sx={{ fontSize: 11, color: '#94a3b8' }}>{item.vote === 'interesting' ? '👍' : '👎'}</TableCell>
            <TableCell sx={{ fontSize: 11, color: '#94a3b8' }}>{item.age_days.toFixed(1)}д</TableCell>
            <TableCell sx={{ fontSize: 11, color: '#94a3b8' }}>{item.factor.toFixed(3)}</TableCell>
            <TableCell sx={{ fontSize: 11, color: color, fontWeight: 700 }}>
                {item.current_contribution >= 0 ? '+' : ''}{item.current_contribution.toFixed(2)}
            </TableCell>
        </TableRow>
    );
}

export default function DecayPanel() {
    const { data, loading, error } = useFetch<DecayDebug[]>(() => getDebugDecay(), []);

    if (loading) {
        return <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={28} /></Box>;
    }

    if (error) {
        return <Typography sx={mutedTextSx}>Ошибка: {error}. Проверьте настройки DEBUG.</Typography>;
    }

    if (!data) return null;

    const sorted = [...data].sort((a, b) => a.age_days - b.age_days);

    return (
        <Box sx={glassCardSx}>
            <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1.5 }}>
                Механизм затухания: сила голоса падает вдвое каждые 30 дней (0.5 ^ (age_days/30)).
                Контрольные: 0д (1.0), 30д (0.5), 60д (0.25), 90д (0.125), 120д (0.0625), 180д (0.031).
            </Typography>

            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>#</TableCell>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Ссылка</TableCell>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Голос</TableCell>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Age (д)</TableCell>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Factor</TableCell>
                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Вклад</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {sorted.map((item, i) => (
                            <DecayRow key={i} item={item} idx={i} />
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}
