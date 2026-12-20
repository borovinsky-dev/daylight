import { useState } from 'react'
import { Alert, Box, IconButton, Tooltip } from '@mui/material'
import ThumbUpRounded from '@mui/icons-material/ThumbUpRounded'
import ThumbUpOutlined from '@mui/icons-material/ThumbUpOutlined'
import ThumbDownRounded from '@mui/icons-material/ThumbDownRounded'
import ThumbDownOutlined from '@mui/icons-material/ThumbDownOutlined'
import { clearNewsVote, voteNews, type NewsVote } from '../services/news'

interface NewsVoteButtonsProps {
    articleId: number
    vote: NewsVote | null
    onChanged: () => void
}

// Плавный «поп» иконки при включении голоса.
const popSx = {
    '@keyframes votePop': {
        '0%': { transform: 'scale(0.6)' },
        '60%': { transform: 'scale(1.25)' },
        '100%': { transform: 'scale(1)' },
    },
    animation: 'votePop 260ms ease-out',
}

const buttonSx = {
    transition: 'color 180ms ease, transform 180ms ease',
    '&:active': { transform: 'scale(0.9)' },
}

// 👍 / 👎 по статье. Повторный клик по активной кнопке отменяет голос.
// При ошибке состояние не меняется: показываем Alert, onChanged вызывается
// только после успешного запроса.
export default function NewsVoteButtons({ articleId, vote, onChanged }: NewsVoteButtonsProps) {
    const [isPending, setIsPending] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function handleVote(next: NewsVote) {
        if (isPending) return

        setIsPending(true)
        setError(null)

        try {
            if (vote === next) {
                await clearNewsVote(articleId)
            } else {
                await voteNews(articleId, next)
            }
            onChanged()
        } catch (voteError) {
            setError(voteError instanceof Error ? voteError.message : 'Could not save your vote.')
        } finally {
            setIsPending(false)
        }
    }

    return (
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                <Tooltip title="Interesting">
                    <span>
                        <IconButton
                            size="small"
                            disabled={isPending}
                            onClick={() => void handleVote('interesting')}
                            aria-label="Mark as interesting"
                            sx={{
                                ...buttonSx,
                                color: vote === 'interesting' ? '#4ade80' : '#64748b',
                                ...(vote === 'interesting' ? popSx : {}),
                            }}
                        >
                            {vote === 'interesting' ? <ThumbUpRounded /> : <ThumbUpOutlined />}
                        </IconButton>
                    </span>
                </Tooltip>
                <Tooltip title="Not interesting">
                    <span>
                        <IconButton
                            size="small"
                            disabled={isPending}
                            onClick={() => void handleVote('not_interesting')}
                            aria-label="Mark as not interesting"
                            sx={{
                                ...buttonSx,
                                color: vote === 'not_interesting' ? '#f87171' : '#64748b',
                                ...(vote === 'not_interesting' ? popSx : {}),
                            }}
                        >
                            {vote === 'not_interesting' ? <ThumbDownRounded /> : <ThumbDownOutlined />}
                        </IconButton>
                    </span>
                </Tooltip>
            </Box>

            {error && (
                <Alert severity="error" sx={{ mt: 0.5, py: 0, fontSize: '0.7rem' }}>
                    {error}
                </Alert>
            )}
        </Box>
    )
}
