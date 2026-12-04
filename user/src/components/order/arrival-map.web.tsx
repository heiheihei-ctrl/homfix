import { useCallback, useEffect, useRef } from 'react';

import { ArrivalMapFrame } from '@/components/order/arrival-map-frame';
import {
  arrivalMapMessage,
  arrivalMapPage,
  type ArrivalMapProps,
} from '@/lib/navigation/arrival-map';

export function ArrivalMap({ position, destination, label }: ArrivalMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const page = arrivalMapPage();
  const origin = page.origin;
  const update = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      arrivalMapMessage({ position, destination, label }),
      origin,
    );
  }, [position, destination, label, origin]);
  useEffect(update, [update]);

  return (
    <ArrivalMapFrame>
      <iframe
        ref={frame}
        src={page.href}
        onLoad={update}
        title={label}
        style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
        sandbox="allow-scripts allow-same-origin"
      />
    </ArrivalMapFrame>
  );
}
