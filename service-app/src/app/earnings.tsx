import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Dialog, Portal, TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { formatCurrency, formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';

export default function EarningsScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl, locale } = useLocalized();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['earnings', role], queryFn: () => workerApi.earnings(role) });
  const rows = query.data?.items ?? [];
  const withdrawable = query.data?.withdrawable ?? 0;
  const withdrawals = query.data?.withdrawals ?? [];
  const total = rows.reduce((sum, row) => sum + row.laborFee, 0);
  const settled = rows.filter((row) => row.settled).reduce((sum, row) => sum + row.laborFee, 0);

  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('');

  const withdraw = useMutation({
    mutationFn: () =>
      workerApi.withdraw({ amount: Number(amount.replace(/[^\d.]/g, '')) || 0, account }),
    onSuccess: () => {
      toast(t('withdraw.submitted'));
      setOpen(false);
      setAmount('');
      setAccount('');
      void queryClient.invalidateQueries({ queryKey: ['earnings', role] });
    },
    onError: (submitError) => toast(getApiErrorMessage(submitError)),
  });

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['top']}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10 pt-3">
        <AppText variant="display">{t('earnings.title')}</AppText>
        <View className="flex-row gap-3">
          <Card className="flex-1">
            <AppText variant="caption" tone="muted">
              {t('earnings.total')}
            </AppText>
            <AppText variant="title" className="mt-1">
              {formatCurrency(total, locale)}
            </AppText>
          </Card>
          <Card className="flex-1">
            <AppText variant="caption" tone="muted">
              {t('earnings.settled')}
            </AppText>
            <AppText variant="title" className="mt-1">
              {formatCurrency(settled, locale)}
            </AppText>
          </Card>
        </View>

        <Card className="gap-2">
          <View className="flex-row items-center justify-between">
            <AppText variant="caption" tone="muted">
              {t('withdraw.available')}
            </AppText>
            <AppText variant="title" tone="brand">
              {formatCurrency(withdrawable, locale)}
            </AppText>
          </View>
          <AppButton
            label={t('withdraw.action')}
            disabled={withdrawable <= 0}
            onPress={() => {
              setAmount(String(withdrawable));
              setOpen(true);
            }}
          />
        </Card>

        {withdrawals.length ? (
          <Card className="gap-2">
            <AppText variant="micro">{t('withdraw.history')}</AppText>
            {withdrawals.map((item) => (
              <View key={item.id} className="flex-row items-center justify-between gap-2">
                <View className="flex-1">
                  <AppText variant="body">{formatCurrency(item.amount, locale)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {formatDate(item.requestedAt, locale)}
                  </AppText>
                </View>
                <AppText
                  variant="caption"
                  tone={item.status === 'PAID' ? 'brand' : item.status === 'REJECTED' ? 'danger' : 'sun'}
                >
                  {t(`withdraw.status_${item.status}`)}
                </AppText>
              </View>
            ))}
          </Card>
        ) : null}

        {rows.length ? (
          rows.map((row) => (
            <Card key={row.id} className="gap-1">
              <View className="flex-row items-start justify-between gap-3">
                <View className="flex-1">
                  <AppText variant="subtitle">{tl(row.taskTitle)}</AppText>
                  <AppText variant="caption" tone="muted">
                    {row.orderNo} · {formatDate(row.date, locale)}
                  </AppText>
                </View>
                <AppText variant="subtitle" tone="brand">
                  {formatCurrency(row.laborFee, locale)}
                </AppText>
              </View>
              <AppText variant="caption" tone="muted">
                {row.settled ? t('earnings.settledRow') : t('earnings.pendingRow')}
              </AppText>
            </Card>
          ))
        ) : (
          <EmptyState icon="cash-outline" title={t('earnings.empty')} />
        )}
      </ScrollView>

      <Portal>
        <Dialog
          visible={open}
          onDismiss={() => setOpen(false)}
          style={{ borderRadius: 24, backgroundColor: '#FFFFFF' }}
        >
          <Dialog.Title>{t('withdraw.title')}</Dialog.Title>
          <Dialog.Content>
            <View className="gap-3">
              <TextInput
                mode="outlined"
                label={t('withdraw.amount')}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                left={<TextInput.Affix text="RM" />}
                outlineStyle={{ borderRadius: 14 }}
              />
              <TextInput
                mode="outlined"
                label={t('withdraw.account')}
                value={account}
                onChangeText={setAccount}
                outlineStyle={{ borderRadius: 14 }}
              />
              <AppText variant="caption" tone="muted">
                {t('withdraw.hint')}
              </AppText>
            </View>
          </Dialog.Content>
          <Dialog.Actions>
            <AppButton
              label={t('common.cancel')}
              variant="ghost"
              fullWidth={false}
              compact
              onPress={() => setOpen(false)}
            />
            <AppButton
              label={t('withdraw.submit')}
              fullWidth={false}
              compact
              loading={withdraw.isPending}
              onPress={() => withdraw.mutate()}
            />
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SafeAreaView>
  );
}
