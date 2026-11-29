# Independent design scorecard

Estimate, not affiliated with Awwwards. A fresh critic reviewed three production page types and working-room states on November 28, 2026. It inspected all 103 screenshots and supplied measurements without source, design notes, earlier scores, or calibration.

**Idea read by the critic:** a temporary conversation space whose four-character address you can hand to someone, enter together, and leave behind.

**Strict critic overall: 7.38 / 10.** Weighting: 40% Design, 30% Usability, 20% Creativity, 10% Content. The skill's all-8 target was not reached; the numbers below are the critic's unchanged scores.

**Skill-calibrated jury estimate: about 8.5.** This adds the skill's 1.1 offset, derived from only two calibration sites. It is a weak heuristic, not an award result or a reliable prediction. It falls above the skill's nominal Site of the Day threshold; no award or submission is claimed. Developer scores receive no offset.

| Criterion | Score | Evidence |
| --- | ---: | --- |
| Design | 7.3 | Controlled desktop split, consistent monochrome typography, code tiles, composed guide/404 and whole-control hover treatments. The surrounding product shell is familiar. |
| Usability | 7.8 | Phone layout, precise validation, actual chat/copy/exit exercise, visible focus, zero overflow and fast paint. The review identified ambiguous example text in the empty field and host help. |
| Creativity | 6.8 | The invitation preview follows actual input; captured code tiles assemble into the room toolbar. The four-character idea is specific but does not govern every composition. |
| Content | 7.6 | Concrete host, code, history and connection explanations. The review identified host/guest ambiguity in the shorter help. |

| Developer area | Score | Evidence |
| --- | ---: | --- |
| Semantics / SEO | 8.0 | Zero audit failures/warnings, unique titles/descriptions, one H1, landmarks, actual 404, sitemap and robots. |
| Animations / transitions | 7.0 | Moving room-code cells and full control feedback are captured. The standard navigation frames begin too late to establish continuous page choreography. |
| Accessibility | 8.0 | Zero axe violations across captured pages and seven live states; visible keyboard focus, skip link first, complete/still reduced-motion views. |
| WPO | 8.0 | Throttled mobile LCP 684–860ms, CLS 0, about 60fps and about 214KB estimated compressed loaded resources including the delayed grid. |
| Responsive design | 8.0 | Composed 390px lobby/room, six widths from 320–1920 without overflow, broad touch controls and available-height checks. |
| Markup / metadata | 8.0 | Distinct OG/Twitter data, loading 1200×630 social image and favicon, labeled controls and valid page metadata. |

## Changes after this review

The review applies to the interface in commit `fd24f4a`. Two concrete recommendations were then applied: the empty join field now shows four empty marks, leaving the sample only in its labeled example; help explicitly distinguishes closing a hosted room from leaving as a guest. These are recorded as subsequent fixes, not an unearned score increase. The final production/standalone builds and targeted visual/behavior checks cover those edits.

## Remaining design opportunities

1. Carry the four-character identity more strongly into the phone invitation and desktop conversation without displacing the entry/composer controls.
2. Record page navigation at known intervals starting before activation. The current three navigation frames are already at the destination; they cannot establish or disprove continuity. The room-entry assembly is visible in recorded intermediate frames.
3. Evaluate whether the faint background justifies the full optional renderer. It is already delayed, bounded, paused in the room, and backed by a static fallback; measured local performance is within budget.

## Evidence and limits

The local evidence is retained in ignored `.jury/finished/` and `test-results/`; the final wording capture is in `.jury/help-clarification/`. Repository previews are `docs/preview-desktop.png` and `docs/preview-room-mobile.png`. See [VERIFICATION.md](../VERIFICATION.md) for commands, substitutions and limits.

Measurements: mobile LCP 860/756/684ms for lobby/guide/404; mobile CLS 0; about 60fps; zero console errors, axe violations, horizontal overflow, small targets, hidden reduced-motion content, invisible focus, or missing hover treatments. Static audit: zero failures and warnings. Foreground stillness at rest is intentional. The final actual-resource capture estimates 213,592 bytes total and 168,014 JavaScript bytes under gzip; the local server itself sends uncompressed responses.

The critic's evidence rung is **read**: screenshots and supplied browser reports independently inspected. The implementation's evidence rung is **exercised**: builds, real browser crypto/WebRTC and controlled failure tests run on this PC. Physical phones, independent networks, field vitals, screen-reader use, and a public deployment remain unverified. No claim of perfect design, award status, or independent security certification is made.
