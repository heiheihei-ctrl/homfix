import { StyleSheet } from 'react-native';

import { palette } from './personal-profile.styles';

const stepRadius = 12;
const connectorHeight = 2;

export const styles = StyleSheet.create({
  waiting: { borderWidth: 1, borderColor: '#BCC9D5', backgroundColor: '#E3EAF0' },
  waitingLabel: { color: palette.muted, fontSize: 14, fontWeight: '700' },
  track: { flexDirection: 'row', marginHorizontal: 12 },
  stage: { flex: 1, alignItems: 'center', gap: 7, zIndex: 1 },
  circle: {
    width: stepRadius * 2,
    height: stepRadius * 2,
    borderRadius: stepRadius,
    textAlign: 'center',
    lineHeight: stepRadius * 2,
    color: palette.muted,
    backgroundColor: palette.tint,
    fontSize: 12,
    overflow: 'hidden',
  },
  circleActive: { color: palette.white, backgroundColor: palette.teal },
  connectorTrack: {
    position: 'absolute',
    flexDirection: 'row',
    left: '16.666667%',
    right: '16.666667%',
    top: stepRadius - connectorHeight / 2,
    height: connectorHeight,
  },
  connector: {
    flex: 1,
    backgroundColor: palette.tint,
  },
  connectorActive: { backgroundColor: palette.teal },
  stageLabel: { fontSize: 12, color: palette.muted },
  stageActive: { fontSize: 12, color: palette.teal, fontWeight: '600' },
  iconTile: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: palette.tint,
  },
  textLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.tint,
  },
  digit: { color: palette.ink, fontSize: 20, fontWeight: '700' },
  codeInput: { ...StyleSheet.absoluteFill, color: 'transparent', backgroundColor: 'transparent' },
  invalid: { borderColor: palette.red, backgroundColor: palette.redSurface },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  countryCode: {
    paddingHorizontal: 20,
    minHeight: 46,
    lineHeight: 46,
    color: palette.ink,
    backgroundColor: palette.tint,
    borderRadius: 12,
    overflow: 'hidden',
  },
  verified: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#D9F4E6',
    color: '#186341',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
});
