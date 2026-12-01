/** A single lesson worker, started by the session route with its own x402 grants. */
import { VoiceAgent } from '@dtelecom/agents-js';
import { DtelecomSTT, DtelecomTTS, OpenRouterLLM } from '@dtelecom/agents-js/providers';
import { getLanguage } from '../lib/languages';
import { logTutorStartup } from '../lib/tutor-startup-log';
import { TutorSSMLTTS } from './ssml-tts';
import { tutorLLMSettings, tutorVoices } from './speech-config';
import { renewSpeechKey } from './speech-keys';

const RESULT_MARKER = /\[(PASS|FAIL)\]/i;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

async function main() {
  const room = required('AGENT_ROOM');
  const target = getLanguage(required('AGENT_LANGUAGE'));
  const explanation = getLanguage(required('AGENT_EXPLANATION_LANGUAGE'));
  if (!target || !explanation || target.id === explanation.id) throw new Error('Invalid tutor language pair');
  const learner = required('AGENT_STUDENT_IDENTITY');
  const baseInstructions = required('AGENT_SYSTEM_PROMPT');
  const greeting = required('AGENT_GREETING');
  const lessonDuration = Number(required('AGENT_LESSON_DURATION'));
  if (!Number.isInteger(lessonDuration) || lessonDuration <= 0) throw new Error('Invalid lesson duration');
  const fallbackUrls: unknown = JSON.parse(process.env.AGENT_FALLBACK_URLS || '[]');
  if (!Array.isArray(fallbackUrls) || !fallbackUrls.every(url => typeof url === 'string')) {
    throw new Error('Invalid fallback URLs');
  }
  let expectRepetition = false;
  let listeningForRepetition = false;
  const tts = new DtelecomTTS({
    serverUrl: required('AGENT_TTS_URL'), sessionKey: required('AGENT_TTS_TOKEN'),
    getSessionKey: () => renewSpeechKey('tts'), defaultLanguage: explanation.id,
    voices: tutorVoices(target.id, explanation.id),
  });
  const agent = new VoiceAgent({
    stt: new DtelecomSTT({
      serverUrl: required('AGENT_STT_URL'), sessionKey: required('AGENT_STT_TOKEN'),
      getSessionKey: () => renewSpeechKey('stt'), language: explanation.id,
      partials: true, smartTurn: true,
    }),
    llm: new OpenRouterLLM({
      apiKey: required('OPENROUTER_API_KEY'), ...tutorLLMSettings(process.env.LLM_MODEL),
      responseFormat: {
        type: 'json_schema', json_schema: {
          name: 'language_segments', strict: true, schema: {
            type: 'object', properties: { segments: {
              type: 'array', items: {
                type: 'object', properties: {
                  lang: { type: 'string', enum: [explanation.id, target.id] }, text: { type: 'string' },
                }, required: ['lang', 'text'], additionalProperties: false,
              },
            } }, required: ['segments'], additionalProperties: false,
          },
        },
      },
    }),
    tts: new TutorSSMLTTS(tts, target.id, () => { expectRepetition = true; }, explanation.id),
    instructions: baseInstructions + `\n\nTeach ${target.name}. Give all explanations, questions, hints and feedback in ${explanation.name}.
Adapt the teaching notes and sample dialogue to these two languages even when the notes are written in English.
Speak one or two short sentences at a time and wait for the learner. Deliver every reply as a JSON object containing a nonempty segments array.
Set the lang of each explanation to "${explanation.id}" and the lang of every practice word or phrase to "${target.id}".
Use the natural writing system of each language for its speech segments. Give a short demonstration before asking the learner to repeat.
Preserve the literal [PASS] or [FAIL] result marker in your final assessment.`,
    maxContextTokens: 16000,
    memory: {
      enabled: true, dbPath: process.env.MEMORY_DB_PATH || './data/memory.db',
      scope: process.env.AGENT_USER_ID || undefined,
    },
  });
  if (process.env.DUMP_AUDIO) agent.enableAudioDump(process.env.DUMP_AUDIO);

  function publish(topic: string, data: Record<string, unknown>) {
    const payload = new TextEncoder().encode(JSON.stringify(data));
    return agent.room?.localParticipant.publishData(payload, { topic })
      .catch(() => console.warn(`[Tutor] Could not deliver ${topic}`));
  }
  let timer: ReturnType<typeof setInterval> | undefined;
  let joinTimeout: ReturnType<typeof setTimeout> | undefined;
  let stopping = false;
  let greeted = false;
  let loggedEarlyExit = false;
  function logEarlyExit() {
    if (!greeted && !loggedEarlyExit) {
      loggedEarlyExit = true;
      logTutorStartup('worker', room, 'stopped-before-client-ready');
    }
  }
  let outcome: 'pass' | 'fail' | undefined;
  function clearTimers() {
    clearInterval(timer);
    clearTimeout(joinTimeout);
  }
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    logEarlyExit();
    clearTimers();
    try { await agent.stop(); }
    finally { process.exit(0); }
  }

  agent.on('transcription', result => {
    if (result.isFinal && result.text.trim()) {
      void publish('transcript', { text: result.text, isAgent: false, utteranceId: result.utteranceId, speaker: result.speaker });
      expectRepetition = false;
      if (listeningForRepetition) {
        listeningForRepetition = false;
        agent.setSTTLanguage(explanation.id);
      }
    } else if (!result.isFinal && !result.provisional) {
      void publish('transcript', { text: result.text || '', isAgent: false, isInterim: true });
    }
  });
  agent.on('transcription_partial', ({ text, utteranceId, revision, speaker }) =>
    void publish('transcript', { text, isAgent: false, isInterim: true, utteranceId, revision, speaker }));
  agent.on('partial_end', ({ utteranceId, reason, speaker }) =>
    void publish('transcript', { kind: 'partial_end', utteranceId, reason, speaker }));
  agent.on('sentence', text => {
    const marker = text.match(RESULT_MARKER)?.[1].toLowerCase();
    if (marker === 'pass' || marker === 'fail') outcome = marker;
    const clean = text.replace(/\[(?:PASS|FAIL)\]/gi, '').trim();
    if (clean) void publish('transcript', { text: clean, isAgent: true });
  });
  agent.on('interrupted', () => {
    outcome = undefined;
    expectRepetition = false;
    void publish('interrupted', {});
  });
  agent.on('agentState', state => {
    void publish('status', { status: state });
    if (state === 'idle' && outcome && !stopping) {
      const result = outcome;
      outcome = undefined;
      clearTimers();
      void Promise.resolve(publish('lesson-result', { result })).then(shutdown);
    } else if (state === 'idle' && expectRepetition && !listeningForRepetition) {
      listeningForRepetition = true;
      agent.setSTTLanguage(target.id, { forceWhisper: true });
    }
  });
  agent.on('error', error => {
    console.error('[Tutor] Session error', error.name);
    void Promise.resolve(publish('lesson-result', { result: 'incomplete', feedback: 'The tutor lost its connection. Please try again.' })).then(shutdown);
  });
  agent.on('disconnected', reason => {
    logEarlyExit();
    clearTimers();
    if (stopping) return;
    if (reason === 'agent_stopped') process.exit(0);
    // The SDK also stops itself when the last participant leaves. In that case
    // let its in-flight cleanup finish before exiting on agent_stopped.
    if (agent.running) void shutdown();
  });
  process.once('disconnect', shutdown);
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);

  await agent.start({
    room, token: required('AGENT_TOKEN'), wsUrl: required('AGENT_WS_URL'), fallbackUrls,
    identity: 'tutor-agent', name: 'AI Tutor',
  });
  // A grant may be issued even if the student never opens the lesson.
  joinTimeout = setTimeout(() => {
    logTutorStartup('worker', room, 'client-ready-timeout');
    void shutdown();
  }, 60_000);
  const ignoredReasons = new Set<string>();
  agent.room!.on('dataReceived', (_payload, participant, _kind, topic) => {
    if (topic !== 'client-ready') return;
    if (participant?.identity !== learner || greeted || stopping) {
      const reason = !participant ? 'missing-sender' : participant.identity !== learner ? 'unexpected-sender'
        : stopping ? 'stopping' : 'duplicate';
      if (!ignoredReasons.has(reason)) {
        ignoredReasons.add(reason);
        logTutorStartup('worker', room, 'client-ready-ignored', { reason });
      }
      return;
    }
    greeted = true;
    logTutorStartup('worker', room, 'client-ready-accepted');
    clearTimeout(joinTimeout);
    const end = Date.now() + lessonDuration * 1_000;
    void publish('timer', { remaining: lessonDuration });
    timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1_000));
      void publish('timer', { remaining });
      if (!remaining) {
        clearTimers();
        void Promise.resolve(publish('lesson-result', { result: 'incomplete' })).then(shutdown);
      }
    }, 1_000);
    logTutorStartup('worker', room, 'greeting-requested');
    void agent.say(greeting).then(
      () => logTutorStartup('worker', room, 'greeting-call-resolved'),
      error => {
        logTutorStartup('worker', room, 'greeting-call-failed', {
          errorType: error instanceof Error ? error.name : 'unknown',
        });
        return shutdown();
      },
    );
  });
  logTutorStartup('worker', room, 'waiting-for-client-ready');
  process.send?.({ type: 'ready' });
}

main().catch(error => {
  console.error('[Tutor] Startup failed', error instanceof Error ? error.name : 'UnknownError');
  process.exit(1);
});
