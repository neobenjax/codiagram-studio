export const LEVEL_COLORS = [
  { id: 'sky', name: 'Sky Blue', fill: '#bae6fd', border: '#0284c7', text: '#0c4a6e' },
  { id: 'amber', name: 'Warm Yellow', fill: '#fef08a', border: '#ca8a04', text: '#713f12' },
  { id: 'mint', name: 'Mint Green', fill: '#bbf7d0', border: '#16a34a', text: '#14532d' },
  { id: 'pink', name: 'Coral Pink', fill: '#fbcfe8', border: '#db2777', text: '#831843' },
  { id: 'lavender', name: 'Lavender', fill: '#ddd6fe', border: '#7c3aed', text: '#4c1d95' },
  { id: 'peach', name: 'Peach', fill: '#fed7aa', border: '#ea580c', text: '#7c2d12' },
  { id: 'teal', name: 'Teal', fill: '#99f6e4', border: '#0d9488', text: '#134e4a' }
];

export const DEFAULT_LEVEL_COLORS = {
  activity: 'sky',
  step: 'lavender',
  detail: 'amber'
};

export function createEmptyStoryMap(options = {}) {
  return {
    schema: 'user-story-map/1.0',
    metadata: {
      title: options.title || 'New User Story Map',
      goal: options.goal || 'Define end-to-end user journey and release slices',
      scope: options.scope || 'MVP Product Discovery',
      outcomes: options.outcomes || 'Users can complete their core workflow'
    },
    levelColors: {
      ...DEFAULT_LEVEL_COLORS,
      ...(options.levelColors || {})
    },
    cards: [
      {
        id: 'act_1',
        level: 'activity',
        text: '1. Discover & Access',
        x: 100,
        y: 120,
        width: 170,
        height: 90,
        parentId: null,
        storyPoints: null,
        risky: false,
        votes: 0
      },
      {
        id: 'step_1',
        level: 'step',
        text: 'Log in to app',
        x: 100,
        y: 250,
        width: 170,
        height: 85,
        parentId: 'act_1',
        storyPoints: null,
        risky: false,
        votes: 0
      },
      {
        id: 'det_1',
        level: 'detail',
        text: 'Enter email & password',
        x: 100,
        y: 380,
        width: 170,
        height: 85,
        parentId: 'step_1',
        storyPoints: 2,
        risky: false,
        votes: 1
      }
    ],
    releases: [
      {
        id: 'rel_1',
        label: 'Release 1 — MVP',
        y: 500,
        color: '#2563eb'
      }
    ],
    frames: [],
    labels: [
      {
        id: 'lbl_1',
        text: 'User Story Map — Backbone (Activities & Steps) + Release Slices',
        x: 100,
        y: 65,
        fontSize: 16
      }
    ],
    connectors: []
  };
}

/** @type {any} */
export const SAMPLE_STORY_MAP = {
  schema: 'user-story-map/1.0',
  metadata: {
    title: 'Mobile Banking — Check Deposit & Account Management',
    goal: 'Enable checking account holders to deposit checks remotely without visiting a branch',
    scope: 'Mobile App v1.0 & v1.1',
    outcomes: 'Users can check balances and successfully deposit a check from their phone'
  },
  levelColors: {
    activity: 'sky',
    step: 'lavender',
    detail: 'amber'
  },
  frames: [
    {
      id: 'frm_1',
      title: 'Core Banking Backbone',
      x: 70,
      y: 90,
      width: 990,
      height: 270,
      color: '#e2e8f0'
    }
  ],
  labels: [
    {
      id: 'lbl_title',
      text: 'Mobile Banking User Story Map (Goal: Deposit a check on mobile)',
      x: 80,
      y: 45,
      fontSize: 18
    }
  ],
  cards: [

    // Level 1: Activities (top horizontal row)
    {
      id: 'act_auth',
      level: 'activity',
      text: 'Access Account',
      x: 90,
      y: 125,
      width: 170,
      height: 85,
      parentId: null,
      storyPoints: null,
      risky: false,
      votes: 2
    },
    {
      id: 'act_balance',
      level: 'activity',
      text: 'Check Account Balance',
      x: 290,
      y: 125,
      width: 170,
      height: 85,
      parentId: null,
      storyPoints: null,
      risky: false,
      votes: 3
    },
    {
      id: 'act_deposit',
      level: 'activity',
      text: 'Deposit a Check',
      x: 490,
      y: 125,
      width: 370,
      height: 85,
      parentId: null,
      storyPoints: null,
      risky: false,
      votes: 5
    },
    {
      id: 'act_confirm',
      level: 'activity',
      text: 'Track & Confirm',
      x: 880,
      y: 125,
      width: 160,
      height: 85,
      parentId: null,
      storyPoints: null,
      risky: false,
      votes: 1
    },

    // Level 2: Steps (second horizontal row)
    {
      id: 'step_login',
      level: 'step',
      text: 'Log in securely',
      x: 90,
      y: 245,
      width: 170,
      height: 85,
      parentId: 'act_auth',
      storyPoints: null,
      risky: false,
      votes: 1
    },
    {
      id: 'step_view_bal',
      level: 'step',
      text: 'View account summary',
      x: 290,
      y: 245,
      width: 170,
      height: 85,
      parentId: 'act_balance',
      storyPoints: null,
      risky: false,
      votes: 2
    },
    {
      id: 'step_details',
      level: 'step',
      text: 'Enter deposit details',
      x: 490,
      y: 245,
      width: 170,
      height: 85,
      parentId: 'act_deposit',
      storyPoints: null,
      risky: false,
      votes: 2
    },
    {
      id: 'step_photo',
      level: 'step',
      text: 'Sign & photograph check',
      x: 690,
      y: 245,
      width: 170,
      height: 85,
      parentId: 'act_deposit',
      storyPoints: null,
      risky: false,
      votes: 4
    },
    {
      id: 'step_status',
      level: 'step',
      text: 'Confirm deposit status',
      x: 880,
      y: 245,
      width: 160,
      height: 85,
      parentId: 'act_confirm',
      storyPoints: null,
      risky: false,
      votes: 1
    },

    // Level 3: Details / User Stories (Release 1 — MVP)
    {
      id: 'det_user_pass',
      level: 'detail',
      text: 'Enter username & password',
      x: 90,
      y: 380,
      width: 170,
      height: 85,
      parentId: 'step_login',
      storyPoints: 2,
      risky: false,
      votes: 3
    },
    {
      id: 'det_checking_bal',
      level: 'detail',
      text: 'Display checking balance',
      x: 290,
      y: 380,
      width: 170,
      height: 85,
      parentId: 'step_view_bal',
      storyPoints: 2,
      risky: false,
      votes: 2
    },
    {
      id: 'det_amount',
      level: 'detail',
      text: 'Select account & enter amount',
      x: 490,
      y: 380,
      width: 170,
      height: 85,
      parentId: 'step_details',
      storyPoints: 3,
      risky: false,
      votes: 2
    },
    {
      id: 'det_capture_front_back',
      level: 'detail',
      text: 'Capture front & back photo',
      x: 690,
      y: 380,
      width: 170,
      height: 85,
      parentId: 'step_photo',
      storyPoints: 5,
      risky: false,
      votes: 4
    },
    {
      id: 'det_receipt',
      level: 'detail',
      text: 'Show confirmation receipt',
      x: 880,
      y: 380,
      width: 160,
      height: 85,
      parentId: 'step_status',
      storyPoints: 2,
      risky: false,
      votes: 1
    },

    // Level 3: Details / User Stories (Release 2 — Enhanced)
    {
      id: 'det_biometric',
      level: 'detail',
      text: 'Face ID / Biometric login',
      x: 90,
      y: 540,
      width: 170,
      height: 85,
      parentId: 'step_login',
      storyPoints: 5,
      risky: false,
      votes: 6
    },
    {
      id: 'det_pending_tx',
      level: 'detail',
      text: 'Show pending transactions',
      x: 290,
      y: 540,
      width: 170,
      height: 85,
      parentId: 'step_view_bal',
      storyPoints: 3,
      risky: false,
      votes: 2
    },
    {
      id: 'det_auto_ocr',
      level: 'detail',
      text: 'Auto-read check amount via OCR',
      x: 690,
      y: 540,
      width: 170,
      height: 85,
      parentId: 'step_photo',
      storyPoints: 8,
      risky: true,
      votes: 3
    },
    {
      id: 'det_email_alert',
      level: 'detail',
      text: 'Email & push clearing alert',
      x: 880,
      y: 540,
      width: 160,
      height: 85,
      parentId: 'step_status',
      storyPoints: 3,
      risky: false,
      votes: 2
    }
  ],
  releases: [
    {
      id: 'rel_mvp',
      label: 'Release 1 — MVP (Testable Prototype)',
      y: 500,
      color: '#2563eb'
    },
    {
      id: 'rel_v2',
      label: 'Release 2 — Smart Enhancements',
      y: 660,
      color: '#7c3aed'
    }
  ],
  connectors: [
    {
      id: 'conn_1',
      fromId: 'det_capture_front_back',
      toId: 'det_auto_ocr',
      label: 'Enhances'
    }
  ]
};
