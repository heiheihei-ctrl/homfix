import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/ui/app-icon';
import { api, getApiErrorMessage } from '@/lib/api/client';

import { Button } from './personal-profile-controls';
import { styles } from './personal-profile.styles';

interface PayoutSummary {
  bank: string;
  last4: string;
}

const path = '/worker/payout-account';

export function usePayoutAccount(accountId?: string) {
  return useQuery({
    queryKey: ['worker-payout', accountId],
    queryFn: async () => (await api.get<PayoutSummary | null>(path)).data,
    enabled: Boolean(accountId),
  });
}

export function PayoutAccountCard({ accountId, onNumberFocus }: {
  accountId: string;
  onNumberFocus?: (focused: boolean) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const queryKey = ['worker-payout', accountId];
  const account = usePayoutAccount(accountId);
  const save = useMutation({
    mutationFn: async () => (await api.put<PayoutSummary>(path, { bank, number })).data,
    onSuccess: (summary) => {
      client.setQueryData(queryKey, summary);
      setBank('');
      setNumber('');
      setEditing(false);
    },
  });
  const valid = bank.trim().length > 0 && /^\d{8,34}$/.test(number.replace(/[\s-]/g, ''));

  if (account.isError) {
    return (
      <View style={styles.card}>
        <Text style={styles.label}>{t('payoutAccount.title')}</Text>
        <Text style={styles.notice}>{getApiErrorMessage(account.error)}</Text>
        <Button outline label={t('common.retry')} onPress={() => void account.refetch()} />
      </View>
    );
  }

  if (account.isPending) return null;

  if (account.data && !editing) {
    const summary = account.data;
    return (
      <View style={styles.card}>
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 gap-2">
            <Text style={styles.label}>{t('payoutAccount.title')}</Text>
            <Text style={styles.hint}>
              {summary.bank} · •••• {summary.last4}
            </Text>
          </View>
          <Pressable
            className="h-11 w-11 items-center justify-center"
            accessibilityRole="button"
            accessibilityLabel={t('payoutAccount.edit')}
            onPress={() => {
              setBank(summary.bank);
              setEditing(true);
            }}
          >
            <AppIcon name="pencil-outline" />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t('payoutAccount.title')}</Text>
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
          onFocus={() => onNumberFocus?.(true)}
          onBlur={() => onNumberFocus?.(false)}
          autoComplete="off"
          maxLength={42}
          style={styles.input}
        />
      </View>
      {save.isError ? (
        <Text accessibilityRole="alert" style={styles.notice}>
          {getApiErrorMessage(save.error)}
        </Text>
      ) : null}
      <Button
        outline
        label={t(save.isPending ? 'profileEditor.working' : 'payoutAccount.save')}
        disabled={save.isPending || !valid}
        onPress={() => save.mutate()}
      />
      {editing ? (
        <Button
          outline
          label={t('common.cancel')}
          disabled={save.isPending}
          onPress={() => {
            save.reset();
            setNumber('');
            setEditing(false);
          }}
        />
      ) : null}
    </View>
  );
}
