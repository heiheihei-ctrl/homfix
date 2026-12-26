import { useState } from 'react';
import { Button, Card, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Statistic, Switch, Table, Typography } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SERVICE_CATEGORY_OPTIONS } from '@/constants/enums';
import { request } from '@/api/request';
import { translate as t } from '@/i18n';
type Locale = 'zh'|'zh-TW'|'en'|'ms';
type Rule={id:number;name:string;code:string;reminderType:string;audience:string;triggerNode:string;orderTypes:string[];advanceMinutes:number[];displayModes:string[];popupStyle:string;requireConfirm:boolean;maskClosable:boolean;buttons:string[];templates:Record<Locale,{title:string;body:string}>;quietHours:{enabled:boolean;start:string;end:string};enabled:boolean;reTriggerOnChange:boolean;voidOnCancel:boolean;deduplicate:boolean;retryOnFailure:boolean;retryCount:number};
type FormValues=Rule&{advanceMinutesText:string};
type ReminderRecord = {
  id: string;
  status: 'PENDING' | 'ACKNOWLEDGED' | 'FAILED' | 'CANCELLED';
  audience: string;
  orderNo: string;
  createdAt: string;
  dueAt: string;
  acknowledgedAt: string | null;
  attempts: number;
  lastError: string | null;
};
type RuleHistory = { rule: Pick<Rule, 'id' | 'name' | 'code'>; items: ReminderRecord[] };
const recordStatuses = { PENDING: '待确认', ACKNOWLEDGED: '已确认', FAILED: '发送失败', CANCELLED: '已作废' };
const recordTime = (value: string | null) => value ? new Date(value).toLocaleString() : '—';
const endpoint='/message-reminders'; const locales:Locale[]=['zh','zh-TW','en','ms']; const labels:Record<string,string>={visit:'上门提醒',credit:'信用分',commission:'佣金结算',withdrawal:'提现审核',user:'用户',technician:'技师',both:'双方',ORDER_BEFORE_VISIT:'上门前',TECH_CREDIT_CHANGE:'信用分变化',TECH_COMMISSION_SETTLED:'佣金结算',TECH_WITHDRAW_APPROVED:'提现审核',in_app:'站内',popup:'弹窗',message_center:'消息中心',classic:'经典',compact:'紧凑',highlight:'高亮',view_order:'查看订单',navigate:'导航',contact:'联系技师',contact_platform:'联系客服'};
const label=(v:string)=>t(labels[v]??v);
const reminderButtons = ['view_order', 'navigate', 'contact', 'contact_platform'];
function getReminderButtons(audience: string | undefined, trigger: string | undefined) {
  if (trigger === 'TECH_WITHDRAW_APPROVED') return [];
  if (trigger && trigger !== 'ORDER_BEFORE_VISIT') return ['view_order', 'navigate'];
  if (audience === 'user') return ['view_order', 'contact', 'contact_platform'];
  if (audience === 'technician') return ['view_order', 'navigate'];
  return reminderButtons;
}
const typeByTrigger: Record<string,string> = {ORDER_BEFORE_VISIT:'visit',TECH_CREDIT_CHANGE:'credit',TECH_COMMISSION_SETTLED:'commission',TECH_WITHDRAW_APPROVED:'withdrawal'};
export default function MessageRemindersPage(){const qc=useQueryClient();const [form]=Form.useForm<FormValues>();const triggerNode=Form.useWatch("triggerNode",form);const isVisit=!triggerNode||triggerNode==="ORDER_BEFORE_VISIT";const audience=Form.useWatch("audience",form);const buttonOptions=getReminderButtons(audience,triggerNode);const modes=Form.useWatch("displayModes",form)??[];const hasPopup=modes.includes("popup");const hasInteractiveDisplay=hasPopup||modes.includes("in_app");const requireConfirm=Form.useWatch("requireConfirm",form);const retryOnFailure=Form.useWatch("retryOnFailure",form);const quietEnabled=Form.useWatch(["quietHours","enabled"],form);const [editing,setEditing]=useState<Rule|null>();const [records,setRecords]=useState<RuleHistory>();const q=useQuery({queryKey:[endpoint],queryFn:()=>request<{rules:Rule[];stats:any}>({url:endpoint})});const save=useMutation({mutationFn:(v:FormValues)=>{const {advanceMinutesText,...rest}=v;return request({url:editing?`${endpoint}/${editing.id}`:endpoint,method:editing?'PUT':'POST',data:{...rest,reminderType:typeByTrigger[rest.triggerNode],buttons:(rest.buttons??[]).filter(button=>getReminderButtons(rest.audience,rest.triggerNode).includes(button)),advanceMinutes:rest.triggerNode==='ORDER_BEFORE_VISIT'?advanceMinutesText.split(',').map(Number):[0]}})},onSuccess:()=>{setEditing(undefined);void qc.invalidateQueries({queryKey:[endpoint]})}});const toggle=useMutation({mutationFn:(v:{id:number;enabled:boolean})=>request({url:`${endpoint}/${v.id}/status`,method:'PATCH',data:{enabled:v.enabled}}),onSuccess:()=>void qc.invalidateQueries({queryKey:[endpoint]})});const remove = useMutation({
  mutationFn: (id: number) => request({ url: `${endpoint}/${id}`, method: 'DELETE' }),
  onSuccess: (_, id) => {
    setRecords(current => current?.rule.id === id ? undefined : current);
    return qc.invalidateQueries({ queryKey: [endpoint] });
  },
});
const open=(r?:Rule)=>{const x=r??({name:'',code:'',reminderType:'visit',audience:'user',triggerNode:'ORDER_BEFORE_VISIT',orderTypes:['all'],advanceMinutes:[1440],displayModes:['popup','message_center'],popupStyle:'classic',requireConfirm:true,maskClosable:false,buttons:['view_order'],templates:{zh:{title:'',body:''},'zh-TW':{title:'',body:''},en:{title:'',body:''},ms:{title:'',body:''}},quietHours:{enabled:false,start:'22:00',end:'08:00'},enabled:true,reTriggerOnChange:true,voidOnCancel:true,deduplicate:true,retryOnFailure:true,retryCount:3} as Rule);form.setFieldsValue({...x,audience:x.triggerNode==='ORDER_BEFORE_VISIT'?x.audience:'technician',buttons:x.buttons.filter(button=>getReminderButtons(x.audience,x.triggerNode).includes(button)),advanceMinutesText:x.advanceMinutes.join(',')});setEditing(r??null)};const rows=q.data?.rules??[];const st=q.data?.stats??{};return <Space direction="vertical" style={{width:'100%'}} size="middle"><div style={{display:'flex',justifyContent:'space-between'}}><Typography.Title level={4} style={{margin:0}}>{t('消息提醒配置')}</Typography.Title><Button type="primary" onClick={()=>open()}>{t('新增提醒规则')}</Button></div><Row gutter={16}>{[['启用规则',st.enabledRules],['今日触发',st.todayTriggers],['已确认',st.acknowledged],['发送失败',st.failed]].map(([x,v])=><Col xs={12} lg={6} key={String(x)}><Card><Statistic title={t(String(x))} value={v}/></Card></Col>)}</Row><Table rowKey="id" dataSource={rows} loading={q.isPending} columns={[{title:t('规则名称'),render:(_:any,r:Rule)=><><b>{r.name}</b><br/><small>{r.code}</small></>},{title:t('提醒类型'),render:(_:any,r)=>label(r.reminderType)},{title:t('提醒对象'),render:(_:any,r)=>label(r.audience)},{title:t('触发节点'),render:(_:any,r)=>label(r.triggerNode)},{title:t('提前时长'),render:(_:any,r)=>r.triggerNode==='ORDER_BEFORE_VISIT'?r.advanceMinutes.join(', '):'—'},{title:t('展示方式'),render:(_:any,r)=>r.displayModes.map(label).join('、')},{title:t('状态'),render:(_:any,r)=><Switch checked={r.enabled} onChange={enabled=>toggle.mutate({id:r.id,enabled})}/>},{title:t('操作'),render:(_:any,r)=><Space><Button type="link" onClick={()=>open(r)}>{t('编辑')}</Button><Button type="link" onClick={async()=>setRecords(await request<RuleHistory>({url:`${endpoint}/${r.id}/records`}))}>{t('记录')}</Button><Popconfirm
  title={t('确认删除提醒规则？')}
  description={t('删除后将停止此规则，并永久删除相关提醒记录。')}
  onConfirm={() => remove.mutateAsync(r.id)}
  okButtonProps={{ danger: true }}
>
  <Button type="link" danger loading={remove.isPending && remove.variables === r.id}>
    {t('删除')}
  </Button>
</Popconfirm></Space>}]}/><Modal open={editing!==undefined} title={editing?t('编辑提醒规则'):t('新增提醒规则')} onCancel={()=>setEditing(undefined)} onOk={()=>void form.validateFields().then(v=>save.mutate(v)).catch(()=>undefined)} confirmLoading={save.isPending} width={900} forceRender><Form form={form} layout="vertical"><Row gutter={12}><Col span={12}><Form.Item name="name" label={t('规则名称')} rules={[{required:true}]}><Input/></Form.Item></Col><Col span={12}><Form.Item name="code" label={t('规则编码')} rules={[{required:true,pattern:/^[A-Z0-9_]+$/}]}><Input disabled={!!editing}/></Form.Item></Col><Col span={8}><Form.Item name="reminderType" label={t('提醒类型')}><Select disabled options={['visit','credit','commission','withdrawal'].map(v=>({value:v,label:label(v)}))}/></Form.Item></Col><Col span={8}><Form.Item name="audience" label={t('提醒对象')}><Select onChange={value=>form.setFieldValue('buttons',(form.getFieldValue('buttons')??[]).filter((button:string)=>getReminderButtons(value,triggerNode).includes(button)))} options={['user','technician','both'].filter(v=>isVisit||v==='technician').map(v=>({value:v,label:label(v)}))}/></Form.Item></Col><Col span={8}><Form.Item name="triggerNode" label={t('触发节点')}><Select onChange={value=>{form.setFieldValue('reminderType',typeByTrigger[value]);if(value!=='ORDER_BEFORE_VISIT')form.setFieldValue('audience','technician');if(value==='TECH_WITHDRAW_APPROVED')form.setFieldValue('orderTypes',['all']);form.setFieldValue('buttons',(form.getFieldValue('buttons')??[]).filter((button:string)=>getReminderButtons(form.getFieldValue('audience'),value).includes(button)))}} options={['ORDER_BEFORE_VISIT','TECH_CREDIT_CHANGE','TECH_COMMISSION_SETTLED','TECH_WITHDRAW_APPROVED'].map(v=>({value:v,label:label(v)}))}/></Form.Item></Col></Row><Form.Item name="orderTypes" label={t('适用订单类型')} getValueFromEvent={(values: string[]) => values[values.length - 1] === 'all' || !values.length ? ['all'] : values.filter(value => value !== 'all')}>
  <Select disabled={triggerNode==='TECH_WITHDRAW_APPROVED'} mode="multiple" optionFilterProp="label" options={[
    { value: 'all', label: t('全部') },
    ...SERVICE_CATEGORY_OPTIONS.map(({ value, label }) => ({ value, label: t(label) })),
  ]} />
</Form.Item>{isVisit&&<Form.Item name="advanceMinutesText" label={t('提前时长（分钟，逗号分隔）')} rules={[{required:true}]}><Input/></Form.Item>}<Form.Item name="displayModes" label={t('展示方式')} rules={[{required:true}]}><Select mode="multiple" options={['in_app','popup','message_center'].map(v=>({value:v,label:label(v)}))}/></Form.Item><Row gutter={12}><Col span={8}><Form.Item name="popupStyle" label={t('弹窗样式')}><Select disabled={!hasPopup} options={['classic','compact','highlight'].map(v=>({value:v,label:label(v)}))}/></Form.Item></Col><Col span={8}><Form.Item name="requireConfirm" label={t('需要确认')} valuePropName="checked"><Switch disabled={!hasInteractiveDisplay}/></Form.Item></Col><Col span={8}><Form.Item name="enabled" label={t('启用')} valuePropName="checked"><Switch/></Form.Item></Col></Row>{locales.map(l=><Card size="small" title={l} key={l}><Form.Item name={['templates',l,'title']} label={t('标题')} rules={l==='zh'?[{required:true}]:undefined}><Input/></Form.Item><Form.Item name={['templates',l,'body']} label={t('正文')} rules={l==='zh'?[{required:true}]:undefined}><Input.TextArea rows={2}/></Form.Item></Card>)}<Row gutter={12}><Col span={8}><Form.Item name="reTriggerOnChange" label={t('改期改派重触发')} valuePropName="checked"><Switch disabled={!isVisit}/></Form.Item></Col><Col span={8}><Form.Item name="voidOnCancel" label={t('取消完成后作废')} valuePropName="checked"><Switch disabled={!isVisit}/></Form.Item></Col><Col span={8}><Form.Item name="deduplicate" label={t('防重')} valuePropName="checked"><Switch disabled={!isVisit}/></Form.Item></Col></Row><Row gutter={12}><Col span={8}><Form.Item name="retryOnFailure" label={t('失败重试')} valuePropName="checked"><Switch/></Form.Item></Col><Col span={8}><Form.Item name="retryCount" label={t('重试次数')}><InputNumber disabled={!retryOnFailure} min={0} max={10} precision={0}/></Form.Item></Col></Row><Form.Item name="buttons" label={t('弹窗按钮')}><Select disabled={!hasInteractiveDisplay||!buttonOptions.length} mode="multiple" options={buttonOptions.map(value=>({value,label:label(value)}))}/></Form.Item><Form.Item name="maskClosable" label={t('点击遮罩关闭')} valuePropName="checked"><Switch disabled={!hasPopup||requireConfirm===true}/></Form.Item><Row gutter={12}><Col span={8}><Form.Item name={['quietHours','enabled']} label={t('免打扰')} valuePropName="checked"><Switch/></Form.Item></Col><Col span={8}><Form.Item name={['quietHours','start']} label={t('开始时间')}><Input disabled={!quietEnabled} type="time"/></Form.Item></Col><Col span={8}><Form.Item name={['quietHours','end']} label={t('结束时间')}><Input disabled={!quietEnabled} type="time"/></Form.Item></Col></Row></Form></Modal><Modal open={!!records} title={records?.rule?.name} footer={null} width={980} onCancel={()=>setRecords(undefined)}>
  <Table<ReminderRecord>
    rowKey="id"
    dataSource={records?.items ?? []}
    pagination={{ pageSize: 10, hideOnSinglePage: true }}
    scroll={{ x: 820 }}
    columns={[
      { title: t('状态'), dataIndex: 'status', render: (status: ReminderRecord['status']) => t(recordStatuses[status]) },
      { title: t('对象'), dataIndex: 'audience', render: label },
      { title: t('订单号'), dataIndex: 'orderNo', render: (value: string) => value || '—' },
      { title: t('创建时间'), dataIndex: 'createdAt', render: recordTime },
      { title: t('提醒时间'), dataIndex: 'dueAt', render: recordTime },
      { title: t('确认时间'), dataIndex: 'acknowledgedAt', render: recordTime },
      { title: t('失败次数'), dataIndex: 'attempts' },
      {
        title: t('失败原因'),
        dataIndex: 'lastError',
        width: 200,
        render: (value: string | null) => value
          ? <Typography.Text ellipsis={{ tooltip: value }}>{value}</Typography.Text>
          : '—',
      },
    ]}
  />
</Modal></Space>}
