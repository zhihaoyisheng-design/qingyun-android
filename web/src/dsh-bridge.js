import { connect } from '@dsh-mobile/e2e-tunnel';

let activeSession = null;
let status = { state: 'disconnected', hostName: '' };
let isConnecting = false;

function publish(next) {
  status = { ...status, ...next };
  window.dispatchEvent(new CustomEvent('qingyun-dsh-status', { detail: { ...status } }));
}

async function connectFromOffer(offerUrl) {
  if (isConnecting) return false;
  if (typeof offerUrl !== 'string' || !offerUrl.startsWith('dsh-mobile://pair#')) {
    publish({ state: 'error', error: 'invalid-pairing-link' });
    return false;
  }

  isConnecting = true;
  activeSession?.close();
  activeSession = null;
  let pendingSession = null;
  publish({ state: 'connecting', error: '', hostName: '' });

  try {
    const savedToken = window.QingyunNative?.loadDeviceToken?.() || undefined;
    const client = await connect(offerUrl, {
      ...(savedToken ? { deviceToken: savedToken } : {}),
      deviceLabel: '青云 Android',
      clientType: 'android',
      onDeviceToken: async (token) => {
        const saved = window.QingyunNative?.saveDeviceToken?.(token);
        if (saved !== true) throw new Error('secure-token-storage-failed');
      },
      onHostMetadata: async (metadata) => {
        publish({ hostName: metadata.displayName || 'DSH Host' });
      },
      onStateChange: (nextState) => {
        if (nextState === 'closed') publish({ state: 'disconnected' });
        else if (nextState === 'connecting') publish({ state: 'connecting' });
      }
    });

    pendingSession = client;
    await client.probe(8000);
    activeSession = client;
    pendingSession = null;
    publish({ state: 'connected', error: '' });
    return true;
  } catch (error) {
    pendingSession?.close();
    const code = typeof error?.code === 'string' ? error.code : 'connection-failed';
    if (code === 'bad-code' || code === 'bad-token') window.QingyunNative?.clearDeviceToken?.();
    publish({ state: 'error', error: code });
    return false;
  } finally {
    isConnecting = false;
  }
}


function makeRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (!globalThis.crypto?.getRandomValues) throw new Error('secure-random-unavailable');
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

async function callRemote(method, args, signal) {
  if (!activeSession || activeSession.state !== 'open') throw new Error('tunnel-not-connected');
  if (typeof method !== 'string' || !/^[a-zA-Z0-9_$.-]+(?:\/[a-zA-Z0-9_$.-]+)?$/.test(method)) {
    throw new Error('invalid-dsh-remote-method');
  }
  const rpcId = makeRequestId();
  const response = await activeSession.fetch('/api/' + method, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      type: 'client-request',
      rpcId,
      method,
      payload: args
    }),
    ...(signal ? { signal } : {})
  });
  if (!response.ok) throw new Error('dsh-http-' + response.status);
  const envelope = await response.json();
  if (!envelope || envelope.type !== 'server-response' || envelope.rpcId !== rpcId || !envelope.result) {
    throw new Error('invalid-dsh-rpc-response');
  }
  return envelope.result;
}

async function listSessions(signal) {
  return callRemote('session/list', { request: {} }, signal);
}
async function createSession(options = {}, signal) {
  return callRemote('session/create', { request: options }, signal);
}
async function sendPrompt(sessionId, text, signal) {
  if (typeof sessionId !== 'string' || !sessionId || typeof text !== 'string' || !text.trim()) {
    throw new Error('invalid-prompt');
  }
  return callRemote('session/prompt', {
    request: {
      requestId: makeRequestId(),
      sessionId,
      mode: 'queue',
      content: [{ type: 'text', text }],
      clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    }
  }, signal);
}
async function cancelSession(sessionId, signal) {
  return callRemote('session/cancel', { request: { sessionId } }, signal);
}

async function request(path, init) {
  if (!activeSession || activeSession.state !== 'open') throw new Error('tunnel-not-connected');
  if (typeof path !== 'string' || !path.startsWith('/api/') || path.startsWith('//')) throw new Error('invalid-dsh-api-path');
  return activeSession.fetch(path, init);
}

function openWebSocket(path) {
  if (!activeSession || activeSession.state !== 'open') throw new Error('tunnel-not-connected');
  const allowed = new Set(['/api/remote.mux', '/api/events.mux', '/api/events.host']);
  if (!allowed.has(path)) throw new Error('unsupported-dsh-stream-path');
  return activeSession.openWebSocket(path);
}

function disconnect() {
  activeSession?.close();
  activeSession = null;
  publish({ state: 'disconnected', error: '' });
}

window.QingyunDSH = {
  connectFromOffer,
  request,
  callRemote,
  listSessions,
  createSession,
  sendPrompt,
  cancelSession,
  openWebSocket,
  disconnect,
  getStatus: () => ({ ...status }),
  isConnected: () => activeSession?.state === 'open'
};
