import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/app-icon';
import { formatDateTime } from '@/lib/format';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import { useAcknowledgeReminder, usePendingReminders } from '@/hooks/queries/user';
import { buildCallUrl } from '@/lib/navigation/maps';

export function VisitReminderDialog() {
  const router = useRouter();
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const query = usePendingReminders(true);
  const ack = useAcknowledgeReminder();
  const reminder = query.data?.items?.find((item) => !dismissed.includes(item.id));
  if (!reminder) return null;
  const { snapshot } = reminder;
  const dismiss = () => setDismissed((ids) => [...ids, reminder.id]);
  const canClose = reminder.maskClosable && !reminder.requireConfirm && !ack.isPending;
  const orderId = reminder.orderNo || snapshot.orderNo;
  const actions = [
    { key: 'view_order', label: t('reminders.viewOrder'), enabled: Boolean(orderId), run: () => router.push(routes.order(orderId)) },
        { key: 'contact', label: t('reminders.contact'), enabled: Boolean(snapshot.technicianPhone), run: () => {
      void Linking.openURL(buildCallUrl(snapshot.technicianPhone)).catch(() => toast(t('support.unavailable')));
    } },
    { key: 'contact_platform', label: t('support.title'), enabled: true, run: () => router.push(routes.support) },
  ].filter((action) => action.enabled && reminder.buttons.includes(action.key));
  const acknowledge = (next?: () => void) => {
    ack.mutate(reminder.id, { onSuccess: () => {
      dismiss();
      next?.();
    } });
  };
  const isPopup = reminder.displayModes.includes('popup');
  const content = (
    <ScrollView contentContainerStyle={styles.content} bounces={false}>
      <View style={styles.icon}><AppIcon name="bell-outline" size={28} color="#007989" /></View>
      <Text accessibilityRole="header" style={styles.title}>{reminder.title}</Text>
      <Text style={styles.subtitle}>{t('reminders.visitHint')}</Text>
      <View style={styles.details}>
        {[
          ['service', snapshot.serviceName],
          ['technician', snapshot.technicianName],
          ['time', formatDateTime(snapshot.scheduledAt || reminder.scheduledFor)],
          ['order', reminder.orderNo || snapshot.orderNo],
        ].filter(([, value]) => Boolean(value)).map(([key, value]) => (
          <View key={key} style={styles.row}><Text style={styles.label}>{t(`reminders.${key}`)}</Text><Text style={styles.value}>{value}</Text></View>
        ))}
      </View>
      <Text style={styles.body}>{reminder.body}</Text>
      {ack.isError && ack.variables === reminder.id ? <Text accessibilityRole="alert" style={{color:'#B42318'}}>{t('reminders.saveError')}</Text> : null}
      <Pressable accessibilityRole="button" disabled={ack.isPending} style={[styles.primary, ack.isPending && {opacity:0.6}]} onPress={() => acknowledge()}>
        <Text style={styles.primaryText}>{t('reminders.acknowledge')}</Text>
      </Pressable>
      {actions.length ? <View style={styles.actions}>{actions.map((action) => <Pressable accessibilityRole="button" key={action.key} style={styles.secondary} disabled={ack.isPending} onPress={() => acknowledge(action.run)}><Text style={styles.action}>{reminder.requireConfirm ? `${t('reminders.acknowledge')} · ${action.label}` : action.label}</Text></Pressable>)}</View> : null}
      {reminder.displayModes.includes('message_center') && <Text style={styles.subtitle}>{t('reminders.acknowledgeHint')}</Text>}
    </ScrollView>
  );
  if (!isPopup) {
    return (
      <View pointerEvents="box-none" style={styles.inlineContainer}>
        <View style={[styles.card, styles.inlineCard]}>{content}</View>
      </View>
    );
  }
  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => { if (canClose) dismiss(); }}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={canClose ? dismiss : undefined} />
        <View accessibilityViewIsModal style={[styles.card, reminder.popupStyle === 'compact' && { maxWidth: 340 }, reminder.popupStyle === 'highlight' && { borderColor: '#00A4AD', borderWidth: 3 }]}>
          {content}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineContainer: {position:'absolute', left:16, right:16, bottom:76, alignItems:'center', zIndex:10},
  inlineCard: {maxHeight:280, borderWidth:1, borderColor:'#B7D7DB'},
  overlay: {flex:1, alignItems:'center', justifyContent:'center', backgroundColor:'rgba(13, 26, 33, 0.58)', padding:24},
  card: {width:'100%', maxWidth:440, maxHeight:'88%', backgroundColor:'#FFF', borderRadius:24, overflow:'hidden'},
  content: {padding:20, gap:12},
  icon: {alignSelf:'center', alignItems:'center', justifyContent:'center', width:52, height:52, borderRadius:26, backgroundColor:'#E5F5F5'},
  title: {textAlign:'center', color:'#122C35', fontSize:22, fontWeight:'800'},
  subtitle: {textAlign:'center', color:'#51656C', fontSize:12},
  details: {padding:14, gap:10, borderRadius:14, backgroundColor:'#F0F7F8'},
  row: {flexDirection:'row', alignItems:'flex-start', gap:12},
  label: {color:'#51656C', flex:2},
  value: {color:'#122C35', fontWeight:'600', flex:3, textAlign:'right'},
  body: {color:'#293F47', lineHeight:22},
  primary: {alignItems:'center', justifyContent:'center', minHeight:48, padding:8, borderRadius:14, backgroundColor:'#007989'},
  primaryText: {color:'#FFF', fontWeight:'700'},
  actions: {flexDirection:'row', gap:8, flexWrap:'wrap'},
  secondary: {flexGrow:1, justifyContent:'center', alignItems:'center', minHeight:44, padding:8, borderRadius:12, borderWidth:1, borderColor:'#B7D7DB'},
  action: {color:'#006373', fontWeight:'600'},
});
