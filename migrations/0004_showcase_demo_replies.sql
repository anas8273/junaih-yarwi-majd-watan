-- Dedicated isolated showcase tenant (__showcase__) and 12 seeded demo participations
-- Strictly separated from all real customer schools (e.g. modern-academy-alwadi)

INSERT OR IGNORE INTO schools (
  slug,
  school_name,
  teacher_name,
  principal_name,
  is_active,
  is_default
)
VALUES (
  '__showcase__',
  'نموذج معاينة — اسم مدرستكِ هنا',
  'اسم المعلمة',
  'اسم مديرة المدرسة',
  1,
  0
);

-- Seed 12 rich Saudi patriotic demo participations strictly into __showcase__ (idempotent, D1-safe individual inserts)
INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أ. هيفاء بنت ناصر المالكي', 'مديرة', 'بكل فخر واعتزاز نشارك في توثيق مشاعر الولاء والانتماء لوطننا الغالي في ذكرى ثلاثة قرون من المجد. حفظ الله مملكتنا الغالية وأدام ازدهارها.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أ. هيفاء بنت ناصر المالكي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أبو راكان العنزي', 'ولي أمر', 'نعتز بتاريخنا الممتد لثلاثمائة عام من البناء والتمكين، ونسعد بهذه المبادرات التعليمية التي تربط الجيل الجديد بجذوره الراسخة في الدرعية.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أبو راكان العنزي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'ريما بنت خالد المطيري', 'طالبة', 'شعور الفخر لا يوصف وأنا أقرأ تفاصيل الجنيه السعودي الذهبي 1448هـ وأستمع لأنغام الوطن. دام عزّك يا بلادي وحفظ الله قادتنا وشعبنا.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'ريما بنت خالد المطيري');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أبو فيصل الشمري', 'ولي أمر', 'ثلاثة قرون من الراية الخفّاقة والأمن والرخاء، وتراثٌ أصيل نفخر بنقله لأبنائنا وبناتنا. اللهم احفظ المملكة العربية السعودية وقيادتها الرشيدة وأدم عليها العز والأمان.', '/heritage.png'
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أبو فيصل الشمري');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أم شهد الزهراني', 'ولية أمر', 'مبادرة «جنيه يروي مجد وطن» فكرة راقية تعزّز الانتماء وتعرّف بناتنا بقيمة تاريخنا المجيد وتراثنا السعودي الأصيل. بوركت الجهود المخلصة.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أم شهد الزهراني');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أم ريم الدوسري', 'ولية أمر', 'تزهر أرضنا بالخزامى كما تزهر قلوبنا بحب هذا الوطن المعطاء. شكرًا على هذه المبادرة الجميلة التي جمعت بين عبق التراث السعودي وجمال الجنيه الذهبي.', '/flowers.png'
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أم ريم الدوسري');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'جود بنت سلطان الشهري', 'طالبة', 'من الدرعية انطلقت الحكاية، واليوم نحتفي بـ 300 عام من المجد المتواصل. أفتخر بانتمائي لهذا الوطن العظيم وأدعو الله أن يحفظه ويديم عزه.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'جود بنت سلطان الشهري');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أ. جواهر بنت محمد السبيعي', 'مديرة', 'بين أصالة الماضي في الدرعية وطموح المستقبل في رؤية 2030، نفخر بغرس حب الوطن في قلوب بناتنا الطالبات. مبادرة وطنية مثرية تجسّد اعتزازنا بهويتنا السعودية.', '/watan-future.png'
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أ. جواهر بنت محمد السبيعي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أ. منى بنت صالح الغامدي', 'معلمة', 'سعيدة جدًا بتفاعل طالباتنا مع قصة الجنيه السعودي الذهبي وتاريخ التأسيس منذ عام 1139هـ. هكذا نصنع أثرًا تربويًا ووطنيًا يبقى في الذاكرة.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أ. منى بنت صالح الغامدي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'أ. نوف بنت عبدالعزيز العتيبي', 'معلمة', 'الجنيه السعودي الذهبي لعام 1448هـ ليس مجرد عملة تذكارية، بل هو وثيقة فخر تحكي لأجيالنا مسيرة ثلاثة قرون من التأسيس والوحدة والازدهار. دام عزّك يا وطن المجد والشموخ.', '/gold.jpeg'
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'أ. نوف بنت عبدالعزيز العتيبي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'ليان بنت فهد الحربي', 'طالبة', 'لون الخزامى وبريق الذهب في جنيه 1448هـ يذكّرنا بأن وطننا يجمع بين الجمال والقوة والأصالة. كل عام ووطني الغالي في قمة المجد والرفعة.', NULL
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'ليان بنت فهد الحربي');

INSERT INTO replies (school_id, name, role, message, image_data)
SELECT s.id, 'سارة بنت عبدالله القحطاني', 'طالبة', 'من قلب الدرعية العريقة وبيوتها الطينية الشامخة، نستلهم قصة 300 عام من المجد والعز. فخورة بوطني المملكة العربية السعودية وبإصدار الجنيه السعودي الذهبي 1448هـ الذي يخلّد تاريخنا العظيم.', '/diriyah-courtyard.png'
FROM schools s WHERE s.slug = '__showcase__' AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.school_id = s.id AND r.name = 'سارة بنت عبدالله القحطاني');
