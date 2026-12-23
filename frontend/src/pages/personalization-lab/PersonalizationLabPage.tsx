import { useState } from 'react';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import { glassCardSx, sectionTitleSx } from '../../shared/ui/common/layoutStyles';
import RankingPanel from './components/RankingPanel';
import SignalsPanel from './components/SignalsPanel';
import DecayPanel from './components/DecayPanel';
import SimulationPanel from './components/SimulationPanel';

type LabTab = 'ranking' | 'signals' | 'decay' | 'simulation';

const TABS: Array<{ value: LabTab; label: string }> = [
    { value: 'ranking', label: 'Ranking' },
    { value: 'signals', label: 'Signals' },
    { value: 'decay', label: 'Decay' },
    { value: 'simulation', label: 'Simulation' },
];

// Personalization Lab: исследование алгоритма ранжирования на реальных данных.
// Четыре раздела: рейтинг с расшифровкой score, сигналы пользователя,
// затухание голосов и симулятор отключения сигналов.
export default function PersonalizationLabPage() {
    const [tab, setTab] = useState<LabTab>('ranking');

    return (
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <ScienceRounded sx={{ fontSize: 18, color: '#f472b6' }} />
                <Typography sx={sectionTitleSx}>Personalization Lab</Typography>
            </Box>

            <Box sx={{ ...glassCardSx, mb: 2, p: 0, overflow: 'hidden' }}>
                <Tabs
                    value={tab}
                    onChange={(_, next: LabTab) => setTab(next)}
                    sx={{
                        px: 2,
                        pt: 1,
                        '& .MuiTab-root': { color: '#94a3b8', minHeight: 48 },
                        '& .Mui-selected': { color: '#60a5fa' },
                    }}
                >
                    {TABS.map((item) => (
                        <Tab key={item.value} value={item.value} label={item.label} />
                    ))}
                </Tabs>
            </Box>

            {tab === 'ranking' && <RankingPanel />}
            {tab === 'signals' && <SignalsPanel />}
            {tab === 'decay' && <DecayPanel />}
            {tab === 'simulation' && <SimulationPanel />}
        </Box>
    );
}
