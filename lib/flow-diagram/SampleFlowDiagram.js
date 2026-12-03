export const FLOW_NODE_COLORS = [
  { id: 'white', name: 'White', fill: '#ffffff', stroke: '#475569', text: '#0f172a' },
  { id: 'blue', name: 'Sky Blue', fill: '#dbeafe', stroke: '#2563eb', text: '#1e3a8a' },
  { id: 'emerald', name: 'Mint', fill: '#d1fae5', stroke: '#059669', text: '#064e3b' },
  { id: 'amber', name: 'Amber', fill: '#fef3c7', stroke: '#d97706', text: '#78350f' },
  { id: 'purple', name: 'Lavender', fill: '#ede9fe', stroke: '#7c3aed', text: '#4c1d95' },
  { id: 'rose', name: 'Rose', fill: '#ffe4e6', stroke: '#e11d48', text: '#881337' },
  { id: 'peach', name: 'Peach', fill: '#ffedd5', stroke: '#ea580c', text: '#7c2d12' },
  { id: 'teal', name: 'Teal', fill: '#ccfbf1', stroke: '#0d9488', text: '#134e4a' },
  { id: 'slate', name: 'Slate', fill: '#f1f5f9', stroke: '#475569', text: '#0f172a' }
];

export function createEmptyFlowDiagram(options = {}) {
  return {
    schema: 'flow-diagram/1.0',
    metadata: {
      title: options.title || 'New Flow Diagram'
    },
    nodes: [
      { id: 'node_start', type: 'terminator', label: 'Start', x: 140, y: 200, width: 120, height: 54, color: 'emerald' },
      { id: 'node_proc1', type: 'process', label: 'Process Step', x: 340, y: 192, width: 150, height: 70, color: 'blue' },
      { id: 'node_end', type: 'terminator', label: 'End', x: 570, y: 200, width: 120, height: 54, color: 'rose' }
    ],
    edges: [
      { id: 'edge_1', fromId: 'node_start', toId: 'node_proc1', label: '' },
      { id: 'edge_2', fromId: 'node_proc1', toId: 'node_end', label: '' }
    ]
  };
}

export const SAMPLE_FLOW_DIAGRAM = {
  schema: 'flow-diagram/1.0',
  metadata: {
    title: 'User Sign-In & Verification Flow'
  },
  nodes: [
    { id: 'n_start', type: 'terminator', label: 'Start Sign-In', x: 80, y: 210, width: 130, height: 54, color: 'emerald' },
    { id: 'n_input', type: 'io', label: 'Enter Credentials', x: 260, y: 202, width: 155, height: 70, color: 'blue' },
    { id: 'n_auth', type: 'subprocess', label: 'Verify Token & Hash', x: 470, y: 202, width: 160, height: 70, color: 'purple' },
    { id: 'n_db', type: 'database', label: 'Users DB', x: 485, y: 340, width: 130, height: 76, color: 'slate' },
    { id: 'n_valid', type: 'decision', label: 'Valid?', x: 690, y: 192, width: 120, height: 90, color: 'amber' },
    { id: 'n_dash', type: 'process', label: 'Load Dashboard', x: 870, y: 130, width: 155, height: 68, color: 'blue' },
    { id: 'n_err', type: 'document', label: 'Log Auth Error', x: 870, y: 265, width: 155, height: 72, color: 'rose' },
    { id: 'n_end', type: 'terminator', label: 'Session Active', x: 1090, y: 137, width: 135, height: 54, color: 'emerald' }
  ],
  edges: [
    { id: 'e_1', fromId: 'n_start', toId: 'n_input', label: '' },
    { id: 'e_2', fromId: 'n_input', toId: 'n_auth', label: '' },
    { id: 'e_3', fromId: 'n_auth', toId: 'n_db', label: 'Query' },
    { id: 'e_4', fromId: 'n_auth', toId: 'n_valid', label: '' },
    { id: 'e_5', fromId: 'n_valid', toId: 'n_dash', label: 'Yes' },
    { id: 'e_6', fromId: 'n_valid', toId: 'n_err', label: 'No' },
    { id: 'e_7', fromId: 'n_dash', toId: 'n_end', label: '' }
  ]
};
