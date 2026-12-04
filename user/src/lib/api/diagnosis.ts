import { api } from '@/lib/api/client';

export async function openLiveTranscription(locale: string): Promise<string> {
  const { data } = await api.post<{ url: string }>('/diagnosis/transcribe/live', { locale });
  return data.url;
}

export type Photo = { mimeType: 'image/jpeg' | 'image/png'; base64: string };

export type Diagnosis = {
  summary: string;
  possibleCauses?: { name: string }[];
  checks?: string[];
  safetyWarnings?: string[];
  needMoreInfo?: string[];
};

export async function diagnose(input: { locale: string; text: string; images: Photo[] }) {
  const { data } = await api.post<{ diagnosis: Diagnosis }>('/diagnosis', input, {
    timeout: 55_000,
  });
  return data.diagnosis;
}

export async function transcribe(input: { locale: string; audioBase64: string; format: string }) {
  const { data } = await api.post<{ text: string }>('/diagnosis/transcribe', input, {
    timeout: 55_000,
  });
  return data.text;
}
