import { mountWebMcpBridge } from './webmcp-bridge/browser/index.js';
import { onToolExecuted } from './webmcp-bridge/browser/webmcp-polyfill.js';
import { registerAllTools } from './all-tools.js';
import { SAMPLE_DIAGRAM_XML } from './sample-diagram.js';
import { exportDiagramAs, renderDiagramBlob, generateExportPreviewDataUrl } from './export-utils.js';
import { EXPORT_THEMES, EXPORT_LAYOUTS, getExportTheme, enhanceSvgForExport, getDefaultExportTitle } from './export-themes.js';
import { CollaborationManager } from './collaboration.js';
import { GoogleDriveManager } from './google-drive.js';

const BpmnModeler = window.BpmnJS;
const { StoryMapModeler, SAMPLE_STORY_MAP } = window.StoryMapJS;
const { FlowDiagramModeler, SAMPLE_FLOW_DIAGRAM } = window.FlowDiagramJS;

const container = document.getElementById('js-drop-zone');
const bpmnCanvasEl = document.getElementById('js-canvas');
const storyMapCanvasEl = document.getElementById('js-storymap-canvas');
const flowCanvasEl = document.getElementById('js-flow-canvas');
const fileInput = document.getElementById('js-file-input');
const errorDetailsEl = document.getElementById('js-error-details');
const warningsBanner = document.getElementById('js-warnings-banner');

const downloadLink = document.getElementById('js-download-diagram');
const saveDriveBtn = document.getElementById('js-btn-save-drive');
const diagramTitleInput = document.getElementById('js-diagram-title');
const diagramExtBadge = document.getElementById('js-diagram-ext');
const cloudSyncBtn = document.getElementById('js-cloud-sync-btn');
const cloudSyncLabel = document.getElementById('js-cloud-sync-label');
const shortcutsModal = document.getElementById('js-shortcuts-modal');
const typeModal = document.getElementById('js-type-modal');
const typeModalTitle = document.getElementById('js-type-modal-title');
const typeModalDesc = document.getElementById('js-type-modal-desc');
const exportModal = document.getElementById('js-export-modal');

const MOSAIC_GRID_SIZE = 20;

function snapCoord(val) {
  return Math.round(Number(val || 0) / MOSAIC_GRID_SIZE) * MOSAIC_GRID_SIZE;
}

function MosaicGridExtension(eventBus, gridSnapping, canvas) {
  if (gridSnapping && typeof gridSnapping.setActive === 'function') {
    gridSnapping.setActive(true);
    gridSnapping.getGridSpacing = () => MOSAIC_GRID_SIZE;
    gridSnapping.snapValue = (value, options = {}) => {
      const offset = options.offset || 0;
      let snapped = Math.round((value - offset) / MOSAIC_GRID_SIZE) * MOSAIC_GRID_SIZE + offset;
      if (typeof options.min === 'number' && snapped < options.min) {
        snapped = Math.ceil((options.min - offset) / MOSAIC_GRID_SIZE) * MOSAIC_GRID_SIZE + offset;
      }
      if (typeof options.max === 'number' && snapped > options.max) {
        snapped = Math.floor((options.max - offset) / MOSAIC_GRID_SIZE) * MOSAIC_GRID_SIZE + offset;
      }
      return snapped;
    };
  }

  // Enforce edge-to-edge (top-left) mosaic snapping on all BPMN shapes
  eventBus.on([ 'create.init', 'shape.move.init', 'resize.init' ], 1500, (event) => {
    if (!event.context) return;
    if (!event.context.gridSnappingContext) {
      event.context.gridSnappingContext = {};
    }
    event.context.gridSnappingContext.snapLocation = 'top-left';
  });

  // Synchronize CSS mosaic grid background with BPMN canvas viewbox
  const syncBpmnGrid = () => {
    const vb = canvas.viewbox();
    if (!vb || !Number.isFinite(vb.scale) || vb.scale <= 0) return;
    const minor = MOSAIC_GRID_SIZE * vb.scale;
    const major = minor * 5;
    const ox = `${-(vb.x || 0) * vb.scale}px`;
    const oy = `${-(vb.y || 0) * vb.scale}px`;
    bpmnCanvasEl.style.backgroundSize = `${minor}px ${minor}px, ${minor}px ${minor}px, ${major}px ${major}px, ${major}px ${major}px`;
    bpmnCanvasEl.style.backgroundPosition = `${ox} ${oy}, ${ox} ${oy}, ${ox} ${oy}, ${ox} ${oy}`;
  };

  eventBus.on('canvas.viewbox.changed', syncBpmnGrid);
  eventBus.on('import.done', syncBpmnGrid);
}

MosaicGridExtension.$inject = [ 'eventBus', 'gridSnapping', 'canvas' ];

const mosaicGridModule = {
  __init__: [ 'mosaicGridExtension' ],
  mosaicGridExtension: [ 'type', MosaicGridExtension ]
};

const bpmnModeler = new BpmnModeler({
  container: bpmnCanvasEl,
  additionalModules: [ mosaicGridModule ]
});

const storyMapModeler = new StoryMapModeler({
  container: storyMapCanvasEl
});

const flowModeler = new FlowDiagramModeler({
  container: flowCanvasEl
});

window.__bpmnModeler = bpmnModeler;
window.__storyMapModeler = storyMapModeler;
window.__flowModeler = flowModeler;

let activeType = 'bpmn';
let pendingTypeAction = 'create'; // 'create' | 'open' | 'sample'
let pendingOpenType = null;
let lastWarnings = [];
let diagramTitle = 'diagram';
let activeDriveFileId = null;
let isDiagramDirty = false;
let isSavingToDrive = false;
let lastDriveSavedAt = null;
let lastDriveSyncError = null;
let autoSaveEnabled = true;

function getDiagramExtension(type = activeType) {
  if (type === 'story-map') return '.storymap.json';
  if (type === 'flow-diagram') return '.flow.json';
  return '.bpmn';
}

function getDefaultBaseTitle(type = activeType) {
  if (type === 'story-map') return 'story-map';
  if (type === 'flow-diagram') return 'flow-diagram';
  return 'diagram';
}

function stripDiagramExtension(filename = '') {
  const cleaned = String(filename || '').trim()
    .replace(/\.(storymap\.json|flow\.json|bpmn|xml|json)$/i, '')
    .trim();
  return cleaned || getDefaultBaseTitle();
}

function getFullDiagramFilename() {
  const base = (diagramTitle || '').trim() || getDefaultBaseTitle();
  return `${base}${getDiagramExtension(activeType)}`;
}

function syncTitleBarUI() {
  if (diagramTitleInput && document.activeElement !== diagramTitleInput) {
    diagramTitleInput.value = diagramTitle;
  }
  if (diagramExtBadge) {
    diagramExtBadge.textContent = getDiagramExtension(activeType);
  }
  downloadLink.download = getFullDiagramFilename();
}

function setDiagramTitle(rawTitle, { markDirty = true } = {}) {
  const next = stripDiagramExtension(rawTitle);
  const changed = next !== diagramTitle;
  diagramTitle = next;
  syncTitleBarUI();
  if (changed && markDirty && container.classList.contains('with-diagram')) {
    markDiagramDirty();
  }
  return {
    title: diagramTitle,
    extension: getDiagramExtension(activeType),
    fullFilename: getFullDiagramFilename(),
    activeType
  };
}

function getCloudSyncState() {
  if (!driveManager?.isConnected()) return 'disconnected';
  if (isSavingToDrive) return 'saving';
  if (lastDriveSyncError) return 'error';
  if (isDiagramDirty) return 'dirty';
  return 'synced';
}

function updateCloudSyncUI() {
  const connected = Boolean(driveManager?.isConnected());
  if (saveDriveBtn) {
    saveDriveBtn.disabled = !connected || isSavingToDrive;
  }
  if (!cloudSyncBtn || !cloudSyncLabel) return;
  const state = getCloudSyncState();
  cloudSyncBtn.classList.remove('is-disconnected', 'is-synced', 'is-dirty', 'is-saving', 'is-error');
  cloudSyncBtn.classList.add(`is-${state}`);

  if (state === 'disconnected') {
    cloudSyncLabel.textContent = 'Local only';
    cloudSyncBtn.title = 'Not connected to Google Drive — click to connect';
  } else if (state === 'saving') {
    cloudSyncLabel.textContent = 'Saving...';
    cloudSyncBtn.title = 'Syncing changes to Google Drive...';
  } else if (state === 'error') {
    cloudSyncLabel.textContent = 'Save failed';
    cloudSyncBtn.title = `Changes not saved to Google Drive: ${lastDriveSyncError}. Click to inspect or reconnect.`;
  } else if (state === 'dirty') {
    cloudSyncLabel.textContent = 'Unsaved';
    cloudSyncBtn.title = 'Unsaved changes — press Ctrl/Cmd+S or wait for 1-minute auto-save';
  } else {
    cloudSyncLabel.textContent = lastDriveSavedAt ? 'Saved to Drive' : 'Drive connected';
    cloudSyncBtn.title = lastDriveSavedAt
      ? `Saved to Google Drive (${driveManager.getSelectedFolder().name}) at ${new Date(lastDriveSavedAt).toLocaleTimeString()}`
      : `Connected to Google Drive (${driveManager.getSelectedFolder().name})`;
  }
}

function markDiagramDirty() {
  isDiagramDirty = true;
  lastDriveSyncError = null;
  updateCloudSyncUI();
}

function getActiveModeler() {
  if (activeType === 'story-map') return storyMapModeler;
  if (activeType === 'flow-diagram') return flowModeler;
  return bpmnModeler;
}

function setActiveType(type) {
  const prevDefault = getDefaultBaseTitle(activeType);
  activeType = type;
  bpmnCanvasEl.classList.toggle('hidden', type !== 'bpmn');
  storyMapCanvasEl.classList.toggle('hidden', type !== 'story-map');
  flowCanvasEl.classList.toggle('hidden', type !== 'flow-diagram');
  if (type !== 'bpmn') warningsBanner.classList.remove('visible');

  if (!diagramTitle || diagramTitle === prevDefault) {
    diagramTitle = getDefaultBaseTitle(type);
  }
  syncTitleBarUI();
}

function setDiagramActive() {
  container.classList.remove('with-error');
  container.classList.add('with-diagram');
}

function setDiagramError(err) {
  container.classList.remove('with-diagram');
  container.classList.add('with-error');
  errorDetailsEl.textContent = err?.message || String(err);
}

async function openBpmnDiagram(xml) {
  try {
    setActiveType('bpmn');
    const { warnings } = await bpmnModeler.importXML(xml);
    lastWarnings = warnings || [];
    setDiagramActive();
    bpmnModeler.get('canvas').resized();
    bpmnModeler.get('canvas').zoom('fit-viewport');

    if (lastWarnings.length > 0) {
      warningsBanner.classList.add('visible');
    } else {
      warningsBanner.classList.remove('visible');
    }

    await updateDownloadLinks();
    collabManager?.recordLocalChange({ summary: 'Opened BPMN diagram' });
  } catch (err) {
    console.error('Failed to import BPMN diagram:', err);
    setDiagramError(err);
  }
}

async function openStoryMapDiagram(jsonOrObj) {
  try {
    setActiveType('story-map');
    await storyMapModeler.importJSON(jsonOrObj);
    lastWarnings = [];
    setDiagramActive();
    storyMapModeler.get('canvas').zoom('fit-viewport');
    await updateDownloadLinks();
    collabManager?.recordLocalChange({ summary: 'Opened User Story Map' });
  } catch (err) {
    console.error('Failed to import User Story Map:', err);
    setDiagramError(err);
  }
}

async function openFlowDiagram(jsonOrObj) {
  try {
    setActiveType('flow-diagram');
    await flowModeler.importJSON(jsonOrObj);
    lastWarnings = [];
    setDiagramActive();
    flowModeler.get('canvas').zoom('fit-viewport');
    await updateDownloadLinks();
    collabManager?.recordLocalChange({ summary: 'Opened Flow Diagram' });
  } catch (err) {
    console.error('Failed to import Flow Diagram:', err);
    setDiagramError(err);
  }
}

async function createNewDiagram(type = activeType) {
  try {
    activeDriveFileId = null;
    diagramTitle = getDefaultBaseTitle(type);
    setActiveType(type);
    await getActiveModeler().createDiagram();
    lastWarnings = [];
    warningsBanner.classList.remove('visible');
    setDiagramActive();
    isDiagramDirty = false;
    lastDriveSavedAt = null;
    lastDriveSyncError = null;
    updateCloudSyncUI();
    if (type === 'bpmn') bpmnModeler.get('canvas').resized();
    getActiveModeler().get('canvas').zoom('fit-viewport');
    await updateDownloadLinks();
    collabManager?.recordLocalChange({ summary: `Created new ${type}` });
  } catch (err) {
    console.error('Failed to create diagram:', err);
    setDiagramError(err);
  }
}

async function loadSampleDiagram(type = activeType) {
  if (type === 'story-map') {
    await openStoryMapDiagram(SAMPLE_STORY_MAP);
  } else if (type === 'flow-diagram') {
    await openFlowDiagram(SAMPLE_FLOW_DIAGRAM);
  } else {
    await openBpmnDiagram(SAMPLE_DIAGRAM_XML);
  }
}

async function updateDownloadLinks() {
  if (!container.classList.contains('with-diagram')) return;
  try {
    const filename = getFullDiagramFilename();
    if (activeType === 'story-map') {
      const { json } = await storyMapModeler.saveJSON({ format: true });
      downloadLink.href = 'data:application/json;charset=UTF-8,' + encodeURIComponent(json);
      downloadLink.download = filename;
    } else if (activeType === 'flow-diagram') {
      const { json } = await flowModeler.saveJSON({ format: true });
      downloadLink.href = 'data:application/json;charset=UTF-8,' + encodeURIComponent(json);
      downloadLink.download = filename;
    } else {
      const { xml } = await bpmnModeler.saveXML({ format: true });
      downloadLink.href = 'data:application/bpmn20-xml;charset=UTF-8,' + encodeURIComponent(xml);
      downloadLink.download = filename;
    }
  } catch { /* ignore */ }
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

bpmnModeler.on('commandStack.changed', debounce(() => {
  if (activeType === 'bpmn') {
    updateDownloadLinks();
    markDiagramDirty();
  }
}, 50));

storyMapModeler.on('commandStack.changed', debounce(() => {
  if (activeType === 'story-map') {
    updateDownloadLinks();
    markDiagramDirty();
  }
}, 50));

flowModeler.on('commandStack.changed', debounce(() => {
  if (activeType === 'flow-diagram') {
    updateDownloadLinks();
    markDiagramDirty();
  }
}, 50));

downloadLink.addEventListener('mousedown', () => {
  updateDownloadLinks();
});

// Type Picker Modal
function openTypeModal(action) {
  pendingTypeAction = action;
  if (action === 'create') {
    typeModalTitle.textContent = 'Create a New Diagram';
    typeModalDesc.textContent = 'Choose the type of diagram you want to create:';
  } else if (action === 'open') {
    typeModalTitle.textContent = 'Open Diagram from File';
    typeModalDesc.textContent = 'Select the diagram type you are opening:';
  } else if (action === 'sample') {
    typeModalTitle.textContent = 'Load Sample Diagram';
    typeModalDesc.textContent = 'Choose which sample diagram to load:';
  }
  typeModal.classList.add('open');
}

function closeTypeModal() {
  typeModal.classList.remove('open');
}

typeModal.addEventListener('click', (e) => {
  if (e.target === typeModal) closeTypeModal();
  const card = e.target.closest('[data-diagram-type]');
  if (!card || card.disabled) return;
  const chosenType = card.dataset.diagramType;
  closeTypeModal();

  if (pendingTypeAction === 'create') {
    createNewDiagram(chosenType);
  } else if (pendingTypeAction === 'sample') {
    loadSampleDiagram(chosenType);
  } else if (pendingTypeAction === 'open') {
    pendingOpenType = chosenType;
    fileInput.accept = chosenType === 'bpmn' ? '.bpmn,.xml' : '.json,.storymap.json,.flow.json';
    fileInput.click();
  }
});

document.getElementById('js-type-modal-close').addEventListener('click', closeTypeModal);

// File open & drag-and-drop
function openFile(file, forcedType = null) {
  if (!file) return;
  activeDriveFileId = null;
  setDiagramTitle(file.name, { markDirty: false });
  const reader = new FileReader();
  reader.onload = (e) => {
    const content = e.target.result;
    const trimmed = String(content).trim();
    if (forcedType === 'flow-diagram' || file.name.endsWith('.flow.json')) {
      openFlowDiagram(content);
    } else if (forcedType === 'story-map' || file.name.endsWith('.storymap.json')) {
      openStoryMapDiagram(content);
    } else if (file.name.endsWith('.json') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed?.schema === 'flow-diagram/1.0') openFlowDiagram(parsed);
        else openStoryMapDiagram(parsed);
      } catch (err) {
        setDiagramError(err);
      }
    } else {
      openBpmnDiagram(content);
    }
  };
  reader.readAsText(file);
}

fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  const typeHint = pendingOpenType;
  pendingOpenType = null;
  fileInput.value = '';
  openFile(file, typeHint);
});

container.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  container.classList.add('drag-over');
});

container.addEventListener('dragleave', () => {
  container.classList.remove('drag-over');
});

container.addEventListener('drop', (e) => {
  e.preventDefault();
  container.classList.remove('drag-over');
  const file = e.dataTransfer.files?.[0];
  if (file) openFile(file);
});

// Helper to open diagram content string by filename or content heuristic
function openDiagramContent(content, filename = '', forcedType = null) {
  const trimmed = String(content || '').trim();
  if (forcedType === 'flow-diagram' || filename.endsWith('.flow.json')) {
    return openFlowDiagram(content);
  }
  if (forcedType === 'story-map' || filename.endsWith('.storymap.json')) {
    return openStoryMapDiagram(content);
  }
  if (filename.endsWith('.json') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.schema === 'flow-diagram/1.0') return openFlowDiagram(parsed);
      return openStoryMapDiagram(parsed);
    } catch (err) {
      setDiagramError(err);
      return Promise.resolve();
    }
  }
  return openBpmnDiagram(content);
}

// Export Preview & Presentation Studio Modal
const exportDestDrive = document.getElementById('js-export-dest-drive');
const exportDriveFolderLabel = document.getElementById('js-export-drive-folder-label');
const exportPreviewBadge = document.getElementById('js-export-preview-badge');
const exportPreviewDims = document.getElementById('js-export-preview-dims');
const exportPreviewStage = document.getElementById('js-export-preview-stage');
const exportPreviewImg = document.getElementById('js-export-preview-img');
const exportFormatPills = document.getElementById('js-export-format-pills');
const exportFilenameInput = document.getElementById('js-export-filename');
const exportEnhanceToggle = document.getElementById('js-export-enhance-toggle');
const exportEnhanceOptions = document.getElementById('js-export-enhance-options');
const exportThemeGrid = document.getElementById('js-export-theme-grid');
const exportLayoutSelect = document.getElementById('js-export-layout-select');
const exportHeaderToggle = document.getElementById('js-export-header-toggle');
const exportTitleInput = document.getElementById('js-export-title-input');
const exportFixLabelsToggle = document.getElementById('js-export-fix-labels-toggle');

const exportState = {
  format: 'png',
  enhance: false,
  themeId: EXPORT_THEMES[0].id,
  customColors: null,
  layoutId: EXPORT_LAYOUTS[0].id,
  includeHeader: true,
  fixLabels: true,
  rawSvg: ''
};

const exportColorCanvasInput = document.getElementById('js-export-color-canvas');
const exportColorHeaderInput = document.getElementById('js-export-color-header');
const exportColorNodeInput = document.getElementById('js-export-color-node');
const exportColorBorderInput = document.getElementById('js-export-color-border');
const exportColorTextInput = document.getElementById('js-export-color-text');
const exportColorsResetBtn = document.getElementById('js-export-colors-reset');

function syncExportColorInputsFromTheme(themeId = exportState.themeId) {
  const t = getExportTheme(themeId);
  exportColorCanvasInput.value = t.canvasBg;
  exportColorHeaderInput.value = t.headerBg;
  exportColorNodeInput.value = t.nodeFill;
  exportColorBorderInput.value = t.nodeStroke;
  exportColorTextInput.value = t.textColor;
}
syncExportColorInputsFromTheme(exportState.themeId);

// Populate Theme Sample Cards & Layout Dropdown
exportThemeGrid.innerHTML = EXPORT_THEMES.map((t) => `
  <button type="button" class="export-theme-card ${t.id === exportState.themeId ? 'active' : ''}" data-theme-id="${t.id}" title="${t.description}">
    <div class="export-theme-swatches">
      ${t.swatches.map((hex) => `<span style="background:${hex};"></span>`).join('')}
    </div>
    <span>${t.name}</span>
  </button>
`).join('');

exportLayoutSelect.innerHTML = EXPORT_LAYOUTS.map((l) =>
  `<option value="${l.id}">${l.name}</option>`
).join('');

function getFormatBadgeText(fmt) {
  if (fmt === 'png') return 'PNG · Transparent Background';
  if (fmt === 'jpg') return 'JPEG · White Background';
  if (fmt === 'svg') return 'SVG · Scalable Vector';
  if (fmt === 'pdf') return 'PDF · Print Document';
  return fmt.toUpperCase();
}

function getDefaultExportBaseName() {
  if (activeType === 'story-map') return 'user-story-map';
  if (activeType === 'flow-diagram') return 'flow-diagram';
  return 'bpmn-diagram';
}

function buildExportSvgFromRaw(rawSvg, opts = {}) {
  return enhanceSvgForExport(rawSvg, {
    format: opts.format || exportState.format,
    diagramType: activeType,
    enhance: typeof opts.enhance === 'boolean' ? opts.enhance : exportState.enhance,
    themeId: opts.themeId || exportState.themeId,
    customColors: opts.customColors !== undefined ? opts.customColors : exportState.customColors,
    layoutId: opts.layoutId || exportState.layoutId,
    includeHeader: typeof opts.includeHeader === 'boolean' ? opts.includeHeader : exportState.includeHeader,
    title: opts.title !== undefined ? opts.title : exportTitleInput.value,
    fixLabels: typeof opts.fixLabels === 'boolean' ? opts.fixLabels : exportState.fixLabels
  });
}

let previewSeq = 0;
async function updateExportPreview() {
  if (!exportState.rawSvg) return;
  const seq = ++previewSeq;
  const fmt = exportState.format;
  exportPreviewBadge.textContent = getFormatBadgeText(fmt) + (exportState.enhance ? ' · Enhanced' : ' · As-Is');
  exportPreviewStage.classList.toggle('checkerboard', fmt === 'png');

  try {
    const processedSvg = buildExportSvgFromRaw(exportState.rawSvg);
    const { dataUrl, width, height } = await generateExportPreviewDataUrl(processedSvg, fmt, {
      transparentPng: fmt === 'png'
    });
    if (seq !== previewSeq) return;
    exportPreviewImg.src = dataUrl;
    exportPreviewDims.textContent = `${width} × ${height} px`;
  } catch (err) {
    console.error('Failed to render export preview:', err);
  }
}

async function openExportPreviewModal() {
  if (!container.classList.contains('with-diagram')) return;
  try {
    const { svg } = await getActiveModeler().saveSVG();
    exportState.rawSvg = svg;
    exportDriveFolderLabel.textContent = driveManager.getSelectedFolder().name;
    exportFilenameInput.value = getDefaultExportBaseName();
    exportTitleInput.value = getDefaultExportTitle(activeType);
    exportModal.classList.add('open');
    await updateExportPreview();
  } catch (err) {
    console.error('Failed to prepare export preview:', err);
    alert('Failed to prepare export preview: ' + (err?.message || err));
  }
}

async function executeDiagramExport(opts = {}) {
  const format = String(opts.format || exportState.format || 'png').toLowerCase();
  const destination = opts.destination || (exportDestDrive.checked ? 'drive' : 'local');
  const baseName = (opts.filename && opts.filename.trim().replace(/\.(svg|png|jpe?g|pdf)$/i, '')) ||
    exportFilenameInput.value.trim().replace(/\.(svg|png|jpe?g|pdf)$/i, '') ||
    getDefaultExportBaseName();

  const rawSvg = opts.rawSvg || (await getActiveModeler().saveSVG()).svg;
  const processedSvg = buildExportSvgFromRaw(rawSvg, {
    format,
    enhance: typeof opts.enhance === 'boolean' ? opts.enhance : exportState.enhance,
    themeId: opts.themeId || exportState.themeId,
    customColors: opts.customColors !== undefined ? opts.customColors : exportState.customColors,
    layoutId: opts.layoutId || exportState.layoutId,
    includeHeader: typeof opts.includeHeader === 'boolean' ? opts.includeHeader : exportState.includeHeader,
    title: opts.title !== undefined ? opts.title : exportTitleInput.value,
    fixLabels: typeof opts.fixLabels === 'boolean' ? opts.fixLabels : exportState.fixLabels
  });

  if (destination === 'drive') {
    if (!driveManager.isConnected()) {
      openDriveModal('manage');
      showDriveFeedback('Connect your Google Drive account, then close this dialog to return to Export Preview.');
      if (opts.source === 'webmcp') {
        return {
          requiresUserAction: true,
          destination: 'drive',
          message: 'Google Drive is not connected. I opened the Google Drive dialog in the foreground — please pause and ask the user to manually sign in to Google Drive (OAuth sign-in is a sensitive step), close the dialog, and then re-run export_diagram.'
        };
      }
      throw new Error('Google Drive is not connected.');
    }
    const { blob, filename, mimeType } = await renderDiagramBlob(processedSvg, format, baseName, {
      transparentPng: format === 'png'
    });
    const uploaded = await driveManager.uploadFile({ blob, filename, mimeType });
    return {
      destination: 'drive',
      format,
      filename: uploaded.name,
      fileId: uploaded.id,
      folderId: uploaded.folderId
    };
  }

  const { filename } = await exportDiagramAs(processedSvg, format, baseName, {
    transparentPng: format === 'png'
  });
  return { destination: 'local', format, filename };
}

document.getElementById('js-btn-export').addEventListener('click', openExportPreviewModal);
document.getElementById('js-export-close').addEventListener('click', () => exportModal.classList.remove('open'));
document.getElementById('js-export-cancel').addEventListener('click', () => exportModal.classList.remove('open'));
exportModal.addEventListener('click', (e) => {
  if (e.target === exportModal) exportModal.classList.remove('open');
});

exportFormatPills.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-export-format]');
  if (!btn) return;
  exportState.format = btn.dataset.exportFormat;
  exportFormatPills.querySelectorAll('[data-export-format]').forEach((b) => {
    b.classList.toggle('active', b === btn);
  });
  updateExportPreview();
});

exportEnhanceToggle.addEventListener('change', () => {
  exportState.enhance = exportEnhanceToggle.checked;
  exportEnhanceOptions.classList.toggle('hidden', !exportState.enhance);
  updateExportPreview();
});

exportThemeGrid.addEventListener('click', (e) => {
  const card = e.target.closest('[data-theme-id]');
  if (!card) return;
  exportState.themeId = card.dataset.themeId;
  exportState.customColors = null;
  syncExportColorInputsFromTheme(exportState.themeId);
  exportThemeGrid.querySelectorAll('.export-theme-card').forEach((c) => {
    c.classList.toggle('active', c === card);
  });
  updateExportPreview();
});

const handleExportCustomColorChange = debounce(() => {
  exportState.customColors = {
    canvasBg: exportColorCanvasInput.value,
    headerBg: exportColorHeaderInput.value,
    nodeFill: exportColorNodeInput.value,
    borderStroke: exportColorBorderInput.value,
    textColor: exportColorTextInput.value
  };
  updateExportPreview();
}, 80);

[
  exportColorCanvasInput,
  exportColorHeaderInput,
  exportColorNodeInput,
  exportColorBorderInput,
  exportColorTextInput
].forEach((inputEl) => {
  inputEl.addEventListener('input', handleExportCustomColorChange);
});

exportColorsResetBtn.addEventListener('click', () => {
  exportState.customColors = null;
  syncExportColorInputsFromTheme(exportState.themeId);
  updateExportPreview();
});

exportLayoutSelect.addEventListener('change', () => {
  exportState.layoutId = exportLayoutSelect.value;
  updateExportPreview();
});

exportHeaderToggle.addEventListener('change', () => {
  exportState.includeHeader = exportHeaderToggle.checked;
  updateExportPreview();
});

exportTitleInput.addEventListener('input', debounce(() => updateExportPreview(), 150));

exportFixLabelsToggle.addEventListener('change', () => {
  exportState.fixLabels = exportFixLabelsToggle.checked;
  updateExportPreview();
});

exportDestDrive.addEventListener('change', () => {
  if (exportDestDrive.checked && !driveManager.isConnected()) {
    openDriveModal('manage');
    showDriveFeedback('Connect your Google Drive account, then close this dialog to return to Export Preview.');
  }
});

document.getElementById('js-export-confirm').addEventListener('click', async () => {
  try {
    const res = await executeDiagramExport({ rawSvg: exportState.rawSvg });
    exportModal.classList.remove('open');
    if (res.destination === 'drive') {
      openDriveModal('manage');
      showDriveFeedback(`Exported "${res.filename}" to Google Drive folder "${driveManager.getSelectedFolder().name}".`);
    }
  } catch (err) {
    console.error('Export failed:', err);
  }
});

// Open Source Picker Modal (Local File vs Google Drive)
const openSourceModal = document.getElementById('js-open-source-modal');
function openSourcePicker() {
  openSourceModal.classList.add('open');
}
function closeSourcePicker() {
  openSourceModal.classList.remove('open');
}
document.getElementById('js-open-source-close').addEventListener('click', closeSourcePicker);
openSourceModal.addEventListener('click', (e) => {
  if (e.target === openSourceModal) closeSourcePicker();
});
document.getElementById('js-open-source-local').addEventListener('click', () => {
  closeSourcePicker();
  openTypeModal('open');
});
document.getElementById('js-open-source-drive').addEventListener('click', () => {
  closeSourcePicker();
  openDriveModal('open');
});

// Intro & toolbar buttons
document.getElementById('js-create-diagram').addEventListener('click', () => openTypeModal('create'));
document.getElementById('js-error-create').addEventListener('click', () => openTypeModal('create'));
document.getElementById('js-btn-new').addEventListener('click', () => openTypeModal('create'));
document.getElementById('js-sample-diagram').addEventListener('click', () => openTypeModal('sample'));

document.getElementById('js-open-diagram').addEventListener('click', openSourcePicker);
document.getElementById('js-error-open').addEventListener('click', openSourcePicker);
document.getElementById('js-btn-open').addEventListener('click', openSourcePicker);

function snapActiveDiagramToGrid() {
  if (!container.classList.contains('with-diagram')) {
    return { gridSize: MOSAIC_GRID_SIZE, snappedCount: 0, activeType };
  }
  if (activeType === 'story-map') {
    return { ...storyMapModeler.snapAllToGrid(), activeType };
  }
  if (activeType === 'flow-diagram') {
    return { ...flowModeler.snapAllToGrid(), activeType };
  }
  const elementRegistry = bpmnModeler.get('elementRegistry');
  const modeling = bpmnModeler.get('modeling');
  const shapes = elementRegistry.filter((el) =>
    el && !el.waypoints && el.parent && el.type !== 'label' && typeof el.x === 'number' && typeof el.y === 'number'
  );
  let snappedCount = 0;
  for (const shape of shapes) {
    const nx = snapCoord(shape.x);
    const ny = snapCoord(shape.y);
    const dx = nx - shape.x;
    const dy = ny - shape.y;
    if (dx !== 0 || dy !== 0) {
      modeling.moveElements([ shape ], { x: dx, y: dy });
      snappedCount++;
    }
  }
  return { gridSize: MOSAIC_GRID_SIZE, snappedCount, activeType: 'bpmn' };
}

document.getElementById('js-btn-undo').addEventListener('click', () => getActiveModeler().get('commandStack').undo());
document.getElementById('js-btn-redo').addEventListener('click', () => getActiveModeler().get('commandStack').redo());
document.getElementById('js-btn-fit').addEventListener('click', () => getActiveModeler().get('canvas').zoom('fit-viewport'));
document.getElementById('js-btn-snap-grid').addEventListener('click', () => snapActiveDiagramToGrid());

document.getElementById('js-btn-shortcuts').addEventListener('click', () => shortcutsModal.classList.add('open'));
document.getElementById('js-shortcuts-close').addEventListener('click', () => shortcutsModal.classList.remove('open'));
shortcutsModal.addEventListener('click', (e) => {
  if (e.target === shortcutsModal) shortcutsModal.classList.remove('open');
});

document.getElementById('js-warnings-toggle').addEventListener('click', () => {
  alert(lastWarnings.map((w) => w.message || String(w)).join('\n\n'));
});
document.getElementById('js-warnings-close').addEventListener('click', () => {
  warningsBanner.classList.remove('visible');
});

// Global shortcuts Ctrl/Cmd+O, Ctrl/Cmd+S (Drive sync), Ctrl/Cmd+Shift+S (Download), and Escape to close topmost open modal
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (driveModal.classList.contains('open')) {
      driveModal.classList.remove('open');
      return;
    }
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    openSourcePicker();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (!container.classList.contains('with-diagram')) return;
    if (e.shiftKey) {
      updateDownloadLinks().then(() => downloadLink.click());
    } else if (driveManager.isConnected()) {
      syncActiveDiagramToDrive({ reason: 'shortcut' }).catch(() => {});
    } else {
      openDriveModal('manage');
      showDriveFeedback('Connect Google Drive to save and sync with Ctrl/Cmd+S (or use Ctrl/Cmd+Shift+S to download locally).');
    }
  }
});

// Mount generic WebMCP Bridge & Collaboration Tunnel
mountWebMcpBridge();

async function serializeActiveDiagram() {
  if (!container.classList.contains('with-diagram')) return null;
  if (activeType === 'story-map') {
    const { json } = await storyMapModeler.saveJSON({ format: true });
    return { diagramType: 'story-map', payload: json };
  }
  if (activeType === 'flow-diagram') {
    const { json } = await flowModeler.saveJSON({ format: true });
    return { diagramType: 'flow-diagram', payload: json };
  }
  const { xml } = await bpmnModeler.saveXML({ format: true });
  return { diagramType: 'bpmn', payload: xml };
}

async function applyRemoteDiagram(diagramType, payload) {
  if (diagramType === 'story-map') {
    await openStoryMapDiagram(payload);
  } else if (diagramType === 'flow-diagram') {
    await openFlowDiagram(payload);
  } else {
    await openBpmnDiagram(payload);
  }
}

const collabModal = document.getElementById('js-collab-modal');
const historyModal = document.getElementById('js-history-modal');
const collabBadge = document.getElementById('js-collab-badge');
const collabNameInput = document.getElementById('js-collab-name');
const collabSessionInput = document.getElementById('js-collab-session');
const collabWsInput = document.getElementById('js-collab-ws');
const collabJoinBtn = document.getElementById('js-collab-join');
const collabLeaveBtn = document.getElementById('js-collab-leave');
const collabShareBox = document.getElementById('js-collab-share-box');
const collabShareUrl = document.getElementById('js-collab-share-url');
const collabPeersList = document.getElementById('js-collab-peers');
const collabPeerCount = document.getElementById('js-collab-peer-count');
const collabCursorsToggle = document.getElementById('js-collab-cursors-toggle');
const cursorsQuickItem = document.getElementById('js-cursors-quick-item');
const cursorsQuickBtn = document.getElementById('js-btn-cursors-quick');
const remoteCursorsLayer = document.getElementById('js-remote-cursors');
const historyList = document.getElementById('js-history-list');

const remoteCursorEls = new Map();

function getActiveCanvasElement() {
  if (activeType === 'story-map') return storyMapCanvasEl;
  if (activeType === 'flow-diagram') return flowCanvasEl;
  return bpmnCanvasEl;
}

function screenToWorld(clientX, clientY) {
  const canvasEl = getActiveCanvasElement();
  const rect = canvasEl.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const vb = getActiveModeler().get('canvas').viewbox();
  const scale = vb?.scale || 1;
  if (activeType === 'bpmn') {
    return {
      x: (vb?.x || 0) + sx / scale,
      y: (vb?.y || 0) + sy / scale
    };
  }
  return {
    x: (sx - (vb?.x || 0)) / scale,
    y: (sy - (vb?.y || 0)) / scale
  };
}

function worldToScreen(wx, wy) {
  const canvasEl = getActiveCanvasElement();
  const rect = canvasEl.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const offsetX = rect.left - containerRect.left;
  const offsetY = rect.top - containerRect.top;
  const vb = getActiveModeler().get('canvas').viewbox();
  const scale = vb?.scale || 1;
  if (activeType === 'bpmn') {
    return {
      x: offsetX + (wx - (vb?.x || 0)) * scale,
      y: offsetY + (wy - (vb?.y || 0)) * scale
    };
  }
  return {
    x: offsetX + wx * scale + (vb?.x || 0),
    y: offsetY + wy * scale + (vb?.y || 0)
  };
}

function renderRemoteCursors(cursors) {
  if (!container.classList.contains('with-diagram') || !collabManager.isCursorsEnabled()) {
    for (const el of remoteCursorEls.values()) el.remove();
    remoteCursorEls.clear();
    return;
  }

  const visibleIds = new Set();
  for (const cursor of cursors) {
    if (cursor.diagramType && cursor.diagramType !== activeType) continue;
    visibleIds.add(cursor.peerId);
    let el = remoteCursorEls.get(cursor.peerId);
    if (!el) {
      el = document.createElement('div');
      el.className = 'remote-cursor';
      el.dataset.peerId = cursor.peerId;
      el.innerHTML = `
        <svg class="remote-cursor-pointer" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M2 2L7.5 16L10 10L16 7.5L2 2Z" fill="currentColor" stroke="#ffffff" stroke-width="1.5" stroke-linejoin="round"/>
        </svg>
        <span class="remote-cursor-label"></span>
      `;
      remoteCursorsLayer.appendChild(el);
      remoteCursorEls.set(cursor.peerId, el);
    }
    const color = cursor.color || '#2563eb';
    const pointerSvg = el.querySelector('.remote-cursor-pointer');
    const labelEl = el.querySelector('.remote-cursor-label');
    if (pointerSvg) pointerSvg.style.color = color;
    if (labelEl) {
      labelEl.textContent = cursor.name || 'Collaborator';
      labelEl.style.backgroundColor = color;
    }
    const pos = worldToScreen(cursor.x, cursor.y);
    el.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
  }

  for (const [ peerId, el ] of remoteCursorEls.entries()) {
    if (!visibleIds.has(peerId)) {
      el.remove();
      remoteCursorEls.delete(peerId);
    }
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const collabManager = new CollaborationManager({
  getActiveType: () => activeType,
  serializeActive: serializeActiveDiagram,
  applyRemoteState: applyRemoteDiagram,
  onCursorUpdate: (cursors) => {
    renderRemoteCursors(cursors);
  },
  onStatusChange: ({ sessionId, peers, versions, shareUrl, cursorsEnabled, mutedCursorPeers = [] }) => {
    const mutedSet = new Set(mutedCursorPeers);
    if (sessionId) {
      collabBadge.textContent = `${peers.length} Live`;
      collabBadge.classList.add('live');
      collabSessionInput.value = sessionId;
      collabShareUrl.textContent = shareUrl;
      collabShareBox.classList.remove('hidden');
      collabLeaveBtn.classList.remove('hidden');
      cursorsQuickItem.classList.remove('hidden');
    } else {
      collabBadge.textContent = 'Off';
      collabBadge.classList.remove('live');
      collabShareBox.classList.add('hidden');
      collabLeaveBtn.classList.add('hidden');
      cursorsQuickItem.classList.add('hidden');
    }

    collabCursorsToggle.checked = Boolean(cursorsEnabled);
    cursorsQuickBtn.textContent = cursorsEnabled ? 'Cursors: On' : 'Cursors: Off';

    collabPeerCount.textContent = String(peers.length);
    if (document.activeElement !== collabNameInput) {
      collabNameInput.value = collabManager.getPeerName();
    }
    const selfPeerId = collabManager.getPeerId();
    collabPeersList.innerHTML = peers.map((p) => {
      const isSelf = Boolean(p.isSelf && p.id === selfPeerId);
      const isMuted = mutedSet.has(p.id);
      const cursorBtn = (!isSelf && p.kind !== 'agent')
        ? `<button type="button" class="btn btn-sm" data-toggle-peer-cursor="${escapeHtml(p.id)}" title="${isMuted ? 'Show this peer cursor' : 'Hide this peer cursor'}">${isMuted ? 'Show Cursor' : 'Hide Cursor'}</button>`
        : '';
      return `
      <li class="collab-peer">
        <span class="collab-peer-identity">
          <span class="collab-peer-dot" style="background:${p.color || '#6366f1'};"></span>
          <span>${escapeHtml(p.name)}${isSelf ? ' (You)' : ''}</span>
        </span>
        <span class="collab-peer-actions">
          ${cursorBtn}
          <span class="peer-tag ${p.kind === 'agent' ? 'agent' : ''}">${p.kind === 'agent' ? 'AI AGENT' : 'HUMAN'}</span>
        </span>
      </li>
    `;
    }).join('');

    if (versions.length === 0) {
      historyList.innerHTML = '<li class="history-empty">No changes recorded yet.</li>';
    } else {
      historyList.innerHTML = [ ...versions ].reverse().map((v) => `
        <li class="history-item">
          <div class="history-meta">
            <span class="history-title">v${v.number} · ${escapeHtml(v.summary)}</span>
            <span class="history-sub">${escapeHtml(v.author)} (${v.authorType === 'agent' ? 'AI Agent' : 'Human'}) · ${v.diagramType} · ${new Date(v.timestamp).toLocaleTimeString()}</span>
          </div>
          <button type="button" class="btn btn-sm" data-restore-version="${v.id}">Restore</button>
        </li>
      `).join('');
    }
  }
});

window.__collabManager = collabManager;
collabNameInput.value = collabManager.getPeerName();
collabCursorsToggle.checked = collabManager.isCursorsEnabled();
cursorsQuickBtn.textContent = collabManager.isCursorsEnabled() ? 'Cursors: On' : 'Cursors: Off';

// Broadcast local pointer coordinates in diagram world space
container.addEventListener('pointermove', (e) => {
  if (!collabManager.getSessionId() || !collabManager.isCursorsEnabled()) return;
  if (!container.classList.contains('with-diagram')) return;
  const world = screenToWorld(e.clientX, e.clientY);
  collabManager.broadcastCursor({
    x: world.x,
    y: world.y,
    diagramType: activeType
  });
});

container.addEventListener('pointerleave', () => {
  if (collabManager.getSessionId()) {
    collabManager.broadcastCursorLeave();
  }
});

// Keep remote cursors aligned when local viewport zooms or pans
bpmnModeler.on('canvas.viewbox.changed', () => {
  if (activeType === 'bpmn' && collabManager.getSessionId()) {
    renderRemoteCursors(collabManager.getRemoteCursors());
  }
});
container.addEventListener('wheel', () => {
  if (collabManager.getSessionId()) {
    requestAnimationFrame(() => renderRemoteCursors(collabManager.getRemoteCursors()));
  }
}, { passive: true });

// Track human edits across all 3 modelers
const trackHumanEdit = debounce((label) => {
  collabManager.recordLocalChange({ summary: label, authorType: 'human' });
}, 120);

bpmnModeler.on('commandStack.changed', () => {
  if (activeType === 'bpmn') trackHumanEdit('BPMN edit');
});
storyMapModeler.on('commandStack.changed', (ev) => {
  if (activeType === 'story-map') trackHumanEdit(ev?.label || 'Story Map edit');
});
flowModeler.on('commandStack.changed', (ev) => {
  if (activeType === 'flow-diagram') trackHumanEdit(ev?.label || 'Flow Diagram edit');
});

// Track AI Agent tool executions & register agent presence
onToolExecuted((ev) => {
  collabManager.registerAgentPresence(true);
  if (ev.ok && !ev.name.startsWith('collab_') && !ev.name.startsWith('list_') && !ev.name.startsWith('get_')) {
    setTimeout(() => {
      collabManager.recordLocalChange({
        summary: `Agent: ${ev.name}`,
        authorType: 'agent'
      });
    }, 60);
  }
});

// Collaborate & History Modal Listeners
document.getElementById('js-btn-collab').addEventListener('click', () => collabModal.classList.add('open'));
document.getElementById('js-collab-close').addEventListener('click', () => collabModal.classList.remove('open'));
collabModal.addEventListener('click', (e) => {
  if (e.target === collabModal) collabModal.classList.remove('open');
});

collabNameInput.addEventListener('change', () => {
  collabManager.setPeerName(collabNameInput.value);
});

document.getElementById('js-collab-reroll-name').addEventListener('click', () => {
  collabNameInput.value = collabManager.rerollAnimalName();
});

collabCursorsToggle.addEventListener('change', () => {
  collabManager.setCursorsEnabled(collabCursorsToggle.checked);
});

cursorsQuickBtn.addEventListener('click', () => {
  collabManager.setCursorsEnabled(!collabManager.isCursorsEnabled());
});

collabPeersList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-toggle-peer-cursor]');
  if (!btn) return;
  collabManager.togglePeerCursorMuted(btn.dataset.togglePeerCursor);
});

collabJoinBtn.addEventListener('click', () => {
  collabManager.setPeerName(collabNameInput.value);
  const wsUrl = collabWsInput.value.trim() || null;
  collabManager.startSession(collabSessionInput.value.trim() || null, wsUrl);
});

collabLeaveBtn.addEventListener('click', () => {
  collabManager.leaveSession();
});

document.getElementById('js-collab-copy').addEventListener('click', () => {
  navigator.clipboard?.writeText(collabManager.getShareUrl());
});

document.getElementById('js-btn-history').addEventListener('click', () => historyModal.classList.add('open'));
document.getElementById('js-history-close').addEventListener('click', () => historyModal.classList.remove('open'));
historyModal.addEventListener('click', async (e) => {
  if (e.target === historyModal) {
    historyModal.classList.remove('open');
    return;
  }
  const btn = e.target.closest('[data-restore-version]');
  if (!btn) return;
  await collabManager.restoreVersion(btn.dataset.restoreVersion);
  historyModal.classList.remove('open');
});

// Auto-join session from URL (?session=...)
const initialUrl = new URL(window.location.href);
const urlSession = initialUrl.searchParams.get('session');
const urlCollabWs = initialUrl.searchParams.get('collabWs');
if (urlSession) {
  if (urlCollabWs) collabWsInput.value = urlCollabWs;
  collabManager.startSession(urlSession, urlCollabWs);
}

const diagramController = {
  getActiveType: () => activeType,
  isDiagramActive: () => container.classList.contains('with-diagram'),
  getGridConfig: () => ({
    enabled: true,
    gridSize: MOSAIC_GRID_SIZE,
    snapMode: 'mosaic-edges',
    activeType
  }),
  snapToGrid: () => snapActiveDiagramToGrid(),
  getAvailableTypes: () => [
    { id: 'bpmn', label: 'BPMN Diagram', enabled: true, toolPrefix: 'bpmn_*' },
    { id: 'story-map', label: 'User Story Mapping', enabled: true, toolPrefix: 'usm_*' },
    { id: 'flow-diagram', label: 'Flow Diagram', enabled: true, toolPrefix: 'flow_*' }
  ],
  switchType: async (type, { createNew = true } = {}) => {
    if (![ 'bpmn', 'story-map', 'flow-diagram' ].includes(type)) {
      throw new Error(`Unsupported diagram type: ${type}`);
    }
    if (createNew) {
      await createNewDiagram(type);
    } else {
      setActiveType(type);
      setDiagramActive();
    }
  }
};

// Google Drive Manager & Modal UI
const driveModal = document.getElementById('js-drive-modal');
const driveModalTitle = document.getElementById('js-drive-modal-title');
const driveModalDesc = document.getElementById('js-drive-modal-desc');
const driveBadge = document.getElementById('js-drive-badge');
const driveStatusDot = document.getElementById('js-drive-status-dot');
const driveAccountTitle = document.getElementById('js-drive-account-title');
const driveDevOverrideEl = document.getElementById('js-drive-dev-override');
const driveClientIdInput = document.getElementById('js-drive-client-id');
const driveConnectBtn = document.getElementById('js-drive-connect');
const driveDisconnectBtn = document.getElementById('js-drive-disconnect');
const driveStatusText = document.getElementById('js-drive-status-text');
const driveBrowserEl = document.getElementById('js-drive-browser');
const driveBreadcrumbsEl = document.getElementById('js-drive-breadcrumbs');
const driveNewFolderInput = document.getElementById('js-drive-new-folder-name');
const driveCreateFolderBtn = document.getElementById('js-drive-create-folder');
const driveTargetFolderEl = document.getElementById('js-drive-target-folder');
const driveSelectCurrentBtn = document.getElementById('js-drive-select-current');
const driveListEl = document.getElementById('js-drive-list');
const driveFeedbackEl = document.getElementById('js-drive-feedback');

const DRIVE_FOLDER_ICON_SVG = '<svg class="drive-row-icon drive-row-icon-folder" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>';
const DRIVE_FILE_ICON_SVG = '<svg class="drive-row-icon drive-row-icon-file" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';

function getDiagramFileBadge(name = '') {
  const lower = String(name).toLowerCase();
  if (lower.endsWith('.storymap.json')) return 'Story Map';
  if (lower.endsWith('.flow.json')) return 'Flow';
  if (lower.endsWith('.bpmn')) return 'BPMN';
  if (lower.endsWith('.xml')) return 'XML';
  if (lower.endsWith('.json')) return 'JSON';
  return '';
}

let driveModalMode = 'manage'; // 'manage' | 'open' | 'pick-folder'
let driveBrowsePath = [ { id: 'root', name: 'My Drive' } ];

function showDriveFeedback(msg, isError = false) {
  if (!msg) {
    driveFeedbackEl.classList.add('hidden');
    return;
  }
  driveFeedbackEl.textContent = msg;
  driveFeedbackEl.classList.toggle('error', Boolean(isError));
  driveFeedbackEl.classList.remove('hidden');
}

function getDefaultDiagramFilename() {
  return getFullDiagramFilename();
}

// Cleanly broadcast peer departure when closing or reloading the tab
const handleCollabUnload = () => {
  if (collabManager.getSessionId()) {
    collabManager.leaveSession();
  }
};
window.addEventListener('pagehide', handleCollabUnload);
window.addEventListener('beforeunload', handleCollabUnload);

const driveManager = new GoogleDriveManager({
  onStatusChange: (status) => {
    if (status.connected) {
      driveBadge.textContent = status.selectedFolder.name;
      driveBadge.classList.add('live');
      driveStatusDot.classList.add('connected');
      driveConnectBtn.classList.add('hidden');
      driveDisconnectBtn.classList.remove('hidden');
      driveBrowserEl.classList.remove('hidden');
      const displayName = (status.user?.displayName || '').trim();
      const email = (status.user?.emailAddress || '').trim();
      driveAccountTitle.textContent = displayName || email || 'Google Drive Connected';
      driveStatusText.textContent = email && displayName ? `Connected as ${email}` : 'Connected to Google Drive';
      const profileName = displayName || (email ? email.split('@')[0] : '');
      if (profileName) {
        collabManager.syncGoogleProfileName(profileName);
      }
    } else {
      driveBadge.textContent = 'Off';
      driveBadge.classList.remove('live');
      driveStatusDot.classList.remove('connected');
      driveConnectBtn.classList.remove('hidden');
      driveDisconnectBtn.classList.add('hidden');
      driveBrowserEl.classList.add('hidden');
      driveAccountTitle.textContent = 'Google Drive';
      if (status.originMode === 'unauthorized') {
        driveStatusText.textContent = 'Google Drive sign-in is only enabled on the official Codiagram Studio site.';
      } else if (status.originMode === 'local' && !status.clientIdConfigured) {
        driveStatusText.textContent = 'Running locally: expand "Local Development Override" below to configure a dev OAuth Client ID.';
      } else {
        driveStatusText.textContent = 'Sign in with Google to browse folders, open diagrams, and save directly to Drive.';
      }
    }
    driveTargetFolderEl.textContent = status.selectedFolder.name;
    exportDriveFolderLabel.textContent = status.selectedFolder.name;
    updateCloudSyncUI();
  }
});

window.__driveManager = driveManager;
if (driveManager.getOriginMode() === 'local') {
  driveDevOverrideEl.classList.remove('hidden');
  driveClientIdInput.value = driveManager.getClientId();
} else {
  driveDevOverrideEl.classList.add('hidden');
}
driveManager._notify();

async function refreshDriveBrowser() {
  if (!driveManager.isConnected()) return;
  const current = driveBrowsePath[driveBrowsePath.length - 1];
  const selectedFolderId = driveManager.getSelectedFolder().id;
  driveBreadcrumbsEl.innerHTML = driveBrowsePath.map((crumb, idx) => {
    const isLast = idx === driveBrowsePath.length - 1;
    return `<button type="button" class="drive-crumb${isLast ? ' active' : ''}" data-crumb-idx="${idx}"${isLast ? ' aria-current="location"' : ''}>${escapeHtml(crumb.name)}</button>`;
  }).join('<span class="drive-crumb-sep" aria-hidden="true">›</span>');

  driveListEl.innerHTML = '<li class="drive-empty">Loading Google Drive folder...</li>';
  try {
    const { folders, files } = await driveManager.listFolderContents(current.id);
    const items = [];
    for (const f of folders) {
      const isSelected = f.id === selectedFolderId;
      items.push(`
        <li class="drive-item drive-item-folder${isSelected ? ' is-selected' : ''}">
          <button type="button" class="drive-item-main" data-drive-enter-folder="${escapeHtml(f.id)}" data-drive-folder-name="${escapeHtml(f.name)}" title="Open folder ${escapeHtml(f.name)}">
            ${DRIVE_FOLDER_ICON_SVG}
            <span class="drive-item-label">${escapeHtml(f.name)}</span>
          </button>
          <span class="drive-item-actions">
            ${isSelected
    ? '<span class="drive-selected-pill">Selected</span>'
    : `<button type="button" class="btn btn-sm drive-select-btn" data-drive-pick-folder="${escapeHtml(f.id)}" data-drive-folder-name="${escapeHtml(f.name)}">Select</button>`
}
          </span>
        </li>
      `);
    }
    if (driveModalMode !== 'pick-folder') {
      for (const file of files) {
        const badge = getDiagramFileBadge(file.name);
        items.push(`
          <li class="drive-item drive-item-file">
            <div class="drive-item-main">
              ${DRIVE_FILE_ICON_SVG}
              <span class="drive-item-label">${escapeHtml(file.name)}</span>
              ${badge ? `<span class="drive-file-badge">${escapeHtml(badge)}</span>` : ''}
            </div>
            <span class="drive-item-actions">
              <button type="button" class="btn btn-primary btn-sm" data-drive-open-file="${escapeHtml(file.id)}">Open</button>
            </span>
          </li>
        `);
      }
    }
    driveListEl.innerHTML = items.length > 0
      ? items.join('')
      : '<li class="drive-empty">No subfolders or diagram files in this folder.</li>';
  } catch (err) {
    driveListEl.innerHTML = `<li class="drive-empty">${escapeHtml(err?.message || String(err))}</li>`;
  }
}

function openDriveModal(mode = 'manage') {
  driveModalMode = mode;
  showDriveFeedback('');
  if (mode === 'open') {
    driveModalTitle.textContent = 'Open Diagram from Google Drive';
    driveModalDesc.textContent = 'Browse your Google Drive folders and load a .bpmn, .xml, .storymap.json, or .flow.json file.';
  } else if (mode === 'pick-folder') {
    driveModalTitle.textContent = 'Choose Google Drive Export Folder';
    driveModalDesc.textContent = 'Navigate to or create the folder where your exported diagram will be saved.';
  } else {
    driveModalTitle.textContent = 'Google Drive';
    driveModalDesc.textContent = 'Connect your Google Drive to choose your target folder or open diagrams directly from Drive.';
  }
  driveModal.classList.add('open');
  if (driveManager.isConnected()) {
    refreshDriveBrowser();
  }
}

document.getElementById('js-btn-drive').addEventListener('click', () => openDriveModal('manage'));
cloudSyncBtn.addEventListener('click', () => openDriveModal('manage'));
diagramTitleInput.addEventListener('input', () => {
  const cleaned = stripDiagramExtension(diagramTitleInput.value);
  if (cleaned !== diagramTitle) {
    diagramTitle = cleaned;
    downloadLink.download = getFullDiagramFilename();
    if (container.classList.contains('with-diagram')) {
      markDiagramDirty();
    }
  }
});
diagramTitleInput.addEventListener('blur', () => {
  setDiagramTitle(diagramTitleInput.value, { markDirty: false });
});
diagramTitleInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    diagramTitleInput.blur();
  }
});
document.getElementById('js-drive-close').addEventListener('click', () => driveModal.classList.remove('open'));
driveModal.addEventListener('click', (e) => {
  if (e.target === driveModal) driveModal.classList.remove('open');
});

driveConnectBtn.addEventListener('click', async () => {
  showDriveFeedback('');
  try {
    const customId = driveManager.getOriginMode() === 'local' ? driveClientIdInput.value : null;
    await driveManager.connect(customId);
    showDriveFeedback('Connected to Google Drive.');
    await refreshDriveBrowser();
  } catch (err) {
    showDriveFeedback(err?.message || String(err), true);
  }
});

driveDisconnectBtn.addEventListener('click', () => {
  driveManager.disconnect();
  showDriveFeedback('Disconnected from Google Drive.');
});

driveBreadcrumbsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-crumb-idx]');
  if (!btn) return;
  const idx = Number(btn.dataset.crumbIdx);
  driveBrowsePath = driveBrowsePath.slice(0, idx + 1);
  refreshDriveBrowser();
});

driveSelectCurrentBtn.addEventListener('click', () => {
  const current = driveBrowsePath[driveBrowsePath.length - 1];
  driveManager.setSelectedFolder({ id: current.id, name: current.name, path: driveBrowsePath });
  showDriveFeedback(`Selected folder "${current.name}".`);
  if (driveModalMode === 'pick-folder') {
    driveModal.classList.remove('open');
  }
});

driveCreateFolderBtn.addEventListener('click', async () => {
  const name = driveNewFolderInput.value.trim();
  if (!name) return;
  const parent = driveBrowsePath[driveBrowsePath.length - 1];
  try {
    const created = await driveManager.createFolder(name, parent.id);
    driveNewFolderInput.value = '';
    showDriveFeedback(`Created folder "${created.name}".`);
    await refreshDriveBrowser();
  } catch (err) {
    showDriveFeedback(err?.message || String(err), true);
  }
});

driveListEl.addEventListener('click', async (e) => {
  const enterBtn = e.target.closest('[data-drive-enter-folder]');
  if (enterBtn) {
    driveBrowsePath.push({
      id: enterBtn.dataset.driveEnterFolder,
      name: enterBtn.dataset.driveFolderName
    });
    refreshDriveBrowser();
    return;
  }
  const pickBtn = e.target.closest('[data-drive-pick-folder]');
  if (pickBtn) {
    const id = pickBtn.dataset.drivePickFolder;
    const name = pickBtn.dataset.driveFolderName;
    driveManager.setSelectedFolder({ id, name, path: [ ...driveBrowsePath, { id, name } ] });
    showDriveFeedback(`Selected folder "${name}".`);
    if (driveModalMode === 'pick-folder') {
      driveModal.classList.remove('open');
    } else {
      refreshDriveBrowser();
    }
    return;
  }
  const openBtn = e.target.closest('[data-drive-open-file]');
  if (openBtn) {
    try {
      const file = await driveManager.downloadFileText(openBtn.dataset.driveOpenFile);
      activeDriveFileId = file.id;
      setDiagramTitle(file.name, { markDirty: false });
      await openDiagramContent(file.content, file.name);
      isDiagramDirty = false;
      lastDriveSavedAt = Date.now();
      lastDriveSyncError = null;
      updateCloudSyncUI();
      driveModal.classList.remove('open');
    } catch (err) {
      showDriveFeedback(err?.message || String(err), true);
    }
  }
});

async function saveActiveDiagramToDrive({ format = 'source', filename = null, folderId = null } = {}) {
  if (!container.classList.contains('with-diagram')) {
    throw new Error('No active diagram to save.');
  }
  if (!driveManager.isConnected()) {
    throw new Error('Google Drive is not connected.');
  }
  const targetFolderId = folderId || driveManager.getSelectedFolder().id;
  if (format === 'source') {
    const serialized = await serializeActiveDiagram();
    const defaultName = getDefaultDiagramFilename();
    const finalName = (filename && filename.trim()) || defaultName;
    const mimeType = activeType === 'bpmn' ? 'application/xml' : 'application/json';
    const blob = new Blob([ serialized.payload ], { type: `${mimeType};charset=utf-8` });
    const uploaded = await driveManager.uploadFile({
      blob,
      filename: finalName,
      mimeType,
      folderId: targetFolderId,
      fileId: activeDriveFileId
    });
    if (uploaded?.id) {
      activeDriveFileId = uploaded.id;
    }
    return uploaded;
  }
  const { svg } = await getActiveModeler().saveSVG();
  const baseName = (filename && filename.trim().replace(/\.(svg|png|jpe?g|pdf)$/i, '')) || diagramTitle || getDefaultBaseTitle();
  const { blob, filename: outName, mimeType } = await renderDiagramBlob(svg, format, baseName);
  return driveManager.uploadFile({ blob, filename: outName, mimeType, folderId: targetFolderId });
}

async function syncActiveDiagramToDrive({ reason = 'manual' } = {}) {
  if (!container.classList.contains('with-diagram')) {
    throw new Error('No active diagram to save.');
  }
  if (!driveManager.isConnected()) {
    throw new Error('Google Drive is not connected.');
  }
  if (isSavingToDrive) {
    return null;
  }
  isSavingToDrive = true;
  lastDriveSyncError = null;
  updateCloudSyncUI();
  try {
    const uploaded = await saveActiveDiagramToDrive({
      format: 'source',
      filename: getFullDiagramFilename()
    });
    isDiagramDirty = false;
    lastDriveSavedAt = Date.now();
    lastDriveSyncError = null;
    if (driveModal.classList.contains('open')) {
      showDriveFeedback(`Saved "${uploaded.name}" to Google Drive folder "${driveManager.getSelectedFolder().name}".`);
      refreshDriveBrowser();
    }
    return { ...uploaded, reason };
  } catch (err) {
    lastDriveSyncError = err?.message || String(err);
    if (driveModal.classList.contains('open')) {
      showDriveFeedback(`Sync failed: ${lastDriveSyncError}`, true);
    }
    throw err;
  } finally {
    isSavingToDrive = false;
    updateCloudSyncUI();
  }
}

saveDriveBtn.addEventListener('click', () => {
  syncActiveDiagramToDrive({ reason: 'toolbar' }).catch(() => {});
});

// 60-second dirty-aware auto-save to Google Drive
const DRIVE_AUTOSAVE_INTERVAL_MS = 60000;
setInterval(() => {
  if (!autoSaveEnabled) return;
  if (!container.classList.contains('with-diagram')) return;
  if (!driveManager.isConnected()) return;
  if (!isDiagramDirty || isSavingToDrive) return;
  syncActiveDiagramToDrive({ reason: 'autosave' }).catch(() => {});
}, DRIVE_AUTOSAVE_INTERVAL_MS);

function getDriveSyncStatus() {
  return {
    state: getCloudSyncState(),
    connected: driveManager.isConnected(),
    dirty: isDiagramDirty,
    saving: isSavingToDrive,
    autoSaveEnabled,
    autoSaveIntervalMs: DRIVE_AUTOSAVE_INTERVAL_MS,
    driveFileId: activeDriveFileId,
    title: diagramTitle,
    fullFilename: getFullDiagramFilename(),
    lastSavedAt: lastDriveSavedAt ? new Date(lastDriveSavedAt).toISOString() : null,
    lastError: lastDriveSyncError
  };
}

const driveController = {
  getStatus: () => driveManager.getStatus(),
  listFolder: (folderId) => driveManager.listFolderContents(folderId || driveManager.getSelectedFolder().id),
  selectFolder: ({ id, name }) => driveManager.setSelectedFolder({ id, name }),
  saveActiveDiagram: (opts) => saveActiveDiagramToDrive(opts),
  getTitle: () => ({
    title: diagramTitle,
    extension: getDiagramExtension(activeType),
    fullFilename: getFullDiagramFilename(),
    activeType
  }),
  setTitle: (title) => setDiagramTitle(title, { markDirty: true }),
  syncNow: () => syncActiveDiagramToDrive({ reason: 'webmcp' }),
  getSyncStatus: () => getDriveSyncStatus(),
  setAutoSave: (enabled) => {
    autoSaveEnabled = Boolean(enabled);
    return getDriveSyncStatus();
  },
  openDriveFile: async (fileId) => {
    const file = await driveManager.downloadFileText(fileId);
    activeDriveFileId = file.id;
    setDiagramTitle(file.name, { markDirty: false });
    await openDiagramContent(file.content, file.name);
    isDiagramDirty = false;
    lastDriveSavedAt = Date.now();
    lastDriveSyncError = null;
    updateCloudSyncUI();
    return { id: file.id, name: file.name, activeType };
  }
};

const exportController = {
  exportDiagram: (opts) => executeDiagramExport(opts)
};

registerAllTools({
  bpmnModeler,
  getStoryMapModeler: () => storyMapModeler,
  getFlowModeler: () => flowModeler,
  getCollabManager: () => collabManager,
  getDriveController: () => driveController,
  getExportController: () => exportController,
  controller: diagramController,
  onBpmnReady: () => {
    setActiveType('bpmn');
    setDiagramActive();
    updateDownloadLinks();
  },
  onStoryMapReady: () => {
    setActiveType('story-map');
    setDiagramActive();
    updateDownloadLinks();
  },
  onFlowReady: () => {
    setActiveType('flow-diagram');
    setDiagramActive();
    updateDownloadLinks();
  },
  ensureStoryMapActive: async () => {
    if (activeType !== 'story-map') {
      setActiveType('story-map');
      setDiagramActive();
    }
  },
  ensureFlowActive: async () => {
    if (activeType !== 'flow-diagram') {
      setActiveType('flow-diagram');
      setDiagramActive();
    }
  }
});
