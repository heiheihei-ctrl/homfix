-- Apply a standard call-out fee and fill missing service acceptance configuration.
WITH templates(codes, checks, issues) AS (
  VALUES
    ('AC-CLN svc-ac-cleaning', '滤网和出风口已清洁|开机后出风正常|清洗区域无残留污水', '滤网或出风口仍有污垢|出风异常|清洗后出现滴水'),
    ('AC-INS', '室内外机固定牢靠|开机制冷和排水正常|管线收口整齐', '设备松动|制冷或排水异常|管线收口未完成'),
    ('svc-ac-repair', '原故障已解决|试机出风和制冷正常|无新增异响或滴水', '原故障仍存在|制冷仍异常|有异响或滴水'),
    ('PB-LEAK svc-pipe-repair FAUCET', '维修处通水后无渗漏|管件或阀门固定牢靠|供水或排水正常', '仍有渗漏|管件松动|供水或排水异常'),
    ('EL-WIRE svc-electrical-repair SW-SOCKET', '约定检修点已逐一试用|灯具、开关或插座功能正常|面板牢固且无外露线头', '仍断电或跳闸|灯具或开关插座失灵|面板松动或有外露线头'),
    ('CL-DEEP svc-home-cleaning svc-deep-cleaning', '约定区域已全部清洁|地面和主要表面无明显污渍|清洁垃圾已收走', '有区域漏做|仍有明显污渍|垃圾未清理'),
    ('FN-ASM svc-furniture-assembly', '桌椅床柜组装完整|连接牢固、摆放平稳|门板或抽屉可正常开合', '有部件遗漏或损坏|结构松动或摇晃|门板或抽屉卡滞'),
    ('AP-WASH', '原故障已解决|试机进水、排水和脱水正常|试机无渗水或异常震动', '无法进水或排水|脱水异常|仍有渗水或异常震动'),
    ('SV-WASH-CLN', '约定桶体和滤网已清洁|试运转和排水正常|周边无残留污水', '桶体或滤网仍有污垢|运行或排水异常|污水未清理'),
    ('RN-KITCHEN svc-kitchen-renovation', '台面和柜门安装稳固|水槽通水及排水无异常|饰面和接缝收口完整', '台面或柜门松动|水槽漏水或排水异常|饰面破损或收口未完成'),
    ('svc-lock-repair svc-smart-lock', '门锁开关和反锁正常|钥匙或约定解锁方式可用|锁体固定牢靠', '无法开锁或反锁|约定解锁方式失效|锁体松动'),
    ('svc-door-window', '门窗开合顺畅|锁扣可正常使用|维修处固定牢靠', '开合卡滞|锁扣失灵|门窗或配件松动'),
    ('svc-toilet-repair TL-UNCLOG', '试冲后排水畅通|使用时无明显返水|底座和连接处无渗漏', '冲水不畅|出现返水|底座或连接处漏水'),
    ('svc-leak-detection svc-free-leak-check', '约定点位已检测|检测结果和疑似漏点已说明|已说明后续处理建议', '检测点位遗漏|检测结果未说明|未提供处理建议'),
    ('svc-gas-stove', '约定炉头点火功能已试验|技师已说明检漏结果|灶具和连接部件已复位', '点火异常|未说明检漏结果|灶具或连接部件未复位'),
    ('svc-water-heater HT-HEATER', '约定加热功能试用正常|设备无异常提示|技师已说明使用注意事项', '加热异常|有故障提示|未说明使用注意事项'),
    ('svc-bathroom-renovation', '地面排水顺畅|洁具固定牢靠并试用正常|饰面和接缝收口完整', '地面积水|洁具松动或漏水|饰面或收口缺陷'),
    ('svc-quick-makeover FN-003 RN-OLD', '约定改造项目逐项完成|改动部位功能试用正常|边角收口完整，现场已清理', '改造项目遗漏|改动部位功能异常|收口或现场清理未完成'),
    ('svc-wall-repaint', '修补处平整|涂层覆盖均匀|邻近区域无明显污染', '表面不平或开裂|漏涂或色差明显|周边有施工污渍'),
    ('svc-floor-replacement RN-TILE', '铺装平整、踩踏无明显松动|拼缝和边缘收口完整|表面无明显破损', '地面松动或不平|拼缝或收口有缺陷|表面有破损'),
    ('svc-hood-cleaning HD-REPAIR', '滤网和油盒装回到位|试机吸风正常|操作时无明显异常噪声', '部件未装回|吸风异常|运行异响'),
    ('svc-sofa-cleaning', '约定座位和靠背已清洁|表面无清洁剂残留|已说明晾干方式', '座位或靠背漏洗|清洁剂残留|面料出现损伤'),
    ('svc-home-moving svc-small-moving svc-office-moving', '物品按清单送达指定地点|已核对件数和外观|物品按约定位置摆放', '物品缺失|物品损坏|物品未按约定摆放'),
    ('svc-free-inspection svc-free-electrical-check svc-free-ac-check', '已检查约定设备或点位|已说明现场检测结果|已说明后续处理建议', '设备或点位漏检|检测结果未说明|未提供处理建议'),
    ('svc-water-purifier', '设备和滤芯已安装到位|通水后接头无渗漏|试机出水正常并完成冲洗', '设备或滤芯安装不到位|接头漏水|出水异常或未冲洗'),
    ('svc-custom-cabinet', '柜体固定牢靠并与约定尺寸相符|柜门和抽屉开合顺畅|板材和边角收口完整', '柜体松动或尺寸不符|门板或抽屉卡滞|板材或边角有缺陷'),
    ('svc-solar-panel', '安装位置和设备数量符合方案|设备支架和线缆已固定|技师已展示调试结果', '位置或数量不符|支架或线缆固定不牢|未提供调试结果'),
    ('WP-SEAL', '约定漏点已处理|防水层及边缘收口完整|已确认复检结果或约定复检时间', '漏点遗漏|防水层或收口有缺陷|未安排复检或复检仍渗漏'),
    ('RF-REPAIR', '原故障已处理|已确认开机制冷趋势|运行无异常噪声', '原故障仍存在|制冷异常|运行有异响'),
    ('INS-HOME HW-HANG', '设备或挂件位置符合约定|安装件固定牢靠|现场已试用或检查', '安装位置不符|安装件松动|功能异常或未试用'),
    ('PC-REPAIR', '原故障已处理|开机和约定功能已测试|交付的配件已核对', '无法开机或原故障仍存在|约定功能未恢复|配件缺失'),
    ('WH-CLEAN FH-CLEAN', '约定管路或部件已清洗|试运行无明显异常|连接处无渗漏', '约定部位漏洗|试运行异常|连接处渗漏'),
    ('FD-UNCLOG SK-UNCLOG', '放水测试排水畅通|排水口无明显返水|疏通残渣已清理', '排水仍慢或堵塞|出现返水|残渣未清理'),
    ('TV-REPAIR', '开机画面和声音已试验|约定输入源或功能可用|原故障未再复现', '画面或声音异常|约定功能无法使用|原故障仍存在'),
    ('RF-CLEAN', '内胆和约定部件已清洁|搁架与抽屉已装回|表面无明显清洁残留', '有部位漏洗|搁架或抽屉未装回|清洁残留未处理'),
    ('CL-WINDOW', '约定玻璃和窗框已清洁|玻璃无明显水痕或污迹|窗台无残留污水', '玻璃或窗框漏做|玻璃仍有明显污迹|窗台污水未清理'),
    ('FN-002', '原故障已解决|约定功能试机正常|拆装部件已复位', '原故障仍存在|试机功能异常|部件未复位')
), defaults AS (
  SELECT service.id,
    to_jsonb(string_to_array(COALESCE(template.checks,
      '约定服务项目已完成|已核对服务结果|现场已按约定整理'), '|')) AS checks,
    to_jsonb(string_to_array(COALESCE(template.issues,
      '约定项目未完成|服务结果不符合约定|现场整理未完成'), '|')) AS issues
  FROM service_items service
  LEFT JOIN templates template ON service.code = ANY(string_to_array(template.codes, ' '))
)
UPDATE service_items service
SET mobile_data = (
    CASE WHEN jsonb_typeof(service.mobile_data) = 'object' THEN service.mobile_data ELSE '{}'::jsonb END
  ) || jsonb_build_object(
    'defaultVisitFee', 20,
    'acceptanceItems', CASE
      WHEN service.mobile_data->'acceptanceItems' @> '[]'::jsonb
        AND service.mobile_data->'acceptanceItems' <> '[]'::jsonb
      THEN service.mobile_data->'acceptanceItems' ELSE defaults.checks END,
    'acceptanceIssueOptions', CASE
      WHEN service.mobile_data->'acceptanceIssueOptions' @> '[]'::jsonb
        AND service.mobile_data->'acceptanceIssueOptions' <> '[]'::jsonb
      THEN service.mobile_data->'acceptanceIssueOptions' ELSE defaults.issues END
  )
FROM defaults WHERE service.id = defaults.id;
