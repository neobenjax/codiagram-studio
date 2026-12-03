/**
 * Export Preview, Presentation Themes & Custom Layouts WebMCP Tool Definitions (prefixed export_*)
 */

import { EXPORT_THEMES, EXPORT_LAYOUTS } from './export-themes.js';

export function registerExportTools(getExportController) {
  const mc = typeof navigator !== 'undefined' ? navigator.modelContext : null;
  if (!mc || typeof mc.registerTool !== 'function') return [];

  const getCtrl = typeof getExportController === 'function'
    ? getExportController
    : () => getExportController;

  const registered = [];
  const reg = (def) => {
    mc.registerTool(def);
    registered.push(def.name);
  };

  reg({
    name: 'export_list_themes',
    description: 'List all available export presentation themes, custom layout presets, and supported output formats (svg, png transparent, jpg white background, pdf).',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
    execute: async () => {
      const payload = {
        formats: [
          { id: 'svg', label: 'SVG (Vector)' },
          { id: 'png', label: 'PNG (Transparent Background)' },
          { id: 'jpg', label: 'JPEG (White Background)' },
          { id: 'pdf', label: 'PDF (Document)' }
        ],
        themes: EXPORT_THEMES.map((t) => ({ id: t.id, name: t.name, description: t.description, isDark: t.isDark })),
        layouts: EXPORT_LAYOUTS.map((l) => ({ id: l.id, name: l.name, orientation: l.orientation, description: l.description }))
      };
      return {
        content: [ { type: 'text', text: JSON.stringify(payload, null, 2) } ],
        structuredContent: payload
      };
    }
  });

  reg({
    name: 'export_diagram',
    description: 'Export the active diagram as SVG, PNG (transparent background), JPEG (white background), or PDF, optionally applying a presentation theme, custom layout, header banner, and label readability fixes, saving locally or to Google Drive.',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: [ 'svg', 'png', 'jpg', 'pdf' ], description: 'Output format (default "png")' },
        destination: { type: 'string', enum: [ 'local', 'drive' ], description: 'Save destination: "local" download or "drive" Google Drive folder (default "local")' },
        filename: { type: 'string', description: 'Optional base filename without extension' },
        enhance: { type: 'boolean', description: 'Opt in to apply theme, custom layout, and label positioning fixes (false exports as-is)' },
        themeId: { type: 'string', enum: EXPORT_THEMES.map((t) => t.id), description: 'Presentation theme ID when enhance is true' },
        layoutId: { type: 'string', enum: EXPORT_LAYOUTS.map((l) => l.id), description: 'Custom layout preset ID when enhance is true' },
        includeHeader: { type: 'boolean', description: 'Include title banner header when enhance is true (default true)' },
        title: { type: 'string', description: 'Optional custom title for the header banner' },
        fixLabels: { type: 'boolean', description: 'Apply text halo & overflow fixes to improve label readability (default true)' }
      }
    },
    execute: async (opts = {}) => {
      const ctrl = getCtrl();
      if (!ctrl?.exportDiagram) throw new Error('Export controller not initialized');
      const res = await ctrl.exportDiagram(opts);
      return {
        content: [ { type: 'text', text: `Exported "${res.filename}" (${res.format.toUpperCase()}) to ${res.destination}` } ],
        structuredContent: res
      };
    }
  });

  return registered;
}
