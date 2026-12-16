import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui/app-bar';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Badge } from '@/components/ui/badge';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { PhotoField } from '@/components/ui/photo-field';
import { colors } from '@/constants/theme';
import { getApiErrorMessage } from '@/lib/api/client';
import { workerApi } from '@/lib/api/worker';
import { displayExpiryDate, normalizeExpiryDate, readExpiryDate } from '@/lib/credential-date';
import { formatDate } from '@/lib/format';
import { useLocalized } from '@/lib/i18n/use-localized';
import { parseMyKad } from '@/lib/mykad';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { toast } from '@/stores/toast';
import type { CertRecord, PageResult } from '@/types';

const inputProps = {
  mode: 'outlined' as const,
  outlineStyle: { borderRadius: 14 },
  outlineColor: colors.line,
  activeOutlineColor: colors.brand,
  style: { backgroundColor: colors.surface },
};

/** 师傅端「入驻与认证」：实名认证、CIDB 技能证书、个人保险，全部走后台审核。 */
export default function CredentialsScreen() {
  const role = usePreferencesStore((state) => state.activeRole);
  const { t, tl } = useLocalized();
  const queryClient = useQueryClient();
  const workerId = useAuthStore((state) => state.worker?.id);
  const profileGender = useAuthStore((state) => state.worker?.gender);
  const certsKey = ['certs', workerId, role] as const;

  const realNameQuery = useQuery({
    queryKey: ['real-name', role],
    queryFn: () => workerApi.realName(role),
  });
  const certsQuery = useQuery({
    queryKey: certsKey,
    queryFn: () => workerApi.certs(role),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const insuranceQuery = useQuery({
    queryKey: ['insurance', role],
    queryFn: () => workerApi.insurance(role),
  });

  const [realNameOpen, setRealNameOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [insuranceOpen, setInsuranceOpen] = useState(false);

  const [name, setName] = useState('');
  const [idType, setIdType] = useState<'mykad' | 'passport'>('mykad');
  const [idNumber, setIdNumber] = useState('');
  const [idPhotos, setIdPhotos] = useState<string[]>([]);
  const myKad = idType === 'mykad' ? parseMyKad(idNumber) : null;

  const [certKind, setCertKind] = useState<'cidb' | 'other'>('cidb');
  const [certName, setCertName] = useState('');
  const [certNumber, setCertNumber] = useState('');
  const [certValidUntil, setCertValidUntil] = useState('');
  const [certPhotos, setCertPhotos] = useState<string[]>([]);

  const [provider, setProvider] = useState('');
  const [policyNo, setPolicyNo] = useState('');
  const [coverage, setCoverage] = useState('');
  const [insuranceValidUntil, setInsuranceValidUntil] = useState('');
  const [insurancePhotos, setInsurancePhotos] = useState<string[]>([]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['real-name', role] });
    void queryClient.invalidateQueries({ queryKey: certsKey });
    void queryClient.invalidateQueries({ queryKey: ['insurance', role] });
  };

  const submitRealName = useMutation({
    mutationFn: () =>
      workerApi.submitRealName(role, {
        name,
        idType,
        idNumber: myKad?.number ?? idNumber,
        photos: idPhotos,
      }),
    onSuccess: () => {
      toast(t('realName.submitted'));
      setRealNameOpen(false);
      invalidate();
    },
    onError: (cause) => toast(getApiErrorMessage(cause)),
  });

  const submitCert = useMutation({
    mutationFn: (validUntil: string) =>
      workerApi.uploadCert({
        kind: certKind,
        name: certName,
        number: certNumber,
        validUntil,
        photos: certPhotos,
      }),
    onSuccess: (certificate) => {
      queryClient.setQueryData<PageResult<CertRecord>>(certsKey, (previous) => {
        const items = previous?.items ?? [];
        const existing = items.some((item) => item.id === certificate.id);
        return {
          items: [certificate, ...items.filter((item) => item.id !== certificate.id)],
          total: (previous?.total ?? 0) + (existing ? 0 : 1),
        };
      });
      toast(t('cert.uploaded'));
      setCertOpen(false);
      setCertName('');
      setCertNumber('');
      setCertValidUntil('');
      setCertPhotos([]);
      invalidate();
    },
    onError: (cause) => toast(getApiErrorMessage(cause)),
  });

  const submitInsurance = useMutation({
    mutationFn: (validUntil: string) =>
      workerApi.submitInsurance(role, {
        provider,
        policyNo,
        coverage,
        validUntil,
        photos: insurancePhotos,
      }),
    onSuccess: () => {
      toast(t('insurance.submitted'));
      setInsuranceOpen(false);
      invalidate();
    },
    onError: (cause) => toast(getApiErrorMessage(cause)),
  });

  const openRealName = () => {
    const current = realNameQuery.data;
    setName(current?.name ?? '');
    setIdType(current?.idType ?? 'mykad');
    setIdNumber('');
    setIdPhotos([]);
    setRealNameOpen(true);
  };

  const openInsurance = () => {
    const current = insuranceQuery.data;
    setProvider(current?.provider ?? '');
    setPolicyNo(current?.policyNo ?? '');
    setCoverage(current ? tl(current.coverage) : '');
    setInsuranceValidUntil(readExpiryDate(current?.validUntil));
    setInsurancePhotos([]);
    setInsuranceOpen(true);
  };

  const realName = realNameQuery.data;
  const insurance = insuranceQuery.data;
  const certs = certsQuery.data?.items ?? [];

  const statusTone = (status: string) =>
    status === 'verified' || status === 'approved' || status === 'uploaded'
      ? 'brand'
      : status === 'pending' || status === 'expiring'
        ? 'sun'
        : status === 'rejected'
          ? 'danger'
          : 'muted';

  return (
    <SafeAreaView className="flex-1 bg-steel-100" edges={['bottom']}>
      <AppBar title={t('credentials.title')} />
      <KeyboardScrollView
        contentContainerClassName="gap-4 px-5 pb-10 pt-3"
        refreshControl={
          <RefreshControl
            refreshing={certsQuery.isRefetching}
            onRefresh={() => void certsQuery.refetch()}
          />
        }
      >

        <AppText variant="body" tone="muted">
          {t('credentials.hint')}
        </AppText>

        <Card className="gap-2">
          <View className="flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <AppText variant="subtitle">{t('realName.title')}</AppText>
            <Badge
              label={t(`realName.${realName?.status ?? 'unverified'}`)}
              tone={statusTone(realName?.status ?? 'unverified')}
              size="md"
            />
          </View>
          {realName?.name ? (
            <AppText variant="body">
              {realName.name} · {realName.idType === 'passport' ? t('realName.passport') : t('realName.mykad')}
            </AppText>
          ) : (
            <AppText variant="caption" tone="muted">
              {t('credentials.realNameEmpty')}
            </AppText>
          )}
          {realName?.idNumber ? (
            <AppText variant="caption" tone="muted">
              {realName.idNumber}
            </AppText>
          ) : null}
          {realName?.verifiedAt ? (
            <AppText variant="caption" tone="brand">
              {t('realName.verifiedAt', { date: formatDate(realName.verifiedAt) })}
            </AppText>
          ) : null}
          {realName?.status === 'unverified' ? (
            <AppButton label={t('realName.cta')} variant="outline" onPress={openRealName} />
          ) : null}
        </Card>

        <Card className="gap-2">
          <View className="flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <AppText variant="subtitle">{t('cert.cidb')}</AppText>
            <Badge
              label={String(certs.filter((item) => item.kind === 'cidb').length)}
              tone="sky"
              size="md"
            />
          </View>
          {certs.length ? (
            certs.map((item) => (
              <View key={item.id} className="gap-1 border-t border-ink-100 pt-2">
                <View className="flex-row items-center justify-between gap-2">
                  <AppText variant="label" className="flex-1">
                    {tl(item.name)}
                  </AppText>
                  <Badge label={t(`cert.${item.status}`)} tone={statusTone(item.status)} />
                </View>
                <AppText variant="caption" tone="muted">
                  {t('cert.detail', {
                    number: item.number,
                    date: displayExpiryDate(item.validUntil) || t('credentials.dateMissing'),
                  })}
                </AppText>
              </View>
            ))
          ) : certsQuery.isPending ? (
            <LoadingBlock height={52} />
          ) : certsQuery.isError ? (
            <ErrorState
              message={getApiErrorMessage(certsQuery.error)}
              retryLabel={t('common.retry')}
              onRetry={() => void certsQuery.refetch()}
            />
          ) : (
            <AppText variant="caption" tone="muted">
              {t('credentials.certsEmpty')}
            </AppText>
          )}
          <View className="gap-2">
            <AppButton
              label={t('cert.uploadCidb')}
              variant="outline"
              compact
              tight
              onPress={() => {
                setCertKind('cidb');
                setCertOpen(true);
              }}
            />
            <AppButton
              label={t('cert.uploadOther')}
              variant="ghost"
              compact
              tight
              onPress={() => {
                setCertKind('other');
                setCertOpen(true);
              }}
            />
          </View>
        </Card>

        <Card className="gap-2">
          <View className="flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <AppText variant="subtitle">{t('insurance.title')}</AppText>
            <Badge
              label={t(`insurance.${insurance?.status ?? 'none'}`)}
              tone={statusTone(insurance?.status ?? 'none')}
              size="md"
            />
          </View>
          {insurance?.provider ? (
            <AppText variant="body">
              {insurance.provider} · {insurance.policyNo}
            </AppText>
          ) : (
            <AppText variant="caption" tone="muted">
              {t('credentials.insuranceEmpty')}
            </AppText>
          )}
          {insurance?.provider || insurance?.validUntil ? (
            <AppText variant="caption" tone="muted">
              {t('insurance.validUntil')}: {displayExpiryDate(insurance.validUntil) || t('credentials.dateMissing')}
            </AppText>
          ) : null}
          <AppButton
            label={insurance?.provider ? t('insurance.update') : t('insurance.submit')}
            variant="outline"
            onPress={openInsurance}
          />
        </Card>
      </KeyboardScrollView>

      <BottomSheet
        visible={realNameOpen}
        onDismiss={() => setRealNameOpen(false)}
        title={t('realName.title')}
        footer={
          <View className="gap-2 pb-2">
            <AppButton
              label={t('realName.submit')}
              loading={submitRealName.isPending}
              onPress={() => {
                if (!name.trim() || !idNumber.trim()) return toast(t('realName.required'));
                if (idType === 'mykad' && !myKad) return toast(t('realName.mykadInvalid'));
                if (myKad && profileGender && myKad.gender !== profileGender) {
                  return toast(t('realName.mykadMismatch'));
                }
                if (!idPhotos.length) return toast(t('credentials.idPhotoRequired'));
                submitRealName.mutate();
              }}
            />
          </View>
        }
      >
        <View className="gap-2">
          <TextInput
            {...inputProps}
            label={t('realName.name')}
            value={name}
            onChangeText={setName}
          />
          <View className="flex-row gap-2">
            {(['mykad', 'passport'] as const).map((type) => (
              <Pressable
                key={type}
                onPress={() => setIdType(type)}
                className={`flex-1 items-center rounded-xl border px-3 py-2.5 ${
                  idType === type ? 'border-brand-500 bg-brand-50' : 'border-ink-100 bg-white'
                }`}
              >
                <AppText variant="caption" tone={idType === type ? 'brand' : 'muted'}>
                  {t(`realName.${type}`)}
                </AppText>
              </Pressable>
            ))}
          </View>
          <TextInput
            {...inputProps}
            label={t(idType === 'mykad' ? 'realName.mykadNumber' : 'realName.idNumber')}
            inputMode={idType === 'mykad' ? 'numeric' : 'text'}
            autoCapitalize={idType === 'passport' ? 'characters' : 'none'}
            value={idNumber}
            onChangeText={setIdNumber}
          />
          {idType === 'mykad' ? (
            <AppText variant="caption" tone="muted">
              {myKad
                ? t('realName.mykadGender', { gender: t(`profileEditor.${myKad.gender}`) })
                : t('realName.mykadHint')}
            </AppText>
          ) : null}
          <PhotoField
            photos={idPhotos}
            onChange={setIdPhotos}
            label={t('realName.photos')}
            max={2}
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={certOpen}
        onDismiss={() => setCertOpen(false)}
        title={certKind === 'cidb' ? t('cert.cidb') : t('cert.other')}
        footer={
          <View className="gap-2 pb-2">
            <AppButton
              label={t('cert.submitUpload')}
              loading={submitCert.isPending}
              onPress={() => {
                if (!certName.trim() || !certNumber.trim() || !certValidUntil.trim())
                  return toast(t('cert.required'));
                const validUntil = normalizeExpiryDate(certValidUntil);
                if (!validUntil) return toast(t('credentials.invalidDate'));
                if (!certPhotos.length) return toast(t('credentials.certPhotoRequired'));
                submitCert.mutate(validUntil);
              }}
            />
          </View>
        }
      >
        <View className="gap-2">
          <TextInput
            {...inputProps}
            label={t('cert.name')}
            value={certName}
            onChangeText={setCertName}
          />
          <TextInput
            {...inputProps}
            label={t('cert.number')}
            value={certNumber}
            onChangeText={setCertNumber}
          />
          <TextInput
            {...inputProps}
            label={t('cert.validUntil')}
            placeholder="YYYY-MM-DD"
            value={certValidUntil}
            onChangeText={setCertValidUntil}
          />
          <PhotoField
            photos={certPhotos}
            onChange={setCertPhotos}
            label={t('cert.photos')}
            max={2}
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={insuranceOpen}
        onDismiss={() => setInsuranceOpen(false)}
        title={t('insurance.title')}
        footer={
          <View className="gap-2 pb-2">
            <AppButton
              label={insurance?.provider ? t('insurance.update') : t('insurance.submit')}
              loading={submitInsurance.isPending}
              onPress={() => {
                if (!provider.trim() || !policyNo.trim() || !coverage.trim())
                  return toast(t('insurance.required'));
                const validUntil = normalizeExpiryDate(insuranceValidUntil);
                if (insuranceValidUntil.trim() && !validUntil) return toast(t('credentials.invalidDate'));
                if (!insurancePhotos.length) return toast(t('credentials.policyPhotoRequired'));
                submitInsurance.mutate(validUntil);
              }}
            />
          </View>
        }
      >
        <View className="gap-2">
          <TextInput
            {...inputProps}
            label={t('insurance.provider')}
            value={provider}
            onChangeText={setProvider}
          />
          <TextInput
            {...inputProps}
            label={t('insurance.policyNo')}
            value={policyNo}
            onChangeText={setPolicyNo}
          />
          <TextInput
            {...inputProps}
            label={t('insurance.coverage')}
            value={coverage}
            onChangeText={setCoverage}
          />
          <TextInput
            {...inputProps}
            label={t('insurance.validUntil')}
            placeholder="YYYY-MM-DD"
            value={insuranceValidUntil}
            onChangeText={setInsuranceValidUntil}
          />
          <PhotoField
            photos={insurancePhotos}
            onChange={setInsurancePhotos}
            label={t('insurance.photos')}
            max={2}
          />
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
