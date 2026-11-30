import { randomUUID } from 'node:crypto';

// The parent owns the prepaid gateway account. Ask for a fresh, single-use
// credential only when the speech SDK needs to reconnect its WebSocket.
export function renewSpeechKey(service: 'stt' | 'tts'): Promise<{ serverUrl: string; sessionKey: string }> {
  const requestId = randomUUID();
  return new Promise((resolve, reject) => {
    if (!process.send || !process.connected) {
      reject(new Error('Tutor session manager is unavailable'));
      return;
    }
    function cleanup() {
      clearTimeout(timer);
      process.off('message', onMessage);
      process.off('disconnect', onDisconnect);
    }
    function fail() {
      cleanup();
      reject(new Error(`Unable to renew tutor ${service} session`));
    }
    function onDisconnect() { fail(); }
    function onMessage(message: unknown) {
      if (!message || typeof message !== 'object' || !('type' in message) ||
          message.type !== 'speech-key' || !('requestId' in message) || message.requestId !== requestId) return;
      if ('error' in message || !('sessionKey' in message) || !('serverUrl' in message) ||
          typeof message.sessionKey !== 'string' || typeof message.serverUrl !== 'string') {
        fail();
        return;
      }
      cleanup();
      resolve({ sessionKey: message.sessionKey, serverUrl: message.serverUrl });
    }
    const timer = setTimeout(fail, 30_000);
    process.on('message', onMessage);
    process.once('disconnect', onDisconnect);
    process.send({ type: 'renew-speech', service, requestId }, error => { if (error) fail(); });
  });
}
