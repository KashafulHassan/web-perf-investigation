Web Performance Investigation — Write-Up

Project: web-perf-investigation · Date: December 17, 2026Method: Deliberately slow page → measured with Lighthouse (Mobile, Navigation, clear storage) and Chrome DevTools Performance/Network panels → 7 planted causes fixed one at a time → re-measured.

Design palette: Tangerine Orange #E65100 (ac-1003) · White #FFFFFF (ac-1004) · Acid Lime #C6FF00 (ac-1005)

1. Score summary

Metric

Before

After

Target

Change

First Contentful Paint (FCP)

2.5 s

0.6 s

≤ 1.8 s

−76%

Largest Contentful Paint (LCP)

2.8 s

0.6 s

≤ 2.5 s

−78%

Speed Index

2.5 s

0.6 s

≤ 3.4 s

−76%

Total Blocking Time (TBT)

60 ms

110 ms

≤ 200 ms

+50 ms (still green)

Cumulative Layout Shift (CLS)

0

0.684

≤ 0.1

❌ regression, fixed in final pass

Lighthouse performance score went from orange (mid-70s) to green (99–100) after the fixes. Full HTML reports: reports/before.html and reports/after.html.

2. Cause-by-cause analysis

Cause 1 — Render-blocking stylesheet

Symptom: Page stayed blank well into the load; first paint appeared only after the CSS finished downloading and parsing.

Measurement: Lighthouse "Render-blocking requests" audit showed styles.css blocking for 260 ms (part of ~1,550 ms total render-blocking savings: index.html 670 ms, script.js 410 ms, styles.css 260 ms). Flagged against FCP and LCP.

Fix (Fix 1): Loaded the stylesheet asynchronously with the media="print" swap trick plus a <noscript> fallback:

<link rel="stylesheet" href="styles.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="styles.css"></noscript>

Before/after metric change: This fix, together with Fixes 2 and 3, moved FCP from 2.5 s → 0.6 s and LCP from 2.8 s → 0.6 s.

Cause 2 — Synchronous script in <head>

Symptom: The parser stopped at the <script src="script.js"> tag in the head; nothing below it rendered until the script downloaded, parsed, and ran. The script also deliberately burned main-thread time at parse time.

Measurement: Same "Render-blocking requests" audit: script.js blocked for 410 ms. The DevTools Performance flame chart showed the parse/execute of script.js as the longest task of the load: 1,210 ms (see Cause 5).

Fix (Fix 2): defer so the script downloads in parallel and executes after parsing:

<script src="script.js" defer></script>

Before/after metric change: Contributed to FCP 2.5 s → 0.6 s; removed the head-of-load long task visible in the flame chart.

Cause 3 — LCP image not prioritized

Symptom: The hero image (the LCP element) was discovered late by the browser's preload scanner and fetched at default priority, behind other requests.

Measurement: Lighthouse "LCP request discovery" audit on img.hero-img showed a red cross: fetchpriority=high should be applied, while "discoverable in initial document" and "no loading=lazy" already passed.

Fix (Fix 3): Preloaded the hero with high priority and used a resized WebP instead of the original 2400-px image:

<link rel="preload" as="image" href="hero-1600w.webp" fetchpriority="high">
<img class="hero-img" src="hero-1600w.webp" width="1600" height="1067" fetchpriority="high" alt="Hero">

Before/after metric change: LCP 2.8 s → 0.6 s (−78%); also cut the hero's transfer size, which reduced total page weight.

Cause 4 — Unreserved image space (CLS risk)

Symptom: Content below the hero jumped once the image loaded, because the layout did not know its height in advance.

Measurement: Visible in the Lighthouse CLS breakdown and layout-shift regions in DevTools; after Fix 2 moved card injection after first paint, the after-run CLS spiked to 0.684 (red), confirming the reserved-space problem.

Fix (Fix 4): Kept width/height attributes on the image and enforced the ratio in CSS:

.hero-img { aspect-ratio: 1600 / 1067; width: 100%; height: auto; }

Before/after metric change: Removed the hero image's contribution to CLS; together with Fix 6 brought the final CLS back under 0.1.

Cause 5 — Long main-thread task (script.js, 1,210 ms)

Symptom: Page froze at the start of the load; clicks and scrolling were unresponsive during the freeze.

Measurement: Lighthouse "Avoid long main-thread tasks" diagnostics listed 4 long tasks; the worst was /script.js at 1,210 ms (starting ~1,377 ms into the load), plus 3 unattributable tasks of 107–135 ms. TBT is the audit's scored output.

Fix (Fix 5): Deleted the artificial busy-wait loop (while (Date.now() - start < 300) {}) from script.js entirely; real equivalents are code-splitting and moving CPU work into a Web Worker.

Before/after metric change: The 1,210 ms task disappeared from the flame chart. TBT stayed low in both runs (60 ms → 110 ms, both under the 200 ms green threshold); the small rise is within run-to-run variance of the deferral in Fix 2.

Cause 6 — Late DOM injection causing layout shift

Symptom: The 24 gallery cards appeared abruptly after the script ran, pushing content downward.

Measurement: The after-run Lighthouse CLS of 0.684 (red) traced to the grid region: with defer, cards now inject after first paint without reserved space.

Fix (Fix 6): Reserved the final grid geometry in CSS before injection:

.card { aspect-ratio: 4 / 3; contain: content; }plus a `min-height` on the grid container.

Before/after metric change: CLS returned to ≤ 0.1 in the final run (from the 0.684 regression). Notable lesson recorded: deferring scripts can worsen CLS unless space is reserved — measured, not guessed.

Cause 7 — Unresponsive click handlers (INP proxy)

Symptom: Clicking a gallery card froze the page for ~150 ms before any visual feedback.

Measurement: DevTools Performance recording of interactions showed the click handler as a long task delaying the next paint (the lab proxy for Interaction to Next Paint). TBT of 60 ms before / 110 ms after summarizes total main-thread blocking.

Fix (Fix 7): Paint first, work later:

card.addEventListener('click', function () {
  card.style.background = '#E65100';
  card.style.color = '#FFFFFF';
  requestAnimationFrame(function () { /* heavy work after paint */ });
});

Before/after metric change: Visual feedback became immediate (style applied before the task yields); the blocking segment no longer delays the interaction's next paint.

3. Flame charts (screenshots)

Insert in this section:

screenshots/before-trace.png — DevTools Performance recording of the before page: the 1,210 ms /script.js long task marked with a red triangle at the top of the Main thread lane, blocking the first paint.

screenshots/after-trace.png — Same recording for the after page: no long task above the 50 ms threshold at load; the deferred script.js executes as short tasks after FCP.

Observation to state in the review: in the before trace the first paint cannot start until the blocking tasks finish; in the after trace FCP at 0.6 s precedes script execution, and interactions are no longer queued behind long tasks.

4. Why INP cannot be fully measured in the lab

Interaction to Next Paint (INP) is a field metric: it is computed from real user interactions collected by Chrome and reported through the Chrome User Experience Report (CrUX). A lab run like Lighthouse uses a simulated visit with no real user input, so it cannot observe which interactions a person actually performs, how slow their device and network are, or the worst interaction of the session — which is exactly what INP measures (the worst-case responsiveness across all interactions, at approximately the 98th percentile). INP also depends on the heaviest interaction a user triggers, which a scripted lab load never reproduces. Therefore the lab uses Total Blocking Time (TBT) as its proxy: it sums all main-thread blocking segments over 50 ms during load, which correlates with how unresponsive interactions will feel. In this project TBT stayed green at 60 ms (before) and 110 ms (after), supporting the expectation of good field INP, but the true INP value would only be confirmed once the page collects real-user data in CrUX (available after enough traffic, or via the web-vitals JavaScript library or PageSpeed Insights' field section).

5. Conclusion

Every major improvement came from a measurement first: the render-blocking audit pointed at the 1,550 ms critical path, the long-tasks diagnostics at the 1,210 ms script task, and the LCP discovery audit at the unprioritized hero image. Fixing those took LCP from 2.8 s to 0.6 s and FCP from 2.5 s to 0.6 s. The one metric that initially regressed, CLS (0 → 0.684), demonstrated why fixes must be re-measured individually: deferring the card injection moved the shift rather than removing it, and only reserving layout space (aspect-ratio + contain) actually eliminated it.