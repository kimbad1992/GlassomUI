-- Keep app-layer timing, system display timing and main-thread slices separate.
CREATE PERFETTO VIEW sample_frames AS
SELECT a.* FROM actual_frame_timeline_slice a
JOIN process p USING (upid)
WHERE p.name = 'dev.glassomui.sample.verification';

SELECT layer_name, jank_type, present_type, count(*) AS samples,
       round(avg(dur)/1e6,2) AS mean_ms, round(max(dur)/1e6,2) AS max_ms
FROM sample_frames WHERE dur >= 0 GROUP BY layer_name, jank_type, present_type ORDER BY samples DESC;

SELECT a.jank_type, a.present_type, count(*) AS displays, round(max(a.dur)/1e6,2) AS max_ms
FROM actual_frame_timeline_slice a
JOIN process p USING (upid)
WHERE p.name GLOB '*surfaceflinger' AND a.layer_name IS NULL
  AND a.display_frame_token IN (SELECT display_frame_token FROM sample_frames)
GROUP BY a.jank_type, a.present_type ORDER BY displays DESC;

SELECT count(*) AS frames, round(max(s.dur)/1e6,2) AS longest_ms,
       sum(s.dur > 10000000) AS over_10ms, sum(s.dur > 5000000) AS over_5ms, sum(s.dur > 16666667) AS over_16_67ms
FROM slice s JOIN thread_track t ON t.id = s.track_id JOIN thread th USING (utid)
JOIN process p USING (upid) WHERE p.name = 'dev.glassomui.sample.verification'
  AND s.name GLOB 'Choreographer#doFrame*' AND p.pid = th.tid AND s.dur >= 0;

SELECT name, value FROM stats WHERE severity = 'error' AND value > 0;
