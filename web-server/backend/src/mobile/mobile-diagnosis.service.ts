import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Document, document } from './mobile.utils';

const maxImageBytes = 8 * 1024 * 1024;
const maxAudioBytes = 3_000_000;
const contentType = 'application/json; charset=utf-8';
const asrHost = 'asr.tencentcloudapi.com';
const asrAction = 'SentenceRecognition';
const logger = new Logger('MobileDiagnosis');

function mediaBytes(value: unknown, limit: number): number {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4) {
    throw new BadRequestException('Invalid media encoding.');
  }
  const length = Buffer.byteLength(value, 'base64');
  if (length > limit) throw new BadRequestException('Media file is too large.');
  return length;
}

function asrHeaders(payload: string, secretId: string, secretKey: string): Record<string, string> {
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const scope = `${date}/asr/tc3_request`;
  const algorithm = 'TC3-HMAC-SHA256';
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalHeaders = `content-type:${contentType}\nhost:${asrHost}\nx-tc-action:sentencerecognition\n`;
  const hash = (value: string) => createHash('sha256').update(value).digest('hex');
  const hmac = (key: string | Buffer, value: string) => createHmac('sha256', key).update(value).digest();
  const canonical = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hash(payload)}`;
  const signingKey = hmac(hmac(hmac(`TC3${secretKey}`, date), 'asr'), 'tc3_request');
  const signature = hmac(signingKey, `${algorithm}\n${timestamp}\n${scope}\n${hash(canonical)}`)
    .toString('hex');
  return {
    'Content-Type': contentType,
    'X-TC-Action': asrAction,
    'X-TC-Version': '2019-06-14',
    'X-TC-Timestamp': String(timestamp),
    Authorization: `${algorithm} Credential=${secretId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

async function postJson(
  url: string, headers: Record<string, string>, body: string, retryGatewayFailure = false,
): Promise<Document> {
  const signal = AbortSignal.timeout(45_000);
  const request = () => fetch(url, { method: 'POST', headers, body, signal, redirect: 'error' });
  try {
    let response = await request();
    if (retryGatewayFailure && [502, 503, 504].includes(response.status)) {
      logger.warn(`Diagnosis provider returned HTTP ${response.status}; retrying once.`);
      await response.body?.cancel();
      await delay(300, undefined, { signal });
      response = await request();
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    return document(await response.json());
  } catch (error) {
    const status = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? error.message : '';
    logger.warn(`Request to ${new URL(url).hostname} failed (${status || (signal.aborted ? 'timeout' : 'connection or response error')}).`);
    throw new BadGatewayException('The diagnosis provider did not return a result.');
  }
}

@Injectable()
export class MobileDiagnosisService {
  constructor(private readonly config: ConfigService) {}

  liveTranscription(input: Document) {
    const appId = this.config.get<string>('TENCENT_ASR_APP_ID')?.trim();
    const secretId = this.config.get<string>('TENCENT_ASR_SECRET_ID')?.trim();
    const secretKey = this.config.get<string>('TENCENT_ASR_SECRET_KEY')?.trim();
    if (!appId || !/^\d+$/.test(appId) || !secretId || !secretKey) {
      throw new ServiceUnavailableException('Tencent Cloud live ASR is not configured.');
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const locale = input.locale === 'en' || input.locale === 'ms' ? input.locale : 'zh';
    const query = new URLSearchParams({
      engine_model_type: `16k_${locale}`,
      expired: String(timestamp + 60),
      needvad: '1',
      nonce: String(randomInt(1, 2 ** 31)),
      secretid: secretId,
      timestamp: String(timestamp),
      voice_format: '1',
      voice_id: randomUUID(),
    });
    query.sort();
    const resource = `asr.cloud.tencent.com/asr/v2/${appId}?${query}`;
    const signature = createHmac('sha1', secretKey).update(resource).digest('base64');
    return { url: `wss://${resource}&signature=${encodeURIComponent(signature)}` };
  }

  async diagnose(input: Document) {
    const key = this.config.get<string>('PARTNER_AI_M2M_KEY');
    if (!key) throw new ServiceUnavailableException('AI diagnosis is not configured.');
    const baseUrl = this.config.get<string>('PARTNER_AI_BASE_URL') || 'https://fzapi.tonglian.chat';
    if (!['https://fzapi.tonglian.chat', 'https://test-fzapi.tonglian.chat'].includes(baseUrl)) {
      throw new ServiceUnavailableException('Invalid diagnosis provider configuration.');
    }
    const text = typeof input.text === 'string' ? input.text.trim() : '';
    const images = Array.isArray(input.images) ? input.images : [];
    if (text.length > 2000 || images.length > 1 || (!text && !images.length)) {
      throw new BadRequestException('Provide a description or one photo.');
    }
    const photos = images.map((item: unknown) => {
      const { mimeType, base64 } = document(item);
      if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
        throw new BadRequestException('Use a JPEG or PNG photo.');
      }
      mediaBytes(base64, maxImageBytes);
      return { mimeType, base64 };
    });
    const locale = input.locale === 'en' || input.locale === 'ms' ? input.locale : 'zh';
    const response = await postJson(`${baseUrl}/api/v1/partner/ai/diagnose`, {
      'Content-Type': contentType, Authorization: `Bearer ${key}`,
    }, JSON.stringify({ locale, text, ...(photos.length ? { images: photos } : {}), currency: 'MYR' }), true);
    const result = document(response.data ?? response);
    const diagnosis = document(result.diagnosis);
    if (typeof diagnosis.summary !== 'string' || !diagnosis.summary.trim()) {
      throw new BadGatewayException('The diagnosis provider returned an invalid result.');
    }
    return { diagnosisId: result.diagnosisId, diagnosis };
  }

  async transcribe(input: Document) {
    const secretId = this.config.get<string>('TENCENT_ASR_SECRET_ID');
    const secretKey = this.config.get<string>('TENCENT_ASR_SECRET_KEY');
    if (!secretId || !secretKey) {
      throw new ServiceUnavailableException('Tencent Cloud ASR is not configured.');
    }
    const { audioBase64, format } = input;
    if (typeof format !== 'string' || !['m4a', 'mp3', 'wav', 'aac', 'amr'].includes(format)) {
      throw new BadRequestException('Unsupported audio format.');
    }
    const language = input.locale === 'en' || input.locale === 'ms' ? input.locale : 'zh';
    const payload = JSON.stringify({
      ProjectId: 0, SubServiceType: 2, EngSerViceType: `16k_${language}`,
      SourceType: 1, VoiceFormat: format, UsrAudioKey: 'homfix',
      Data: audioBase64, DataLen: mediaBytes(audioBase64, maxAudioBytes),
    });
    const result = await postJson(`https://${asrHost}/`, asrHeaders(payload, secretId, secretKey), payload);
    const response = document(result.Response);
    if (response.Error || typeof response.Result !== 'string') {
      throw new BadGatewayException('Tencent Cloud could not transcribe the audio.');
    }
    return { text: response.Result };
  }
}
