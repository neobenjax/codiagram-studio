import { registerBpmnTools } from './bpmn-tools.js';
import { registerCoreDiagramTools, registerStoryMapTools } from './story-map-tools.js';

export function registerAllTools({
  bpmnModeler = {},
  getStoryMapModeler = () => ({}),
  controller = {},
  onBpmnReady,
  onStoryMapReady,
  ensureStoryMapActive
} = {}) {
  registerCoreDiagramTools(controller);
  registerBpmnTools(bpmnModeler, { onDiagramReady: onBpmnReady });
  registerStoryMapTools(getStoryMapModeler, {
    onDiagramReady: onStoryMapReady,
    ensureStoryMapActive
  });
}
