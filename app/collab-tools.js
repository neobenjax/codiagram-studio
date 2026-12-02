/**
 * Collaboration Tunnel & Version History WebMCP Tool Definitions (prefixed collab_*)
 */

export function registerCollabTools(getCollabManager) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const getCollab = typeof getCollabManager === 'function'
    ? getCollabManager
    : () => getCollabManager;

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'collab_get_session',
    description: 'Get the current collaboration session ID, shareable URL, connected team members, and version count.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const c = getCollab();
      if (!c) throw new Error('CollaborationManager not initialized');
      const info = {
        sessionId: c.getSessionId(),
        shareUrl: c.getShareUrl(),
        peers: c.getPeers(),
        versionCount: c.getVersions().length
      };
      return {
        content: [ { type: 'text', text: JSON.stringify(info, null, 2) } ],
        structuredContent: info
      };
    }
  });

  reg({
    name: 'collab_start_session',
    description: 'Start or join a collaboration session by ID so team members and agents can co-edit in real time.',
    inputSchema: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Optional session ID to join (auto-generated if omitted)' }
      }
    },
    execute: async ({ sessionId } = {}) => {
      const c = getCollab();
      if (!c) throw new Error('CollaborationManager not initialized');
      const id = c.startSession(sessionId);
      return {
        content: [ { type: 'text', text: `Joined collaboration session "${id}" (${c.getShareUrl()})` } ],
        structuredContent: { sessionId: id, shareUrl: c.getShareUrl() }
      };
    }
  });

  reg({
    name: 'collab_list_history',
    description: 'List tracked change history / versions (author, timestamp, diagram type, summary) similar to Google Docs Version History.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const c = getCollab();
      if (!c) throw new Error('CollaborationManager not initialized');
      const versions = c.getVersions().map((v) => ({
        id: v.id,
        number: v.number,
        timestamp: v.timestamp,
        author: v.author,
        authorType: v.authorType,
        diagramType: v.diagramType,
        summary: v.summary
      }));
      return {
        content: [ { type: 'text', text: JSON.stringify({ versions }, null, 2) } ],
        structuredContent: { versions }
      };
    }
  });

  reg({
    name: 'collab_restore_version',
    description: 'Restore the diagram to a previous tracked version by its versionId and sync to all collaborators.',
    inputSchema: {
      type: 'object',
      properties: {
        versionId: { type: 'string' }
      },
      required: [ 'versionId' ]
    },
    execute: async ({ versionId }) => {
      const c = getCollab();
      if (!c) throw new Error('CollaborationManager not initialized');
      const restored = await c.restoreVersion(versionId);
      return {
        content: [ { type: 'text', text: `Restored version: ${restored.summary}` } ],
        structuredContent: {
          id: restored.id,
          number: restored.number,
          summary: restored.summary
        }
      };
    }
  });

  return registered;
}
