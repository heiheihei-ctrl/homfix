/**
 * 重点课程的章节学习内容与题库。
 * 内容依据《Homfix Technician Training Course Enhancement Plan》章节要点，
 * 并参考 CIDB NOSS（RB-050-3:2012 家具组装与安装/质量控制、TCJ 细木工）、
 * MS 832:2022 铝合金窗、MS 1017:2022 铝合金推拉门、MS 1498 安全玻璃、
 * MS 2430 木工机械安全及 DOSH 相关安全要求整理。
 */
export interface CourseDetailQuestion {
  id: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  score: number;
}

export interface CourseDetailChapter {
  name: string;
  content: string;
  contentEn: string;
  contentMs: string;
}

export interface CourseDetailSeed {
  code: string;
  chapters: CourseDetailChapter[];
  exam: {
    passScore: number;
    questions: CourseDetailQuestion[];
  };
}

export const COURSE_DETAILS: CourseDetailSeed[] = [
  {
    code: 'L02',
    chapters: [
      {
        name: '家具拆装',
        content:
          '施工前核对订单、图纸或说明书与五金清单，拍照记录原状并保护地面、墙面和电梯。拆装按“先附件后主体、先上后下”的顺序，螺丝与五金按部位分袋编号；切勿用铁锤直接敲击板材，搬运需两人配合。组装后检查柜体垂直、门缝均匀、抽屉顺滑及螺丝扭力，并按 CIDB NOSS RB-050-3 的家具组装与安装、质量控制要求验收。',
        contentEn:
          'Before work, check the order, drawing or manual and hardware list, photograph the existing condition and protect floors, walls and the lift. Dismantle and assemble in the order of accessories before main body and top before bottom; bag and label screws and hardware by location. Never strike panels directly with a hammer and use two people for lifting. After assembly, check cabinet verticality, even door gaps, drawer operation and screw torque, and accept the work against the CIDB NOSS RB-050-3 requirements for built-in furniture assembly, installation and quality control.',
        contentMs:
          'Sebelum kerja, sahkan pesanan, lukisan atau manual dan senarai perkakasan, ambil gambar keadaan asal serta lindungi lantai, dinding dan lif. Buka dan pasang mengikut urutan aksesori dahulu, badan utama kemudian, atas dahulu dan bawah kemudian; asingkan dan label skru serta perkakasan mengikut lokasi. Jangan ketuk panel terus dengan tukul dan angkat secara berdua. Selepas pemasangan, periksa ketegakan kabinet, jarak pintu yang sekata, kelancaran laci dan tork skru, serta terima kerja mengikut keperluan CIDB NOSS RB-050-3 bagi pemasangan, instalasi dan kawalan kualiti perabot terbina dalam.',
      },
      {
        name: '橱柜五金更换',
        content:
          '确认铰链、滑轨、拉手和气撑的型号、孔距与承重，优先选用 304 不锈钢或镀锌防锈件。拆旧件时避免损伤板材；铰链按上下、左右、前后三个方向调节，滑轨保持水平平行并反复开合测试。高柜必须与墙体可靠固定以防倾倒，安装后检查门缝、缓冲、承重和防潮，清理粉尘并按 DOSH 要求佩戴护目镜和防尘口罩。',
        contentEn:
          'Confirm the type, hole pitch and load rating of hinges, slides, handles and gas struts; prefer 304 stainless steel or galvanised anti-rust hardware. Remove old parts without damaging the board. Adjust hinges in three axes: up-down, left-right and in-out. Keep slides level and parallel and cycle-test them. Tall cabinets must be securely fixed to the wall to prevent tipping. After installation, check door gaps, soft-close, load capacity and moisture resistance, clean dust and wear eye protection and a dust mask as required by DOSH.',
        contentMs:
          'Sahkan jenis, jarak lubang dan had beban engsel, rel, pemegang dan penyokong gas; utamakan perkakasan 304 keluli tahan karat atau tergalvani anti-karat. Tanggalkan bahagian lama tanpa merosakkan papan. Laraskan engsel pada tiga paksi: atas-bawah, kiri-kanan dan dalam-luar. Pastikan rel rata dan selari serta uji berulang kali. Kabinet tinggi mesti diikat kukuh pada dinding untuk mengelak terjatuh. Selepas pemasangan, periksa jarak pintu, penutup lembut, kapasiti beban dan ketahanan lembapan, bersihkan habuk dan pakai pelindung mata serta topeng habuk seperti dikehendaki DOSH.',
      },
      {
        name: '卫浴五金更换',
        content:
          '更换角阀、软管、花洒、毛巾架或镜柜前，先关闭进水阀并排空余水。瓷砖钻孔使用瓷砖钻头，配合水平仪定位；承重件必须固定在实心墙或龙骨上并使用合适锚栓。镜面及玻璃层板应采用符合 MS 1498 的安全玻璃并做边缘保护；潮湿区电气件须断电安装并满足相应 IP 防护等级。安装后通水检查渗漏，用防霉硅胶收边，避免过度拧紧造成开裂。',
        contentEn:
          'Before replacing angle valves, hoses, showers, towel bars or mirror cabinets, close the water inlet and drain residual water. Drill tiles with a tile bit and use a spirit level; fix load-bearing items into solid wall or studs with suitable anchors. Mirrors and glass shelves should use safety glass complying with MS 1498 with protected edges. Isolate power before installing electrical items in wet areas and meet the applicable IP rating. After installation, test for leaks, seal with anti-mould silicone and avoid over-tightening that may crack fittings.',
        contentMs:
          'Sebelum mengganti injap sudut, hos, pancuran, penyangkut tuala atau kabinet cermin, tutup injap bekalan air dan kosongkan air berbaki. Gerudi jubin dengan mata gerudi jubin dan gunakan aras semangat; kencangkan barang galas beban pada dinding pejal atau stud dengan penambat yang sesuai. Cermin dan rak kaca hendaklah menggunakan kaca keselamatan yang mematuhi MS 1498 dengan tepi dilindungi. Putuskan bekalan elektrik sebelum memasang perkakas elektrik di kawasan lembap dan penuhi kad IP yang berkaitan. Selepas pemasangan, uji kebocoran, kemaskan dengan silikon anti-kulat dan elakkan terlalu mengetatkan hingga retak.',
      },
      {
        name: '板材修补',
        content:
          '先判断板材类型（刨花板、中纤板、多层板或实木）和损坏程度，清除松脱、受潮层并充分干燥。小面积用木工胶加木屑或木器腻子填补，大面积加背衬或木条加固；结构件受损必须更换或加固，不能只做表面遮盖。按 120 至 240 目逐级打磨，匹配色漆、木纹笔或贴皮修复，封边条热熔复原并做防潮处理，完工检查平整度、色差和强度。',
        contentEn:
          'Identify the board type (particleboard, MDF, plywood or solid wood) and the extent of damage, remove loose or damp material and dry it thoroughly. Fill small defects with wood glue plus sawdust or wood filler; add backing or battens for larger areas. Structurally damaged parts must be replaced or reinforced, not merely covered. Sand progressively from 120 to 240 grit, match the colour with paint, a grain pen or veneer, re-bond edge banding with heat and seal against moisture. On completion, check flatness, colour match and strength.',
        contentMs:
          'Kenal pasti jenis papan (papan serpai, MDF, papan lapis atau kayu pejal) dan tahap kerosakan, buang lapisan longgar atau lembap dan keringkan sepenuhnya. Tampal kerosakan kecil dengan gam kayu dan habuk kayu atau dempul kayu; tambah sokongan atau batten untuk kawasan besar. Bahagian struktur yang rosak mesti diganti atau diperkukuh, bukan sekadar ditutup. Amplas secara berperingkat dari 120 hingga 240 grit, padankan warna dengan cat, pen urat kayu atau venir, lekatkan semula tepi papan dengan haba dan lindungi daripada lembapan. Selepas siap, periksa kerataan, padanan warna dan kekuatan.',
      },
    ],
    exam: {
      passScore: 80,
      questions: [
        {
          id: 'L02-Q1',
          prompt: '拆装板式家具前，最先应该做什么？',
          options: [
            '直接开始拆螺丝',
            '拍照记录、清空柜内物品并保护地面',
            '用铁锤敲松板材',
            '先拆除所有背板',
          ],
          answerIndex: 1,
          score: 10,
        },
        {
          id: 'L02-Q2',
          prompt: '拆下的螺丝和五金件应如何管理？',
          options: [
            '全部混在一个袋子里',
            '直接丢弃，安装时再买新的',
            '随手放进客户抽屉',
            '按部位和编号分类收纳',
          ],
          answerIndex: 3,
          score: 10,
        },
        {
          id: 'L02-Q3',
          prompt: '安装铰链后调整柜门，通常需要调整几个方向？',
          options: ['只需上下', '只需左右', '上下、左右、前后三个方向', '不需要调整'],
          answerIndex: 2,
          score: 10,
        },
        {
          id: 'L02-Q4',
          prompt: '安装高柜时，防止倾倒的正确做法是？',
          options: [
            '只靠柜体自重即可',
            '放在地毯上增加摩擦',
            '与墙体可靠固定，防止倾倒',
            '减少层板数量',
          ],
          answerIndex: 2,
          score: 10,
        },
        {
          id: 'L02-Q5',
          prompt: '在瓷砖墙面安装卫浴五金，正确的固定方式是？',
          options: [
            '用铁钉直接钉入瓷砖',
            '只打玻璃胶粘住',
            '用锤子强行敲入膨胀管',
            '先用瓷砖钻头钻孔，再用合适锚栓固定',
          ],
          answerIndex: 3,
          score: 10,
        },
        {
          id: 'L02-Q6',
          prompt: '更换角阀或进水软管前，必须先做什么？',
          options: ['关闭进水阀并排空余水', '打开所有龙头', '先通电测试', '先拆掉地漏'],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L02-Q7',
          prompt: '板材表面小面积破损，正确的修补顺序是？',
          options: [
            '清理松脱层，填补，打磨，补色和封边',
            '直接刷漆覆盖',
            '用水泥填补',
            '贴胶带遮盖',
          ],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L02-Q8',
          prompt: '受潮膨胀的刨花板结构件应该如何处理？',
          options: [
            '只做表面遮盖',
            '立即刷漆封闭',
            '干燥后评估，必要时更换或加固',
            '用水清洗后继续使用',
          ],
          answerIndex: 2,
          score: 10,
        },
        {
          id: 'L02-Q9',
          prompt: 'CIDB NOSS 中与家具组装、安装及质量控制相关的标准是？',
          options: ['RB-050-3:2012', 'MS 832:2022', 'MS 1017:2022', 'MS 1498'],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L02-Q10',
          prompt: '木工打磨或切割时，符合 DOSH 安全要求的做法是？',
          options: [
            '戴手套操作旋转锯片',
            '徒手清理锯屑',
            '拆除防护罩提高效率',
            '佩戴护目镜和防尘口罩，使用带防护罩的设备并接除尘',
          ],
          answerIndex: 3,
          score: 10,
        },
      ],
    },
  },
  {
    code: 'L01',
    chapters: [
      {
        name: '合页更换',
        content:
          '确认门扇或窗扇材质、重量与合页类型（平开、弹簧、隐藏或防火门合页），选用匹配承重的产品。拆卸前支撑门扇防止坠落，螺丝孔滑丝时用木塞加胶或移位重装；上下合页对位安装，门缝保持 2 至 3 毫米，反复调试开合顺畅、无摩擦和自动定位。防火门必须使用认证防火五金，不得随意替换；高处作业使用稳固梯具并佩戴手套、护目镜。',
        contentEn:
          'Confirm the leaf material, weight and hinge type (butt, spring, concealed or fire-door hinge) and select a product rated for the load. Support the leaf before removal to prevent falling; repair stripped screw holes with a glued wooden plug or relocate the hinge. Align the top and bottom hinges, keep a 2 to 3 mm gap and adjust until operation is smooth, free of rubbing and self-closing as designed. Fire doors must use certified fire-rated hardware and must not be substituted arbitrarily. Use a stable ladder for work at height and wear gloves and eye protection.',
        contentMs:
          'Sahkan bahan daun pintu atau tingkap, berat dan jenis engsel (biasa, spring, tersembunyi atau pintu api) serta pilih produk yang sesuai dengan beban. Sokong daun pintu sebelum menanggalkannya untuk mengelak jatuh; baiki lubang skru yang longgar dengan pasak kayu bergam atau pindahkan kedudukan engsel. Selaraskan engsel atas dan bawah, kekalkan jurang 2 hingga 3 mm dan laraskan sehingga operasi lancar, tidak bergesel dan menutup sendiri seperti reka bentuk. Pintu api mesti menggunakan perkakasan tahan api bertauliah dan tidak boleh ditukar sesuka hati. Gunakan tangga stabil untuk kerja di tempat tinggi serta pakai sarung tangan dan pelindung mata.',
      },
      {
        name: '滑轨更换',
        content:
          '识别推拉门窗的上下轨、吊轨或地轨形式及承重，清理轨道内杂物并测量长度和孔距。拆卸玻璃门扇需两人配合，防止倾倒和玻璃破碎，佩戴防护用品；轨道安装保持水平垂直，螺丝固定到足够深度，吊轮或滑轮高度可调。调试推拉顺滑、无脱轨、限位和止摆有效，密封条贴合；整樘铝合金门窗更换时应符合 MS 832:2022 或 MS 1017:2022，并具备 CIDB PPS 认证。',
        contentEn:
          'Identify the top or bottom, hanging or floor track type and load rating, clear debris and measure length and hole pitch. Remove glass leaves with two people to prevent tipping and breakage, wearing protective equipment. Install the track level and plumb, drive screws to sufficient depth and adjust roller height. Test for smooth operation, no derailment, effective stops and anti-sway, and correct weather-seal contact. When replacing complete aluminium windows or sliding doors, comply with MS 832:2022 or MS 1017:2022 and the CIDB PPS certification.',
        contentMs:
          'Kenal pasti jenis rel atas atau bawah, rel gantung atau rel lantai serta had beban, bersihkan kotoran dan ukur panjang dan jarak lubang. Tanggalkan daun kaca secara berdua untuk mengelak terjatuh dan pecah, dengan peralatan pelindung. Pasang rel rata dan tegak, skru ke kedalaman mencukupi dan laraskan ketinggian penggelek. Uji kelancaran, tiada tercabut rel, hentian dan penstabil berkesan serta kedapan pengedap. Apabila mengganti tingkap aluminium atau pintu gelongsor lengkap, patuhi MS 832:2022 atau MS 1017:2022 dan pensijilan PPS CIDB.',
      },
      {
        name: '把手更换',
        content:
          '确认单点锁、多点锁、执手和传动器的规格，测量孔距与方轴长度，选择防盗等级合适的产品。拆旧把手时防止弹簧和配件弹失；安装时对中，方轴长度与锁体匹配，螺丝适度拧紧，测试锁舌、传动和门缝密封。不要堵塞门窗排水孔，润滑使用硅油或专用润滑剂而非食用油；玻璃门操作时注意防碎，完工后清洁并检查开关手感。',
        contentEn:
          'Confirm the specification of single-point or multi-point locks, handles and transmissions, measure hole pitch and spindle length and choose an appropriate security grade. Prevent springs and parts from springing loose during removal. Centre the new handle, match the spindle to the lock body, tighten screws moderately and test the bolt, transmission and door seal. Do not block window or door drainage holes. Lubricate with silicone or purpose-made lubricant rather than cooking oil. Handle glass doors carefully to avoid breakage and check operation and cleanliness on completion.',
        contentMs:
          'Sahkan spesifikasi kunci satu titik atau banyak titik, pemegang dan pemacu, ukur jarak lubang dan panjang spindel serta pilih gred keselamatan yang sesuai. Elakkan spring dan komponen terpelanting semasa menanggalkan pemegang lama. Pusatkan pemegang baharu, padankan spindel dengan badan kunci, ketatkan skru secara sederhana dan uji selak, pemacu serta kedapan pintu. Jangan sumbat lubang saliran pintu atau tingkap. Pelincir dengan silikon atau pelincir khusus, bukan minyak masak. Kendalikan pintu kaca dengan hati-hati dan periksa operasi serta kebersihan selepas siap.',
      },
      {
        name: '纱窗制作更换',
        content:
          '测量洞口宽高时分别取上中下、左中右的最小值，确认内装或外装和开启方式。按网材（玻纤、不锈钢或金刚网）与铝合金边框裁切 45 度角，组角牢固，压条均匀嵌入，网面张力适中、四周无缝隙。安装后检查平整、启闭和排水孔，金刚网边缘做防割处理；纱窗不能替代防坠护栏，高层作业须系安全带并使用稳固梯具，旧网按现场要求回收。',
        contentEn:
          'Measure width and height at top, middle and bottom and at left, centre and right, and use the smallest dimension; confirm internal or external fixing and the opening type. Cut the mesh (fibreglass, stainless steel or security mesh) and aluminium frame at 45 degrees, assemble corners firmly, press the spline in evenly and keep uniform tension with no gaps. After installation, check flatness, operation and drainage holes, and deburr security-mesh edges. Insect screens are not fall-protection barriers, so use a safety harness and a stable ladder for high-level work and dispose of old mesh as required.',
        contentMs:
          'Ukur lebar dan tinggi pada bahagian atas, tengah dan bawah serta kiri, tengah dan kanan, dan ambil ukuran terkecil; sahkan pemasangan dalam atau luar dan jenis bukaan. Potong jaringan (gentian kaca, keluli tahan karat atau jaringan keselamatan) dan bingkai aluminium pada 45 darjah, pasang bucu dengan kukuh, tekan spline secara sekata dan kekalkan tegangan seragam tanpa jurang. Selepas pemasangan, periksa kerataan, operasi dan lubang saliran, serta buang gerigis pada tepi jaringan keselamatan. Jaring serangga bukan penghalang anti-jatuh, jadi gunakan abah-abah keselamatan dan tangga stabil untuk kerja tinggi serta lupus jaringan lama mengikut keperluan.',
      },
    ],
    exam: {
      passScore: 80,
      questions: [
        {
          id: 'L01-Q1',
          prompt: '更换门合页前，首要的安全措施是什么？',
          options: ['直接拆下所有螺丝', '先支撑或固定门扇，防止坠落', '站在门扇上操作', '先拆掉门锁'],
          answerIndex: 1,
          score: 10,
        },
        {
          id: 'L01-Q2',
          prompt: '合页螺丝孔滑丝时，正确的处理方式是？',
          options: [
            '换更大的螺丝硬拧',
            '用木塞加胶修复或移位重装',
            '用胶带缠住',
            '不做任何处理',
          ],
          answerIndex: 1,
          score: 10,
        },
        {
          id: 'L01-Q3',
          prompt: '推拉门滑轨安装后应检查哪些项目？',
          options: [
            '只检查外观颜色',
            '只检查螺丝数量',
            '检查水平垂直、推拉顺滑、无脱轨、限位有效',
            '安装后不需要测试',
          ],
          answerIndex: 2,
          score: 10,
        },
        {
          id: 'L01-Q4',
          prompt: '拆卸玻璃推拉门扇时，正确的做法是？',
          options: [
            '一人快速搬下',
            '先打碎玻璃再拆',
            '用绳子在地上拖',
            '两人配合，防倾倒和玻璃破碎，佩戴防护用品',
          ],
          answerIndex: 3,
          score: 10,
        },
        {
          id: 'L01-Q5',
          prompt: '马来西亚 CIDB 对铝合金窗整樘产品的强制标准是？',
          options: ['MS 832:2022', 'MS 2430', 'MS 1498', 'MS 1135'],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L01-Q6',
          prompt: '铝合金框架推拉玻璃门适用的马来西亚标准是？',
          options: ['MS 1017:2022', 'MS 832:2022', 'MS 1498', 'MS 2753'],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L01-Q7',
          prompt: '门窗中可能受到人体撞击的玻璃，应使用什么产品？',
          options: [
            '普通退火玻璃，越薄越好',
            '符合 MS 1498 的安全玻璃',
            '任何透明塑料板',
            '普通玻璃加贴纸',
          ],
          answerIndex: 1,
          score: 10,
        },
        {
          id: 'L01-Q8',
          prompt: '更换门把手或锁具时，方轴长度应如何选择？',
          options: [
            '与锁体匹配，安装后锁舌和传动顺畅',
            '越长越好',
            '随意锯短',
            '不需要安装',
          ],
          answerIndex: 0,
          score: 10,
        },
        {
          id: 'L01-Q9',
          prompt: '纱窗网面安装的质量要求是？',
          options: ['越松越好', '只固定四个角', '张力均匀、压条压实、四周无缝隙', '用胶水粘住'],
          answerIndex: 2,
          score: 10,
        },
        {
          id: 'L01-Q10',
          prompt: '使用切割机加工纱窗边框时，符合 DOSH 安全要求的做法是？',
          options: [
            '拆除防护罩',
            '戴宽松手套单手操作',
            '让旁人扶着锯片',
            '佩戴护目镜和听力保护，检查防护罩和锯片，按 MS 2430 安全操作',
          ],
          answerIndex: 3,
          score: 10,
        },
      ],
    },
  },
];
