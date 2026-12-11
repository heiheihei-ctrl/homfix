import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { TextInput, type TextInputProps } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { FormDialog } from '@/components/ui/form-dialog';
import { useCreateHouse, useHouses, useUpdateHouse } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import {
  addressRules,
  houseCountries,
  houseCountry,
  malaysiaRegions,
  postalCodeIsValid,
  type HouseCountry,
} from '@/lib/house-address';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import type { House } from '@/types';

const initialDraft = {
  addressLine: '',
  unit: '',
  postcode: '',
  city: '',
  state: '',
  label: '',
  contactName: '',
  phone: '',
};

function HouseField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="gap-1.5">
      <AppText variant="label">{label}</AppText>
      <TextInput
        {...props}
        accessibilityLabel={label}
        mode="outlined"
        dense
        outlineStyle={{ borderRadius: 12 }}
        outlineColor={authColors.line}
        activeOutlineColor={authColors.teal}
        style={{ backgroundColor: authColors.white }}
      />
    </View>
  );
}

export default function AddHouseScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { serviceId, houseId } = useLocalSearchParams<{ serviceId?: string; houseId?: string }>();
  const houses = useHouses();
  const house = houses.data?.items.find((item) => item.id === houseId);
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.houses);
  };
  if (houseId && !house) {
    return (
      <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
        <CatalogHeader title={t('houses.edit')} onBack={back} />
        <View className="p-4">
          {houses.isLoading ? (
            <LoadingBlock height={100} />
          ) : (
            <ErrorState
              message={t(houses.isError ? 'errors.server' : 'houses.notFound')}
              retryLabel={t(houses.isError ? 'common.retry' : 'common.back')}
              onRetry={houses.isError ? () => void houses.refetch() : back}
            />
          )}
        </View>
      </View>
    );
  }
  return (
    <HouseForm
      key={house?.id ?? 'new'}
      house={house}
      serviceId={serviceId}
      isFirstHouse={houses.data?.items.length === 0}
      onBack={back}
    />
  );
}

function HouseForm({
  house,
  serviceId,
  isFirstHouse,
  onBack,
}: {
  house?: House;
  serviceId?: string;
  isFirstHouse: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const create = useCreateHouse();
  const update = useUpdateHouse();
  const [country, setCountry] = useState(() => houseCountry(house));
  const [picker, setPicker] = useState<'country' | 'region'>();
  const [draft, setDraft] = useState(() =>
    house
      ? {
          addressLine: house.streetAddress ?? house.addressLine,
          unit: house.unit ?? '',
          postcode: house.postcode ?? '',
          city: house.city ?? '',
          state: house.state ?? '',
          label: house.label ?? '',
          contactName: house.contactName ?? '',
          phone: house.phone ?? '',
        }
      : initialDraft,
  );
  const [error, setError] = useState<string>();
  const rules = addressRules[country];
  const pending = create.isPending || update.isPending;
  const regionName = (region: string) =>
    t(`houses.malaysiaRegions.${region}`, { defaultValue: region });
  const field = (key: keyof typeof initialDraft) => ({
    value: draft[key],
    onChangeText: (value: string) => {
      setError(undefined);
      setDraft((previous) => ({ ...previous, [key]: value }));
    },
  });
  const selectCountry = (value: HouseCountry) => {
    setPicker(undefined);
    if (country === value) return;
    setCountry(value);
    setError(undefined);
    setDraft((previous) => ({ ...previous, city: '', state: '', postcode: '' }));
  };

  const save = () => {
    if (pending) return;
    const { addressLine, unit, city, state, postcode, label, contactName, phone } = draft;
    const location = country === 'SG' ? [] : [city, state];
    if (![addressLine, contactName, phone, ...location].every((value) => value.trim())) {
      setError(t('houses.required'));
      return;
    }
    const postal = postcode.trim();
    const unchangedPostcode =
      house && country === houseCountry(house) && postal === house.postcode?.trim();
    if (!unchangedPostcode && !postalCodeIsValid(country, postal)) {
      setError(t('houses.invalidPostcode', { count: rules.postalLength }));
      return;
    }
    setError(undefined);
    const address = {
      countryCode: country,
      streetAddress: addressLine.trim(),
      unit: unit.trim(),
      addressLine: [unit.trim(), addressLine.trim()].filter(Boolean).join(', '),
      city: country === 'SG' ? 'Singapore' : city.trim(),
      state: country === 'SG' ? '' : state.trim(),
      postcode: postal,
      label: label.trim() || t('houses.defaultLabel'),
      contactName: contactName.trim(),
      phone: phone.trim(),
    };
    const callbacks = {
      onSuccess: (saved: House) => {
        toast(t(house ? 'houses.updated' : 'houses.added'));
        if (serviceId) router.dismissTo(routes.booking(serviceId, saved.id));
        else onBack();
      },
      onError: (cause: unknown) => setError(getApiErrorMessage(cause)),
    };
    if (house) update.mutate({ id: house.id, patch: address }, callbacks);
    else create.mutate({ ...address, isDefault: isFirstHouse }, callbacks);
  };

  return (
    <View className="flex-1" style={{ backgroundColor: authColors.backdrop }}>
      <CatalogHeader title={t(house ? 'houses.edit' : 'houses.add')} onBack={onBack} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
      >
        <View className="gap-3 rounded-3xl bg-white p-4">
          <AppText variant="caption" style={{ color: authColors.muted }}>
            {t('houses.formHint')}
          </AppText>
          <PickerField
            label={t('houses.country')}
            value={t(`houses.countryNames.${country}`)}
            onPress={() => setPicker('country')}
          />
          {rules.region &&
            (country === 'MY' ? (
              <PickerField
                label={t(`houses.${rules.region}`)}
                value={draft.state ? regionName(draft.state) : t('houses.chooseRegion')}
                onPress={() => setPicker('region')}
              />
            ) : (
              <HouseField {...field('state')} label={t(`houses.${rules.region}`)} />
            ))}
          {country !== 'SG' && <HouseField {...field('city')} label={t('houses.city')} />}
          <HouseField
            {...field('addressLine')}
            label={t('houses.streetAddress')}
            autoComplete="street-address"
          />
          <HouseField {...field('unit')} label={t('houses.addressUnit')} />
          <HouseField
            {...field('postcode')}
            label={t(rules.postalRequired ? 'houses.postcode' : 'houses.optionalPostcode')}
            autoComplete="postal-code"
            keyboardType="number-pad"
          />
          <HouseField {...field('label')} label={t('houses.optionalLabel')} />
          <HouseField
            {...field('contactName')}
            label={t('booking.contactName')}
            autoComplete="name"
          />
          <HouseField
            {...field('phone')}
            label={t('booking.contactPhone')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          {error ? (
            <AppText accessibilityRole="alert" style={{ color: authColors.error }}>
              {error}
            </AppText>
          ) : null}
        </View>
      </ScrollView>
      <View
        className="border-t bg-white px-4 pt-3"
        style={{ borderColor: authColors.tint, paddingBottom: insets.bottom + 12 }}
      >
        <AuthPrimaryButton
          label={t(serviceId ? 'houses.saveAndUse' : 'houses.save')}
          disabled={pending}
          onPress={save}
        />
      </View>
      {picker && (
        <FormDialog
          visible
          onDismiss={() => setPicker(undefined)}
          title={t(picker === 'country' ? 'houses.country' : 'houses.malaysiaRegion')}
        >
          {picker === 'country'
            ? houseCountries.map((code) => (
                <AppButton
                  key={code}
                  variant="ghost"
                  label={t(`houses.countryNames.${code}`)}
                  onPress={() => selectCountry(code)}
                />
              ))
            : malaysiaRegions.map((region) => (
                <AppButton
                  key={region}
                  variant="ghost"
                  label={regionName(region)}
                  onPress={() => {
                    field('state').onChangeText(region);
                    setPicker(undefined);
                  }}
                />
              ))}
        </FormDialog>
      )}
    </View>
  );
}

function PickerField({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  return (
    <View className="gap-1.5">
      <AppText variant="label">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        onPress={onPress}
        className="min-h-[46px] flex-row items-center justify-between rounded-xl border px-3"
        style={{ borderColor: authColors.line }}
      >
        <AppText>{value}</AppText>
        <AppIcon name="chevron-down" size={20} color={authColors.teal} />
      </Pressable>
    </View>
  );
}
