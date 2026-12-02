import { document, records, type Document } from './mobile.utils';
import { readPaymentNodes } from '../services/service-payment-nodes';

export function orderPaymentNodes(details: Document) {
  return readPaymentNodes(details.paymentPlan, details.type === 'renovation' ? 'RENOVATION' : 'REPAIR');
}

export function releasePayment(details: Document, id: 'first' | 'material' | 'final'): boolean {
  const lines = records(details.payments);
  details.payments = lines.map((line) =>
    line.id === id && line.status === 'scheduled' ? { ...line, status: 'pending' } : line,
  );
  return records(details.payments).some((line) =>
    line.id === id && line.status === 'pending' && Number(line.amount) > 0,
  );
}

export function hasPendingPayment(details: unknown): boolean {
  return records(document(details).payments).some((line) =>
    line.status === 'pending' && Number(line.amount) > 0,
  );
}
