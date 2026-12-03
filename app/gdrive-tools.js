/**
 * Google Drive WebMCP Tool Definitions (prefixed gdrive_*)
 */

export function registerGoogleDriveTools(getDriveController) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const getCtrl = typeof getDriveController === 'function'
    ? getDriveController
    : () => getDriveController;

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'gdrive_get_status',
    description: 'Get Google Drive connection status, signed-in user info, and currently selected target folder.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const ctrl = getCtrl();
      if (!ctrl?.getStatus) throw new Error('Google Drive controller not initialized');
      const status = ctrl.getStatus();
      return {
        content: [ { type: 'text', text: JSON.stringify(status, null, 2) } ],
        structuredContent: status
      };
    }
  });

  reg({
    name: 'gdrive_list_folder',
    description: 'List subfolders and supported diagram files (.bpmn, .xml, .storymap.json, .flow.json) inside a Google Drive folder.',
    inputSchema: {
      type: 'object',
      properties: {
        folderId: { type: 'string', description: 'Google Drive folder ID (defaults to currently selected folder or "root")' }
      }
    },
    annotations: { readOnlyHint: true },
    execute: async ({ folderId } = {}) => {
      const ctrl = getCtrl();
      if (!ctrl?.listFolder) throw new Error('Google Drive controller not initialized');
      const result = await ctrl.listFolder(folderId);
      return {
        content: [ { type: 'text', text: JSON.stringify(result, null, 2) } ],
        structuredContent: result
      };
    }
  });

  reg({
    name: 'gdrive_select_folder',
    description: 'Set the active Google Drive target folder for saving and exporting diagrams.',
    inputSchema: {
      type: 'object',
      properties: {
        folderId: { type: 'string', description: 'Google Drive folder ID (e.g. "root" or a subfolder ID)' },
        folderName: { type: 'string', description: 'Display name of the folder' }
      },
      required: [ 'folderId' ]
    },
    execute: async ({ folderId, folderName = 'Selected Folder' }) => {
      const ctrl = getCtrl();
      if (!ctrl?.selectFolder) throw new Error('Google Drive controller not initialized');
      const folder = ctrl.selectFolder({ id: folderId, name: folderName });
      return {
        content: [ { type: 'text', text: `Selected Google Drive folder "${folder.name}" (${folder.id})` } ],
        structuredContent: folder
      };
    }
  });

  reg({
    name: 'gdrive_save_diagram',
    description: 'Save or export the currently active diagram into the selected Google Drive folder in editable source format ("source") or exported format ("svg", "png", "jpg", "pdf").',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: [ 'source', 'svg', 'png', 'jpg', 'pdf' ], description: 'Output format (default "source" saves .bpmn / .storymap.json / .flow.json)' },
        filename: { type: 'string', description: 'Optional custom filename (extension added automatically if omitted)' },
        folderId: { type: 'string', description: 'Optional Google Drive folder ID (defaults to selected folder)' }
      }
    },
    execute: async ({ format = 'source', filename = null, folderId = null } = {}) => {
      const ctrl = getCtrl();
      if (!ctrl?.saveActiveDiagram) throw new Error('Google Drive controller not initialized');
      const res = await ctrl.saveActiveDiagram({ format, filename, folderId });
      return {
        content: [ { type: 'text', text: `Saved "${res.name}" to Google Drive folder "${res.folderId}" (fileId: ${res.id})` } ],
        structuredContent: res
      };
    }
  });

  reg({
    name: 'gdrive_open_file',
    description: 'Open a diagram file (.bpmn, .xml, .storymap.json, .flow.json) from Google Drive directly onto the canvas by its fileId.',
    inputSchema: {
      type: 'object',
      properties: {
        fileId: { type: 'string', description: 'Google Drive file ID to load' }
      },
      required: [ 'fileId' ]
    },
    execute: async ({ fileId }) => {
      const ctrl = getCtrl();
      if (!ctrl?.openDriveFile) throw new Error('Google Drive controller not initialized');
      const res = await ctrl.openDriveFile(fileId);
      return {
        content: [ { type: 'text', text: `Opened "${res.name}" from Google Drive` } ],
        structuredContent: res
      };
    }
  });

  reg({
    name: 'diagram_get_title',
    description: 'Get the current diagram title (without extension), full filename with extension, and active diagram type.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const ctrl = getCtrl();
      if (!ctrl?.getTitle) throw new Error('Google Drive controller not initialized');
      const info = ctrl.getTitle();
      return {
        content: [ { type: 'text', text: JSON.stringify(info, null, 2) } ],
        structuredContent: info
      };
    }
  });

  reg({
    name: 'diagram_set_title',
    description: 'Set the diagram title (extension-free; the appropriate .bpmn / .storymap.json / .flow.json extension is managed automatically).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'New diagram title without extension (e.g. "order-fulfillment")' }
      },
      required: [ 'title' ]
    },
    execute: async ({ title }) => {
      const ctrl = getCtrl();
      if (!ctrl?.setTitle) throw new Error('Google Drive controller not initialized');
      const info = ctrl.setTitle(title);
      return {
        content: [ { type: 'text', text: `Updated diagram title to "${info.title}" (${info.fullFilename})` } ],
        structuredContent: info
      };
    }
  });

  reg({
    name: 'gdrive_sync_now',
    description: 'Immediately save/sync the active diagram to Google Drive using its current title bar filename (updates the existing Drive file in place if already synced).',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => {
      const ctrl = getCtrl();
      if (!ctrl?.syncNow) throw new Error('Google Drive controller not initialized');
      const res = await ctrl.syncNow();
      return {
        content: [ { type: 'text', text: `Synced "${res.name}" to Google Drive (fileId: ${res.id}, updated: ${res.updated})` } ],
        structuredContent: res
      };
    }
  });

  reg({
    name: 'gdrive_get_sync_status',
    description: 'Get the current Google Drive cloud sync state (disconnected, synced, dirty, saving, error), dirty flag, auto-save enabled flag, last saved timestamp, and any sync error.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const ctrl = getCtrl();
      if (!ctrl?.getSyncStatus) throw new Error('Google Drive controller not initialized');
      const status = ctrl.getSyncStatus();
      return {
        content: [ { type: 'text', text: JSON.stringify(status, null, 2) } ],
        structuredContent: status
      };
    }
  });

  reg({
    name: 'gdrive_set_autosave',
    description: 'Enable or disable the 60-second automatic Google Drive sync for modified diagrams.',
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', description: 'true to enable 60s auto-save, false to pause auto-save' }
      },
      required: [ 'enabled' ]
    },
    execute: async ({ enabled }) => {
      const ctrl = getCtrl();
      if (!ctrl?.setAutoSave) throw new Error('Google Drive controller not initialized');
      const status = ctrl.setAutoSave(Boolean(enabled));
      return {
        content: [ { type: 'text', text: `Google Drive auto-save is now ${status.autoSaveEnabled ? 'enabled' : 'disabled'}.` } ],
        structuredContent: status
      };
    }
  });

  return registered;
}
