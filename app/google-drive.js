/**
 * Google Drive Integration Manager (Client-Side OAuth 2.0 via Google Identity Services + Drive REST API v3).
 * Allows users to connect their Google Drive, browse/create folders, save/export diagrams to a chosen folder,
 * and open .bpmn / .xml / .storymap.json / .flow.json files directly from Drive.
 */

const CLIENT_ID_STORAGE_KEY = 'codiagram_gdrive_client_id';
const PRODUCTION_CLIENT_ID = '1006216483313-imkf9utn1t60svlbnh8atj30pjhsrvdi.apps.googleusercontent.com';
const PRODUCTION_ORIGIN = 'https://neobenjax.github.io';
const PRODUCTION_PATH_PREFIX = '/codiagram-studio';
const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'openid',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

const DIAGRAM_EXTENSIONS = [ '.bpmn', '.xml', '.storymap.json', '.flow.json', '.json' ];

export function isProductionOrigin() {
  if (typeof window === 'undefined' || !window.location) return false;
  const { origin, pathname = '' } = window.location;
  if (origin !== PRODUCTION_ORIGIN) return false;
  return pathname === PRODUCTION_PATH_PREFIX || pathname.startsWith(`${PRODUCTION_PATH_PREFIX}/`);
}

export function isLocalDevOrigin() {
  if (typeof window === 'undefined' || !window.location) return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

export function getOriginMode() {
  if (isProductionOrigin()) return 'production';
  if (isLocalDevOrigin()) return 'local';
  return 'unauthorized';
}

function loadGisScript() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      reject(new Error('Google Identity Services requires a browser environment'));
      return;
    }
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services script')));
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Identity Services script'));
    document.head.appendChild(script);
  });
}

function readStoredClientId() {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function isSupportedDiagramFile(name = '') {
  const lower = String(name).toLowerCase();
  return DIAGRAM_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export class GoogleDriveManager {
  constructor({ onStatusChange } = {}) {
    this._onStatusChange = onStatusChange || (() => {});
    this._customClientId = readStoredClientId();
    this._accessToken = null;
    this._expiresAt = 0;
    this._user = null;
    this._selectedFolder = {
      id: 'root',
      name: 'My Drive',
      path: [ { id: 'root', name: 'My Drive' } ]
    };
    this._mockAdapter = null;
  }

  getOriginMode() {
    return getOriginMode();
  }

  getClientId() {
    const mode = this.getOriginMode();
    if (mode === 'production') {
      return PRODUCTION_CLIENT_ID;
    }
    if (mode === 'local') {
      return this._customClientId;
    }
    return '';
  }

  setClientId(clientId) {
    this._customClientId = String(clientId || '').trim();
    try {
      if (typeof localStorage !== 'undefined') {
        if (this._customClientId) {
          localStorage.setItem(CLIENT_ID_STORAGE_KEY, this._customClientId);
        } else {
          localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
        }
      }
    } catch { /* ignore */ }
    this._notify();
  }

  setMockAdapter(adapter) {
    this._mockAdapter = adapter || null;
    if (adapter) {
      this._accessToken = 'mock-access-token';
      this._expiresAt = Date.now() + 3600 * 1000;
      this._user = adapter.user || { displayName: 'Drive User', emailAddress: 'user@example.com' };
    } else {
      this._accessToken = null;
      this._expiresAt = 0;
      this._user = null;
    }
    this._notify();
  }

  isConnected() {
    if (this._mockAdapter) return true;
    return Boolean(this._accessToken && Date.now() < this._expiresAt - 10000);
  }

  getSelectedFolder() {
    return {
      ...this._selectedFolder,
      path: this._selectedFolder.path.map((p) => ({ ...p }))
    };
  }

  setSelectedFolder({ id = 'root', name = 'My Drive', path = null } = {}) {
    this._selectedFolder = {
      id,
      name,
      path: Array.isArray(path) && path.length > 0
        ? path.map((p) => ({ ...p }))
        : [ { id: 'root', name: 'My Drive' }, ...(id !== 'root' ? [ { id, name } ] : []) ]
    };
    this._notify();
    return this.getSelectedFolder();
  }

  getStatus() {
    return {
      connected: this.isConnected(),
      originMode: this.getOriginMode(),
      clientIdConfigured: Boolean(this.getClientId()),
      user: this._user ? { ...this._user } : null,
      selectedFolder: this.getSelectedFolder()
    };
  }

  async connect(clientId = null) {
    const mode = this.getOriginMode();
    if (mode === 'local' && clientId !== null && clientId !== undefined) {
      this.setClientId(clientId);
    }
    if (this._mockAdapter) {
      this._notify();
      return this.getStatus();
    }
    if (mode === 'unauthorized') {
      throw new Error('Google Drive sign-in is restricted to the official Codiagram Studio origin (https://neobenjax.github.io/codiagram-studio/).');
    }
    const effectiveClientId = this.getClientId();
    if (!effectiveClientId) {
      throw new Error('Local dev testing requires your own dev OAuth Client ID under "Local Development Override" (production Client ID is locked to https://neobenjax.github.io).');
    }

    await loadGisScript();

    const tokenResp = await new Promise((resolve, reject) => {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: effectiveClientId,
        scope: DRIVE_SCOPES,
        callback: (resp) => {
          if (resp?.error) {
            reject(new Error(resp.error_description || resp.error));
          } else {
            resolve(resp);
          }
        }
      });
      tokenClient.requestAccessToken({ prompt: 'consent' });
    });

    this._accessToken = tokenResp.access_token;
    this._expiresAt = Date.now() + Number(tokenResp.expires_in || 3600) * 1000;

    try {
      const about = await this._driveFetch(`${DRIVE_API_BASE}/about?fields=user(displayName,emailAddress)`);
      this._user = about?.user || null;
    } catch {
      this._user = null;
    }

    this._notify();
    return this.getStatus();
  }

  disconnect() {
    if (this._accessToken && !this._mockAdapter && typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(this._accessToken, () => {});
      } catch { /* ignore */ }
    }
    this._mockAdapter = null;
    this._accessToken = null;
    this._expiresAt = 0;
    this._user = null;
    this._notify();
  }

  async _driveFetch(url, options = {}) {
    if (!this.isConnected()) {
      throw new Error('Not connected to Google Drive. Please connect first.');
    }
    const headers = {
      Authorization: `Bearer ${this._accessToken}`,
      ...(options.headers || {})
    };
    const resp = await fetch(url, { ...options, headers });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Google Drive API error (${resp.status}): ${txt || resp.statusText}`);
    }
    const contentType = resp.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return resp.json();
    }
    return resp.text();
  }

  async listFolderContents(parentId = 'root') {
    if (this._mockAdapter?.listFolderContents) {
      return this._mockAdapter.listFolderContents(parentId);
    }
    const safeParent = String(parentId || 'root').replace(/'/g, "\\'");
    const q = `'${safeParent}' in parents and trashed = false`;
    const params = new URLSearchParams({
      q,
      fields: 'files(id,name,mimeType,modifiedTime,webViewLink)',
      orderBy: 'folder,name',
      pageSize: '100'
    });
    const data = await this._driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
    const files = Array.isArray(data?.files) ? data.files : [];
    const folders = files.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
    const diagramFiles = files.filter((f) =>
      f.mimeType !== 'application/vnd.google-apps.folder' && isSupportedDiagramFile(f.name)
    );
    return { folders, files: diagramFiles };
  }

  async createFolder(name, parentId = 'root') {
    const trimmed = String(name || '').trim();
    if (!trimmed) {
      throw new Error('Folder name cannot be empty.');
    }
    if (this._mockAdapter?.createFolder) {
      return this._mockAdapter.createFolder(trimmed, parentId);
    }
    const created = await this._driveFetch(`${DRIVE_API_BASE}/files?fields=id,name,mimeType`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: trimmed,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [ parentId || 'root' ]
      })
    });
    return created;
  }

  async downloadFileText(fileId) {
    if (!fileId) throw new Error('fileId is required');
    if (this._mockAdapter?.downloadFileText) {
      return this._mockAdapter.downloadFileText(fileId);
    }
    const meta = await this._driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType`);
    const content = await this._driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`);
    return {
      id: meta.id,
      name: meta.name,
      content: typeof content === 'string' ? content : JSON.stringify(content)
    };
  }

  async uploadFile({ blob, filename, mimeType = 'application/octet-stream', folderId = null, fileId = null }) {
    const targetFolderId = folderId || this._selectedFolder.id || 'root';
    const safeName = String(filename || 'diagram.bpmn').trim();
    if (this._mockAdapter?.uploadFile) {
      return this._mockAdapter.uploadFile({ blob, filename: safeName, mimeType, folderId: targetFolderId, fileId });
    }
    if (!this.isConnected()) {
      throw new Error('Not connected to Google Drive. Please connect first.');
    }

    let existingId = fileId || null;
    if (!existingId) {

      // Check if file with same name already exists in target folder to update in place
      const q = `name = '${safeName.replace(/'/g, "\\'")}' and '${targetFolderId.replace(/'/g, "\\'")}' in parents and trashed = false`;
      const existingResp = await this._driveFetch(
        `${DRIVE_API_BASE}/files?${new URLSearchParams({ q, fields: 'files(id,name)', pageSize: '1' }).toString()}`
      );
      existingId = existingResp?.files?.[0]?.id || null;
    }

    const metadata = existingId
      ? { name: safeName, mimeType }
      : { name: safeName, mimeType, parents: [ targetFolderId ] };

    const form = new FormData();
    form.append('metadata', new Blob([ JSON.stringify(metadata) ], { type: 'application/json' }));
    form.append('file', blob, safeName);

    const endpoint = existingId
      ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,name,webViewLink`
      : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,webViewLink`;

    const resp = await fetch(endpoint, {
      method: existingId ? 'PATCH' : 'POST',
      headers: { Authorization: `Bearer ${this._accessToken}` },
      body: form
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Google Drive upload failed (${resp.status}): ${txt || resp.statusText}`);
    }
    const uploaded = await resp.json();
    return {
      id: uploaded.id,
      name: uploaded.name,
      webViewLink: uploaded.webViewLink || null,
      folderId: targetFolderId,
      updated: Boolean(existingId)
    };
  }

  _notify() {
    this._onStatusChange(this.getStatus());
  }
}
