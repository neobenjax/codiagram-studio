import { registerBpmnTools } from './bpmn-tools.js';
import { registerCoreDiagramTools, registerStoryMapTools } from './story-map-tools.js';
import { registerFlowDiagramTools } from './flow-diagram-tools.js';
import { registerCollabTools } from './collab-tools.js';
import { registerGoogleDriveTools } from './gdrive-tools.js';

export function registerAllTools({
  bpmnModeler = {},
  getStoryMapModeler = () => ({}),
  getFlowModeler = () => ({}),
  getCollabManager = () => ({}),
  getDriveController = () => ({}),
  controller = {},
  onBpmnReady,
  onStoryMapReady,
  onFlowReady,
  ensureStoryMapActive,
  ensureFlowActive
} = {}) {
  registerCoreDiagramTools(controller);
  registerBpmnTools(bpmnModeler, { onDiagramReady: onBpmnReady });
  registerStoryMapTools(getStoryMapModeler, {
    onDiagramReady: onStoryMapReady,
    ensureStoryMapActive
  });
  registerFlowDiagramTools(getFlowModeler, {
    onDiagramReady: onFlowReady,
    ensureFlowActive
  });
  registerCollabTools(getCollabManager);
  registerGoogleDriveTools(getDriveController);
}
