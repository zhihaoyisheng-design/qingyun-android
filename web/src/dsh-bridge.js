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
    if (code === 'bad-code') window.QingyunNative?.clearDeviceToken?.();
    publish({ state: 'error', error: code });
    return false;
  } finally {
    isConnecting = false;
  }
}

function disconnect() {
  activeSession?.close();
  activeSession = null;
  publish({ state: 'disconnected', error: '' });
}

window.QingyunDSH = {
  connectFromOffer,
  disconnect,
  getStatus: () => ({ ...status }),
  isConnected: () => activeSession?.state === 'open'
};
