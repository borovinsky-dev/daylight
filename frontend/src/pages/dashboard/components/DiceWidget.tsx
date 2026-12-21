import { useEffect, useRef, useState } from 'react';
import { Box, Button, Snackbar, Typography } from '@mui/material';
import CasinoRounded from '@mui/icons-material/CasinoRounded';
import { useDice } from '../../../shared/providers/DiceProvider';
import { DICE_TEXT } from '../../../shared/data/diceText';
import { glassCardSx, mutedTextSx, sectionTitleSx } from '../../../shared/ui/common/layoutStyles';

const PULSE_MS = 500;
const VIEW = 300; // сторона холста в условных единицах
const DEFAULT_FACE = 6;

// Позиции огоньков для значений 1–6.
const PIPS = [
    [[0, 0]],
    [[-1, -1], [1, 1]],
    [[-1, -1], [0, 0], [1, 1]],
    [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];

const STARS = Array.from({ length: 70 }, (_, i) => ({
    x: (i * 97) % VIEW,
    y: (i * 59 + i * i * 7) % VIEW,
    r: i % 9 ? 0.7 : 1.5,
}));

interface Orb {
    x: number;
    y: number;
    alpha: number;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

// Контур квадрата со срезанными углами (огранка кристалла).
function gemShape(y: number, half: number, cut: number): [number, number][] {
    const corners: [number, number][] = [
        [-half + cut, -half], [half - cut, -half], [half, -half + cut], [half, half - cut],
        [half - cut, half], [-half + cut, half], [-half, half - cut], [-half, -half + cut],
    ];
    return corners.map(([dx, dy]) => [150 + dx, y + dy]);
}

function trace(ctx: CanvasRenderingContext2D, points: [number, number][]) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
}

// Мягкое свечение и звёзды без рамки: сцена сливается с плиткой.
function drawBackground(ctx: CanvasRenderingContext2D, time: number) {
    glow(ctx, 150, 150, 148, 'rgba(99, 102, 241, 0.16)');

    STARS.forEach((star, i) => {
        const distance = Math.hypot(star.x - 150, star.y - 150);
        if (distance > 145) return;
        ctx.globalAlpha = (1 - distance / 145) * (0.6 + 0.4 * Math.sin(time * 1.5 + i));
        ctx.fillStyle = '#e0e7ff';
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.globalAlpha = 1;
}

// Цвета боковых фасок по часовой стрелке, начиная с верхней: свет падает сверху слева.
const FACETS = [
    ['#c7d2fe', '#818cf8'], ['#8b7cf6', '#5b4bc4'], ['#6d4fd0', '#43308f'], ['#4c2f8f', '#2e1f66'],
    ['#4338a0', '#251d63'], ['#3b55b8', '#27347f'], ['#60a5fa', '#3b63c4'], ['#dbeafe', '#93a5fa'],
];

function drawGem(ctx: CanvasRenderingContext2D, y: number, time: number, power: number) {
    glow(ctx, 150, y, 140 + power * 24, `rgba(139, 92, 246, ${0.3 + power * 0.45})`);

    ctx.save();
    ctx.translate(150, 270);
    ctx.scale(1, 0.14);
    glow(ctx, 0, 0, 90, 'rgba(129, 140, 248, 0.6)');
    ctx.restore();

    const outer = gemShape(y, 90, 30);
    const table = gemShape(y, 63, 20);

    FACETS.forEach(([from, to], i) => {
        const next = (i + 1) % 8;
        const gradient = ctx.createLinearGradient(...outer[i], ...table[next]);
        gradient.addColorStop(0, from);
        gradient.addColorStop(1, to);
        trace(ctx, [outer[i], outer[next], table[next], table[i]]);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 231, 255, 0.28)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
    });

    const face = ctx.createLinearGradient(90, y - 60, 210, y + 60);
    face.addColorStop(0, '#34407f');
    face.addColorStop(0.55, '#1c1c4a');
    face.addColorStop(1, '#3d2468');
    trace(ctx, table);
    ctx.fillStyle = face;
    ctx.fill();
    ctx.strokeStyle = `rgba(224, 231, 255, ${0.6 + power * 0.4})`;
    ctx.lineWidth = 1 + power;
    ctx.stroke();

    // Блик, который время от времени пробегает по кристаллу
    ctx.save();
    trace(ctx, outer);
    ctx.clip();
    const x = -60 + ((time * 90) % 900);
    const sheen = ctx.createLinearGradient(x, y - 40, x + 70, y);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, VIEW, VIEW);
    ctx.restore();
}

function drawOrbs(
    ctx: CanvasRenderingContext2D,
    orbs: Orb[],
    face: number,
    y: number,
    power: number,
    still: boolean,
) {
    orbs.forEach((orb, i) => {
        const pip = PIPS[face - 1][i];
        const targetX = pip ? 150 + pip[0] * 30 : 150;
        const targetY = pip ? y + pip[1] * 30 : y;
        const targetAlpha = pip ? 1 : 0;

        const ease = still ? 1 : 0.14;
        orb.x += (targetX - orb.x) * ease;
        orb.y += (targetY - orb.y) * ease;
        orb.alpha += (targetAlpha - orb.alpha) * (still ? 1 : 0.15);

        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = orb.alpha;
        glow(ctx, orb.x, orb.y, 22 + power * 14, 'rgba(167, 139, 250, 0.75)');
        glow(ctx, orb.x, orb.y, 11, '#c7d2fe');
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
    });
}

// Кубик-кристалл: сервер выбирает грань, карточка показывает её и остаток.
export default function DiceWidget() {
    const { state, lastRoll, isRolling, roll, reload } = useDice();

    const [notice, setNotice] = useState<string | null>(null);
    const [pulseUntil, setPulseUntil] = useState(0);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const faceRef = useRef(DEFAULT_FACE);
    const pulseRef = useRef(0);

    const face = lastRoll?.value ?? DEFAULT_FACE;

    // Анимация читает значения из ref: перерисовка ей не нужна.
    useEffect(() => {
        faceRef.current = face;
    }, [face]);

    useEffect(() => {
        pulseRef.current = pulseUntil;
    }, [pulseUntil]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const orbs: Orb[] = Array.from({ length: 6 }, () => ({ x: 150, y: 150, alpha: 0 }));
        let frameId = 0;

        function frame(now: number) {
            if (!canvas || !ctx) return;

            const size = Math.round(canvas.clientWidth * window.devicePixelRatio);
            if (canvas.width !== size) {
                canvas.width = size;
                canvas.height = size;
            }
            ctx.setTransform(size / VIEW, 0, 0, size / VIEW, 0, 0);
            ctx.clearRect(0, 0, VIEW, VIEW);

            const time = still ? 0 : now / 1000;
            const y = 150 + Math.sin(time * 1.4) * 5;

            // Короткая подсветка после броска, без кувыркания.
            const elapsed = now - pulseRef.current;
            const power =
                !still && elapsed >= 0 && elapsed < PULSE_MS
                    ? Math.sin((elapsed / PULSE_MS) * Math.PI)
                    : 0;

            drawBackground(ctx, time);
            drawGem(ctx, y, time, power);
            drawOrbs(ctx, orbs, faceRef.current, y, power, still);

            frameId = window.requestAnimationFrame(frame);
        }

        frameId = window.requestAnimationFrame(frame);
        return () => window.cancelAnimationFrame(frameId);
    }, []);

    async function handleRoll() {
        if (isRolling || !state || state.remaining === 0) return;

        try {
            const rolled = await roll();
            if (!rolled) return;

            setPulseUntil(performance.now() + PULSE_MS);
        } catch (error) {
            const status = (error as { status?: number }).status;
            setNotice(status === 429 ? DICE_TEXT.noRollsError : DICE_TEXT.rollError);
        }
    }

    const isOver = state !== null && state.remaining === 0;

    return (
        <Box sx={glassCardSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                <CasinoRounded sx={{ fontSize: 18, color: '#f2a33a' }} />
                <Typography sx={sectionTitleSx}>{DICE_TEXT.cardTitle}</Typography>
                <Typography sx={{ ...mutedTextSx, fontSize: '0.75rem', ml: 'auto' }}>
                    {DICE_TEXT.forFun}
                </Typography>
            </Box>

            <Box
                sx={{
                    flexGrow: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <Box
                    component="canvas"
                    ref={canvasRef}
                    aria-hidden="true"
                    sx={{
                        display: 'block',
                        width: '100%',
                        maxWidth: 340,
                        aspectRatio: '1',
                    }}
                />
            </Box>

            <Box sx={{ display: 'flex', gap: 1, mt: 1.5 }}>
                <Button
                    onClick={handleRoll}
                    disabled={isRolling || isOver || state === null}
                    sx={{
                        flex: 1,
                        borderRadius: 2.5,
                        textTransform: 'none',
                        fontWeight: 600,
                        color: '#cbd5e1',
                        border: '1px solid rgba(148, 163, 184, 0.25)',
                        '&.Mui-disabled': { color: '#64748b' },
                        '&:hover': {
                            borderColor: 'rgba(242, 163, 58, 0.5)',
                            background: 'rgba(242, 163, 58, 0.08)',
                        },
                    }}
                >
                    {DICE_TEXT.roll}
                </Button>
                {state === null && (
                    <Button
                        onClick={() => void reload()}
                        sx={{ borderRadius: 2.5, textTransform: 'none', color: '#cbd5e1' }}
                    >
                        Retry
                    </Button>
                )}
            </Box>

            <Snackbar
                open={Boolean(notice)}
                autoHideDuration={3500}
                onClose={() => setNotice(null)}
                message={notice}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            />
        </Box>
    );
}
