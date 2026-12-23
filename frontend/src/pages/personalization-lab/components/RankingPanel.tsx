import { useState } from 'react';
import {
    Alert, Box, Collapse, Skeleton, Table, TableBody, TableCell,
    TableContainer, TableHead, TableRow, Typography
} from '@mui/material';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import KeyboardArrowUpRounded from '@mui/icons-material/KeyboardArrowUpRounded';
import { getDebugRanking } from '../../../shared/services/news';
import type { RankedArticleDebug, SignalContribution } from '../../../shared/services/news';
import { glassCardSx, mutedTextSx } from '../../../shared/ui/common/layoutStyles';
import { useFetch } from '../../../utils/useFetch';

const KIND_COLORS: Record<string, string> = {
    interest: '#a78bfa',
    habit: '#34d399',
    article_vote: '#fbbf24',
    source: '#f87171',
    topic: '#60a5fa',
};

function ContribBadge({ c }: { c: SignalContribution }) {
    const color = KIND_COLORS[c.kind ?? ''] ?? '#94a3b8';
    return (
        <Box
            sx={{
                display: 'inline-flex', alignItems: 'center', gap: 0.5,
                fontSize: 11, px: 0.6, py: 0.2,
                border: `1px solid ${color}55`,
                borderRadius: '4px', color, flexShrink: 0,
            }}
        >
            <Box sx={{ fontWeight: 700, color: '#f1f5f9' }}>
                {c.amount >= 0 ? '+' : ''}{c.amount.toFixed(1)}
            </Box>
            <Box sx={{ opacity: 0.7, textTransform: 'capitalize' }}>
                {c.kind?.replace('_', ' ')}
            </Box>
        </Box>
    );
}

function ArticleRow({ article, rank }: { article: RankedArticleDebug; rank: number }) {
    const [open, setOpen] = useState(false);
    const scoreColor = article.score >= 7 ? '#4ade80' : article.score >= 3 ? '#fbbf24' : '#f87171';

    return (
        <>
            <TableRow sx={{ '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' } }}>
                <TableCell sx={{ width: 44, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                    #{rank}
                </TableCell>
                <TableCell sx={{ maxWidth: 340 }}>
                    <Typography noWrap sx={{ fontSize: 13, color: '#f1f5f9' }}>
                        <a href={article.url} target="_blank" rel="noopener noreferrer"
                           style={{ color: 'inherit', textDecoration: 'none' }}>
                            {article.title}
                        </a>
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: '#64748b' }}>{article.source}</Typography>
                </TableCell>
                <TableCell sx={{ width: 80, textAlign: 'right' }}>
                    <Box sx={{
                        display: 'inline-block', px: 1, py: 0.25, borderRadius: '6px',
                        fontSize: 13, fontWeight: 700,
                        background: `${scoreColor}22`, color: scoreColor,
                    }}>
                        {article.score >= 0 ? '+' : ''}{article.score.toFixed(2)}
                    </Box>
                </TableCell>
                <TableCell sx={{ width: 48 }}>
                    <Box sx={{ color: '#94a3b8', cursor: 'pointer', display: 'flex', justifyContent: 'flex-end' }}
                         onClick={() => setOpen(!open)}>
                        {open ? <KeyboardArrowUpRounded fontSize="small" /> : <KeyboardArrowDownRounded fontSize="small" />}
                    </Box>
                </TableCell>
            </TableRow>
            <TableRow>
                <TableCell sx={{ p: 0, border: 0 }} colSpan={99}>
                    <Collapse in={open} timeout={200}>
                        <Box sx={{ px: 2, pb: 2, pt: 0.5 }}>
                            <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1 }}>
                                {article.reasons.join(' · ')}
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                {article.contributions.map((c, i) => <ContribBadge key={i} c={c} />)}
                            </Box>
                        </Box>
                    </Collapse>
                </TableCell>
            </TableRow>
        </>
    );
}

// Ranking: рейтинг новостей с детальной разбивкой вкладов.
// Score = Σ вкладов. Разверните строку, чтобы увидеть каждый сигнал отдельно.
export default function RankingPanel() {
    const { data, loading, error } = useFetch<RankedArticleDebug[]>(
        () => getDebugRanking(30),
        [],
    );

    return (
        <Box sx={glassCardSx}>
            <Typography sx={{ ...mutedTextSx, fontSize: 11, mb: 1.5 }}>
                Score = Σ (interest + habit + article_vote + source + topic). Разверните строку, чтобы увидеть разбивку.
            </Typography>

            {loading && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                    {[0, 1, 2, 3].map(i => (
                        <Skeleton key={i} variant="rectangular" height={40} sx={{ borderRadius: 2 }} />
                    ))}
                </Box>
            )}

            {error && <Alert severity="error">{error}</Alert>}

            {!loading && !error && data?.length === 0 && (
                <Typography sx={mutedTextSx}>Новостей пока нет. Подождите, пока GDELT обновит кэш.</Typography>
            )}

            {!loading && !error && (data?.length ?? 0) > 0 && (
                <TableContainer>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell sx={{ color: '#64748b', fontSize: 11, width: 44 }}>#</TableCell>
                                <TableCell sx={{ color: '#64748b', fontSize: 11 }}>Статья</TableCell>
                                <TableCell sx={{ color: '#64748b', fontSize: 11, textAlign: 'right' }}>Score</TableCell>
                                <TableCell sx={{ color: '#64748b', fontSize: 11, width: 48 }} />
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {data!.map((a, i) => (
                                <ArticleRow key={a.id} article={a} rank={i + 1} />
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}
        </Box>
    );
}
