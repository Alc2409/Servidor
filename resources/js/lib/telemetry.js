/* The console page's live telemetry: readings parsed from Pelican's stat
   spans, a rolling history, and the geometry of the gauges and the stream
   chart. Kept free of the DOM so it can be tested. */

const UNITS = {
    b: 1,
    kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12,
    kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
};

/* "1.5 GiB" -> bytes, "12.3 %" -> 12.3, "∞" -> Infinity; null when it is
   not a reading yet (Pelican shows a placeholder until the socket reports). */
function parseLocalizedNumber(text) {
    let n = String(text).replace(/[\s\u00a0]/g, '');
    const comma = n.lastIndexOf(',');
    const dot = n.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) {
        // The last separator is the decimal mark; the other one is thousands.
        if (comma > dot) n = n.replace(/\./g, '').replace(',', '.');
        else n = n.replace(/,/g, '');
    } else if (comma >= 0) {
        const parts = n.split(',');
        // A three-digit final group is normally a thousands separator.
        n = parts.length > 2 && parts.at(-1).length === 3
            ? parts.join('')
            : n.replace(',', '.');
    } else if ((n.match(/\./g) || []).length > 1) {
        const parts = n.split('.');
        n = parts.at(-1).length === 3 ? parts.join('') : `${parts.slice(0, -1).join('')}.${parts.at(-1)}`;
    }
    return Number(n);
}

export function parseAmount(text) {
    const t = String(text ?? '').trim().replace(/[\s\u00a0]/g, '');
    if (!t) return null;
    if (t === '∞') return Infinity;
    const m = t.match(/^(-?[\d.,]+)(%|[kmgt]?i?b)?$/i);
    if (!m) return null;
    const n = parseLocalizedNumber(m[1]);
    if (!Number.isFinite(n)) return null;
    const unit = (m[2] || '').toLowerCase();
    if (unit === '%' || unit === '') return n;
    return UNITS[unit] != null ? n * UNITS[unit] : null;
}

/* "used / limit" -> { used, limit, fraction }. With no finite limit, a
   percentage still gives a fraction of one core (CPU); anything else has
   none. */
export function parseReading(text) {
    const raw = String(text ?? '');
    const [a, b] = raw.split('/');
    const used = parseAmount(a);
    const limit = b === undefined ? null : parseAmount(b);
    let fraction = null;
    if (used != null && limit != null && Number.isFinite(limit) && limit > 0) {
        fraction = used / limit;
    } else if (used != null && /%/.test(a ?? '')) {
        fraction = used / 100;
    }
    if (fraction != null) fraction = Math.max(0, Math.min(1, fraction));
    return { used, limit, fraction };
}

/* Same thresholds Pelican's server cards use. */
export function level(fraction, warn = 0.7, danger = 0.9) {
    if (fraction == null) return 'idle';
    if (fraction >= danger) return 'bad';
    if (fraction >= warn) return 'warn';
    return 'ok';
}

/* Rolling history: append a sample and drop what has scrolled out. */
export function pushSample(history, t, value, windowMs) {
    if (value != null && Number.isFinite(value)) history.push({ t, v: value });
    const cutoff = t - windowMs - 2000;
    while (history.length && history[0].t < cutoff) history.shift();
    return history;
}

/* Frame-rate independent easing toward a target. */
export function approach(current, target, dtMs, halfLifeMs = 220) {
    if (current == null || target == null) return target;
    return target + (current - target) * Math.pow(0.5, dtMs / halfLifeMs);
}

/* A 270-degree gauge opening at the bottom: start and end angles in canvas
   radians, and the angle a fraction reaches. */
export const GAUGE_START = Math.PI * 0.75;
export const GAUGE_SWEEP = Math.PI * 1.5;
export function gaugeAngle(fraction) {
    return GAUGE_START + GAUGE_SWEEP * Math.max(0, Math.min(1, fraction ?? 0));
}

/* Points of a series in a chart box, newest at the right edge. */
export function streamPoints(history, now, windowMs, box) {
    const { x, y, w, h } = box;
    return history.map((s) => ({
        x: x + w - ((now - s.t) / windowMs) * w,
        y: y + h - Math.max(0, Math.min(1, s.v)) * h,
    }));
}
