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

// A diagnostic timer is not a matched frame or physical input trace.
// Keep the earlier 5 ms count for comparison with archived measurements.
export const latencyLimitMs = 10;
export function durationStats(values) {
  const valid = values.filter(Number.isFinite);
  return {...stats(valid),limitMs:latencyLimitMs,
    over10ms:valid.filter(t=>t>latencyLimitMs).length,over5ms:valid.filter(t=>t>5).length};
}

const list = value => Array.isArray(value) ? value : [];
const missing = reason => ({status: 'unverified', reason, count: 0});
const validId = id => Number.isSafeInteger(id) && id >= 0;
const finite = Number.isFinite;
// Losses outside the supplied sequence (for example a truncated tail).
// Gaps inside it are counted from the IDs below.
const extraLoss = value => value === undefined ? 0 : validId(value) ? value : 1;

// Keep decimal timestamps on a shared integer scale for the 10 ms decision.
// For example, binary subtraction alone makes 16.1 - 6.1 exceed 10, and
// adding a blanket epsilon could hide a real overrun.
function elapsed(start, end, uncertainty) {
  const parts=[start,end,uncertainty].map(value=>{
    const [number,exponent='0']=String(value).split('e');
    const [whole,fraction='']=number.split('.');
    return {digits:BigInt(whole+fraction),scale:fraction.length-Number(exponent)};
  });
  const scale=Math.max(0,...parts.map(p=>p.scale));
  const [a,b,error]=parts.map(p=>p.digits*10n**BigInt(scale-p.scale));
  const unit=10n**BigInt(scale),limit=BigInt(latencyLimitMs)*unit,delta=b-a;
  return {ms:Number(delta+'e-'+scale),over:delta-error>limit,uncertain:delta+error>limit,
    abovePrevious:delta-error>5n*unit};
}

export function latency(metric, trace) {
  const sources = {input: ['sensor', 'high-speed-camera'], render: ['frame-trace']};
  if (!sources[metric]?.includes(trace?.source) || trace.synchronized !== true)
    return missing('Need matched endpoints on a synchronized clock');
  const durations = [], over = [], uncertain = [];
  let over5ms = 0, lost = extraLoss(trace.lost), last = -1, lastTime = -Infinity;
  for (const sample of list(trace.samples)) {
    const {id, startMs, endMs, uncertaintyMs} = sample || {};
    if (!validId(id) || id <= last) { lost++; continue; }
    if (last >= 0) lost += id - last - 1;
    last = id;
    if (!finite(startMs) || startMs < lastTime || !finite(endMs) || endMs < startMs ||
        !finite(uncertaintyMs) || uncertaintyMs < 0 || !finite(endMs - startMs)) {
      lost++;
      continue;
    }
    lastTime = startMs;
    const duration = elapsed(startMs,endMs,uncertaintyMs);
    durations.push(duration.ms);
    if (duration.abovePrevious) over5ms++;
    if (duration.over) over.push(id);
    else if (duration.uncertain) uncertain.push(id);
  }
  if (!durations.length) return missing('No valid matched timestamps and uncertainty');
  return {status: over.length ? 'fail' : uncertain.length || lost ? 'unverified' : 'pass',
    reason: over.length ? over.length+' observation(s) certainly above '+latencyLimitMs+' ms' :
      lost ? 'Missing or invalid observations' : uncertain.length ? 'Uncertainty crosses '+latencyLimitMs+' ms' : undefined,
    source: trace.source, ...stats(durations), lost, limitMs: latencyLimitMs, over10ms: over.length, over5ms, over, uncertain};
}

// One slot per target refresh opportunity. Only a new, target-specific frame
// counts. A missing observation is not evidence that a frame was dropped.
export function presentation(trace) {
  const {maxHz, allowedHz, slots, source, uncertaintyMs} = trace || {};
  if (!['display-trace', 'high-speed-camera'].includes(source) ||
      !finite(maxHz) || maxHz <= 0 || !finite(allowedHz) || allowedHz <= 0 || allowedHz > maxHz ||
      !finite(1000 / allowedHz) || !finite(uncertaintyMs) || uncertaintyMs < 0)
    return missing('Missing or inconsistent display schedule, uncertainty or refresh mode');
  let missed = 0, longest = 0, streak = 0, lost = extraLoss(trace.lost), count = 0, last = -1;
  const intervals = [];
  let previous, lastTime = -Infinity, inconsistent = 0;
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
    if (state === 'presented' && finite(presentedMs) && presentedMs > lastTime) {
      if (previous !== undefined) {
        const gap = presentedMs - previous.presentedMs;
        intervals.push(gap);
        // A confirmed miss spans extra slots, so the longer observed
        // interval does not itself contradict the capture schedule.
        const expected = (id - previous.id) * 1000 / allowedHz;
        if (Math.abs(gap - expected) > 2 * uncertaintyMs + 1e-6) inconsistent++;
      }
      previous = {id,presentedMs};
      lastTime = presentedMs;
      count++;
    } else {
      if (state !== 'idle') lost++;
      previous = undefined;
    }
  }
  const capped = count > 0 && allowedHz < maxHz;
  const unreliable = inconsistent || 2 * uncertaintyMs >= 1000 / allowedHz;
  const reason = missed ? 'Display missed '+missed+' required update(s)' :
    capped ? 'Allowed refresh rate below device maximum' :
    lost ? 'Lost or invalid display observation' :
    !intervals.length ? 'No consecutive updates' :
    trace.scheduleKnown !== true ? 'Unknown display schedule' :
    unreliable ? 'Timestamps cannot confirm the stated refresh rate' : undefined;
  return {status: missed || capped ? 'fail' : reason ? 'unverified' : 'pass',
    reason, source, maxHz, allowedHz, uncertaintyMs, budgetMs: 1000 / maxHz, count, lost,
    missed, longest, inconsistent, intervalMs: stats(intervals)};
}

const point = p => Array.isArray(p) && p.length === 2 && p.every(finite);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const shift = (a, b) => [a[0] - b[0], a[1] - b[1]];

// The first observed pair is the resting reference. Compare displacements,
// not absolute coordinates (the glyph has its own fixed inset on the pane).
export function synchrony(frames, tolerance = 0, additionalLoss = 0) {
  if (!finite(tolerance) || tolerance < 0) throw Error('Invalid position uncertainty');
  const pairs = [], errors = [];
  let lost = extraLoss(additionalLoss), last = -1, origin;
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
    reason: errors.length ? 'Glass and foreground displacements differ' : lost ? 'Missing position samples' : undefined,
    mismatches: errors.length, errors, behind: errors.length ? 'unknown' : null, frames: errors.length ? null : 0};
  if (errors.length && !lost) {
    for (let lag = 1; lag <= Math.min(8, count - 2); lag++) {
      const delayed = pairs.slice(lag);
      const matches = (a, b) => delayed.some(p=>Math.hypot(...p[a])>tolerance) &&
        delayed.every((p, i) => distance(p[a], pairs[i][b]) <= tolerance);
      const foreground = matches('b', 'a'), glass = matches('a', 'b');
      if (foreground !== glass) return {...result, behind: foreground ? 'foreground' : 'glass', frames: lag};
    }
  }
  return result;
}

export function physicalEvidence(evidence, identity) {
  const fields = ['platform', 'device', 'build', 'scenario'];
  const matches = fields.every(k => typeof identity?.[k] === 'string' && identity[k].trim() &&
    identity[k] === evidence?.[k]);
  if (!matches) return Object.fromEntries(['input', 'render', 'presentation', 'sync'].map(k =>
    [k, missing('No matching device, build and scenario evidence')]));
  const {input, render, display, sync} = evidence;
  return {input: latency('input', input), render: latency('render', render),
    presentation: presentation(display),
    sync: ['display-trace', 'high-speed-camera'].includes(sync?.source)
      ? synchrony(sync.frames, 0, sync.lost) : missing('Need observed foreground and glass positions')};
}
