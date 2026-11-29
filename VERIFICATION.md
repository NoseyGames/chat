# Verification record

Date: November 28, 2026, America/Los_Angeles.

The implementation was built and exercised in Chromium on the development PC. Browser contexts are isolated, but these are not physical-phone or independent-network results. The public PeerJS service was used for signaling in the cloud and compatibility checks; the three-participant test uses a local PeerServer with real WebRTC data channels.

## Executed checks

| Check | Evidence achieved |
| --- | --- |
| Production build | `npm run build` passed |
| Self-contained build | `npm run build:standalone` passed; scripts, styles, icons and fonts are embedded |
| Core tests | `npm test`: 17 passed, covering nine private-room cases and eight public-chat/configuration cases |
| Three-browser chat | `npm run test:browser`: 13 checks passed, including host + two guests, actual group counts and relaying, literal HTML text, clipboard denial, guest exit, host closure, and the real 60-second deadline |
| Automatic exit and dialogs | Host closure while a guest Leave dialog is open dismisses it; idle expiry with a dialog opened at 59 seconds closes the modal before the lobby returns |
| Live cloud checks | `npm run test:cloud` passed bidirectional messages, counts, help without disconnecting, closure, short laptop layout, and available phone heights of 500/400px |
| Accessibility states | Seven live states passed axe with zero violations: create, join, desktop/mobile empty room, desktop/mobile conversation, help |
| Draft and operation ownership | `npm run test:ownership`: 9 checks passed with deliberately held/rejected encryption and clipboard promises; actual successful encryption still uses Web Crypto |
| Partial sends | Core tests verified each recipient is attempted in both failure orders, one local append after partial handoff, uncertain all-send failure, preparation failure, and host-only labeling |
| Responsive and fallback checks | `npm run test:fallbacks` passed widths 320/390/768/1024/1440/1920, first-screen primary action, navigation/back, live reduced-motion changes, missing WebGL/fonts/cryptography, context loss, no-JavaScript content, and deep 404s |
| Original-client compatibility | `npm run test:compatibility` passed updated host/original guest and original host/updated guest using baseline `47211f8` |
| SVG entry point | `npm run test:standalone` passed invite copying/prefill, a second SVG guest, real messages, and brand navigation/closure |
| Metadata and HTTP | Distinct titles/descriptions, canonical links, 200 responses for pages/icons/sitemap/robots/OG image, a real styled HTTP 404, and a 1200×630 PNG were measured |

The original-client test supplies the old PeerJS 1.5.5 CDN script from the same installed version; original application logic is unchanged. The SVG test substitutes only the not-yet-published CDN HTML response with the generated local document. These substitutions are recorded in their reports. Neither test claims that the branch has been merged or deployed.

The operation-ownership checks use controlled fault injection for promise scheduling/rejection. They are separate from the real transport checks. A connection accepting a `send` call does not establish remote receipt, and the interface does not display delivered/read badges.

## Production design evidence

The initial visual pass identified a broken guide/back path, brand-label mismatch, missing selected-control hover feedback, mobile action placement, and narrow-screen spacing. Those were corrected. Later independent reviews identified state continuity, the phone's idle disclosure, ambiguous empty tiles, competing headings during page fades, repeated technical prose, and a stale guide label. The final refinement labels an interactive invitation preview, carries its four address cells into the live room, clears outgoing headings before incoming ones, distinguishes status feedback, and shows the idle limit next to the entry actions. The guide names the actual control, and help is shorter and action-oriented.

Local evidence is stored in ignored `.jury/` and `test-results/`. Production captures cover the lobby, guide and designed 404 at desktop, a throttled 390px phone, reduced motion, keyboard focus, hover pairs, navigation frames, and actual room states. The [independent scorecard](docs/jury-scorecard.md) records the unchanged 7.38/10 score, its evidence, and two subsequent wording/field-cue fixes. It is an estimate and is not affiliated with Awwwards.

The final three-page layout capture measured mobile LCP of 860ms (lobby), 756ms (guide), and 684ms (404), mobile CLS 0, approximately 60fps, zero console errors, zero axe violations, no horizontal overflow or small-target findings, visible keyboard focus, and complete reduced-motion content. The subsequent help-copy edit was recaptured in the product states and rechecked with the cloud accessibility test. The static audit on the final build returned zero failures and zero warnings. Foreground content stays still at rest; the slow grid is intentionally subtle.

The actual loaded lobby, including its delayed WebGL module, was about 214KB under a calculated gzip transfer estimate, with 168,014 bytes of JavaScript. The local preview sends uncompressed responses; this estimate compresses actual response bodies and counts WOFF2/images at their transferred sizes. Static audit totals omit delayed modules, so they are not used as the whole-page weight claim.

Axe requested manual contrast review for the title and its secondary line because it could not establish their backdrop. A separate rendered-pixel measurement found a uniform RGB(11,11,11) background across the title rectangle, with computed text colors RGB(241,241,241) and RGB(182,182,182): contrast ratios 17.43:1 and 9.71:1. This is separate manual evidence; the automated incomplete entries are retained.

## Public Chat addition

The shared chat uses one fixed PeerJS address and the `#public` link. Its public protocol is separate from private-room encryption, with no public idle timer. The relay sends up to 50 recent in-memory messages on joining. Remaining browsers converge on one replacement when the relay leaves or loses signaling; drafts and local transcripts stay in place during reconnecting.

The public unit tests exercise simultaneous joining, membership and relaying, relay departure, broker-identity loss, bounded/deduplicated history, rate rejection and relay echoes, stale startup, and finite connection deadlines. The full `test:public` browser run passed ten checks with real WebRTC and a local PeerServer, including an actual 65-second wait. Four public states passed axe without violations. The private thirteen-check browser suite also passed again, including its real 60-second expiry.

The standalone/SVG test additionally joined Public Chat through the default public PeerJS service in two owned contexts, copied a `#public` link, exchanged a message, and continued after the first relay left. The unpublished CDN document body is substituted. Its public stage now uses a unique test destination to isolate active public visitors; signaling and data connections remain real. Public history is ephemeral and disappears when all browsers leave; this is not an always-on server or permanent archive.

The original independent scorecard and its LCP/weight numbers describe the earlier private-room redesign. They have not been reused as a fresh score or performance certification for this addition. The updated build, public/private browser checks, responsive/fallback checks, and static audit were exercised separately.

## Cross-domain synchronization

Public Chat now has its own explicit shared broker settings: `0.peerjs.com`, port 443, secure signaling, root path, `peerjs` key, and the existing fixed public room ID. It no longer inherits private-room server settings. Website origins and `SITE_URL` do not select the public conversation.

Two separately built copies were served on different hostnames (`north.localhost` and `south.localhost`), ports, paths and queries, with deliberately different private broker/canonical settings. Both the isolated-broker run and actual PeerJS Cloud run passed six checks: shared history on joining, bidirectional messages, identical public broker/relay ownership, site-local share links to the same chat, history after reload without duplicates, and continued synchronization after relay replacement across origins. No browser errors were recorded. Public quick regression checks also passed after the broker separation.

The cloud run uses the production broker configuration and actual WebRTC, replacing only the destination with a unique test ID. The local run additionally aliases the public broker module to an isolated PeerServer. Reports are in ignored `test-results/cross-origin/report.json` and `test-results/cross-origin-cloud/report.json`. The browser domains are local test origins on this PC, so this establishes cross-origin behavior rather than a test of independently hosted public domains or unrelated physical networks. CI includes the isolated cross-origin regression; cloud checks remain an explicit command.

## Editorial refinement and independent review loop

The four large CHAT keys are native controls for creating a private room, reading the guide, entering Public Chat, and focusing the invitation field. Public/private tabs use arrow keys and roving focus. Invitations bring the private Join action into the phone's first viewport. Four-cell room entry/exit and page shutters share one GSAP easing curve; reduced motion bypasses them. The former Three.js dependency was removed in favor of a small native WebGL shader with the same static fallback and lifecycle safeguards.

The first independent editorial review scored 7.64/10 on the strict weighted scale, following the earlier 7.38 baseline. Its complete review remains in `.jury/editorial-1-verified/critic.md`. The next pass fixes its touch skip-link artifact, removes the first public visitor's missing-peer discovery timeout by claiming the shared address first, and keeps the headline clear of the returning tiles. All seven automated contrast-review candidates were measured against their rendered backdrops and passed at 17.58:1. New review scores are recorded in `JURY_PROGRESS.md`; the strict 9/10 target remains separate from the skill's calibrated estimate.

On the revised implementation, all 17 unit tests, the private 13-check browser suite, the public nine-check quick suite, original-client interoperability, nine ownership/race checks, standalone/SVG messages, and six actual cloud cross-origin checks passed. The public ID was isolated in public browser tests. These checks retain the original draft, clipboard, stale-session, dialog, membership, expiry, history, and relay-replacement assertions.

`npm run test:design` additionally exercises the four actual actions, native code validation, tab keyboard navigation, first-visitor entry latency on an isolated broker, real private messages, help without disconnection, 320px reflow, and actual CDP transition recordings. Available-height and landscape captures are browser simulations. CI includes this suite alongside the isolated cross-origin regression.

## Portable invitation and four-column refinement

The four-cell invitation is one native text input with a display-size value and selection. Browser checks exercise touch replacement, select-all, arrow editing, deletion, invalid input and native form submission. A copied HTTP invitation or raw code can be pasted, and a room address/Copy Link can export a native drag URI. Importing selects the appropriate conversation without navigating away or joining automatically. Executable schemes and extra fragment data are rejected. The public destination remains fixed across origins.

All 19 unit tests passed, including the portable-invitation boundary cases. Seven cross-origin checks passed with both isolated signaling and actual PeerJS Cloud. The new check copies a public link on one origin and pastes it using the native keyboard on the other origin, then explicitly joins and exchanges real messages. Native DOM drag events and page lifecycle events are separately simulated in `test:design`; these establish handler behavior rather than physical drag or actual bfcache behavior.

Invitation captures now assert the selected Private tab, unselected Public tab, filled Join button, Join-before-Create ordering, actual code and full button bounds after layout settles. Both fresh documents and public-to-private hash changes are captured. The measured Join bottom is 645.375 CSS px in an 844px viewport. Returning the mode atomically avoids an intermediate creation-first state. A restored private lobby also reinitializes motion with its current mode.

The phone transcript gives message text the full row and places sender/time above it. Desktop prose is capped at 68ch and captured with an actual multi-line message. Page navigation exposes the destination in approximately 0.62–0.69 seconds in the recorded isolated test; the report distinguishes navigation completion from fully uncovered content. The portable-address three-page pass measured mobile LCP 1300/1120/936ms, CLS 0, 60fps, no overflow or small targets, zero serious axe violations, complete reduced-motion content and zero audit failures/warnings. Seven private and four public live states also passed axe. The current estimated compressed lobby load is 98,153 bytes, including 47,735 bytes of JavaScript and the delayed grid; this is calculated from response bodies, not an observed production gzip transfer.

## Practical limits

The portable-address independent review scored 8.05/10 on the strict weighted scale; the 9/10 target remains in progress. Subsequent recovery refinements clear a definitively closed private code, prioritize creating a new room, and name that next step. A manual guest departure can retain its still-valid invitation. Tile travel is shortened to 440ms with 20ms staggers, 320px caption underlines sit beneath the complete two-line label, and cryptographic parameters are available through a native Technical details disclosure. These later refinements do not inherit a new independent score automatically.

- No production deployment or merge is included. `SITE_URL` defaults to the local preview and must be set before publishing.
- Physical Safari/iOS/Android keyboards, independent remote devices/networks, and field performance have not been exercised. Reduced available heights and browser device simulation were tested.
- The four-character code is not a strong secret. This is a casual room chat, not a security certification. There is no claim of deletion from another participant's device.
- No Unicorn Studio project ID/export was supplied. The background is implemented locally with a native WebGL shader and static fallback.
