// The same rules are used by browser, camera and host-trace reports.
// DOM and rAF diagnostics never substitute for presentation timestamps.
export function overall(results) {
  const statuses = results.map(r => r?.status);
  if (statuses.includes('fail')) return 'fail';
  if (!statuses.includes('pass') || statuses.some(s => s !== 'pass' && s !== 'n/a')) return 'unverified';
  return 'pass';
}

export function stats(samples) {
  const sorted = samples.filter(Number.isFinite).sort((a, b) => a - b);
  const percentile = n => sorted[Math.ceil(n * sorted.length / 100) - 1] ?? null;
  return {count: sorted.length, p50: percentile(50), p95: percentile(95), p99: percentile(99), max: percentile(100)};
}

const list = value => Array.isArray(value) ? value : [];
const missing = reason => ({status: 'unverified', reason, count: 0});
const validId = id => Number.isSafeInteger(id) && id >= 0;
const finite = Number.isFinite;

export function latency(metric, trace) {
  const sources = {input: ['sensor', 'high-speed-camera'], render: ['frame-trace']};
  if (!sources[metric]?.includes(trace?.source) || trace.synchronized !== true)
    return missing('Need matched endpoints on a synchronized clock');
  const durations = [], over = [], uncertain = [], seen = new Set();
  let lost = 0;
  for (const sample of list(trace.samples)) {
    const {id, startMs, endMs, uncertaintyMs} = sample || {};
    if (!validId(id) || seen.has(id) || !finite(startMs) || !finite(endMs) || endMs < startMs ||
        !finite(uncertaintyMs) || uncertaintyMs < 0 || !finite(endMs - startMs)) {
      lost++;
      continue;
    }
    seen.add(id);
    const duration = endMs - startMs;
    durations.push(duration);
    if (duration - uncertaintyMs > 5) over.push(id);
    else if (duration + uncertaintyMs > 5) uncertain.push(id);
  }
  if (!durations.length) return missing('No valid matched timestamps and uncertainty');
  return {status: over.length ? 'fail' : uncertain.length || lost ? 'unverified' : 'pass',
    source: trace.source, ...stats(durations), lost, over5ms: over.length, over, uncertain};
}

// One slot per target refresh opportunity. Only a new, target-specific frame
// counts. A missing observation is not evidence that a frame was dropped.
export function presentation(trace) {
  const {maxHz, allowedHz, slots, source} = trace || {};
  if (!['display-trace', 'high-speed-camera'].includes(source) ||
      !finite(maxHz) || maxHz <= 0 || !finite(allowedHz) || allowedHz <= 0)
    return missing('Missing display schedule or refresh mode');
  let missed = 0, longest = 0, streak = 0, lost = 0, count = 0, last = -1;
  const intervals = [];
  let previous;
  for (const slot of list(slots)) {
    const {id, state, presentedMs} = slot || {};
    if (!validId(id) || id <= last) { lost++; previous = undefined; streak = 0; continue; }
    if (last >= 0 && id !== last + 1) { lost += id - last - 1; previous = undefined; streak = 0; }
    last = id;
    if (state === 'missed') {
      missed++;
      longest = Math.max(longest, ++streak);
      continue;
    }
    streak = 0;
    if (state === 'presented' && finite(presentedMs) && (previous === undefined || presentedMs > previous)) {
      if (previous !== undefined) intervals.push(presentedMs - previous);
      previous = presentedMs;
      count++;
    } else {
      if (state !== 'idle') lost++;
      previous = undefined;
    }
  }
  return {status: missed || (count && allowedHz < maxHz) ? 'fail' :
      lost || !intervals.length || trace.scheduleKnown !== true ? 'unverified' : 'pass',
    source, maxHz, allowedHz, budgetMs: 1000 / maxHz, count, lost, missed, longest, intervalMs: stats(intervals)};
}

const point = p => Array.isArray(p) && p.length === 2 && p.every(finite);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const shift = (a, b) => [a[0] - b[0], a[1] - b[1]];

// The first observed pair is the resting reference. Compare displacements,
// not absolute coordinates (the glyph has its own fixed inset on the pane).
export function synchrony(frames, tolerance = 0) {
  if (!finite(tolerance) || tolerance < 0) throw Error('Invalid position uncertainty');
  const pairs = [], errors = [];
  let lost = 0, last = -1, origin;
  for (const frame of list(frames)) {
    const {id, glass, foreground} = frame || {};
    if (!validId(id) || id <= last) { lost++; continue; }
    if (last >= 0) lost += id - last - 1;
    last = id;
    if (!point(glass) || !point(foreground)) { lost++; continue; }
    origin ??= frame;
    const a = shift(glass, origin.glass), b = shift(foreground, origin.foreground);
    pairs.push({id, a, b});
    if (distance(a, b) > tolerance) errors.push({id, delta: shift(b, a)});
  }
  const count = pairs.length;
  if (count < 2 || !pairs.some(p => Math.max(Math.hypot(...p.a), Math.hypot(...p.b)) > tolerance))
    return {...missing('No observable motion'), count, lost};
  const result = {status: errors.length ? 'fail' : lost ? 'unverified' : 'pass', count, lost,
    mismatches: errors.length, errors, behind: errors.length ? 'unknown' : null, frames: errors.length ? null : 0};
  if (errors.length && !lost) {
    for (let lag = 1; lag <= Math.min(8, count - 2); lag++) {
      const matches = (a, b) => pairs.slice(lag).every((p, i) => distance(p[a], pairs[i][b]) <= tolerance);
      const foreground = matches('b', 'a'), glass = matches('a', 'b');
      if (foreground !== glass) return {...result, behind: foreground ? 'foreground' : 'glass', frames: lag};
    }
  }
  return result;
}

export function physicalEvidence(evidence, identity) {
  const fields = ['device', 'build', 'scenario'];
  const matches = fields.every(k => typeof identity?.[k] === 'string' && identity[k].trim() &&
    identity[k] === evidence?.[k]);
  if (!matches) return Object.fromEntries(['input', 'render', 'presentation', 'sync'].map(k =>
    [k, missing('No matching device, build and scenario evidence')]));
  const {input, render, display, sync} = evidence;
  return {input: latency('input', input), render: latency('render', render),
    presentation: presentation(display),
    sync: ['display-trace', 'high-speed-camera'].includes(sync?.source)
      ? synchrony(sync.frames) : missing('Need observed foreground and glass positions')};
}
