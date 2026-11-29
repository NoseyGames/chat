# 4-Char Fast Room Chat

A browser chat with one shared Public Chat and temporary private rooms with four-character codes. Four working CHAT keys, a four-column typographic grid, and an editable invitation give the monochrome interface its structure. Copy, paste, or drag an invitation while keeping the website you are already using.

![Monochrome room-chat lobby](docs/preview-desktop.png)

The requested 16-competitor Arena selected “A room you can hand to someone” after four rounds. The complete winning specification and implementation decisions are in `DESIGN.md`.

Executed browser checks and their limits are recorded in [VERIFICATION.md](VERIFICATION.md).
The [independent design scorecard](docs/jury-scorecard.md) records the evidence and unchanged reviewer scores. [JURY_PROGRESS.md](JURY_PROGRESS.md) tracks the continuing refinement toward a strict independent 9/10. Conversation previews contain messages sent between owned test browsers.

## Run

Use Node.js 24 or newer.

```sh
npm ci
npm run dev
```

To view the production build:

```sh
npm run build
npm run preview
```

The production preview runs at `http://127.0.0.1:4400/`. It serves the designed 404 with an actual HTTP 404 status.

## Build and deploy

Set `SITE_URL` to the final public URL, including its path and a trailing slash, before building. This configures asset paths, canonical URLs, the Open Graph image URL, robots, and sitemap. The development default is `http://127.0.0.1:4400/`.

PowerShell example:

```powershell
$env:SITE_URL = 'https://your-domain.test/chat/'
npm run build
```

Publish the contents of `dist/` to a static host with HTTPS. Configure the host to serve `404.html` for missing routes while retaining status 404. A client-side catch-all rewrite to status 200 is unnecessary. Deployment is separate from this redesign.

### Existing SVG entry point

`index.svg` still loads a complete HTML document. Its CDN target is now the generated, checked-in `standalone.html` so it can load the redesigned application without a development server or a directory of relative script imports.

After changing the app, regenerate that document:

```sh
npm run build:standalone
```

The standalone document includes the app’s JavaScript, CSS, icons, and two font files. The standard `dist/` build loads the small native WebGL grid and PeerJS modules on demand. Both use the same source. The SVG’s CDN URL uses `main`; branch changes reach that URL after merging. Open the standalone document over HTTPS or a localhost server so browser connection and cryptography APIs are available.

## What the chat does

- Offers one Public Chat destination for everyone, with recent messages, actual online counts and automatic relay replacement
- Creates and joins rooms using the existing unambiguous four-character alphabet
- Uses the original PeerJS room prefix and AES-256-GCM/PBKDF2 packet format
- Relays group messages through the host and distributes the actual participant count
- Copies room codes and invite links, with a selectable fallback if clipboard access fails
- Clears a local view on exit; private rooms also clear messages and keys after 60 seconds of inactivity
- Handles connection failures, cancellation, and a finite connection deadline
- Supports keyboard navigation, native code selection/paste, Enter to send, Shift+Enter for a line break, touch, and reduced motion
- Keeps an active connection open while the help dialog is displayed
- Preserves newer drafts during asynchronous sending and distinguishes partial, failed, and local-only handoffs without delivery/read claims
- Scopes clipboard feedback to the originating room and newest copy operation
- Confirms manual exit and dismisses that dialog before automatic expiry or disconnection returns focus to the lobby

The app stores message history only in page memory. Participants can copy messages. In a private room the key comes from a short code, so the room is intended for casual conversation, and anyone with that code can join. Closing a private host’s room disconnects guests; a guest’s departure clears that guest’s view.

### One Public Chat

![Public Chat conversation](docs/preview-public-desktop.png)

Join Public Chat uses the single fixed PeerJS address `noseygames-chat-public-v1` on the shared broker `wss://0.peerjs.com:443/` with the `peerjs` key. The shared link is `#public`. Every hosted copy uses that same broker and destination, regardless of its website domain, port, path, `SITE_URL`, or private-room `VITE_PEER_*` settings. Public connection settings are explicit in `src/public-peer-config.js` and never derive from the page origin. Share links retain the current website's address while joining the same public conversation.

The first visitor relays messages. If that browser leaves or loses its broker connection, the remaining visitors reconnect and exactly one claims the same address. The former relay destroys its data channels before rejoining, avoiding separate old/new conversations. Reconnecting preserves the visitor’s draft and local transcript. The next relay retains its recent in-memory history; a new visitor receives up to 50 messages. Public Chat has no 60-second idle timer. Leaving clears the local view, and history disappears when all browsers leave. This is a browser-relayed live conversation, with no always-on server or permanent archive.

Public messages use a separate, explicitly public protocol; the private-room AES-GCM format is unchanged. A public submission waits for the relay’s echo before an unchanged draft clears. A rate rejection preserves the draft, duplicate pending submits are ignored, and interrupted/unconfirmed sends are never automatically replayed. The relay validates message fields and bounds recent history; the UI renders public names and text literally. Echo confirms relay acceptance, not delivery to every participant. These controls are not an account or moderation system.

PeerJS Cloud is the shared public signaling service. Connections depend on the browsers and their networks; WebRTC may be blocked by some networks. Private rooms can use their own PeerServer through `VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, and `VITE_PEER_SECURE`. These variables do not change Public Chat. Use secure signaling for private rooms on an HTTPS deployment. Hosted copies need the updated build, and already-open tabs need a reload to pick up changed code.

## Validation

```sh
npm test
npm run test:browser
npm run test:cloud
npm run test:fallbacks
npm run test:standalone
npm run test:compatibility
npm run test:ownership
npm run test:public
npm run test:cross-origin
npm run test:cross-origin:cloud
```

`npm test` checks code validation, AES-GCM packet compatibility and tamper rejection, membership, message relaying, stale-session cancellation, failure recovery, and idle cleanup.

`npm run test:browser` builds an isolated test variant and opens three browser sessions against a local PeerServer. The transport is real WebRTC. It exercises group messaging, clipboard success and denied-permission feedback, text rendering, mobile layout, reduced motion, leave/close behavior, and the real 60-second deadline. Allow roughly 90 seconds. If no browser is installed, run `npx playwright install chromium` once.

`npm run test:cloud` tests the running production preview using the default public PeerJS service from two isolated contexts on the same PC. It checks bidirectional messages, room counts, help without disconnecting, and host closure, and runs axe against seven interface states. It is separate from CI because it depends on a public service.

`npm run test:fallbacks` checks widths from 320 to 1920 pixels, primary-action placement, guide/back navigation, live changes to reduced motion, WebGL failure and context loss, the no-JavaScript view, and styled deep 404 routes.

`npm run test:standalone` verifies the self-contained build and the existing SVG loader. Until the branch is merged, the test substitutes the SVG’s CDN response with the local generated HTML. Its public stage uses a unique test destination to isolate active public visitors. Browser cryptography, PeerJS Cloud and WebRTC still run normally.

`npm run test:compatibility` reads the original client from Git commit `47211f8` and pairs it with the updated app in both host/guest directions through PeerJS Cloud. It needs that commit in local Git history. The old client’s PeerJS CDN download is supplied from the same installed 1.5.5 package; its application logic runs unchanged. Membership updates use a compatible system packet, so old clients receive readable text.

`npm run test:ownership` deliberately holds and rejects encryption/clipboard promises to check draft revisions, duplicate-submit protection, stale completions after leaving, feedback timers, detached exit callbacks, and strict invitation fragments. Successful held encryption still uses real Web Crypto. These are controlled fault tests; ordinary message transport is checked separately with real WebRTC.

Browser reports and screenshots go into ignored `test-results/`. The independent visual reviews and measurements are under ignored `.jury/`; the Arena record is under ignored `.arena/` in the working checkout. GitHub Actions runs unit tests, the production build, isolated cross-origin synchronization, and the interactive design regression.

`npm run test:public` uses an isolated local PeerServer with real WebRTC: simultaneous joining, single-relay convergence, membership, recent history, literal text, share links, public help/accessibility, relay departure, draft preservation, private-room separation and a real 65-second idle wait. `node tests/public-browser.mjs --quick` repeats the interaction checks without repeating that wall-clock wait. Public protocol unit tests also exercise broker identity loss, bounded history, relay acknowledgments/rate rejection, cancellation and connection deadlines.

`npm run test:cross-origin` builds two copies with different private-broker and canonical-site settings, serves them on `north.localhost` and `south.localhost` at different ports/paths, and verifies shared history, messages in both directions, share links, reload, and relay replacement across those origins. CI runs this against an isolated local broker. `npm run test:cross-origin:cloud` performs the same checks with the actual pinned PeerJS Cloud service. Both use a unique, shared test room ID; only the local variant aliases the public broker module to the test server. Production has neither override. These are separate browser contexts on the same PC, not independent physical devices or public deployments.

## Design and asset credits

- Space Grotesk by Florian Karsten and the Space Grotesk Project Authors, SIL Open Font License; bundled locally via Fontsource
- IBM Plex Mono by IBM, SIL Open Font License; bundled locally via Fontsource
- Solar icons by [480 Design](https://www.figma.com/community/file/1166831539721848736), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), via Iconify; only used symbols are included in the build
- Unslop workflow by [Damir Sokolovsky, @heydamir](https://x.com/heydamir), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Original four-cell mark, layout, and procedural perspective grid made for this app

Motion uses one GSAP ticker and a shared easing curve. Page and transcript scrolling stay native. The four CHAT keys create a private room, open the guide, enter Public Chat, or focus the invitation field. Opening and leaving a conversation carries the four cells between the lobby and room toolbar; page navigation uses four matching shutters. Reduced motion enters immediately. A small native WebGL shader renders the bounded perspective grid, caps resolution and frame rate, pauses when hidden or inside the room, handles context loss, and disposes its resources. Reduced motion uses a static perspective treatment. Unicorn Studio guidance informed sizing, layering, rendering budgets, and fallbacks; no project ID or scene export was supplied, so the scene is implemented locally.

There are no generated people, customer logos, testimonials, invented usage figures, or placeholder imagery. Font license texts are in `LICENSES/`.
