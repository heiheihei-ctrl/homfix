import i18n from '@/lib/i18n';

/**
 * The worker API returns a machine code alongside the message so the client can
 * translate it. Keeps error copy out of the backend.
 */
const ERROR_KEY_BY_CODE: Record<string, string> = {
  worker_location_required: 'dispatch.locationRequired',
  worker_bank_required: 'payoutAccount.required',
  worker_bank_invalid: 'payoutAccount.invalid',
  training_required: 'actions.blockedTraining',
  training_exam_unavailable: 'learn.finishBeforeExam',
  not_pending: 'actions.alreadyDone',
  checkin_location: 'checkin.needLocation',
  arrival_required: 'arrival.required',
  checkin_photo: 'checkin.needPhoto',
  complete_after_photo: 'complete.gapsAfter',
  complete_design: 'complete.gapsDesign',
  complete_survey: 'complete.gapsSurvey',
  invalid_quote: 'quote.invalid',
  labor_too_low: 'quote.laborTooLow',
  survey_required: 'survey.required',
  addition_required: 'addition.required',
  unable_required: 'unable.required',
  material_required: 'mainMaterial.required',
  log_required: 'log.required',
  cert_required: 'cert.required',
  realname_required: 'realName.required',
  worker_realname_required: 'realName.acceptRequired',
  insurance_required: 'insurance.required',
  exam_incomplete: 'exam.required',
  grab_skill_mismatch: 'grab.skillMismatch',
};

export function translateErrorCode(code?: string): string | null {
  if (!code) return null;
  const key = ERROR_KEY_BY_CODE[code];
  return key ? i18n.t(key) : null;
}
