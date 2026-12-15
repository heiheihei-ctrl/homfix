import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WebView } from 'react-native-webview';

import { authColors } from '@/components/auth/login-styles';
import { AppText } from '@/components/ui/app-text';
import { arrivalMapPage, toAmapCoordinates } from '@/lib/navigation/arrival-map';
import type { HouseAddressSuggestion } from '@/types';

interface Props {
  city: string;
  keywords: string;
  onResults: (items: HouseAddressSuggestion[]) => void;
}

// Use the site's existing JS SDK and security proxy. No web-service key in the app.
export function lookupScript(city: string, keywords: string) {
  return `
    (function () {
      const send = data => window.ReactNativeWebView.postMessage(JSON.stringify(data));
      if (!window.AMap) return send(null);
      AMap.plugin('AMap.AutoComplete', function () {
        const search = new AMap.AutoComplete({
          city: ${JSON.stringify(city)}, citylimit: true, datatype: 'poi'
        });
        search.search(${JSON.stringify(keywords)}, function (status, result) {
          if (status === 'no_data') return send([]);
          if (status !== 'complete' || !Array.isArray(result.tips)) return send(null);
          send(result.tips.filter(tip => tip.location && tip.name).slice(0, 6).map(tip => ({
            name: tip.name, address: tip.address, district: tip.district,
            latitude: tip.location.lat, longitude: tip.location.lng
          })));
        });
      });
    })(); true;
  `;
}

function readResults(data: string): HouseAddressSuggestion[] {
  const items = JSON.parse(data);
  if (!Array.isArray(items)) throw new Error('Address lookup failed');
  return items.slice(0, 6).flatMap(({ name, district, address, latitude, longitude }) => {
    if (typeof name !== 'string' || !name.trim() || !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return [];
    // The house API stores device coordinates, not the SDK's GCJ-02 positions.
    const point = { latitude, longitude };
    for (let i = 0; i < 3; i++) {
      const projected = toAmapCoordinates(point);
      point.latitude += latitude - projected.latitude;
      point.longitude += longitude - projected.longitude;
    }
    return [{
      name: name.trim(),
      district: typeof district === 'string' ? district.trim() : '',
      address: typeof address === 'string' ? address.trim() : '',
      ...point,
    }];
  });
}

export function AddressMapLookup({ city, keywords, onResults }: Props) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const page = arrivalMapPage();
  useEffect(() => {
    const timer = setTimeout(() => setFailed(true), 15000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <AppText variant="caption" className="p-3" style={{ color: authColors.muted }}>
        {t(failed ? 'houses.searchError' : 'houses.searching')}
      </AppText>
      {!failed && (
        <WebView
          containerStyle={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
          source={{ uri: page.href }}
          originWhitelist={[page.origin]}
          onShouldStartLoadWithRequest={(request) => request.url === page.href}
          setSupportMultipleWindows={false}
          thirdPartyCookiesEnabled={false}
          injectedJavaScript={lookupScript(city, keywords)}
          onError={() => setFailed(true)}
          onMessage={({ nativeEvent }) => {
            if (nativeEvent.url !== page.href) return;
            try {
              onResults(readResults(nativeEvent.data));
            } catch {
              setFailed(true);
            }
          }}
        />
      )}
    </>
  );
}
