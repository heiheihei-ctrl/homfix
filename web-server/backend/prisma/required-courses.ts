import type { PrismaClient } from '@prisma/client';

type Copy = [zh: string, en: string, ms: string];

const text = ([zh, en, ms]: Copy) => ({ zh, 'zh-CN': zh, en, ms });

interface RequiredCourse {
  code: string;
  name: Copy;
  intro: Copy;
  chapters: [title: Copy, body: Copy][];
  questions: [prompt: Copy, correct: Copy, wrong1: Copy, wrong2: Copy, wrong3: Copy][];
}

const courses: RequiredCourse[] = [
  {
    code: 'C001',
    name: ['消防知识', 'Fire Safety', 'Keselamatan Kebakaran'],
    intro: ['识别居家火险，掌握撤离和灭火器使用的安全边界。', 'Identify home fire hazards and learn when to evacuate and when an extinguisher may be used.', 'Kenal pasti bahaya kebakaran rumah dan fahami bila perlu beredar serta bila alat pemadam boleh digunakan.'],
    chapters: [
      [
        ['家居火灾风险', 'Home fire hazards', 'Bahaya kebakaran di rumah'],
        ['上门先辨认可用出口，工具和材料不要堵住走道。发现插头发黑、电线异常发热或焦味时停止使用并报告。发现烟或火，立即提醒在场人员，从安全路线撤离，在安全处报警。不要乘电梯，也不要回去拿工具。', 'Identify usable exits on arrival and keep walkways clear of tools and materials. Stop using and report blackened plugs, overheating wiring or a burning smell. If you see smoke or fire, alert people, leave by a safe route and call emergency services from safety. Do not use lifts or return for tools.', 'Kenal pasti laluan keluar sebaik tiba dan pastikan laluan bebas daripada peralatan serta bahan. Hentikan penggunaan dan laporkan jika palam menjadi hitam, wayar terlalu panas atau ada bau hangit. Jika terlihat asap atau api, beri amaran, keluar melalui laluan selamat dan hubungi perkhidmatan kecemasan dari tempat selamat. Jangan gunakan lif atau kembali mengambil peralatan.'],
      ],
      [
        ['灭火器', 'Fire extinguishers', 'Alat pemadam api'],
        ['仅在火势初起、自己受过训练、灭火器适用且安全退路明确时，才考虑尝试灭火。先看设备标签和适用火种。带电设备起火时不要用水。烟雾增加、火势蔓延或退路受影响时立即撤离。', 'Consider using an extinguisher only on a small initial fire, if you are trained, the extinguisher is suitable and you have a clear escape route. Read its label and fire classification. Do not use water on energised equipment. Leave immediately if smoke increases, the fire spreads or your exit becomes threatened.', 'Pertimbangkan penggunaan alat pemadam hanya ketika api masih kecil, anda terlatih, alat tersebut sesuai, dan laluan keluar jelas. Semak label dan kelas kebakaran. Jangan gunakan air pada peralatan yang masih berarus. Segera beredar jika asap bertambah, api merebak atau laluan keluar terancam.'],
      ],
    ],
    questions: [
      [['烟雾开始挡住退路时该怎么做？','What should you do when smoke starts to threaten your exit?','Apakah tindakan apabila asap mula mengancam laluan keluar?'],['立即撤离并在安全处求助','Evacuate immediately and call for help from safety','Segera keluar dan hubungi bantuan dari tempat selamat'],['回去拿工具','Go back for tools','Kembali mengambil alatan'],['等待烟雾散去','Wait for the smoke to clear','Tunggu asap hilang'],['乘电梯离开','Leave by lift','Keluar dengan lif']],
      [['上门后工具应放在哪里？','Where should you put tools on arrival?','Di manakah alatan patut diletakkan sebaik tiba?'],['放在指定区域并保持出口畅通','In a designated area, keeping exits clear','Di kawasan ditetapkan tanpa menghalang laluan keluar'],['堵住最近出口','Across the nearest exit','Merentangi pintu keluar terdekat'],['放在楼梯踏步上','On stair treads','Di atas anak tangga'],['堆在防火门前','In front of a fire door','Di hadapan pintu kebakaran']],
      [['尝试使用灭火器前应确认什么？','What must you confirm before attempting to use an extinguisher?','Apakah yang perlu disahkan sebelum cuba menggunakan alat pemadam api?'],['自己受训、设备适用、退路清楚且火势初起','Training, suitable equipment, a clear exit and a small initial fire','Latihan, alat yang sesuai, laluan keluar yang jelas dan api yang masih kecil'],['只要灭火器够重','Only that the extinguisher is heavy enough','Hanya pastikan alat cukup berat'],['只要有人拍照','Only that someone is taking photos','Hanya pastikan seseorang mengambil gambar'],['只有火势变大才开始','Wait until the fire grows','Tunggu sehingga api membesar']],
      [['带电设备起火时哪种做法不安全？','Which action is unsafe if energised equipment catches fire?','Apakah tindakan yang tidak selamat jika peralatan berarus terbakar?'],['用水扑灭','Apply water','Gunakan air'],['提醒他人远离','Warn others to stay away','Beri amaran supaya orang lain menjauh'],['从安全路线撤离','Leave by a safe route','Keluar melalui laluan selamat'],['在安全处寻求帮助','Call for help from safety','Hubungi bantuan dari tempat selamat']],
      [['插头发黑并有焦味时应怎么办？','What should you do about a blackened plug with a burning smell?','Apakah tindakan jika palam menjadi hitam dan berbau hangit?'],['停止使用并报告异常','Stop using it and report the hazard','Hentikan penggunaan dan laporkan bahaya'],['继续满负荷运行','Keep running it at full load','Teruskan penggunaan pada beban penuh'],['只擦掉表面颜色','Wipe off the discolouration only','Lap perubahan warna sahaja'],['反复插拔试验','Repeatedly reconnect it to test it','Palam dan cabut berulang kali untuk menguji']],
    ],
  },
  {
    code: 'C002',
    name: ['上门流程', 'Home Service Workflow', 'Prosedur Khidmat ke Rumah'],
    intro: ['从预约确认到现场验收，按步骤交付上门服务。','Deliver a home visit from appointment confirmation to handover.','Laksanakan lawatan rumah daripada pengesahan janji temu hingga serah terima.'],
    chapters: [
      [['上门前准备','Before the visit','Persediaan sebelum lawatan'],['出发前核对工单、预约时间、地址和服务范围，通过平台联系客户确认。准备所需工具和防护用品，遇到延迟及时更新预计到达时间。','Before leaving, verify the job, time, address and scope. Confirm with the customer through the platform. Pack the correct tools and protective equipment, and update the arrival estimate promptly if delayed.','Sebelum bertolak, semak tugasan, masa, alamat dan skop kerja. Sahkan dengan pelanggan melalui platform. Sediakan alatan serta kelengkapan perlindungan, dan kemas kini anggaran masa ketibaan jika lewat.']],
      [['现场作业','On-site work','Kerja di lokasi'],['到场后按流程打卡，核对订单和作业区域。说明检查结果，让客户确认范围与价格后再做收费工作。拍照前征得同意，照片只记录工单所需内容。发现超出能力或安全条件不足时暂停并上报。','Check in on arrival and verify the order and work area. Explain findings and get approval of the scope and price before chargeable work. Ask permission before taking photos and capture only what the work order needs. Stop and report work beyond your competence or where conditions are unsafe.','Daftar masuk sebaik tiba dan semak pesanan serta kawasan kerja. Terangkan hasil pemeriksaan dan dapatkan kelulusan skop serta harga sebelum kerja berbayar. Minta izin sebelum mengambil gambar dan rakam hanya perkara yang diperlukan untuk tugasan. Hentikan kerja dan laporkan jika di luar kelayakan atau keadaan tidak selamat.']],
      [['收尾','Handover','Serah terima'],['清理场地，演示修复后的功能，记录检验结果和遗留问题。向客户说明使用注意事项；上传必要的工单记录，用平台流程提交完工。未复验或仍有安全问题时不要标记完工。','Clean the site, demonstrate the repaired function and record test results and unresolved issues. Explain precautions, upload the necessary job records and submit completion through the platform. Do not mark work complete before retesting or while a safety issue remains.', 'Bersihkan kawasan, tunjukkan fungsi selepas pembaikan dan rekod hasil ujian serta isu yang belum diselesaikan. Terangkan langkah berjaga-jaga, muat naik rekod tugasan yang perlu dan hantar pengesahan siap melalui platform. Jangan tandakan siap sebelum ujian semula atau jika isu keselamatan masih ada.']],
    ],
    questions: [
      [['出发前应核对什么？','What should you verify before leaving?','Apakah yang perlu disemak sebelum bertolak?'],['地址、时间及服务范围','Address, time and service scope','Alamat, masa dan skop perkhidmatan'],['只看订单金额','The price only','Harga sahaja'],['只看客户姓名','The customer’s name only','Nama pelanggan sahaja'],['等到现场再看订单','Read the job only on arrival','Semak tugasan hanya selepas tiba']],
      [['到场后什么操作要先征得客户同意？','What requires the customer’s permission on site?','Apakah tindakan yang perlu mendapat izin pelanggan di lokasi?'],['拍摄工单所需照片','Taking photos required for the job','Mengambil gambar yang diperlukan untuk tugasan'],['查看自己的工单','Reading your own work order','Membaca tugasan sendiri'],['查看自己的工具','Checking your own tools','Memeriksa alatan sendiri'],['查看预约时间','Checking the scheduled time','Menyemak masa janji temu']],
      [['收费作业前应完成哪一步？','What must happen before chargeable work starts?','Apakah yang perlu dibuat sebelum kerja berbayar bermula?'],['让客户确认范围及报价','Get customer approval of scope and price','Dapatkan kelulusan pelanggan bagi skop dan harga'],['先做后报','Do it first and quote later','Buat dahulu dan beri sebut harga kemudian'],['只给口头承诺','Give only a verbal promise','Beri janji lisan sahaja'],['省略检查结果','Skip the findings','Langkau hasil pemeriksaan']],
      [['发现作业超出自身能力时怎么办？','What should you do when work exceeds your competence?','Apakah tindakan apabila kerja melebihi kemampuan anda?'],['暂停并上报','Stop and report it','Hentikan kerja dan laporkan'],['继续试做','Keep experimenting','Terus mencuba'],['让客户代替作业','Ask the customer to do it instead','Minta pelanggan melakukannya'],['隐藏异常','Conceal the issue','Sembunyikan isu']],
      [['哪些事项属于完工交付？','What belongs in job handover?','Apakah yang termasuk dalam serah terima tugasan?'],['复验、演示并记录未解决的问题','Retest, demonstrate and record unresolved issues','Uji semula, tunjukkan fungsi dan rekod isu yang belum selesai'],['只上传一张无关图片','Upload one unrelated photo','Muat naik satu gambar yang tidak berkaitan'],['有安全问题也直接完工','Close the job despite safety issues','Tutup tugasan walaupun ada isu keselamatan'],['不向客户说明结果','Do not explain the results to the customer','Jangan terangkan hasil kepada pelanggan']],
    ],
  },
  {
    code: 'C003',
    name: ['平台规范', 'Platform Rules', 'Peraturan Platform'],
    intro: ['学习报价、增项、信用、纠纷和结算的处理规范。','Learn platform rules for quotes, extras, credit, disputes and settlement.','Pelajari peraturan sebut harga, kerja tambahan, kredit, pertikaian dan penyelesaian bayaran.'],
    chapters: [
      [['报价规则','Quoting rules','Peraturan sebut harga'],['先检查再报价，分列工费、材料和适用费用。将报价写入工单，等待客户确认后才开展对应收费项目。','Inspect before quoting and itemise labour, materials and applicable fees. Record the quote in the job and wait for customer approval before doing the chargeable work.','Periksa sebelum memberi sebut harga dan perincikan upah, bahan serta caj yang terpakai. Rekod sebut harga dalam tugasan dan tunggu kelulusan pelanggan sebelum membuat kerja berbayar.']],
      [['增项','Additional work','Kerja tambahan'],['发现超出原报价的工作时，先说明原因、范围和费用，在平台提交增项并等待确认。未经确认不施工、不收费。','Explain the reason, scope and cost of extra work. Submit it on the platform and wait for approval before performing or charging for it.','Terangkan sebab, skop dan kos kerja tambahan. Hantar melalui platform dan tunggu kelulusan sebelum melaksanakan atau mengenakan caj.']],
      [['信用分','Credit score','Skor kredit'],['如实更新工单状态。预见迟到或无法履约时及时报告，按平台记录操作。拒单可能影响信用，具体以平台规则和记录为准。','Keep job status accurate. Report expected delays or inability to attend promptly and use platform records. Declining a job may affect credit under the platform rules.', 'Kemas kini status tugasan dengan tepat. Segera laporkan jangkaan lewat atau tidak dapat hadir dan gunakan rekod platform. Penolakan tugasan boleh menjejaskan skor kredit tertakluk pada peraturan platform.']],
      [['纠纷处理','Dispute handling','Pengendalian pertikaian'],['遇到争议先听清问题，在平台提交工单、报价确认和必要的现场证据，由平台处理。避免争吵和公开客户资料。','Listen to the issue, then submit the work order, approvals and relevant on-site evidence through the platform for review. Avoid arguments and do not disclose customer details publicly.','Dengar isu yang dibangkitkan, kemudian hantar rekod tugasan, kelulusan dan bukti lokasi yang berkaitan melalui platform untuk semakan. Elakkan pertengkaran dan jangan dedahkan maklumat pelanggan kepada umum.']],
      [['结算','Settlement','Penyelesaian bayaran'],['完成验收后核对工单项目、已批准增项和支付状态。金额不符时通过平台申请复核，保留沟通记录。','After handover, check job items, approved extras and payment status. If the amount differs, request a review through the platform and retain the communication record.','Selepas serah terima, semak butiran tugasan, tambahan yang diluluskan dan status bayaran. Jika jumlah berbeza, mohon semakan melalui platform dan simpan rekod komunikasi.']],
    ],
    questions: [
      [['报价应如何记录？','How should the quote be recorded?','Bagaimanakah sebut harga perlu direkodkan?'],['在工单中分列费用并等待确认','Itemise fees in the job and wait for approval','Perincikan caj dalam tugasan dan tunggu kelulusan'],['只报一个不解释的总价','Give only an unexplained total','Berikan jumlah tanpa penjelasan'],['只在完工后告知','Disclose it only after completion','Maklumkan hanya selepas kerja siap'],['完全不留记录','Keep no record','Jangan simpan rekod']],
      [['原报价以外的项目何时可施工？','When may you start work outside the original quote?','Bilakah kerja di luar sebut harga asal boleh dimulakan?'],['平台增项获确认后','After approval of the extra on the platform','Selepas kerja tambahan diluluskan pada platform'],['提交前','Before submitting it','Sebelum menghantarnya'],['客户未回应时','While the customer has not responded','Apabila pelanggan belum membalas'],['登记完工后补写','Record it after closing the job','Rekod selepas tugasan ditutup']],
      [['预计无法按时赴约时要怎么做？','What if you expect to miss the appointment time?','Apakah tindakan jika anda dijangka lewat untuk janji temu?'],['及时通过平台报告','Report promptly through the platform','Segera laporkan melalui platform'],['虚报已到场','Falsely mark yourself as arrived','Tandakan sudah tiba secara palsu'],['不留消息','Leave no message','Jangan tinggalkan pesanan'],['删除预约记录','Delete the appointment record','Padam rekod janji temu']],
      [['遇到纠纷应提交什么？','What should you submit when there is a dispute?','Apakah yang patut dihantar apabila timbul pertikaian?'],['工单、确认记录及相关证据','Work order, approvals and relevant evidence','Tugasan, rekod kelulusan dan bukti berkaitan'],['无关客户资料','Unrelated customer details','Maklumat pelanggan yang tidak berkaitan'],['公开客户的照片','Publish the customer’s photos','Siarkan gambar pelanggan'],['只提交个人猜测','Only personal speculation','Andaian peribadi sahaja']],
      [['结算金额不一致时该怎么办？','What should you do if the settlement amount differs?','Apakah tindakan jika jumlah penyelesaian bayaran berbeza?'],['保留记录并通过平台申请复核','Retain the records and request a platform review','Simpan rekod dan mohon semakan melalui platform'],['私下更改报价','Change the quote privately','Ubah sebut harga secara peribadi'],['删除批准记录','Delete approval records','Padam rekod kelulusan'],['向客户重复收费','Charge the customer again','Caj pelanggan sekali lagi']],
    ],
  },
];

export async function seedRequiredCourses(prisma: PrismaClient) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.managementRecord.findMany({ where: { module: 'courses' } });
    let created = 0;
    for (const course of courses) {
      if (existing.some((row) => (row.data as { code?: string } | null)?.code === course.code)) continue;
      await tx.managementRecord.create({
        data: {
          module: 'courses',
          data: {
            code: course.code,
            name: course.name[0],
            nameEn: course.name[1],
            nameMs: course.name[2],
            intro: course.intro[0],
            introEn: course.intro[1],
            introMs: course.intro[2],
            type: 'required',
            status: 'ONGOING',
            lecturer: 'Homfix Academy',
            chapters: course.chapters.map(([title, body]) => ({
              name: title[0], content: body[0], contentEn: body[1], contentMs: body[2],
            })),
            chapterEn: course.chapters.map(([title]) => title[1]),
            chapterMs: course.chapters.map(([title]) => title[2]),
            exam: {
              passScore: 80,
              questions: course.questions.map(([prompt, correct, ...others], index) => {
                const answerIndex = (index + course.code.charCodeAt(3)) % 4;
                const options = others.map(text);
                options.splice(answerIndex, 0, text(correct));
                return { id: course.code + '-Q' + (index + 1), prompt: text(prompt), options, answerIndex, score: 20 };
              }),
            },
          },
        },
      });
      created += 1;
    }
    return created;
  }, { isolationLevel: 'Serializable' });
}
