import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/app-icon';
import { formatDateTime } from '@/lib/format';
import { routes } from '@/lib/routes';
import { toast } from '@/stores/toast';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workerApi } from '@/lib/api/worker';
import { openAddressInMaps } from '@/lib/navigation/maps';

export function WorkerVisitReminderDialog() {
  const router = useRouter();
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const client = useQueryClient();
  const query = useQuery({queryKey:['reminders'], enabled:focused, queryFn:workerApi.pendingReminders, refetchInterval:focused ? 30_000 : false});
  const ack = useMutation({mutationFn:workerApi.acknowledgeReminder, onSuccess:()=>{ for(const key of ['reminders','notifications','workboard']) void client.invalidateQueries({queryKey:[key]}); }});
  const reminder = query.data?.items?.find((item) => !dismissed.includes(item.id));
  if (!reminder || !focused) return null;
  const { snapshot } = reminder;
  const dismiss = () => setDismissed((ids) => [...ids, reminder.id]);
  const canClose = reminder.maskClosable && !reminder.requireConfirm && !ack.isPending;
  const orderId = reminder.orderId || String(snapshot.orderId);
  const actions = [
    { key: 'view_order', label: t('reminders.viewOrder'), enabled: Boolean(orderId), run: () => router.push(routes.task(orderId)) },
        { key: 'navigate', label: t('reminders.navigate'), enabled: Boolean(snapshot.address), run: () => {
      void openAddressInMaps(snapshot.address).then((opened) => { if (!opened) toast(t('reminders.navigationUnavailable')); });
    } },
  ].filter((action) => action.enabled && reminder.buttons.includes(action.key));
  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => { if (canClose) dismiss(); }}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={canClose ? dismiss : undefined} />
        <View accessibilityViewIsModal style={[styles.card, reminder.popupStyle === 'compact' && { maxWidth: 340 }, reminder.popupStyle === 'highlight' && { borderColor: '#00A4AD', borderWidth: 3 }]}>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <View style={styles.icon}><AppIcon name="bell-outline" size={28} color="#007989" /></View>
            <Text accessibilityRole="header" style={styles.title}>{reminder.title}</Text>
            <Text style={styles.subtitle}>{t('reminders.visitHint')}</Text>
            <View style={styles.details}>
              {[
                ['service', snapshot.serviceName],
                ['customer', snapshot.customerName], ['address', snapshot.address],
                ['time', formatDateTime(snapshot.scheduledAt || reminder.scheduledFor)],
                ['order', reminder.orderId || String(snapshot.orderId)],
              ].filter(([, value]) => Boolean(value)).map(([key, value]) => (
                <View key={key} style={styles.row}><Text style={styles.label}>{t(`reminders.${key}`)}</Text><Text style={styles.value}>{value}</Text></View>
              ))}
            </View>
            <Text style={styles.body}>{reminder.body}</Text>
            {ack.isError && ack.variables === reminder.id ? <Text accessibilityRole="alert" style={{color:'#B42318'}}>{t('reminders.saveError')}</Text> : null}
            <Pressable accessibilityRole="button" disabled={ack.isPending} style={[styles.primary, ack.isPending && {opacity:0.6}]} onPress={() => ack.mutate(reminder.id, {onSuccess: dismiss})}>
              <Text style={styles.primaryText}>{t('reminders.acknowledge')}</Text>
            </Pressable>
            {actions.length ? <View style={styles.actions}>{actions.map((action) => <Pressable accessibilityRole="button" key={action.key} style={styles.secondary} onPress={action.run}><Text style={styles.action}>{action.label}</Text></Pressable>)}</View> : null}
            <Text style={styles.subtitle}>{t('reminders.acknowledgeHint')}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
