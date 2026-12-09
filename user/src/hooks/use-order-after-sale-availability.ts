import { useEffect, useState } from 'react';

import { canRequestOrderAfterSale } from '@/lib/orders';
import type { Order } from '@/types';

const MAX_TIMEOUT_MS = 2_147_483_647;

export function useOrderAfterSaleAvailability(order?: Order): boolean {
  const [tick, setTick] = useState(0);
  const deadline = Date.parse(order?.warrantyUntil ?? '');
  const available = canRequestOrderAfterSale(order);

  useEffect(() => {
    if (!available) return;
    const delay = Math.max(0, Math.min(MAX_TIMEOUT_MS, deadline - Date.now()));
    const timer = setTimeout(() => setTick(tick + 1), delay);
    return () => clearTimeout(timer);
  }, [available, deadline, tick]);

  return available;
}
