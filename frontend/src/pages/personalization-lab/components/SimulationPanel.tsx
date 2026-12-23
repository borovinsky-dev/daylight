import { useState } from 'react';
import {
    Alert, Box, Button, CircularProgress, FormControlLabel,
    Slider, Switch, Table, TableBody, TableCell, TableContainer,
    TableHead, TableRow, Typography,
} from '@mui/material';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import { postSimulation } from '../../../shared/services/news';
import type { SimulationResponse } from '../../../shared/services/news';
import { glassCardSx, mutedTextSx } from '../../../shared/ui/common/layoutStyles';

const TOGGLES: Array<{ key: string; label: string; color: string }> = [
    { key: 'interests', label: 'Interests', color: '#a78bfa' },
    { key: 'habits', label: 'Habits', color: '#34d399' },
    { key: 'votes', label: 'Article Votes', color: '#fbbf24' },
    { key: 'source', label: 'Source affinity', color: '#f87171' },
    { key: 'topic', label: 'Topic affinity', color: '#60a5fa' },
];

function ToggleRow({ key_, label, color, checked, onChange }: {
    key_: string; label: string; color: string; checked: boolean; onChange: (k: string, v: boolean) => void
}) {
    return (
        <FormControlLabel
            sx={{ mr: 0, mb: 0.5 }}
            control={
                <Switch
                    checked={checked}
                    onChange={(e) => onChange(key_, e.target.checked)}
                    size="small"
                />
            }
            label={<Typography sx={{ fontSize: 12, color: checked ? color : '#64748b' }}>{label}</Typography>}
        />
    );
}

// Simulation: временно отключить сигналы и посмотреть, как изменится рейтинг.
export default function SimulationPanel() {
    const [toggles, setToggles] = useState<Record<string, boolean>>({
        interests: false, habits: false, votes: false, source: false, topic: false,
    });
    const [ageDays, setAgeDays] = useState(0);
    const [simData, setSimData] = useState<SimulationResponse | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [submitted, setSubmitted] = useState(false);

    const handleToggle = (k: string, v: boolean) => {
        setToggles(t => ({ ...t, [k]: v }));
    };

    const runSimulation = async () => {
        setLoading(true);
        setError(null);
        setSubmitted(true);
        try {
            const result = await postSimulation(toggles, ageDays);
            setSimData(result);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box sx={glassCardSx}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '220px 1fr' }, gap: 3 }}>

                {/* Левый блок: переключатели */}
                <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', mb: 1, color: '#f1f5f9' }}>
                        Signals to disable
                    </Typography>
                    <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1.5 }}>
                        Toggle ON = disabled. Re-rank news without this signal.
                    </Typography>

                    <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        {TOGGLES.map(t => (
                            <ToggleRow
                                key={t.key} key_={t.key} label={t.label} color={t.color}
                                checked={toggles[t.key] ?? false} onChange={handleToggle}
                            />
                        ))}
                    </Box>

                    <Box sx={{ mt: 2 }}>
                        <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1 }}>
                            Vote age: {ageDays} days
                        </Typography>
                        <Slider
                            value={ageDays}
                            min={0} max={180} step={5}
                            onChange={(_, v) => setAgeDays(v as number)}
                            size="small"
                            sx={{ color: '#60a5fa' }}
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            {[0, 30, 60, 90, 120, 180].map(d => (
                                <Typography key={d} sx={{ fontSize: 9, color: '#64748b' }}>{d}d</Typography>
                            ))}
                        </Box>
                    </Box>

                    <Button
                        variant="contained"
                        startIcon={loading ? <CircularProgress size={14} /> : <PlayArrowRounded />}
                        onClick={() => void runSimulation()}
                        disabled={loading}
                        sx={{ mt: 2, fontSize: 12, background: '#3b82f6' }}
                    >
                        Run
                    </Button>

                    {error && (
                        <Alert severity="error" sx={{ mt: 1.5, py: 0.5, fontSize: 11 }}>
                            {error}
                        </Alert>
                    )}
                </Box>

                {/* Правый блок: результат */}
                <Box>
                    {!submitted && (
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', minHeight: 120 }}>
                            <Typography sx={mutedTextSx}>
                                Нажмите Run, чтобы симулировать.
                            </Typography>
                        </Box>
                    )}

                    {submitted && !loading && !simData && !error && (
                        <Typography sx={mutedTextSx}>Симуляция вернула пустой результат.</Typography>
                    )}

                    {simData && (
                        <Box>
                            <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1 }}>
                                {simData.explanation}
                            </Typography>

                            <TableContainer>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell sx={{ fontSize: 11, color: '#64748b', width: 32 }}>#</TableCell>
                                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Статья</TableCell>
                                            <TableCell sx={{ fontSize: 11, color: '#64748b', textAlign: 'right' }}>Score</TableCell>
                                            <TableCell sx={{ fontSize: 11, color: '#64748b' }}>Вклады</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {simData.articles.map((a, i) => {
                                            const color = a.score >= 7 ? '#4ade80' : a.score >= 3 ? '#fbbf24' : '#f87171';
                                            const contribs = a.contributions.filter(c => c.amount !== 0);
                                            return (
                                                <TableRow key={a.id} sx={{ '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' } }}>
                                                    <TableCell sx={{ fontSize: 12, color: '#64748b' }}>{i + 1}</TableCell>
                                                    <TableCell sx={{ maxWidth: 240 }}>
                                                        <Typography noWrap sx={{ fontSize: 12 }}>{a.title}</Typography>
                                                        <Typography sx={{ fontSize: 10, color: '#64748b' }}>{a.source}</Typography>
                                                    </TableCell>
                                                    <TableCell sx={{ textAlign: 'right' }}>
                                                        <Typography sx={{ fontWeight: 700, color, fontSize: 13 }}>
                                                            {a.score >= 0 ? '+' : ''}{a.score.toFixed(2)}
                                                        </Typography>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.4 }}>
                                                            {contribs.map((c, ci) => (
                                                                <Box key={ci} sx={{
                                                                    fontSize: 10, color: '#94a3b8',
                                                                    px: 0.5, borderRadius: 1,
                                                                    bgcolor: c.amount > 0 ? 'rgba(74,222,128,0.12)' : 'rgba(248,113,113,0.12)',
                                                                }}>
                                                                    {c.kind}:{c.amount >= 0 ? '+' : ''}{c.amount.toFixed(1)}
                                                                </Box>
                                                            ))}
                                                        </Box>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    );
}
