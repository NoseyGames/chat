# Design record: 4-Char Fast Room Chat

## Brief and audit

The owner requested a monochrome, interactive redesign of the existing browser chat. Preserve create/join, four-character codes, invite links, encrypted PeerJS messages, host relaying, ephemeral local history, and the real 60-second idle deadline. Keep the original product identity and vanilla stack.

The original UI was a 640px card with blue/green actions, placeholder-only fields, generic message rows, limited connection feedback, and no responsive conversation composition. The redesign gives both entry actions clear hierarchy, persistent labels, a four-part address, native keyboard editing, explicit failure states, and a viewport-bounded conversation.

## Concept selection

Sixteen independent direction proposals competed in the requested Arena. Four rounds produced champion a010, final match 88–76. Card: Adversarial + Outline first + User empathy first. The tournament ran 91 planned jobs plus three attack retries; one twice-empty attack was handled as NO OUTPUT. The full local record is .arena/run-20261128-104751-s158980/.

Concept card:
- Idea: A room code is a small address you can hand to someone.
- Metaphor: Separate paths meet at one temporary address.
- Signature: Four native code positions become the readable four-part address of the live conversation; code focus strengthens four perspective paths.
- Emotion: Immediate, quiet, ready to use.
- Motion verb: Meet, then settle.
- Screenshot: The original product name opposite a matte entry panel, with a low perspective floor converging below it.

Product: Temporary peer-to-peer text rooms for people who want to talk without an account.
Character: Quiet, exact, temporary.
World: A shared address and a room reserved for the conversation.
Moments: The four-character field and the actual room address.
Signature: The same four-part structure in mark, input, room code, and background paths.

## Implementation decisions

Vanilla HTML/CSS/JavaScript plus Vite preserves the existing app while bundling fonts and PeerJS locally. Space Grotesk supplies the interface at 400/500; IBM Plex Mono supplies codes and counts at 400. Sources and licenses are shipped with the distribution.

The desktop frame has 1200px of content and a 56/44 split with a real gutter. The phone has 20px margins, 40px display type, and a full-width entry panel. Panels and controls use 8px corners and 1px rules. The palette follows the winning values: #0B0B0B ground, #171717 panel, #252525 raised, #F1F1F1 ink, #B6B6B6 secondary, #3A3A3A rules, #797979 interactive edges.

Composition:

    Lobby: [ product and invitation ] [ name / create / code / join ]
           [ low perspective meeting-point grid                   ]
           [ how rooms work label ] [ three concrete paragraphs   ]
           [ product              ] [ account fact / source link   ]

    Room:  [ four-part address / real count / copy / exit           ]
           [ native scrolling transcript                          ]
           [ status / labelled message input / send                ]

    Guide: [ large title and brief context                         ]
           [ numbered procedure  ] [ honest connection/code notes  ]

    404:   [ missing address / explanation / route to lobby         ]

Lenis and Locomotive were evaluated against the app's small, transient workflow. The selected Arena direction explicitly keeps native scrolling; no smooth-scroll package is installed. GSAP owns visual timing. Operational connection and idle deadlines use real wall-clock timers so rendering suspension does not redefine activity.

The background is one self-contained Three.js scene with distance-faded grid lines and 40 restrained dust points. Pointer parallax is capped at 0.1 world units. Reduced motion never initializes WebGL. Font failure, WebGL failure/context loss, and no-JavaScript content have designed fallbacks. The foreground is intentionally quiet at rest; the slow grid drift can fall below the screenshot tool's idle-motion threshold. No accessory is added to force that metric.

No Unicorn Studio project ID or exported scene was provided. The equivalent scene is implemented locally, with the requested sizing, layering, lifecycle, resolution cap, and fallbacks. It does not mount a placeholder SDK project or a second renderer.

The legacy SVG wrapper loads the generated standalone document. Its fragment-prefill and parent-address synchronization are exercised separately, using a substituted CDN response body until the branch is merged. Normal cryptography, signaling, and message exchange still run.

Final simplification removed the decorative entry-panel arrow and redundant caption. Interactions retain their surface, press, hover, and focus feedback.

## Complete winning source-read specification

The specification below is preserved verbatim. Its final source-read evidence statement describes the tournament proposal, before implementation. Executed validation is recorded separately in VERIFICATION.md and the local .jury/ and test-results/ records.
# A room you can hand to someone

**Concept:** Present the room code as a small shared address: four visible divisions lead from a fast entry form into an unobtrusive conversation window, while a monochrome perspective grid quietly brings separate paths together.

Design for two immediate situations: someone starting a room, and someone arriving with an invitation. Neither needs an account, a tour or an animation before they can act.

## First viewport and system

At 1440px, use a 1200px container with 32px minimum gutters. Header height is 64px: original **4-Char Fast Room Chat** wordmark left, “How rooms work” anchor right, targeting #how-rooms-work. Below, use minmax(0,56fr)/minmax(0,44fr) columns sharing the space remaining after a 32px gutter, rather than percentages plus extra gap. Both columns have min-width:0; the panel is width:100%, max-width:448px, border-box and aligned right. Below 900px stack the layout; between 900px and full width reduce the title fluidly from 76px to 56px and the gutter to 24px. Left: the exact product name at 76/78px, weight 500, on two lines, followed by “Create a room. Share four characters. Talk.” at 18/28px. Right: the live entry panel, 448px wide, with 28px padding and one 1px border. Align headline and panel tops.

The scene occupies the lower third of the main composition. Its horizon converges beneath the entry panel, making the room feel like a meeting point. Headline, helper text and controls sit on opaque surfaces, never directly over moving lines.

At **390px**, use 20px margins and a 56px header. Stack title, one-sentence explanation, then panel with 20px padding. Title is 40/43px; body remains 16/24px. Controls are full width and at least 48px high. The explanation/footer continue below; shorter screens and text zoom use natural page scrolling.

Locally bundle licensed WOFF2 **Space Grotesk** 400/500 for all interface text and **IBM Plex Mono** 400/500 for codes and counts. Include licenses, font-display: swap and system fallbacks. Body is 16/24px; labels/helpers 14/20px; code glyphs 28px. Negative tracking (-0.04em) belongs only to the display title.

| Role | Value |
|---|---|
| Page | #0B0B0B |
| Opaque panel | #171717 |
| Input / hover surface | #252525 |
| Primary text / button | #F1F1F1 |
| Secondary text | #B6B6B6 |
| Structural rule | #3A3A3A |
| Interactive border | #797979 |

All states stay grayscale, with text and icons distinguishing meaning. Use 8px panel/control radii, 1px rules, no glow or shadows. Spacing follows 4/8/12/16/24/32/48/64px. Primary buttons have pale fill and dark text; secondary buttons are outlined. Utility targets are at least 44px.

## Entry panel

Always show a persistent “Display name” label, optional input and helper “Blank names appear as Host or Guest”. Then the two actions:

- Default route: primary “Create 4-Char Room”; a thin divider reading “or join”; labelled code field; outlined “Join Room”.
- A valid #room=CODE invitation: prefill the code, announce “Room CODE ready to join” and give Join the primary visual treatment. Both actions remain visible in the same DOM order; do not autojoin or move keyboard focus unpredictably.

Fragment contract: only fragments beginning exactly #room= enter invitation validation. Accept the entire raw value only when it contains four characters from the allowed alphabet, normalize ASCII lowercase to uppercase, and reject extra characters or encoded punctuation. An invalid invitation gets an inline error; ordinary section fragments such as #how-rooms-work remain navigation and never trigger invitation errors. Initial load and hashchange may prefill only the idle lobby. An accepted connection attempt captures its target code; later fragment changes cannot retarget it. Once connected, the active session code is authoritative: hashchange never changes the connection, key or displayed room. Copy Link constructs a new URL from the current origin/path/query and explicitly sets its fragment to #room= plus that active code, regardless of the address bar’s current section fragment. Both Copy Link controls use this single construction function.

The four-position code field is one input, not four tab stops. Decorative divisions must not interfere with selection, paste or caret behavior. Preserve uppercase normalization and alphabet 23456789ABCDEFGHJKLMNPQRSTUVWXYZ. Invalid characters stay visible. Enter in the code input submits Join. Invalid submission marks the field with aria-invalid and associated copy: “Enter four characters using 2–9 or A–Z, excluding I and O.”

Reserve two lines for status. Creating/joining disables both room actions, sets aria-busy and changes the initiating label to “Creating room…” or “Joining CODE…”. Use a 12-second deadline measured from accepted Create/Join submission, including key derivation and handshake. Provide Cancel during this wait. Timeout/Cancel destroys partial transport, restores the form with a reason and leaves the existing action available for Retry; every error path performs the same cleanup. An attempt generation is checked after key derivation and in callbacks before setting key/session/view state. Invalidate it on timeout, Cancel or exit. A separate room generation guards pending sends/decrypts before transmission or transcript/draft updates, preventing old asynchronous work from mutating a later room. Keep the name and code available for retry. Occupied code, missing/unreachable room and crypto/network initialization failure get specific recoverable messages.

Hover changes the whole button surface and moves its arrow 3px over 150ms ease-out. Press translates 1px. Keyboard focus is an immediate contrasting 2px outline with 3px offset. Touch gets press feedback without sticky hover. Errors combine a warning icon, explicit text and strong border; disabled states use actual disabled semantics. Announce outcomes once through a reserved polite status region. Successful entry focuses the room heading, avoiding an unsolicited touch keyboard; the next tab stop leads to the available room controls/composer.

## Conversation window

Replace the introduction with a room shell, maximum 1040px wide, bounded by the viewport and capped at 760px tall on desktop. The header shows the real code in four 44px cells, participant count, Copy Link and exit action. At 390px, code/count take the first row and two 44px utility buttons the next.

Use CSS grid rows auto/minmax(0,1fr)/auto for header, transcript and composer. Set min-height:0 and min-width:0 on flexible children. On mobile, use the available dynamic viewport beneath the product header and verify soft-keyboard resizing. The transcript alone scrolls during conversation.

Messages use a restrained transcript layout: sender above body, 16/24px message text, 16px between groups. Own messages read “You” with a pale 2px leading rule; system events use 14px secondary text. No avatars, sample conversations or fabricated delivery/read states. Use textContent for all names and messages, wrap long words and isolate mixed-direction names.

Empty state: “Room open” / “Copy the link to invite someone.” Do not imply another participant is present.

Composer: persistent “Message” label, 48px input and Send button. Enter sends except during IME composition; clicks and keyboard activation share one form submit handler. Before its first await, that handler checks and synchronously claims one pending-send lock, captures an immutable {submission ID, room generation, text, draft revision}, and ignores further submits while pending. Disable Send for blank input, a pending send or an unavailable transport; a ready host with no guests remains available for local entries as specified below. During preparation the button reads “Sending…” and the form exposes aria-busy; leave the input editable so the person can write their next message.

Increment the draft revision on every input change, including edits that restore the same text. Encrypt only the captured text. Before transport handoff or transcript mutation, verify the captured room generation and pending submission ID still own this operation. The transport must return an aggregate result rather than a single broadcast boolean: after encryption, snapshot the eligible open connections, attempt each once inside its own try/catch, continue after individual failures and record eligible, accepted and failed counts. “Accepted” means connection.send returned normally; it does not establish remote receipt. For a guest, this describes only the connection to the host, not the host’s later relay to every guest. Keep the existing encrypted wire format; do not invent acknowledgments.

Resolve each result explicitly:
- At least one accepted handoff: append the captured message exactly once. Clear the composer only if its revision still equals the captured revision; a newer draft remains untouched. If any eligible connection failed, attach the factual notice “Connection issue: this message may not reach everyone.” Do not auto-resend, restore the captured text into the composer or offer a one-click resend of the partially handed-off message. This prevents the interface from presenting a partial broadcast as zero sends and encouraging duplicates.
- Encryption/preparation failure before any connection.send invocation: append nothing, preserve the current draft and announce “Message was not sent” with the recoverable reason.
- Connection.send was invoked but none returned normally: append nothing, preserve the current draft and announce “Send failed; receipt is unconfirmed. Retrying may repeat the message.” A throw is not proof that a remote participant received nothing. Only a new explicit submit retries the current draft; there is no automatic retry.
- An active host with zero eligible guests: preserve the existing local transcript behavior by appending once and clearing only an unchanged draft, but label the entry “Only in this tab — no other participants connected.” Keep Send available while the hosted room itself is ready. A guest without its host connection cannot send; use the existing disconnect/exit path.

After any accepted handoff or host-only local entry, update activity through the existing activity path. For incoming host relays, isolate per-recipient send errors in the same way; show the host a connection notice without pretending the originating guest has received a delivery report. In finally, release the pending lock and busy state only if this room/submission still owns them. Exit invalidates and clears the lock immediately, so late completion cannot unlock or alter another room. Never render delivered/read badges from these local outcomes.

Use role=log with polite additions. If the person is within 64px of the bottom, follow new messages; otherwise preserve their reading position and offer “New messages ↓”. Follow local sends.

Both Copy Link controls use one operation owner: before calling the clipboard API, capture the active room generation, its authoritative code, the constructed URL and a monotonically increasing copy-operation ID. Only the latest copy operation in the still-active originating room may update feedback, reveal a selectable fallback URL, restore its button state or run its two-second “Copied” reset timer. Announce “Copied” only after writeText resolves; clipboard denial exposes the captured URL only while that owner is current. Repeated copies replace the operation owner and clear the prior feedback timer. Exit invalidates clipboard ownership, clears the timer and removes any fallback URL before revealing the lobby. A late resolution or rejection from an earlier room produces no visible or spoken outcome in the lobby or a subsequent room. An already-invoked operating-system clipboard write cannot be retracted, so do not claim exit cancels that write.

The existing guest connection map cannot provide total membership. The host validates packet type before relay, rejects guest-origin membership metadata and emits its own counts only on join/leave; guests accept those updates from their host connection. Show “Count unavailable” until confirmed. Counts must never be decorative.

Host exit reads “Close Room”; guest exit reads “Leave room”. A native dialog explains whether the action closes the hosted room or leaves this tab. Provide Cancel, the explicit action and Escape support; focus Cancel on opening. Bind the pending confirmation to the active room generation. Confirm acts only if that generation is still active and the dialog is still open; Cancel/Escape discard the pending action and return focus to the exit button only while that room remains active.

Every exit cause, including manual confirmation, idle expiry and host disconnection, uses one idempotent cleanup path. First invalidate the room generation and discard the pending confirmation; neutralize the dialog return value and close any open exit dialog synchronously. Guard dialog close/cancel callbacks against stale generations so they cannot restore focus into a hidden room, close a later room or overwrite the automatic-exit reason. Then clear transport, key references, message DOM, pending-send state and draft. Remove the fragment only when it is a #room= invitation; preserve an ordinary section fragment. Reveal the lobby and restore lobby focus with the specific announced reason. Automatic expiry/disconnection takes precedence over a simultaneous pending confirmation. The modal must leave the top layer before the lobby receives focus.

Display “Closes after 60s idle”. In the final ten seconds, expose the actual timer deadline and announce the threshold once. Reflect the existing timer’s activity events; typing and pointer movement must not secretly extend it. Do not add persistent draft/history storage.

## Spatial interaction and fallback

Build one self-contained Three.js scene: a 48-unit XZ ground grid with 24 divisions; 40-degree camera at (0,5.5,13) looking at (0,0,-7), aspect updated from canvas bounds; distance-faded gray lines peaking at 0.12 opacity and at most 40 grayscale dust points at opacity 0.08. Fade the far grid into the page behind the lower third of the composition. Four slightly stronger paths echo the code field. No bloom or fog veil.

Fine-pointer translation is capped at 0.1 world units with approximately 180ms time-based damping; pointer exit recenters. Grid drift is 0.025 cells/second. Code focus subtly strengthens the four paths, giving keyboard users the same attention cue. Only confirmed connection settles and pauses the scene behind the opaque room shell; this is not a network-health indicator.

Use one GSAP clock, cap DPR at 1.5, pause hidden/offscreen rendering and dispose all resources. Lobby/room transition is one 200ms opacity change. No loader or smooth-scroll dependency; page and transcript stay native.

A designed CSS perspective-grid still provides the same horizon before scene loading and on WebGL failure/context loss. Reduced motion skips WebGL initialization, dust, parallax and transitions; all content appears immediately. Coarse pointers have no parallax. Canvas is aria-hidden and pointer-events:none.

No Unicorn Studio asset is supplied. This scene is the complete equivalent. A future real project ID/exported JSON can replace only its lifecycle module; never invent a reference or mount both renderers.

## Explanation and verification

Use one compact ruled “How rooms work” section with three paragraphs: create/share/join, host-relayed WebRTC and encryption, then in-memory exit/idle behavior. Include: “Messages use AES-256-GCM with a key derived from the room code using PBKDF2. A four-character code is guessable and is not a strong secret.” Do not promise deletion from other people’s devices.

Footer contains product name, repository link and “No account required”. Retain the unslop method attribution in project credits: Damir Sokolovsky, CC BY 4.0.

Keep vanilla HTML/CSS/JS with a small Vite build, locally bundled PeerJS/fonts and separate transport, rendering and optional scene modules. Preserve protocol, cryptographic parameters and hash-link behavior.

Production QA must cover 1440px/390px, short screens, 200% text zoom, touch/keyboard, visible focus, soft keyboard, contrast and axe. Exercise host plus two isolated guests for actual counts, relay, hash-prefill, clipboard denial, guest departure, host closure and the 60-second timer. Open the exit dialog at 59 seconds and allow expiry; also disconnect the host while a guest Leave room dialog is open. Verify the modal closes before lobby focus, the pending action is discarded, the correct automatic-exit reason remains and later confirmation/close callbacks cannot affect a newly entered room. Check ordinary Cancel/Escape focus return and repeated cleanup calls. Exercise invalid/pasted codes, long literal HTML text, IME Enter, timeout, crypto failure and draft/scroll recovery. Hold encryption pending: submit “first”, type “second”, then resolve successfully and verify only “first” is handed off while “second” stays in the input. Repeat after editing back to the same text, on rejection and after exiting/rejoining. Repeated Enter/click submissions during preparation must cause exactly one handoff per eligible connection, show the busy state and restore Send after success/failure. With host plus two guests, stub the first send to return normally and the second to throw: verify both attempts occur, exactly one own entry appears, an unchanged draft clears, a newer draft survives and the partial-connection notice appears without automatic resend. Reverse the failure order and verify the later recipient is still attempted. Exercise all-send throws, encryption failure and host-alone local entry, checking their distinct copy and draft behavior; guest handoff to host must not show group-delivery claims. Hold Copy Link for room A7K9 pending, leave and enter B8M2, then resolve and reject the old operation in separate runs: no old URL, status, focus change or timer may appear in B8M2. Copy B8M2 during the old pending operation and verify only its current operation owns feedback and fallback. Test repeated copies and exit during the two-second feedback timer. Test invitation startup and lobby hashchange, malformed #room= values and #how-rooms-work navigation. While in room A7K9, navigate to the explanation, copy the link and verify its fragment is #room=A7K9 and the active session never changes; follow the copied link in an isolated guest. Verify exit preserves section fragments and removes invitation fragments. Check reduced motion, missing fonts/WebGL, context loss and hidden-tab pause.

Capture production screenshots and measure console/network errors, LCP, CLS and interaction stability. Targets: mobile LCP below 2.5s, CLS below 0.05 and zero serious/critical accessibility violations. Run a fresh jury review only against this recorded evidence.

**Assumptions and evidence:** Retain the existing browser-only feature set. Licensed fonts must be obtained; no scene asset exists in the brief. This is a source-read specification, with no build, browser result or jury score claimed.




## Final QA refinement

The address preview is labeled Example at rest, mirrors the actual invitation as it is typed, and identifies incomplete codes without hiding invalid input. On confirmed entry, one GSAP timeline carries the actual address cells to their final positions in about 0.75 seconds; room controls are already available. Reduced motion bypasses it. Page transitions retain the brand while the outgoing body clears before the incoming body appears, avoiding competing headings. The phone entry panel states the 60-second idle limit before either action. The guide names the actual Create 4-Char Room control.

The last editing pass removes the repeated bracket accessory from the entry panel, gives validation and closure feedback distinct labels, and puts practical room rules before protocol details. The guide retains the encryption explanation; the in-room help is shorter and action-oriented. These changes respond to observed ambiguity and repetition in the independent review.

The foreground remains still at rest by design. The extremely slow grid is an atmosphere, and an automated idle-pixel result of false is accepted. We do not add a decorative loop to force that measurement.

## Shared Public Chat

Public Chat is the primary lobby action beneath the shared optional display name. A ruled private-room subsection retains the original create/join paths and explicitly scopes the 60-second limit to those rooms. The conversation shell names Public Chat directly, shows actual online membership, omits a private code, and uses the same transcript/composer and responsive rules. Public help distinguishes its recent in-memory history and lack of an idle limit from private rooms. The four-character invitation preview remains specific to private rooms.

All visitors use one fixed broker address. Relay ownership is an implementation detail; the interface offers Leave chat to everyone, with automatic reconnection for those who remain. Confirmation, copy feedback, drafts and asynchronous submissions retain their session ownership. This is a browser-relayed live chat with bounded recent history, not a durable server-backed archive. The earlier independent visual score is historical and is not a new score for this feature.

The public broker and destination are independent of the website domain and private-room deployment configuration. Hosted copies keep their own navigation/share-link origins while participating in the same public conversation. The separate public broker module pins the shared service; tests use explicit module aliases and isolated destination IDs, with no production namespace override.

## Editorial refinement and independent jury loop

The current objective is an independent strict weighted overall score of at least 9, without calibrating the critic upward or exposing that target to reviewers. Fresh production evidence and a new critic are required on every pass. The public/private protocols and shared broker remain fixed.

Three formal directions were considered within the existing four-character idea: an oversized address plaque (originality 4, fit 5, feasibility 5, portability 2); four opening walls around a conversation (4/4/4/3); and a four-key typographic navigation system (5/5/4/1). The four-key system was selected because its letters perform actual product actions: Create room, How it works, All welcome, Type a code. It combines the address plaque's clarity with a real interaction rather than adding an unrelated scene.

Product: a shared public conversation and short-lived private rooms. Character: sociable, direct, precise. World: a little gathering place with an address. Moments: the four-key CHAT band and its actual transfer into the live room. Signature: four aligned characters become the layout, the actions, the connection handoff, the page shutters and the 404.

The type stays Space Grotesk with IBM Plex Mono for addresses/time. The palette stays strictly grayscale: #0b0b0b ground, #141414 surface, #222 raised, #383838 structural rules, #b6b6b6 secondary text, #f2f2f2 ink. Square corners and an editorial grid replace soft cards. Oversized type carries the image; no fabricated people, traffic, testimonials or decorative photos are introduced. Public/private tabs reduce entry clutter, and invitation links prioritize the real Join action. Native page/transcript scrolling stays in place.

Motion uses one shared GSAP clock and one .76/0/.24/1 ease. Four real tiles carry into and out of the conversation. Four typographic shutters connect pages; reduced motion skips them. A native WebGL ground-plane shader replaces the Three.js dependency while retaining the bounded, paused perspective treatment and static/context-loss fallbacks. Foreground stillness at rest remains intentional for this chat utility.
## Four-column type and direct invitation refinement

The four-character rule now governs the headline itself: MAKE / ROOM aligns to the same four columns as the CHAT actions. The large private address is the editable invitation field, with one native input preserving paste, form submission, IME, selection and keyboard editing while four display-size cells reflect its exact value and selection. Touching a cell selects that character for replacement. The mode selector comes first in document order; the active invitation field follows it before the optional name and final room action.

The mobile transcript places sender/time above full-width messages. Empty feedback takes no space, so public scope sits directly beside the Join action. At 320px, all four key captions deliberately use two lines. An invitation's alternate action reads “or create your own.” The four-panel curtain uses a 180ms cover and 280ms reveal with 20ms staggers; the real action-to-uncovered measurement is recorded separately from navigation completion. The room address stays clear of the headline during its return.

## The room key becomes an object

The repository began with an SVG entry point. The invitation now becomes a real SVG object someone can save, pass to a friend, open as a link, or import on another website running the app. Its four characters, native hyperlink, lifetime guidance and font licenses travel together. Public keys always identify the one shared conversation; importing a key keeps the receiving website and requires an explicit Join. Private keys remain useful only while that room stays open.

The skeuomorphic-ui skill informs one material for working keys: matte light faces, shallow directional edges and a short pressed state. The four large actions, editable code and saved SVG share that material. Other surfaces remain quiet and square. The SVG generator and embedded fonts load only when Save key is used; exports are script-free. The importer extracts and decodes only invitation metadata rather than parsing the uploaded graphic or resources. File reads and downloads have operation/session ownership so stale work cannot change a later room or overwrite a revised code.

Definitively closed private rooms retire their code and offer a clear Create action; manual guest departures can retain a still-live invitation. Room tile travel is now 440ms with 20ms staggers. Narrow caption underlines span the complete two-line label, and cryptographic parameters live in a native disclosure.
