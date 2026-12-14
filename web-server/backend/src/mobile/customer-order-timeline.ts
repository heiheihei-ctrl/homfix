import { chineseDisplayText, document, records, text, type Document } from './mobile.utils';

function action(log: Document) {
  return chineseDisplayText(log.text);
}

export function customerOrderTimeline(details: Document, task: Document, technicianName: string | null): Document[] {
  const events = new Map<unknown, Document>();
  const add = (id: unknown, time: unknown, code: string, type = 'info', fields: Document = {}) => {
    events.set(id, { id, time, code, type, text: text(code), ...fields });
  };
  const survey = document(task.surveyArchive);
  const workerLogs = [...records(survey.logs), ...records(task.logs)];
  const workerActions = new Set(workerLogs.map(action));
  // Older jobs submitted quotes directly. In the survey flow, "quote" only saves a draft.
  const directQuote = !workerActions.has('submit-survey-quote') && !task.quoteDraft && !survey.quoteDraft;
  for (const log of workerLogs) {
    const name = log.actor || technicianName;
    const key = action(log);
    if (key === 'accept') add(log.id, log.at, 'worker_accepted', 'info', { name });
    if (key === 'checkin') add(log.id, log.at, 'worker_arrived');
    if (key === 'submit-survey-quote' || (key === 'quote' && directQuote)) add(log.id, log.at, 'worker_quote');
    if (key === 'complete' && (log.awaitingAcceptance === true ||
        (log.awaitingAcceptance == null && details.type !== 'renovation'))) {
      add(log.id, log.at, 'worker_finished', 'success');
    }
  }
  const checkin = document(survey.checkin ?? task.checkin);
  if (!workerActions.has('checkin') && (checkin.at || details.surveyCheckinAt)) {
    add('worker-arrived', checkin.at ?? details.surveyCheckinAt, 'worker_arrived');
  }
  const quote = document(task.quote ?? details.repairQuote);
  if (!workerActions.has('quote') && !workerActions.has('submit-survey-quote') && quote.submittedAt) {
    add('worker-quote', quote.submittedAt, 'worker_quote');
  }
  if (!workerActions.has('complete') && task.completedAt && task.phase === 'construction') {
    add('worker-finished', task.completedAt, 'worker_finished', 'success');
  }

  const additions = records(details.additions).filter((item) => Boolean(item.createdAt));
  for (const addition of additions) {
    add(`addition-${String(addition.id)}`, addition.createdAt, 'addition_requested', 'info', { name: addition.name });
  }
  const rejections = records(details.acceptanceRejections).filter((report) => Boolean(report.submittedAt));
  for (const report of rejections) {
    add(`rejection-${String(report.submittedAt)}`, report.submittedAt, 'work_rejected', 'warning');
  }
  const paymentLines = records(details.payments);
  const payments = paymentLines.filter((line) =>
    line.status === 'paid' && Number(line.amount) > 0 && Boolean(line.paidAt));
  for (const line of payments) {
    const id = String(line.id);
    let code = 'order_paid';
    if (id.startsWith('addition-')) code = 'addition_paid';
    else if (id === 'final') code = 'final_paid';
    else if (id === 'first' || id === 'deposit') code = 'repair_part_paid';
    else if (id === 'repair' || id === 'service') {
      const hasOtherCharges = paymentLines.some((other) =>
        other.id !== line.id && other.status !== 'skipped' && Number(other.amount) > 0);
      code = hasOtherCharges ? 'repair_part_paid' : 'repair_paid';
    }
    add(`paid-${id}`, line.paidAt, code, 'success', { amount: Number(line.amount) });
  }

  for (const log of records(details.logs)) {
    const key = action(log);
    const time = log.time ?? log.at;
    if ((key === 'approve_addition' && additions.length) ||
        (workerActions.has('accept') && /^派发(?:勘测|设计|施工|维修).*任务给 /.test(key))) continue;
    if (key === 'approve_quote') {
      add(log.id, time, log.actor === 'System' ? 'quote_auto_confirmed' : 'quote_approved', 'success');
    } else if (key === 'quote_auto_confirmed') {
      add(log.id, time, 'quote_auto_confirmed', 'success');
    } else if (key === 'reject_work') {
      if (!rejections.length) add(log.id, time, 'work_rejected', 'warning');
    } else {
      const receipt = log.receiptNo ?? /^Payment received \(([^)]+)\)$/.exec(key)?.[1];
      const isPayment = log.code === 'payment_received' || Boolean(receipt);
      if (!isPayment || !payments.some((line) => (receipt && line.receiptNo === receipt) || line.paidAt === time)) {
        events.set(log.id, { ...log, time });
      }
    }
  }
  if (quote.confirmedAt && ![...events.values()].some((event) =>
    event.code === 'quote_approved' || event.code === 'quote_auto_confirmed')) {
    add('quote-approved', quote.confirmedAt, details.quoteConfirmedAutomatically === true
      ? 'quote_auto_confirmed' : 'quote_approved', 'success');
  }
  return [...events.values()]
    .filter((event) => Number.isFinite(Date.parse(String(event.time))))
    .sort((first, second) => Date.parse(String(second.time)) - Date.parse(String(first.time)));
}
