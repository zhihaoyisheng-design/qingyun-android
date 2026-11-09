import { connect } from '@dsh-mobile/e2e-tunnel';

let activeSession = null;
let activeSessionWatch = null;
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

function messageTextFromEvent(event) {
  const message = event?.data?.message;
  if (!message) return '';
  if (typeof message.text === 'string') return message.text;
  if (typeof message.content === 'string') return message.content;
  if (!Array.isArray(message.content)) return '';
  return message.content.map(part => {
    if (typeof part === 'string') return part;
    if (part?.type === 'text' && typeof part.text === 'string') return part.text;
    if (typeof part?.text === 'string') return part.text;
    return '';
  }).filter(Boolean).join('');
}

function stopSessionWatch() {
  const current = activeSessionWatch;
  activeSessionWatch = null;
  if (!current) return;
  try { current.socket.send(JSON.stringify({ type: 'cancel', streamId: current.streamId })); } catch {}
  try { current.socket.close(1000, 'session watch stopped'); } catch {}
}

function watchSession(sessionId, onAssistantMessage) {
  if (!activeSession || activeSession.state !== 'open') return Promise.reject(new Error('tunnel-not-connected'));
  stopSessionWatch();
  const socket = activeSession.openWebSocket('/api/remote.mux');
  const streamId = makeRequestId();
  let settled = false;
  let lastSeq = -1;
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  const fail = error => {
    if (!settled) { settled = true; rejectReady(error); }
    if (activeSessionWatch?.streamId === streamId) {
      activeSessionWatch = null;
      publish({ state: 'connected', error: '' });
      try { socket.close(1000, 'session stream ended'); } catch {}
    }
  };
  const publishAssistant = event => {
    if (event?.type !== 'assistant/message' || typeof event.seq !== 'number' || event.seq <= lastSeq) return;
    lastSeq = event.seq;
    const text = messageTextFromEvent(event);
    if (text) onAssistantMessage('assistant', text, event);
  };
  const handleFrame = frame => {
    if (!frame || typeof frame !== 'object') return;
    if (frame.type === 'snapshot') {
      for (const record of frame.records || []) {
        if (record?.type !== 'event') continue;
        if (record.event?.type === 'user/message') {
          const text = messageTextFromEvent(record.event);
          if (text) onAssistantMessage('user', text, record.event);
        } else publishAssistant(record.event);
      }
      if (!settled) { settled = true; resolveReady(true); }
      return;
    }
    if (frame.type === 'event') publishAssistant(frame.event);
  };
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({
      type: 'open',
      streamId,
      endpoint: 'session/follow',
      payload: {
        args: {
          request: {
            address: { kind: 'session', sessionId },
            activate: true,
            assistantStream: true,
            maxMessages: 50,
            turnWindow: { minMessages: 50, minTurns: 2 }
          }
        }
      }
    }));
  }, { once: true });
  socket.addEventListener('message', event => {
    try {
      const message = JSON.parse(event.data);
      if (message?.streamId !== streamId) return;
      if (message.type === 'item') handleFrame(message.value);
      else if (message.type === 'error') fail(new Error(message.error?.code || 'session-follow-failed'));
      else if (message.type === 'end') fail(new Error('session-follow-ended'));
    } catch (error) { fail(error); }
  });
  socket.addEventListener('error', () => fail(new Error('session-follow-socket-error')));
  socket.addEventListener('close', () => fail(new Error('session-follow-socket-closed')), { once: true });
  activeSessionWatch = { socket, streamId };
  return ready;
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
  stopSessionWatch();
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
  watchSession,
  stopSessionWatch,
  openWebSocket,
  disconnect,
  getStatus: () => ({ ...status }),
  isConnected: () => activeSession?.state === 'open'
};
