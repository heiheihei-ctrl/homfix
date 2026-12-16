export function firstPaymentReceived(payments: { status?: unknown; id?: unknown; amount?: unknown }[]) {
  return payments.some(line => line.status === 'paid' && Number(line.amount) > 0 &&
    ['service', 'repair', 'first', 'deposit'].includes(String(line.id)));
}

// Cancellation replaces mobile.state. Reconstruct the last reached repair step from persisted evidence.
export function cancelledRepairStep(input: {
  paidFirst: boolean;
  confirmed: boolean;
  submitted: boolean;
  construction: boolean;
  finished: boolean;
  rectification: boolean;
}) {
  if (input.rectification) return 6;
  if (input.finished) return 5;
  if (input.construction || input.paidFirst) return 4;
  if (input.confirmed) return 3;
  return input.submitted ? 2 : 1;
}
