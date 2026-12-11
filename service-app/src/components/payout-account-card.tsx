import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { api, getApiErrorMessage } from '@/lib/api/client';

import { Button } from './personal-profile-controls';
import { styles } from './personal-profile.styles';

interface PayoutSummary {
  bank: string;
  last4: string;
}

export function PayoutAccountCard({ accountId }: { accountId: string }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const queryKey = ['worker-payout', accountId];
  const path = '/worker/payout-account';
  const account = useQuery({
    queryKey,
    queryFn: async () => (await api.get<PayoutSummary | null>(path)).data,
  });
  const save = useMutation({
    mutationFn: async () => (await api.put<PayoutSummary>(path, { bank, number })).data,
    onSuccess: (summary) => {
      client.setQueryData(queryKey, summary);
      setBank('');
      setNumber('');
    },
  });
  const valid = bank.trim().length > 0 && /^\d{8,34}$/.test(number.replace(/[\s-]/g, ''));

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t('payoutAccount.title')}</Text>
      <Text style={styles.hint}>{t('payoutAccount.hint')}</Text>
      {account.data ? (
        <Text style={styles.hint}>{account.data.bank} · •••• {account.data.last4}</Text>
      ) : null}
      {account.isError ? <Text style={styles.notice}>{getApiErrorMessage(account.error)}</Text> : null}
      <View style={styles.field}>
        <Text style={styles.label}>{t('payoutAccount.bank')}</Text>
        <TextInput
          accessibilityLabel={t('payoutAccount.bank')}
          value={bank}
          onChangeText={setBank}
          editable={!save.isPending}
          maxLength={100}
          style={styles.input}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>{t('payoutAccount.number')}</Text>
        <TextInput
          accessibilityLabel={t('payoutAccount.number')}
          value={number}
          onChangeText={setNumber}
          editable={!save.isPending}
          keyboardType="number-pad"
          autoComplete="off"
          maxLength={42}
          style={styles.input}
        />
      </View>
      {save.isError ? (
        <Text accessibilityRole="alert" style={styles.notice}>{getApiErrorMessage(save.error)}</Text>
      ) : null}
      <Button
        outline
        label={t(save.isPending ? 'profileEditor.working' : 'payoutAccount.save')}
        disabled={save.isPending || !valid}
        onPress={() => save.mutate()}
      />
    </View>
  );
}
