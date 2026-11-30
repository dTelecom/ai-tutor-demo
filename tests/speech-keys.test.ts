// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renewSpeechKey } from '../agent/speech-keys';

describe('renewing a tutor speech grant', () => {
  const originalSend = Object.getOwnPropertyDescriptor(process, 'send');
  const originalConnected = Object.getOwnPropertyDescriptor(process, 'connected');
  const send = vi.fn();

  beforeEach(() => {
    send.mockReset();
    Object.defineProperty(process, 'connected', { configurable: true, value: true });
    Object.defineProperty(process, 'send', { configurable: true, value: send });
  });
  afterEach(() => {
    if (originalSend) Object.defineProperty(process, 'send', originalSend);
    else Reflect.deleteProperty(process, 'send');
    if (originalConnected) Object.defineProperty(process, 'connected', originalConnected);
    else Reflect.deleteProperty(process, 'connected');
  });

  it('matches separate STT and TTS grants even when replies arrive out of order', async () => {
    const before = process.listenerCount('message');
    const stt = renewSpeechKey('stt');
    const tts = renewSpeechKey('tts');
    const [first, second] = send.mock.calls.map(([message]) => message);
    expect([first.service, second.service]).toEqual(['stt', 'tts']);
    expect(first.requestId).not.toBe(second.requestId);
    process.emit('message', { type: 'speech-key', requestId: second.requestId, serverUrl: 'wss://tts.example.test', sessionKey: 'two' }, undefined);
    process.emit('message', { type: 'speech-key', requestId: first.requestId, serverUrl: 'wss://stt.example.test', sessionKey: 'one' }, undefined);
    await expect(stt).resolves.toEqual({ serverUrl: 'wss://stt.example.test', sessionKey: 'one' });
    await expect(tts).resolves.toEqual({ serverUrl: 'wss://tts.example.test', sessionKey: 'two' });
    expect(process.listenerCount('message')).toBe(before);
  });

  it('rejects a failed renewal and removes its listener', async () => {
    const before = process.listenerCount('message');
    const grant = renewSpeechKey('tts');
    const [{ requestId }] = send.mock.calls[0];
    process.emit('message', { type: 'speech-key', requestId, error: 'unavailable' }, undefined);
    await expect(grant).rejects.toThrow('Unable to renew tutor tts session');
    expect(process.listenerCount('message')).toBe(before);
  });
});
