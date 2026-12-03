/**
 * Export Presentation Themes, Custom Layouts & SVG Label/Readability Enhancer.
 * Works across BPMN 2.0, User Story Mapping, and Flow Diagrams.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export const EXPORT_THEMES = [
  {
    id: 'executive-slate',
    name: 'Executive Slate',
    description: 'Refined navy & slate palette for stakeholder presentations',
    swatches: [ '#0f172a', '#2563eb', '#f8fafc' ],
    canvasBg: '#f8fafc',
    headerBg: '#0f172a',
    headerText: '#f8fafc',
    badgeBg: '#2563eb',
    badgeText: '#ffffff',
    accentStroke: '#1e3a8a',
    nodeFill: '#ffffff',
    nodeStroke: '#334155',
    connectorStroke: '#475569',
    textColor: '#0f172a',
    haloColor: '#f8fafc',
    frameBorder: '#cbd5e1',
    isDark: false
  },
  {
    id: 'ocean-breeze',
    name: 'Ocean Breeze',
    description: 'Fresh cyan & teal accents with crisp modern contrast',
    swatches: [ '#0e7490', '#06b6d4', '#ecfeff' ],
    canvasBg: '#f0fdfa',
    headerBg: '#0e7490',
    headerText: '#ffffff',
    badgeBg: '#06b6d4',
    badgeText: '#083344',
    accentStroke: '#0e7490',
    nodeFill: '#ffffff',
    nodeStroke: '#0891b2',
    connectorStroke: '#155e75',
    textColor: '#164e63',
    haloColor: '#f0fdfa',
    frameBorder: '#99f6e4',
    isDark: false
  },
  {
    id: 'warm-terracotta',
    name: 'Warm Terracotta',
    description: 'Inviting amber & coral tones ideal for workshops & product maps',
    swatches: [ '#9a3412', '#f97316', '#fff7ed' ],
    canvasBg: '#fffbeb',
    headerBg: '#9a3412',
    headerText: '#fff7ed',
    badgeBg: '#f97316',
    badgeText: '#ffffff',
    accentStroke: '#c2410c',
    nodeFill: '#ffffff',
    nodeStroke: '#ea580c',
    connectorStroke: '#9a3412',
    textColor: '#431407',
    haloColor: '#fffbeb',
    frameBorder: '#fed7aa',
    isDark: false
  },
  {
    id: 'dark-presentation',
    name: 'Dark Presentation',
    description: 'High-contrast dark slate canvas tailored for slide decks',
    swatches: [ '#0f172a', '#38bdf8', '#1e293b' ],
    canvasBg: '#0f172a',
    headerBg: '#1e293b',
    headerText: '#f8fafc',
    badgeBg: '#38bdf8',
    badgeText: '#0f172a',
    accentStroke: '#38bdf8',
    nodeFill: '#1e293b',
    nodeStroke: '#60a5fa',
    connectorStroke: '#94a3b8',
    textColor: '#f1f5f9',
    haloColor: '#0f172a',
    frameBorder: '#334155',
    isDark: true
  },
  {
    id: 'minimalist-blueprint',
    name: 'Minimalist Blueprint',
    description: 'Crisp technical indigo aesthetic with clean drafting lines',
    swatches: [ '#312e81', '#6366f1', '#eef2ff' ],
    canvasBg: '#eef2ff',
    headerBg: '#312e81',
    headerText: '#ffffff',
    badgeBg: '#6366f1',
    badgeText: '#ffffff',
    accentStroke: '#3730a3',
    nodeFill: '#ffffff',
    nodeStroke: '#4f46e5',
    connectorStroke: '#4338ca',
    textColor: '#1e1b4b',
    haloColor: '#eef2ff',
    frameBorder: '#c7d2fe',
    isDark: false
  },
  {
    id: 'forest-emerald',
    name: 'Forest Emerald',
    description: 'Calm pine & emerald greens tailored for strategy & roadmap decks',
    swatches: [ '#064e3b', '#10b981', '#ecfdf5' ],
    canvasBg: '#ecfdf5',
    headerBg: '#064e3b',
    headerText: '#ecfdf5',
    badgeBg: '#10b981',
    badgeText: '#022c22',
    accentStroke: '#047857',
    nodeFill: '#ffffff',
    nodeStroke: '#059669',
    connectorStroke: '#065f46',
    textColor: '#064e3b',
    haloColor: '#ecfdf5',
    frameBorder: '#a7f3d0',
    isDark: false
  },
  {
    id: 'royal-violet',
    name: 'Royal Violet',
    description: 'Modern purple & plum accents for product & UX storytelling',
    swatches: [ '#4c1d95', '#8b5cf6', '#f5f3ff' ],
    canvasBg: '#f5f3ff',
    headerBg: '#4c1d95',
    headerText: '#ffffff',
    badgeBg: '#8b5cf6',
    badgeText: '#ffffff',
    accentStroke: '#6d28d9',
    nodeFill: '#ffffff',
    nodeStroke: '#7c3aed',
    connectorStroke: '#5b21b6',
    textColor: '#2e1065',
    haloColor: '#f5f3ff',
    frameBorder: '#ddd6fe',
    isDark: false
  },
  {
    id: 'nordic-frost',
    name: 'Nordic Frost',
    description: 'Airy steel-blue & graphite minimalism with crisp legibility',
    swatches: [ '#1e293b', '#64748b', '#f1f5f9' ],
    canvasBg: '#f1f5f9',
    headerBg: '#1e293b',
    headerText: '#f8fafc',
    badgeBg: '#64748b',
    badgeText: '#ffffff',
    accentStroke: '#334155',
    nodeFill: '#ffffff',
    nodeStroke: '#475569',
    connectorStroke: '#334155',
    textColor: '#0f172a',
    haloColor: '#f1f5f9',
    frameBorder: '#cbd5e1',
    isDark: false
  },
  {
    id: 'monochrome-editorial',
    name: 'Monochrome Editorial',
    description: 'High-contrast ink & paper look for specs, RFCs, and printouts',
    swatches: [ '#111827', '#52525b', '#ffffff' ],
    canvasBg: '#ffffff',
    headerBg: '#111827',
    headerText: '#ffffff',
    badgeBg: '#3f3f46',
    badgeText: '#ffffff',
    accentStroke: '#18181b',
    nodeFill: '#ffffff',
    nodeStroke: '#27272a',
    connectorStroke: '#3f3f46',
    textColor: '#111827',
    haloColor: '#ffffff',
    frameBorder: '#d4d4d8',
    isDark: false
  },
  {
    id: 'sunset-coral',
    name: 'Sunset Coral',
    description: 'Energetic rose & coral palette for design reviews and pitches',
    swatches: [ '#881337', '#f43f5e', '#fff1f2' ],
    canvasBg: '#fff1f2',
    headerBg: '#881337',
    headerText: '#fff1f2',
    badgeBg: '#f43f5e',
    badgeText: '#ffffff',
    accentStroke: '#be123c',
    nodeFill: '#ffffff',
    nodeStroke: '#e11d48',
    connectorStroke: '#9f1239',
    textColor: '#4c0519',
    haloColor: '#fff1f2',
    frameBorder: '#fecdd3',
    isDark: false
  }
];

export const EXPORT_LAYOUTS = [
  {
    id: 'standard',
    name: 'Clean Auto-Fit',
    orientation: 'auto',
    padding: 44,
    aspectRatio: null,
    description: 'Balanced margins preserving the diagram natural proportions'
  },
  {
    id: 'presentation-16x9',
    name: 'Slide Deck (16:9 Landscape)',
    orientation: 'landscape',
    padding: 56,
    aspectRatio: 16 / 9,
    description: 'Widescreen 16:9 presentation layout ready for slides'
  },
  {
    id: 'document-portrait',
    name: 'Report Page (Portrait)',
    orientation: 'portrait',
    padding: 56,
    aspectRatio: 0.75,
    description: 'Vertical document framing suited for PDFs & specs'
  },
  {
    id: 'compact-card',
    name: 'Compact Card',
    orientation: 'auto',
    padding: 28,
    aspectRatio: null,
    description: 'Tight card framing with subtle border for docs & wikis'
  }
];

export function getExportTheme(themeId) {
  return EXPORT_THEMES.find((t) => t.id === themeId) || EXPORT_THEMES[0];
}

export function getExportLayout(layoutId) {
  return EXPORT_LAYOUTS.find((l) => l.id === layoutId) || EXPORT_LAYOUTS[0];
}

function getDiagramTypeLabel(diagramType) {
  if (diagramType === 'story-map') return 'USER STORY MAP';
  if (diagramType === 'flow-diagram') return 'FLOW DIAGRAM';
  return 'BPMN 2.0';
}

export function getDefaultExportTitle(diagramType) {
  if (diagramType === 'story-map') return 'User Story Map';
  if (diagramType === 'flow-diagram') return 'Process Flow Diagram';
  return 'BPMN 2.0 Process Model';
}

function parseViewBox(svgEl) {
  const vb = svgEl.getAttribute('viewBox');
  if (vb) {
    const parts = vb.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      return { x: parts[0], y: parts[1], width: Math.max(100, parts[2]), height: Math.max(100, parts[3]) };
    }
  }
  const w = parseFloat(svgEl.getAttribute('width')) || 1200;
  const h = parseFloat(svgEl.getAttribute('height')) || 800;
  return { x: 0, y: 0, width: Math.max(100, w), height: Math.max(100, h) };
}

function stripFullCanvasWhiteBg(svgEl) {
  svgEl.style.background = 'transparent';
  svgEl.style.backgroundColor = 'transparent';
  const firstChild = svgEl.firstElementChild;
  if (firstChild && firstChild.tagName.toLowerCase() === 'rect') {
    const fill = (firstChild.getAttribute('fill') || '').toLowerCase();
    if (fill === '#ffffff' || fill === '#fff' || fill === 'white') {
      firstChild.remove();
    }
  }
}

/**
 * Enhances (or passes through) a diagram SVG for export preview & file generation.
 */
export function enhanceSvgForExport(rawSvg, {
  format = 'png',
  diagramType = 'bpmn',
  enhance = false,
  themeId = 'executive-slate',
  layoutId = 'standard',
  includeHeader = true,
  title = '',
  fixLabels = true,
  customColors = null
} = {}) {
  if (typeof DOMParser === 'undefined') {
    return rawSvg;
  }

  const fmt = String(format || 'png').toLowerCase();
  const isTransparentPng = fmt === 'png' && !enhance;
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const svgEl = doc.documentElement;
  if (!svgEl || svgEl.tagName.toLowerCase() !== 'svg') {
    return rawSvg;
  }

  svgEl.setAttribute('xmlns', SVG_NS);

  // Opt-out ("Export as-is"): only ensure PNG is transparent & JPEG has white bg
  if (!enhance) {
    if (isTransparentPng) {
      stripFullCanvasWhiteBg(svgEl);
    } else if (fmt === 'jpg' || fmt === 'jpeg' || fmt === 'pdf') {
      const vb = parseViewBox(svgEl);
      svgEl.style.background = '#ffffff';
      const firstChild = svgEl.firstElementChild;
      const hasWhiteBg = firstChild && firstChild.tagName.toLowerCase() === 'rect' &&
        [ '#ffffff', '#fff', 'white' ].includes((firstChild.getAttribute('fill') || '').toLowerCase());
      if (!hasWhiteBg) {
        const bg = doc.createElementNS(SVG_NS, 'rect');
        bg.setAttribute('x', String(vb.x));
        bg.setAttribute('y', String(vb.y));
        bg.setAttribute('width', String(vb.width));
        bg.setAttribute('height', String(vb.height));
        bg.setAttribute('fill', '#ffffff');
        svgEl.insertBefore(bg, svgEl.firstChild);
      }
    }
    return new XMLSerializer().serializeToString(svgEl);
  }

  // Opt-in Presentation Theme & Custom Layout
  const baseTheme = getExportTheme(themeId);
  const theme = customColors && typeof customColors === 'object'
    ? {
      ...baseTheme,
      ...(customColors.canvasBg ? { canvasBg: customColors.canvasBg, haloColor: customColors.canvasBg } : {}),
      ...(customColors.headerBg ? { headerBg: customColors.headerBg, badgeBg: customColors.headerBg } : {}),
      ...(customColors.nodeFill ? { nodeFill: customColors.nodeFill } : {}),
      ...(customColors.borderStroke ? {
        nodeStroke: customColors.borderStroke,
        connectorStroke: customColors.borderStroke,
        accentStroke: customColors.borderStroke
      } : {}),
      ...(customColors.textColor ? { textColor: customColors.textColor } : {})
    }
    : baseTheme;
  const layout = getExportLayout(layoutId);
  const wantTransparentPng = fmt === 'png';

  stripFullCanvasWhiteBg(svgEl);

  const origVb = parseViewBox(svgEl);
  const headerHeight = includeHeader ? 68 : 0;
  const pad = layout.padding;

  // Wrap all existing visual children into a single content group so we can center/scale cleanly
  const contentGroup = doc.createElementNS(SVG_NS, 'g');
  contentGroup.setAttribute('class', 'export-enhanced-content');
  const children = Array.from(svgEl.childNodes);
  for (const ch of children) {
    if (ch.nodeType === 1 && ch.tagName.toLowerCase() === 'defs') continue;
    contentGroup.appendChild(ch);
  }

  // Compute outer canvas dimensions according to layout & aspect ratio
  let outerW = origVb.width + pad * 2;
  let outerH = origVb.height + pad * 2 + headerHeight;

  if (layout.aspectRatio) {
    const currentRatio = outerW / outerH;
    if (currentRatio < layout.aspectRatio) {
      outerW = Math.round(outerH * layout.aspectRatio);
    } else {
      outerH = Math.round(outerW / layout.aspectRatio);
    }
  }

  const contentOffsetX = (outerW - origVb.width) / 2 - origVb.x;
  const contentOffsetY = headerHeight + (outerH - headerHeight - origVb.height) / 2 - origVb.y;
  contentGroup.setAttribute('transform', `translate(${Math.round(contentOffsetX)}, ${Math.round(contentOffsetY)})`);

  // Build scoped presentation CSS inside <style>
  const styleEl = doc.createElementNS(SVG_NS, 'style');
  const labelCss = fixLabels
    ? `
      .export-enhanced-content text,
      .export-enhanced-content tspan {
        font-family: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif !important;
        paint-order: stroke fill;
        stroke: ${wantTransparentPng ? 'rgba(255,255,255,0.88)' : theme.haloColor};
        stroke-width: 3px;
        stroke-linejoin: round;
      }
      .export-enhanced-content svg,
      .export-enhanced-content g {
        overflow: visible;
      }
    `
    : '';

  const bpmnThemeCss = diagramType === 'bpmn'
    ? `
      .export-enhanced-content .djs-visual > rect,
      .export-enhanced-content .djs-visual > circle,
      .export-enhanced-content .djs-visual > polygon {
        fill: ${theme.nodeFill} !important;
        stroke: ${theme.nodeStroke} !important;
      }
      .export-enhanced-content .djs-visual > path {
        stroke: ${theme.connectorStroke} !important;
      }
      .export-enhanced-content .djs-label,
      .export-enhanced-content .djs-label tspan {
        fill: ${theme.textColor} !important;
      }
    `
    : '';

  const darkGenericCss = (theme.isDark && diagramType !== 'bpmn')
    ? `
      .export-enhanced-content path[stroke="#475569"],
      .export-enhanced-content line[stroke="#475569"],
      .export-enhanced-content polyline {
        stroke: ${theme.connectorStroke} !important;
      }
    `
    : '';

  styleEl.textContent = `
    .export-title-text {
      font-family: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      font-weight: 700;
      font-size: 20px;
      fill: ${theme.headerText};
    }
    .export-badge-text {
      font-family: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      font-weight: 700;
      font-size: 11px;
      letter-spacing: 0.06em;
      fill: ${theme.badgeText};
    }
    .export-date-text {
      font-family: 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      font-weight: 500;
      font-size: 11px;
      fill: ${theme.headerText};
      opacity: 0.8;
    }
    ${bpmnThemeCss}
    ${darkGenericCss}
    ${labelCss}
  `;

  svgEl.setAttribute('viewBox', `0 0 ${Math.round(outerW)} ${Math.round(outerH)}`);
  svgEl.setAttribute('width', String(Math.round(outerW)));
  svgEl.setAttribute('height', String(Math.round(outerH)));
  svgEl.setAttribute('overflow', 'visible');

  // Insert style + background (skip canvas fill if PNG transparent mode!)
  svgEl.appendChild(styleEl);

  if (!wantTransparentPng) {
    const bgRect = doc.createElementNS(SVG_NS, 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', String(Math.round(outerW)));
    bgRect.setAttribute('height', String(Math.round(outerH)));
    bgRect.setAttribute('fill', fmt === 'jpg' && !theme.isDark ? '#ffffff' : theme.canvasBg);
    bgRect.setAttribute('rx', layout.id === 'compact-card' ? '12' : '0');
    svgEl.appendChild(bgRect);
  }

  // Optional subtle outer frame border
  const frameRect = doc.createElementNS(SVG_NS, 'rect');
  frameRect.setAttribute('x', '1');
  frameRect.setAttribute('y', '1');
  frameRect.setAttribute('width', String(Math.round(outerW - 2)));
  frameRect.setAttribute('height', String(Math.round(outerH - 2)));
  frameRect.setAttribute('fill', 'none');
  frameRect.setAttribute('stroke', theme.frameBorder);
  frameRect.setAttribute('stroke-width', '2');
  frameRect.setAttribute('rx', layout.id === 'compact-card' ? '12' : '4');
  svgEl.appendChild(frameRect);

  // Optional presentation header banner
  if (includeHeader) {
    const headerGroup = doc.createElementNS(SVG_NS, 'g');
    headerGroup.setAttribute('class', 'export-header-banner');

    const headerBg = doc.createElementNS(SVG_NS, 'rect');
    headerBg.setAttribute('x', '0');
    headerBg.setAttribute('y', '0');
    headerBg.setAttribute('width', String(Math.round(outerW)));
    headerBg.setAttribute('height', String(headerHeight));
    headerBg.setAttribute('fill', theme.headerBg);
    headerGroup.appendChild(headerBg);

    const accentLine = doc.createElementNS(SVG_NS, 'rect');
    accentLine.setAttribute('x', '0');
    accentLine.setAttribute('y', String(headerHeight - 3));
    accentLine.setAttribute('width', String(Math.round(outerW)));
    accentLine.setAttribute('height', '3');
    accentLine.setAttribute('fill', theme.badgeBg);
    headerGroup.appendChild(accentLine);

    const badgeLabel = getDiagramTypeLabel(diagramType);
    const badgeW = Math.max(90, badgeLabel.length * 8 + 20);
    const badgeRect = doc.createElementNS(SVG_NS, 'rect');
    badgeRect.setAttribute('x', '24');
    badgeRect.setAttribute('y', '20');
    badgeRect.setAttribute('width', String(badgeW));
    badgeRect.setAttribute('height', '26');
    badgeRect.setAttribute('rx', '13');
    badgeRect.setAttribute('fill', theme.badgeBg);
    headerGroup.appendChild(badgeRect);

    const badgeText = doc.createElementNS(SVG_NS, 'text');
    badgeText.setAttribute('x', String(24 + badgeW / 2));
    badgeText.setAttribute('y', '37');
    badgeText.setAttribute('text-anchor', 'middle');
    badgeText.setAttribute('class', 'export-badge-text');
    badgeText.textContent = badgeLabel;
    headerGroup.appendChild(badgeText);

    const headingText = doc.createElementNS(SVG_NS, 'text');
    headingText.setAttribute('x', String(24 + badgeW + 16));
    headingText.setAttribute('y', '40');
    headingText.setAttribute('class', 'export-title-text');
    headingText.textContent = (title && title.trim()) || getDefaultExportTitle(diagramType);
    headerGroup.appendChild(headingText);

    const dateText = doc.createElementNS(SVG_NS, 'text');
    dateText.setAttribute('x', String(Math.round(outerW - 24)));
    dateText.setAttribute('y', '38');
    dateText.setAttribute('text-anchor', 'end');
    dateText.setAttribute('class', 'export-date-text');
    dateText.textContent = new Date().toISOString().slice(0, 10);
    headerGroup.appendChild(dateText);

    svgEl.appendChild(headerGroup);
  }

  svgEl.appendChild(contentGroup);

  return new XMLSerializer().serializeToString(svgEl);
}
