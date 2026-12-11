import { document, strings } from '../mobile/mobile.utils';

export const SERVICE_OPTION_COUNT = 6;
export const SERVICE_OPTION_LENGTH = 12;
export const DEFAULT_URGENT_CALLOUT_FEE = 50;

export function serviceOptions(value: unknown): string[] {
  return [...new Set(strings(value).map((item) => item.trim()).filter(
    (item) => item && [...item].length <= SERVICE_OPTION_LENGTH,
  ))].slice(0, SERVICE_OPTION_COUNT);
}

export function configuredUrgentFee(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

export function readServiceWorkflow(value: unknown) {
  const details = document(value);
  return {
    urgentCalloutFee: configuredUrgentFee(details.urgentCalloutFee) ?? DEFAULT_URGENT_CALLOUT_FEE,
    inspectionItems: serviceOptions(details.inspectionItems),
    possibleProblems: serviceOptions(details.possibleProblems),
    quoteRecommendations: serviceOptions(details.quoteRecommendations),
  };
}

export function readOrderWorkflow(value: unknown, taskValue: unknown) {
  const order = document(value);
  const task = document(taskValue);
  const saved = document(order.serviceWorkflow);
  return {
    urgentCalloutFee: configuredUrgentFee(saved.urgentCalloutFee)
      ?? configuredUrgentFee(document(task.quote).urgentFee)
      ?? configuredUrgentFee(document(task.quoteDraft).urgentFee)
      ?? configuredUrgentFee(order.urgentFee)
      // Older bookings with an explicit urgent flag used the flat call-out fee.
      ?? (order.urgent === true ? DEFAULT_URGENT_CALLOUT_FEE : 0),
    inspectionItems: Array.isArray(saved.inspectionItems)
      ? serviceOptions(saved.inspectionItems) : undefined,
    quoteRecommendations: serviceOptions(saved.quoteRecommendations),
  };
}
