// ── Dates ─────────────────────────────────────────────────────────────────

export function formatToday(): string {
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    }).format(new Date());
}
