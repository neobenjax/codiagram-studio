# WebMCP Bridge & Collaboration Tunnel

## WebMCP (`webmcp-bridge/`)

Exposes 45 tools via `navigator.modelContext` and pairs a live browser tab with a local AI Agent over `127.0.0.1` WebSocket (`ws-server.mjs`) using a 256-bit pairing token.

* **Core Discovery Tools**: `list_diagram_types`, `get_active_diagram_type`, `switch_diagram_type`.
* **Diagram Tools**: `bpmn_*`, `usm_*` (User Story Mapping), `flow_*` (Flow Diagrams).
* **Collaboration & History Tools**: `collab_get_session`, `collab_start_session`, `collab_list_history`, `collab_restore_version`.

## Collaboration Tunnel (`app/collaboration.js`)

* **Cross-Machine & Cross-Browser Sync**: Uses WebRTC Peer-to-Peer DataChannels (`PeerJS`) with `?session=<id>` shareable URLs, plus instant same-browser `BroadcastChannel` sync and optional WebSocket relay (`?collabWs=...`).
* **Human + AI Agent Co-Editing**: Edits made by humans or a paired WebMCP agent sync in real time to all connected peers.
* **Version History**: Tracks every human and AI Agent change with author, timestamp, and summary, allowing one-click **Restore** synced across all collaborators.
