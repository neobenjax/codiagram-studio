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

  return registered;
}
