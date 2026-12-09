import { useTranslation } from 'react-i18next';

import { AccountPill } from '@/components/account-cards';
import type { Contract } from '@/types';

const statusTones = { signed: 'success', pending: 'warning', archived: 'muted' } as const;

export function ContractStatusPill({ status }: { status: Contract['status'] }) {
  const { t } = useTranslation();
  return <AccountPill label={t(`contracts.${status}`)} tone={statusTones[status]} />;
}
