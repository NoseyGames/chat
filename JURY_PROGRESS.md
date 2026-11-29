# Independent jury refinement

Target: strict independent weighted overall at least 9/10. Scores are estimates, not affiliated with Awwwards. Calibration is reported separately and does not satisfy this target. Reviewers see only screenshots, measurements and the rubric, never this file, source, target, prior reviews or design notes.

| Pass | Design | Usability | Creativity | Content | Strict overall | Evidence |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Current production baseline | 7.2 | 7.8 | 7.0 | 7.6 | 7.38 | `.jury/nine-pass-0/critic.md` |
| Four-key editorial revision | 7.8 | 7.2 | 7.8 | 8.0 | 7.64 | `.jury/editorial-1-verified/critic.md` |
| Continuity and startup refinement | 8.0 | 8.0 | 7.8 | 8.0 | 7.96 | `.jury/editorial-2-verified/critic.md` |
| Four-column type and editable invitation | 7.8 | 7.2 | 8.0 | 8.0 | 7.68 | `.jury/word-grid/critic.md` |
| Portable address and coherent invitation | 8.0 | 8.1 | 8.0 | 8.2 | 8.05 | `.jury/portable-address/critic.md` |

Baseline findings: generic dark utility composition; weak ownership of the four-character idea; private joining below the phone fold; insufficient navigation-transition frames; skip-link/room-heading focus artifacts. Technical measurements were clean: LCP 740–884ms, mobile CLS 0, about 60fps, no overflow or serious axe violations, audit zero failures/warnings.

The first editorial revision promotes the four characters into real Create/How/All/Type actions, distinct public/private entry, shared room-address typography, a light editorial ground-rules chapter, four-step guide, four-cell 404 and connected motion. The perspective grid now uses a small native WebGL module. The independent reviewer read the intended idea clearly. The main deductions were the visible touch skip-link artifact, a first-visitor public discovery delay, tile travel through the headline, and unresolved automated contrast review candidates. The following pass fixes these findings and captures the complete entry sequence. Public startup now attempts to claim the shared address first and joins the existing relay on an occupied address; protocol and cross-domain configuration remain unchanged.
