# Codiagram Studio

A collaborative, multi-diagram web modeling studio with native **WebMCP** AI Agent integration and peer-to-peer **WebRTC** team co-editing.

Live App: https://neobenjax.github.io/codiagram-studio/

## Diagram Engines & Documentation

Documentation is organized by library under [`docs/`](./docs):

* **BPMN 2.0 Modeler (`bpmn-js`)**: [`docs/bpmn-js/`](./docs/bpmn-js/README.md) — BPMN 2.0 modeling toolkit, architecture, setup, and changelog.
* **User Story Mapping (`lib/story-map/`)**: [`docs/story-map/`](./docs/story-map/README.md) — 3-level Agile story maps (Activities → Steps → Details), fixed horizontal level colors, Miro-like frames/sticky notes, release slices, and `.storymap.json` format.
* **Flow Diagrams (`lib/flow-diagram/`)**: [`docs/flow-diagram/`](./docs/flow-diagram/README.md) — Standard flowcharts with Terminator, Process, Decision, I/O, Subprocess, Database, Document nodes, and `.flow.json` format.
* **WebMCP & Collaboration Tunnel (`webmcp-bridge/`)**: [`docs/webmcp/`](./docs/webmcp/README.md) — Browser-to-Agent WebMCP bridge, 45 exposed tools, P2P WebRTC collaboration sessions (`?session=<id>`), and Google Docs-style Version History.

## Quick Start

```sh
npm install
npm run build:pages
```

To run the full test & build suite:

```sh
npm run all
```

## License

See [LICENSE](./LICENSE).
