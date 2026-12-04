import { useCallback, useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';

import { ArrivalMapFrame } from '@/components/order/arrival-map-frame';
import {
  arrivalMapMessage,
  arrivalMapPage,
  type ArrivalMapProps,
} from '@/lib/navigation/arrival-map';

export function ArrivalMap({ position, destination, label }: ArrivalMapProps) {
  const map = useRef<WebView<object>>(null);
  const page = arrivalMapPage();
  const origin = page.origin;
  const update = useCallback(() => {
    const message = JSON.stringify(arrivalMapMessage({ position, destination, label }));
    map.current?.injectJavaScript(
      'window.postMessage(' + message + ', ' + JSON.stringify(origin) + '); true;',
    );
  }, [position, destination, label, origin]);
  useEffect(update, [update]);

  return (
    <ArrivalMapFrame>
      <WebView<object>
        ref={map}
        source={{ uri: page.href }}
        onLoad={update}
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={(request) => request.url === page.href}
        setSupportMultipleWindows={false}
        thirdPartyCookiesEnabled={false}
        nestedScrollEnabled
        accessibilityLabel={label}
      />
    </ArrivalMapFrame>
  );
}
