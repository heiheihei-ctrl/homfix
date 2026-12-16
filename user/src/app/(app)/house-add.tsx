import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { TextInput, type TextInputProps } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthPrimaryButton } from '@/components/auth/auth-controls';
import { authColors } from '@/components/auth/login-styles';
import { CatalogHeader } from '@/components/catalog-ui';
import { AddressMatches, HouseAddressSearch } from '@/components/house-address-search';
import { AppButton } from '@/components/ui/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { AppText } from '@/components/ui/app-text';
import { ErrorState, LoadingBlock } from '@/components/ui/empty-state';
import { FormDialog } from '@/components/ui/form-dialog';
import { KeyboardScrollView } from '@/components/ui/keyboard-scroll-view';
import { useCreateHouse, useHouses, useUpdateHouse } from '@/hooks/queries/user';
import { getApiErrorMessage } from '@/lib/api/client';
import { chinaRegions } from '@/lib/china-regions';
import {
  addressRules,
  fixedHouseCity,
  houseCountries,
  houseCountry,
  malaysiaRegions,
  postalCodeIsValid,
  type HouseCountry,
} from '@/lib/house-address';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import type { House, HouseAddressSuggestion } from '@/types';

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
  const [picker, setPicker] = useState<'country' | 'region' | 'city'>();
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
  const [addressSearchOpen, setAddressSearchOpen] = useState(false);
  const [showMatches, setShowMatches] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState<HouseAddressSuggestion>();
  const selectAddress = (suggestion: HouseAddressSuggestion) => {
    const district = suggestion.district.replace(draft.state, '').replace(draft.city, '');
    const street = [district, suggestion.address, suggestion.name]
      .filter((part) => part && (!suggestion.address.includes(part) || part === suggestion.address))
      .join(' ');
    setDraft((previous) => ({ ...previous, addressLine: street }));
    setSelectedAddress(suggestion);
    setError(undefined);
    setShowMatches(false);
    setAddressSearchOpen(false);
  };
  const rules = addressRules[country];
  const fixedCity = fixedHouseCity(country, draft.state);
  const pending = create.isPending || update.isPending;
  const regionName = (region: string) =>
    t(`houses.malaysiaRegions.${region}`, { defaultValue: region });
  const field = (key: keyof typeof initialDraft) => ({
    value: draft[key],
    onChangeText: (value: string) => {
      setError(undefined);
      if (key === 'addressLine' || key === 'city' || key === 'state') {
        setSelectedAddress(undefined);
        setShowMatches(key === 'addressLine');
      }
      setDraft((previous) => ({ ...previous, [key]: value }));
    },
  });
  const selectCountry = (value: HouseCountry) => {
    setPicker(undefined);
    if (country === value) return;
    setCountry(value);
    setSelectedAddress(undefined);
    setShowMatches(false);
    setError(undefined);
    setDraft((previous) => ({ ...previous, city: '', state: '', postcode: '' }));
  };

  const chinaRegionNames = Object.keys(chinaRegions);
  const chinaRegion = chinaRegionNames.find(
    (name) =>
      name === draft.state ||
      name.replace(/省$|市$|维吾尔自治区$|回族自治区$|壮族自治区$|自治区$/, '') === draft.state,
  );
  const cityOptions = chinaRegion ? chinaRegions[chinaRegion] : [];
  const regionOptions =
    country === 'CN'
      ? [...new Set([...chinaRegionNames, ...(draft.state ? [draft.state] : [])])]
      : malaysiaRegions;
  const optionValues =
    picker === 'country'
      ? houseCountries
      : picker === 'city'
        ? [...new Set([...cityOptions, ...(draft.city ? [draft.city] : [])])]
        : regionOptions;
  const selectOption = (value: string) => {
    setPicker(undefined);
    if (picker === 'country') {
      const choice = houseCountries.find((code) => code === value);
      if (choice) selectCountry(choice);
    } else if (picker === 'city') {
      field('city').onChangeText(value);
    } else if (country === 'CN' && value !== draft.state) {
      const cities = chinaRegions[value] ?? [];
      setSelectedAddress(undefined);
      setShowMatches(false);
      setError(undefined);
      setDraft((previous) => ({
        ...previous,
        state: value,
        city: value === chinaRegion ? previous.city : cities.length === 1 ? cities[0] : '',
      }));
    } else {
      field('state').onChangeText(value);
      if (fixedCity && value !== draft.state) field('city').onChangeText('');
    }
  };

  const save = () => {
    if (pending) return;
    const { addressLine, unit, state, postcode, label, contactName, phone } = draft;
    const city = fixedCity ?? draft.city.trim();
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
      ...(selectedAddress && {
        latitude: selectedAddress.latitude,
        longitude: selectedAddress.longitude,
      }),
      countryCode: country,
      streetAddress: addressLine.trim(),
      unit: unit.trim(),
      addressLine: [unit.trim(), addressLine.trim()].filter(Boolean).join(', '),
      city,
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
      <KeyboardScrollView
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
          {rules.region ? (
            <PickerField
              label={t(`houses.${rules.region}`)}
              value={
                draft.state
                  ? country === 'CN'
                    ? draft.state
                    : regionName(draft.state)
                  : t(country === 'CN' ? 'houses.chooseChinaRegion' : 'houses.chooseRegion')
              }
              onPress={() => setPicker('region')}
            />
          ) : null}
          {country === 'CN' ? (
            <PickerField
              label={t('houses.city')}
              value={draft.city || t('houses.chooseCity')}
              onPress={() => setPicker(draft.state ? 'city' : 'region')}
            />
          ) : country === 'MY' && !fixedCity ? (
            <HouseField {...field('city')} label={t('houses.city')} />
          ) : null}
          <HouseField
            {...field('addressLine')}
            label={t('houses.streetAddress')}
            autoComplete="street-address"
          />
          {country === 'CN' ? (
            <>
              {draft.city && showMatches && !addressSearchOpen ? (
                <AddressMatches
                  city={draft.city}
                  keywords={draft.addressLine}
                  onSelect={selectAddress}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (draft.city) setAddressSearchOpen(true);
                  else setPicker(draft.state ? 'city' : 'region');
                }}
                className="flex-row items-center gap-2 self-start py-2"
              >
                <AppIcon name="magnify" color={authColors.teal} size={18} />
                <AppText variant="label" style={{ color: authColors.teal }}>
                  {t('houses.searchAddress')}
                </AppText>
              </Pressable>
            </>
          ) : null}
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
      </KeyboardScrollView>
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
      {addressSearchOpen ? (
        <HouseAddressSearch
          city={draft.city}
          keywords={draft.addressLine}
          onClose={() => setAddressSearchOpen(false)}
          onSelect={selectAddress}
        />
      ) : null}
      {picker && (
        <FormDialog
          visible
          onDismiss={() => setPicker(undefined)}
          title={t(
            picker === 'country'
              ? 'houses.country'
              : picker === 'city'
                ? 'houses.city'
                : country === 'CN'
                  ? 'houses.chinaRegion'
                  : 'houses.malaysiaRegion',
          )}
        >
          {optionValues.map((value) => (
            <AppButton
              key={value}
              variant="ghost"
              label={
                picker === 'country'
                  ? t(`houses.countryNames.${value}`)
                  : picker === 'region' && country === 'MY'
                    ? regionName(value)
                    : value
              }
              onPress={() => selectOption(value)}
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
