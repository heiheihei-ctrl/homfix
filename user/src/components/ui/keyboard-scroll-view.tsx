import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Keyboard, Platform, ScrollView, TextInput, View, type ScrollViewProps } from 'react-native';

type Scroll = ComponentRef<typeof ScrollView>;

// Recheck after keyboard animation, field changes and dynamic form layout changes.
// Measure the actual viewport so adjustResize, sheet footers and iOS padding aren't counted twice.
export function KeyboardScrollView({ ref, children, ...props }: ScrollViewProps & { ref?: Ref<Scroll> }) {
  const scroll = useRef<Scroll>(null);
  useImperativeHandle(ref, () => scroll.current!, []);
  const [overlap, setOverlap] = useState(0);
  const dragging = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const reveal = useCallback(() => {
    if (Platform.OS === 'web') return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const keyboard = Keyboard.metrics();
      const field = TextInput.State.currentlyFocusedInput();
      const viewport = scroll.current?.getNativeScrollRef();
      const content = scroll.current?.getInnerViewRef();
      if (!keyboard || !field || !viewport || !content) return;
      field.measureLayout(content, (_, y, _width, height) => {
        viewport.measureInWindow((_x, top, _w, viewportHeight) => {
          if (!scroll.current || !Keyboard.isVisible() || field !== TextInput.State.currentlyFocusedInput()) return;
          const visible = Math.min(viewportHeight, keyboard.screenY - top);
          if (visible <= 0) return;
          setOverlap(Math.ceil(viewportHeight - visible));
          field.measureInWindow((_left, fieldTop) => {
            if (field !== TextInput.State.currentlyFocusedInput()) return;
            const gap = 12;
            const bottom = fieldTop + height;
            if (bottom > top + visible - gap) {
              scroll.current?.scrollTo({ y: Math.max(0, y + height + gap - visible), animated: true });
            } else if (fieldTop < top + gap) {
              scroll.current?.scrollTo({ y: Math.max(0, y - gap), animated: true });
            }
          });
        });
      }, () => {});
    }, 80);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', reveal);
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      clearTimeout(timer.current);
      setOverlap(0);
    });
    return () => {
      show.remove();
      hide.remove();
      clearTimeout(timer.current);
    };
  }, [reveal]);

  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      {...props}
      onFocus={(event) => { props.onFocus?.(event); reveal(); }}
      onTouchStart={(event) => { dragging.current = false; props.onTouchStart?.(event); }}
      onScrollBeginDrag={(event) => { dragging.current = true; props.onScrollBeginDrag?.(event); }}
      onTouchEnd={(event) => { props.onTouchEnd?.(event); if (!dragging.current) reveal(); }}
      onLayout={(event) => { props.onLayout?.(event); reveal(); }}
      onContentSizeChange={(w, h) => { props.onContentSizeChange?.(w, h); reveal(); }}
    >
      {children}
      {overlap > 0 ? <View style={{ height: overlap + 12 }} /> : null}
    </ScrollView>
  );
}
