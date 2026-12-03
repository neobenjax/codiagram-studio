# Changelog

All notable changes to **Codiagram Studio** are documented in this file.
For legacy upstream `bpmn-js` release history, see [`docs/bpmn-js/CHANGELOG.md`](./docs/bpmn-js/CHANGELOG.md).

## [1.5.3] - 2026-12-03

### Changed

* **Export Preview Studio Viewport**: Expanded the Export Preview Studio modal to a full `90vw` × `90vh` flex-column workspace with a stretched live preview stage (`100%` image fit) and an independently scrollable right-hand controls sidebar.

## [1.5.2] - 2026-12-03

### Fixed

* **Collaboration Exclusive `(You)` Badge**: Stripped `isSelf` from outbound peer payloads and enforced `isSelf: false` on all remote peers so `(You)` and peer cursor controls are rendered exclusively for the local user vs. remote peers.
* **Active-Only Collaborators List**: Added periodic presence heartbeats, stale-peer pruning, WebRTC disconnect cleanup (`close`/`error` -> `bye` relay), and `pagehide`/`beforeunload` departure broadcasts so disconnected or closed-tab peers are removed immediately.
* **Google Profile Name Sync**: Automatically syncs the signed-in Google Drive profile display name into the Collaboration display name (and broadcasts presence to peers) unless the user has explicitly set a custom display name.

## [1.5.1] - 2026-12-03

### Fixed

* **User Story Mapping Auto-Layout**: Snaps all Activities, Steps, Details, Frames, Release slices, and Labels onto the 20px mosaic grid in `StoryMapModeler.autoLayout()`, preserves release bands while repositioning release divider lines without card overlap, resizes frames to wrap their contained cards with title clearance, aligns header/body labels cleanly, and includes labels in content bounds.

## [1.5.0] - 2026-12-02

### Added

* **Export Preview & Presentation Studio**: Converted the Export modal into an interactive two-pane live preview screen supporting **PNG (transparent background)** with checkerboard transparency preview, **JPEG (white background)**, **SVG (scalable vector)**, and **PDF**.
* **Opt-In Themes & Custom Layouts**: Added 5 curated presentation themes (*Executive Slate*, *Ocean Breeze*, *Warm Terracotta*, *Dark Presentation*, *Minimalist Blueprint*), 4 layout/orientation presets (*Clean Auto-Fit*, *Slide Deck 16:9 Landscape*, *Report Page Portrait*, *Compact Card*), optional heading banners with diagram-type badges, and a text/label readability enhancer (halos + overflow protection). Users can opt out at any time to export the diagram as-is.
* **Local & Google Drive Export Destination**: Seamlessly integrated with Google Drive so users can save any exported format either locally or directly into their chosen Google Drive folder.
* **WebMCP**: Added `export_list_themes` and `export_diagram` tools.

## [1.4.0] - 2026-12-02

### Added

* **Google Drive Integration**: Added client-side Google Drive connection (OAuth 2.0 via Google Identity Services + Drive REST API v3) with folder browsing, subfolder creation, and target folder selection.
* **Save & Export to Drive**: Users can save editable diagrams (`.bpmn`, `.storymap.json`, `.flow.json`) or export diagrams (`.png`, `.jpg`, `.pdf`, `.svg`) directly into any chosen Google Drive folder.
* **Open Source Picker**: Clicking **Open** (or `Ctrl/Cmd+O`) now prompts the user to load a diagram from either a **Local File** or **Google Drive**.
* **WebMCP**: Added `gdrive_get_status`, `gdrive_list_folder`, `gdrive_select_folder`, `gdrive_save_diagram`, and `gdrive_open_file` tools.

## [1.3.0] - 2026-12-02

### Added

* **Magnetic Mosaic Grid (All Diagram Types)**: Added a synchronized 20px minor / 100px major background grid across BPMN, User Story Mapping, and Flow Diagrams that pans and zooms smoothly with the viewport (excluded from SVG exports).
* **Mosaic Edge Snapping**: All diagram elements snap magnetically to 20px grid edges on creation, drag, and resize, plus a toolbar **Snap Grid** button to align existing or imported diagrams onto the grid.
* **WebMCP**: Added `diagram_get_grid_config` and `diagram_snap_to_grid` tools.

## [1.2.0] - 2026-12-02

### Added

* **Collaborative Remote Cursors**: Renders Miro-style floating peer cursor pointers and colored name labels synced in diagram world coordinates across all diagram types (BPMN, User Story Mapping, Flow Diagram).
* **Per-User & Per-Peer Cursor Toggles**: Users can toggle live peer cursors on/off (persisted per user via toolbar quick-toggle or Collaboration modal) and individually mute/unmute specific peers to improve performance or reduce visual noise.
* **WebMCP**: Added `collab_set_cursor_visibility` tool and exposed `cursorsEnabled` / `activeCursors` in `collab_get_session`.

## [1.1.0] - 2026-12-02

### Added

* **Collaboration Animal Names**: Automatically assigns Google Docs-style random funny animal placeholder names (e.g., *Cosmic Capybara*, *Bouncy Platypus*) and peer accent colors when collaborating, with a one-click **Random** reroll button and live editable name input in the Collaboration panel.
* **WebMCP**: Added `collab_set_peer_name` tool and exposed `peerName` in `collab_get_session` / `collab_start_session`.

## [1.0.1] - 2026-12-02

### Fixed

* **User Story Mapping**: Prevent selecting the same color on different hierarchy levels (Activities, Steps, Details). Once a color is assigned to a level, it is visually disabled and blocked for all other levels in both the UI and `usm_set_level_color` WebMCP tool.

## [1.0.0] - 2026-12-02

### Changed

* **Documentation & Branding**: Organized legacy `bpmn.io` docs under `docs/bpmn-js/` and transitioned repository branding to **Codiagram Studio** (PR #4).

### Fixed

* **Intro Screen & Types**: Hid the BPMN.io watermark on the intro screen, fixed `bio-dts` type generation, and prevented CI failures when `CODECOV_TOKEN` is absent (PR #3).
* **Inline Editing**: Preserved SVG DOM on selection so double-click inline editing works across all layers, and added an Edit button to the context pad.

## [0.5.0] - 2026-12-02

### Added

* **Collaboration Tunnel & Version History**: Added real-time multi-tab (`BroadcastChannel`), cross-machine P2P WebRTC (`PeerJS`), and optional WebSocket relay collaboration with Google Docs-style Version History, one-click Restore, and `collab_*` WebMCP tools.

## [0.4.0] - 2026-12-02

### Added

* **Flow Diagram Engine**: Added `lib/flow-diagram/` with Start/End Terminator, Process, Decision, I/O, Subprocess, Database, and Document shapes, labeled connectors, sample diagram, `.flow.json` support, and `flow_*` WebMCP tools.

## [0.3.0] - 2026-12-02

### Added

* **User Story Mapping Engine**: Added `lib/story-map/` with 3-level Agile story maps (Activities, Steps, Details), fixed horizontal level colors, Miro-style frames/sticky notes, release slices, diagram-type branching modal, Export As (PNG/JPG/PDF/SVG), `.storymap.json` format, and `usm_*` WebMCP tools.

## [0.2.0] - 2026-11-26

### Added

* **Self-Bootstrap WebMCP Bridge**: Added self-bootstrap CLI mode and SHA-256 verification for `webmcp-bridge` (PR #2).
* **Modular WebMCP Bridge**: Extracted modular `webmcp-bridge` with local WebSocket pairing (PR #1).

## [0.1.0] - 2026-11-26

### Added

* **Initial Studio & WebMCP Companion**: Created `demo.bpmn.io` replica web app, initial `bpmn_*` WebMCP tools, Remote Agent Copilot integration, and GitHub Pages deployment workflow.
