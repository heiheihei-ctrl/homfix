import { AudioModule, useAudioStream, type AudioStreamBuffer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { openLiveTranscription } from '@/lib/api/diagnosis';

const sampleRate = 16_000;
const samplesPerPacket = 3200;
const maxRecordingMs = 55_000;

function pcmPackets(send: (packet: ArrayBuffer) => void) {
  let phase = 0;
  let sum = 0;
  let count = 0;
  let offset = 0;
  let packet = new DataView(new ArrayBuffer(samplesPerPacket * 2));
  return {
    write(samples: Float32Array | Int16Array, sourceRate: number) {
      for (const sample of samples) {
        sum += samples instanceof Int16Array ? sample : sample * 32768;
        count++;
        phase += sampleRate;
        while (phase >= sourceRate) {
          phase -= sourceRate;
          packet.setInt16(offset, Math.max(-32768, Math.min(32767, sum / count)), true);
          offset += 2;
          if (offset === packet.byteLength) {
            send(packet.buffer);
            packet = new DataView(new ArrayBuffer(samplesPerPacket * 2));
            offset = 0;
          }
        }
        if (phase < sampleRate) {
          sum = 0;
          count = 0;
        }
      }
    },
    flush() {
      if (offset) send(packet.buffer.slice(0, offset));
    },
  };
}

async function openBrowserMicrophone(write: ReturnType<typeof pcmPackets>['write']) {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
    throw new Error('diagnosis.liveUnavailable');
  }
  const context = new AudioContext();
  let mic: MediaStream | undefined;
  try {
    await context.resume();
    mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    const source = context.createMediaStreamSource(mic);
    const processor = context.createScriptProcessor(2048, 1, 1);
    processor.onaudioprocess = ({ inputBuffer }) => {
      write(inputBuffer.getChannelData(0), inputBuffer.sampleRate);
    };
    source.connect(processor);
    processor.connect(context.destination);
    return () => {
      source.disconnect();
      processor.disconnect();
      mic?.getTracks().forEach((track) => track.stop());
      void context.close();
    };
  } catch (error) {
    mic?.getTracks().forEach((track) => track.stop());
    void context.close();
    if (error instanceof Error && /NotAllowed|PermissionDenied/.test(error.name)) {
      throw new Error('diagnosis.microphonePermission');
    }
    throw error;
  }
}

type Session = {
  socket?: WebSocket;
  stopMic?: () => void;
  timer?: ReturnType<typeof setTimeout>;
  pcm?: ReturnType<typeof pcmPackets>;
  ending?: boolean;
};

type TencentMessage = {
  code: number;
  final?: number;
  result?: { index: number; voice_text_str: string };
};

export function useLiveTranscription() {
  const sessionRef = useRef<Session | null>(null);
  const [state, setState] = useState<'idle' | 'connecting' | 'recording' | 'finishing'>('idle');
  const { stream } = useAudioStream({
    sampleRate,
    channels: 1,
    encoding: 'int16',
    onBuffer: ({ data, sampleRate: rate }: AudioStreamBuffer) => {
      const session = sessionRef.current;
      if (!session?.ending) session?.pcm?.write(new Int16Array(data), rate);
    },
  });

  useEffect(
    () => () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      if (session) {
        clearTimeout(session.timer);
        session.stopMic?.();
        session.socket?.close();
      }
    },
    [],
  );

  const close = (session: Session) => {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    clearTimeout(session.timer);
    session.stopMic?.();
    session.socket?.close();
    setState('idle');
  };

  const finish = () => {
    const session = sessionRef.current;
    if (!session || !session.socket || session.ending) return;
    session.ending = true;
    clearTimeout(session.timer);
    session.stopMic?.();
    session.stopMic = undefined;
    if (session.socket.readyState !== WebSocket.OPEN) return close(session);
    setState('finishing');
    session.pcm?.flush();
    session.socket.send(JSON.stringify({ type: 'end' }));
    session.timer = setTimeout(() => close(session), 5000);
  };

  const start = async (
    locale: string,
    onText: (text: string) => void,
    onError: (key: string) => void,
  ) => {
    if (sessionRef.current) return;
    const session: Session = {};
    sessionRef.current = session;
    setState('connecting');
    const fail = (error?: unknown) => {
      if (sessionRef.current !== session) return;
      close(session);
      onError(
        error instanceof Error && error.message.startsWith('diagnosis.')
          ? error.message
          : 'diagnosis.liveUnavailable',
      );
    };
    try {
      if (Platform.OS === 'web') {
        const stopMic = await openBrowserMicrophone((samples, rate) => {
          if (!session.ending) session.pcm?.write(samples, rate);
        });
        if (sessionRef.current !== session) return stopMic();
        session.stopMic = stopMic;
      } else if (!(await AudioModule.requestRecordingPermissionsAsync()).granted) {
        throw new Error('diagnosis.microphonePermission');
      }
      const url = await openLiveTranscription(locale);
      if (sessionRef.current !== session) return;
      const socket = new WebSocket(url);
      session.socket = socket;
      session.timer = setTimeout(fail, 10_000);
      const segments = new Map<number, string>();
      let acknowledged = false;
      socket.onerror = () => fail();
      socket.onclose = () => {
        if (session.ending) close(session);
        else fail();
      };
      socket.onmessage = (event) => {
        if (sessionRef.current !== session) return;
        let message: TencentMessage;
        try {
          message = JSON.parse(event.data) as TencentMessage;
        } catch {
          return fail();
        }
        if (message.code !== 0) return fail();
        if (!acknowledged) {
          acknowledged = true;
          clearTimeout(session.timer);
          session.pcm = pcmPackets((packet) => {
            if (socket.readyState === WebSocket.OPEN) socket.send(packet);
          });
          const startMic = async () => {
            if (session.stopMic) return session.stopMic;
            await stream.start();
            return () => stream.stop();
          };
          void startMic()
            .then((stopMic) => {
              if (sessionRef.current !== session) return stopMic();
              session.stopMic = stopMic;
              setState('recording');
              session.timer = setTimeout(finish, maxRecordingMs);
            })
            .catch(fail);
        }
        if (message.result?.voice_text_str) {
          segments.set(message.result.index, message.result.voice_text_str);
          onText(
            [...segments.entries()]
              .sort(([a], [b]) => a - b)
              .map(([, value]) => value)
              .join(' '),
          );
        }
        if (message.final === 1) {
          if (!segments.size) fail(new Error('diagnosis.noSpeech'));
          else close(session);
        }
      };
    } catch (error) {
      fail(error);
    }
  };

  return { state, start, finish };
}
