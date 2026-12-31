// Habwah seed data — original sample questions. Replace/extend from Admin panel or cloud.
(function(){
// Designed category art (gradient + icon in CSS) instead of random stock
// photos that did not match category names. Secret ولا كلمة / وضح شوي
// images are inline SVG cards (emoji + name) so they always match.
const secretImg=(emoji,name)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(
 `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1d6e"/><stop offset="1" stop-color="#0a7a5c"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><text x="320" y="215" font-size="170" text-anchor="middle">${emoji}</text><text x="320" y="385" font-size="58" font-weight="bold" fill="#ffffff" text-anchor="middle" font-family="sans-serif">${name}</text></svg>`);
// type: standard | wala | letters | blur | order | nodots | wordtypes | lista
const cats=[
 ["football","كرة قدم","⚽","standard","عامة"],["wala","ولا كلمة","🤫","wala","خاصة"],
 ["general","معلومات عامة","💡","standard","عامة"],["history","تاريخ","🏛️","standard","عامة"],
 ["geo","جغرافيا","🌍","standard","عامة"],["screen","أفلام ومسلسلات","🎬","standard","عامة"],
 ["science","علوم","🔬","standard","عامة"],["food","أكلات شعبية","🍲","standard","عامة"],
 ["letters","حروف","🔤","letters","خاصة"],["blur","وضح شوي","🌫️","blur","خاصة"],
 ["order","ترتيب","🔢","order","خاصة"],["nodots","بدون نقاط","✒️","nodots","خاصة"],
 ["wordtypes","جماد نبات إنسان","🧩","wordtypes","أطفال"],["lista","اللستة","📋","lista","خاصة"],
 ["wala-football","ولا كلمة كروية","🏟️","wala","خاصة"],
 ["restaurants","مطاعم السعودية","🍔","standard","عامة"],
 ["prophets","قصص الأنبياء","📖","standard","عامة"]
];
const Q={
football:[["كم عدد لاعبي فريق كرة القدم داخل الملعب؟","11 لاعباً"],["ما مدة المباراة الأصلية دون أشواط إضافية؟","90 دقيقة"],["أي منتخب فاز بكأس العالم 2022؟","الأرجنتين"],["كم مرة فازت البرازيل بكأس العالم؟","5 مرات"],["ما اسم الملعب الرئيسي لنادي ريال مدريد؟","سانتياغو برنابيو"],["من الهداف التاريخي لكأس العالم؟","ميروسلاف كلوزه"]],
wala:[
 {text:"ما هذا المَعلم؟",answer:"برج إيفل",name:"برج إيفل",emoji:"🗼",emoji:"🗼"},
 {text:"ما هذا الحيوان؟",answer:"الأسد",name:"الأسد",emoji:"🦁"},
 {text:"ما هذه الأكلة؟",answer:"الكبسة",name:"الكبسة",emoji:"🍛"},
 {text:"ما هذا المكان؟",answer:"الكعبة المشرفة",name:"الكعبة المشرفة",emoji:"🕋"},
 {text:"ما هذه الوسيلة؟",answer:"الطائرة",name:"الطائرة",emoji:"✈️"},
 {text:"ما هذا الجرم؟",answer:"القمر",name:"القمر",emoji:"🌙"}],
general:[["كم عدد أيام السنة الكبيسة؟","366 يوماً"],["ما أكبر محيط في العالم؟","المحيط الهادئ"],["كم عدد ألوان قوس قزح؟","7 ألوان"],["ما العملة الرسمية لليابان؟","الين"],["كم عدد حروف اللغة العربية؟","28 حرفاً"],["ما أسرع حيوان بري؟","الفهد"]],
history:[["في أي عام هبط الإنسان على القمر أول مرة؟","1969"],["من بنى مدينة بغداد؟","أبو جعفر المنصور"],["ما أقدم حضارة في العراق؟","السومرية"],["متى انتهت الحرب العالمية الثانية؟","1945"],["من أول خليفة أموي؟","معاوية بن أبي سفيان"],["في أي عام تأسست المملكة العربية السعودية الحديثة؟","1932"]],
geo:[["ما عاصمة أستراليا؟","كانبرا"],["ما أطول نهر في العالم؟","النيل"],["ما أكبر صحراء حارة في العالم؟","الصحراء الكبرى"],["ما عاصمة كندا؟","أوتاوا"],["أي دولة تضم أكبر عدد من الجزر؟","السويد"],["ما أعلى قمة في أفريقيا؟","كليمنجارو"]],
screen:[["من الممثل الذي لعب دور جاك في فيلم تايتانيك؟","ليوناردو دي كابريو"],["ما اسم السفينة في فيلم تايتانيك؟","آر إم إس تايتانيك"],["من مخرج فيلم إنسبشن؟","كريستوفر نولان"],["ما اسم عائلة مسلسل بريكنغ باد الرئيسية؟","وايت"],["في أي عام صدر أول فيلم هاري بوتر؟","2001"],["من مؤلف رواية العرّاب؟","ماريو بوزو"]],
science:[["ما الرمز الكيميائي للماء؟","H2O"],["ما أقرب كوكب إلى الشمس؟","عطارد"],["كم عدد عظام جسم الإنسان البالغ؟","206"],["ما وحدة قياس القوة؟","نيوتن"],["ما الغاز الذي تمتصه النباتات؟","ثاني أكسيد الكربون"],["من وضع نظرية النسبية؟","ألبرت أينشتاين"]],
food:[["من أي بلد أصل أكلة الكبسة؟","السعودية"],["ما المكوّن الأساسي في الحمص؟","الحمص المطحون"],["من أي بلد أصل السوشي؟","اليابان"],["ما أكلة المنسف المشهورة في أي بلد؟","الأردن"],["ما المكوّن الرئيسي في الفلافل الشامية؟","الحمص أو الفول"],["من أي بلد أصل البيتزا؟","إيطاليا"]],
letters:[
 {text:"ما عاصمة المملكة العربية السعودية؟",answer:"الرياض",letter:"ر"},
 {text:"ما أكبر كوكب في المجموعة الشمسية؟",answer:"المشتري",letter:"م"},
 {text:"ما المعدن السائل في درجة حرارة الغرفة؟",answer:"الزئبق",letter:"ز"},
 {text:"ما أطول نهر في العالم؟",answer:"النيل",letter:"ن"},
 {text:"ما أول سورة في المصحف؟",answer:"الفاتحة",letter:"ف"},
 {text:"ما الحيوان الملقب بسفينة الصحراء؟",answer:"الجمل",letter:"ج"}],
blur:[
 {text:"ما هذا المَعلم؟",answer:"برج إيفل",name:"برج إيفل",emoji:"🗼"},
 {text:"ما هذا الحيوان؟",answer:"الباندا",name:"الباندا",emoji:"🐼"},
 {text:"ما هذه المدينة؟",answer:"دبي",name:"دبي",emoji:"🏙️"},
 {text:"ما هذه الأكلة؟",answer:"السوشي",name:"السوشي",emoji:"🍣"},
 {text:"ما هذا الكوكب؟",answer:"زحل",name:"زحل",emoji:"🪐"},
 {text:"ما هذه الآلة الموسيقية؟",answer:"العود",name:"العود",emoji:"🎸"}],
order:[
 {text:"رتّب الكواكب من الأقرب إلى الشمس",answer:"عطارد ← الزهرة ← الأرض ← المريخ",items:["عطارد","الزهرة","الأرض","المريخ"]},
 {text:"رتّب من الأصغر إلى الأكبر",answer:"النملة ← العصفور ← القط ← الحصان",items:["النملة","العصفور","القط","الحصان"]},
 {text:"رتّب وجبات اليوم من أولها",answer:"الفطور ← الغداء ← العشاء ← السحور",items:["الفطور","الغداء","العشاء","السحور"]},
 {text:"رتّب فصول السنة بدءاً من الربيع",answer:"الربيع ← الصيف ← الخريف ← الشتاء",items:["الربيع","الصيف","الخريف","الشتاء"]},
 {text:"رتّب من الأقصر إلى الأطول",answer:"الثانية ← الدقيقة ← الساعة ← اليوم",items:["الثانية","الدقيقة","الساعة","اليوم"]},
 {text:"رتّب مراحل نمو الفراشة",answer:"البيضة ← اليرقة ← الشرنقة ← الفراشة",items:["البيضة","اليرقة","الشرنقة","الفراشة"]}],
nodots:[
 {text:"العلم نور والجهل ظلام",answer:"العلم نور والجهل ظلام"},
 {text:"الوقت كالسيف إن لم تقطعه قطعك",answer:"الوقت كالسيف إن لم تقطعه قطعك"},
 {text:"من جد وجد ومن زرع حصد",answer:"من جد وجد ومن زرع حصد"},
 {text:"الصبر مفتاح الفرج",answer:"الصبر مفتاح الفرج"},
 {text:"خير الكلام ما قل ودل",answer:"خير الكلام ما قل ودل"},
 {text:"العقل السليم في الجسم السليم",answer:"العقل السليم في الجسم السليم"}],
wordtypes:[
 {text:"إنسان: ط_يب",answer:"طبيب",kind:"إنسان",missing:1,items:["إنسان|طبيب|1"]},
 {text:"حيوان: _سد",answer:"أسد",kind:"حيوان",missing:1,items:["حيوان|أسد|0"]},
 {text:"حيوان: _صا_ · نبات: ل_م_ن",answer:"حصان، ليمون",kind:"حيوان + نبات",missing:4,items:["حيوان|حصان|0,3","نبات|ليمون|1,3"]},
 {text:"إنسان: م_ن_س · جماد: ط_و_ة",answer:"مهندس، طاولة",kind:"إنسان + جماد",missing:4,items:["إنسان|مهندس|1,3","جماد|طاولة|1,3"]},
 {text:"إنسان: إ_ف_ئي · حيوان: عن_ب_ت · جماد: ك_م_را",answer:"إطفائي، عنكبوت، كاميرا",kind:"إنسان + حيوان + جماد",missing:6,items:["إنسان|إطفائي|1,3","حيوان|عنكبوت|2,4","جماد|كاميرا|1,3"]},
 {text:"بلاد: م_ل_ز_ا · نبات: ك_ث_ى · إنسان: ش_عر",answer:"ماليزيا، كمثرى، شاعر",kind:"بلاد + نبات + إنسان",missing:6,items:["بلاد|ماليزيا|1,3,5","نبات|كمثرى|1,3","إنسان|شاعر|1"]}],
lista:[
 {text:"اذكر أكبر عدد من عواصم الدول العربية",answer:"قائمة الإجابات الصحيحة",items:["الرياض","القاهرة","بغداد","دمشق","عمّان","الكويت","الدوحة","أبوظبي","مسقط","المنامة","بيروت","القدس","طرابلس","تونس","الجزائر","الرباط","الخرطوم","صنعاء"]},
 {text:"اذكر أكبر عدد من ألوان قوس قزح وما حولها",answer:"قائمة الإجابات الصحيحة",items:["أحمر","برتقالي","أصفر","أخضر","أزرق","نيلي","بنفسجي","وردي","أبيض","أسود","رمادي","بني"]},
 {text:"اذكر أكبر عدد من الحيوانات الأليفة",answer:"قائمة الإجابات الصحيحة",items:["قط","كلب","أرنب","حصان","جمل","بقرة","ماعز","خروف","دجاجة","بطة","حمامة","سمكة"]},
 {text:"اذكر أكبر عدد من الفواكه",answer:"قائمة الإجابات الصحيحة",items:["تفاح","موز","برتقال","عنب","مانجو","بطيخ","فراولة","أناناس","خوخ","كمثرى","رمان","تمر"]},
 {text:"اذكر أكبر عدد من المهن",answer:"قائمة الإجابات الصحيحة",items:["طبيب","معلم","مهندس","طيار","طباخ","نجار","حداد","مزارع","شرطي","إطفائي","محامي","صحفي"]},
 {text:"اذكر أكبر عدد من الكواكب والأجرام",answer:"قائمة الإجابات الصحيحة",items:["عطارد","الزهرة","الأرض","المريخ","المشتري","زحل","أورانوس","نبتون","الشمس","القمر"]}],
"wala-football":[
 {text:"من هذا اللاعب؟",answer:"ليونيل ميسي",name:"ليونيل ميسي",emoji:"🐐"},
 {text:"من هذا اللاعب؟",answer:"كريستيانو رونالدو",name:"كريستيانو رونالدو",emoji:"7️⃣"},
 {text:"من هذا اللاعب؟",answer:"محمد صلاح",name:"محمد صلاح",emoji:"👑"},
 {text:"من هذا اللاعب؟",answer:"كيليان مبابي",name:"كيليان مبابي",emoji:"🐢"},
 {text:"من هذا اللاعب؟",answer:"إرلينغ هالاند",name:"إرلينغ هالاند",emoji:"🤖"},
 {text:"من هذا اللاعب؟",answer:"سالم الدوسري",name:"سالم الدوسري",emoji:"🌪️"}],
restaurants:[
 ["ما اسم المطعم السعودي المشهور بوجبة شاورما الصاج والثومية؟","شاورمر"],
 ["ما اسم سلسلة المطاعم السعودية المعروفة بالدجاج المقلي الحار والثوم؟","البيك"],
 ["ما اسم المطعم الذي يقدم برغر اللحم بخبز البطاطس وبدأ من الرياض؟","برغرايزر"],
 ["ما اسم مطعم الشاورما الشهير الذي شعاره ديك أحمر؟","ماما نورة"],
 ["ما اسم سلسلة البيتزا السعودية القديمة المشهورة ببيتزا الخضار؟","مايسترو بيتزا"],
 ["ما اسم سلسلة مطاعم الوجبات السريعة السعودية التي تأسست في الرياض عام 1981؟","هرفي"]],
prophets:[
 ["من النبي الذي ابتلعه الحوت؟","يونس عليه السلام"],
 ["من النبي الذي بنى السفينة بأمر الله؟","نوح عليه السلام"],
 ["من النبي الذي أُلقي في النار فكانت برداً وسلاماً؟","إبراهيم عليه السلام"],
 ["من النبي الذي كلّمه الله عند جبل الطور؟","موسى عليه السلام"],
 ["ما اسم المخلوق الذي أكل عصا سليمان عليه السلام بعد موته؟","دابة الأرض (الأرضة)"],
 ["من النبي الذي رُفع إلى السماء وهو حي ولم يمت؟","إدريس عليه السلام"]]

};
const points=[200,200,400,400,600,600];
window.HABWAH_SEED={
 categories:cats.map(([id,name,icon,type,group])=>({id,name,icon,type:type||"standard",group:group||"عامة",image:""})),
 questions:Object.entries(Q).flatMap(([categoryId,list])=>list.map((entry,i)=>{
   const e=Array.isArray(entry)?{text:entry[0],answer:entry[1]}:entry;
   const cat=cats.find(c=>c[0]===categoryId);
   return {id:`${categoryId}-${i+1}`,categoryId,points:categoryId==="lista"?3600:points[i],
     text:e.text,answer:e.answer,name:e.name||"",type:cat?cat[3]:"standard",
     items:e.items||[],letter:e.letter||"",kind:e.kind||"",missing:e.missing??-1,
     qImage:(cat&&(cat[3]==="wala"||cat[3]==="blur"))?secretImg(e.emoji||"❓",e.name||e.answer):(e.qImage||""),
     qVideo:"",qAudio:"",aImage:"",aVideo:"",aAudio:""};
 }))
};
// Extra real question bank (200/400/600 ×2 per category). Used to
// replace old placeholder questions in existing state and for the
// demo AI generator, so no «عدّله هنا» placeholders ever appear.
const B=(points,text,answer,extra)=>Object.assign({points,text,answer},extra||{});
window.HABWAH_QUESTION_BANK={
football:[B(200,"كم عدد أشواط مباراة كرة القدم؟","شوطان"),B(200,"ما لون بطاقة الطرد في كرة القدم؟","الأحمر"),
 B(400,"أين أُقيمت أول بطولة كأس عالم عام 1930؟","الأوروغواي"),B(400,"من فاز بكأس أمم أوروبا 2024؟","إسبانيا"),
 B(600,"من أول لاعب سجّل هاتريك في نهائي كأس العالم؟","جيف هيرست"),B(600,"من أكثر لاعب مشاركة في مباريات كأس العالم؟","ليونيل ميسي")],
wala:[B(200,"ما هذا المَعلم؟","برج خليفة",{name:"برج خليفة",emoji:"🏙️"}),B(200,"ما هذا الحيوان؟","الفيل",{name:"الفيل",emoji:"🐘"}),
 B(400,"ما هذه الأكلة؟","البيتزا",{name:"البيتزا",emoji:"🍕"}),B(400,"ما هذه الآلة؟","البيانو",{name:"البيانو",emoji:"🎹"}),
 B(600,"ما هذا الكوكب؟","زحل",{name:"زحل",emoji:"🪐"}),B(600,"ما هذه الرياضة؟","الملاكمة",{name:"الملاكمة",emoji:"🥊"})],
general:[B(200,"كم ساعة في اليوم؟","24 ساعة"),B(200,"ما عاصمة المملكة العربية السعودية؟","الرياض"),
 B(400,"كم عدد قارات العالم؟","7 قارات"),B(400,"ما أكبر كوكب في المجموعة الشمسية؟","المشتري"),
 B(600,"من رسم لوحة الموناليزا؟","ليوناردو دا فينشي"),B(600,"ما أطول عظمة في جسم الإنسان؟","عظمة الفخذ")],
history:[B(200,"من أول رئيس للولايات المتحدة؟","جورج واشنطن"),B(200,"من قائد فتح الأندلس؟","طارق بن زياد"),
 B(400,"في أي عام سقط جدار برلين؟","1989"),B(400,"من مؤسس الدولة العباسية؟","أبو العباس السفاح"),
 B(600,"في أي عام وقعت معركة عين جالوت؟","1260"),B(600,"من بنى قبة الصخرة في القدس؟","عبد الملك بن مروان")],
geo:[B(200,"ما أكبر دولة في العالم مساحة؟","روسيا"),B(200,"ما عاصمة اليابان؟","طوكيو"),
 B(400,"ما أطول نهر في قارة آسيا؟","نهر اليانغتسي"),B(400,"ما أصغر دولة في العالم؟","الفاتيكان"),
 B(600,"ما المضيق الذي يفصل آسيا عن أمريكا الشمالية؟","مضيق بيرينغ"),B(600,"ما عاصمة نيوزيلندا؟","ويلينغتون")],
screen:[B(200,"من بطل سلسلة أفلام جون ويك؟","كيانو ريفز"),B(200,"في أي مدينة تدور أحداث مسلسل عائلة سمبسون؟","سبرينغفيلد"),
 B(400,"من مخرج فيلم تايتانيك؟","جيمس كاميرون"),B(400,"ما أول فيلم رسوم متحركة طويل من ديزني؟","بياض الثلج والأقزام السبعة"),
 B(600,"من الممثل الفائز بالأوسكار عن دور الجوكر عام 2020؟","خواكين فينيكس"),B(600,"كم عدد جوائز الأوسكار التي فاز بها فيلم تايتانيك؟","11 جائزة")],
science:[B(200,"ما الغاز الذي نتنفسه للبقاء؟","الأكسجين"),B(200,"ما الكوكب الملقب بالكوكب الأحمر؟","المريخ"),
 B(400,"ما وحدة قياس التيار الكهربائي؟","الأمبير"),B(400,"ما العدد الذري لعنصر الكربون؟","6"),
 B(600,"كم سرعة الضوء في الفراغ تقريباً؟","300 ألف كيلومتر في الثانية"),B(600,"من اكتشف البنسلين؟","ألكسندر فلمنغ")],
food:[B(200,"من أي بلد أصل أكلة التاكو؟","المكسيك"),B(200,"ما المكوّن الأساسي لصنع الخبز؟","الدقيق"),
 B(400,"ما أكلة النودلز اليابانية الشهيرة في المرق؟","الرامن"),B(400,"ما المادة التي تعطي الكركم لونه الأصفر؟","الكركمين"),
 B(600,"ما أغلى بهار في العالم بالوزن؟","الزعفران"),B(600,"من أي حبوب يُصنع الكسكس المغربي؟","سميد القمح")],
letters:[B(200,"ما عاصمة مصر؟", "القاهرة",{letter:"ق"}),B(200,"ما أكبر حيوان بحري؟","الحوت",{letter:"ح"}),
 B(400,"ما المعدن الأصفر الثمين؟","الذهب",{letter:"ذ"}),B(400,"ما عاصمة فرنسا؟","باريس",{letter:"ب"}),
 B(600,"ما العنصر الذي رمزه الكيميائي Fe؟","الحديد",{letter:"ح"}),B(600,"ما المدينة السعودية المطلة على البحر الأحمر غرباً؟","جدة",{letter:"ج"})],
blur:[B(200,"ما هذا المَعلم؟","ساعة بيغ بن",{name:"ساعة بيغ بن",emoji:"🕰️"}),B(200,"ما هذا الحيوان؟","الفيل",{name:"الفيل",emoji:"🐘"}),
 B(400,"ما هذه المعالم؟","أهرامات الجيزة",{name:"أهرامات الجيزة",emoji:"🔺"}),B(400,"ما هذه الأكلة؟","البرغر",{name:"البرغر",emoji:"🍔"}),
 B(600,"ما هذا الجرم؟","الشمس",{name:"الشمس",emoji:"☀️"}),B(600,"ما هذه الآلة الموسيقية؟","البيانو",{name:"البيانو",emoji:"🎹"})],
order:[B(200,"رتّب من الأصغر إلى الأكبر", "حبة رمل ← كرة تنس ← كرة قدم ← سيارة",{items:["حبة رمل","كرة تنس","كرة قدم","سيارة"]}),
 B(200,"رتّب مراحل التعليم من الأولى", "الابتدائي ← المتوسط ← الثانوي ← الجامعي",{items:["الابتدائي","المتوسط","الثانوي","الجامعي"]}),
 B(400,"رتّب الشهور الميلادية من أول السنة", "يناير ← فبراير ← مارس ← أبريل",{items:["يناير","فبراير","مارس","أبريل"]}),
 B(400,"رتّب من الأقصر إلى الأطول", "المتر ← الكيلومتر ← الميل ← السنة الضوئية",{items:["المتر","الكيلومتر","الميل","السنة الضوئية"]}),
 B(600,"رتّب الكواكب من الأقرب إلى الشمس بعد الأرض", "المريخ ← المشتري ← زحل ← أورانوس",{items:["المريخ","المشتري","زحل","أورانوس"]}),
 B(600,"رتّب من الأبرد إلى الأسخن", "الثلج ← الماء ← الشاي ← النار",{items:["الثلج","الماء","الشاي","النار"]})],
nodots:[B(200,"العلم في الصغر كالنقش على الحجر","العلم في الصغر كالنقش على الحجر"),
 B(200,"الصحة تاج على رؤوس الأصحاء","الصحة تاج على رؤوس الأصحاء"),
 B(400,"من حفر حفرة لأخيه وقع فيها","من حفر حفرة لأخيه وقع فيها"),
 B(400,"الكتاب خير جليس في الزمان","الكتاب خير جليس في الزمان"),
 B(600,"لا تؤجل عمل اليوم إلى الغد","لا تؤجل عمل اليوم إلى الغد"),
 B(600,"الوقت من ذهب فلا تضيعه","الوقت من ذهب فلا تضيعه")],
wordtypes:[B(200,"أكمل الكلمة: جماد للكتابة","قلم",{kind:"جماد",missing:1}),
 B(200,"أكمل الكلمة: فاكهة حمراء","تفاح",{kind:"نبات",missing:2}),
 B(400,"أكمل الكلمة: إنسان يقود الطائرة","طيار",{kind:"إنسان",missing:1}),
 B(400,"أكمل الكلمة: جماد لقياس الوقت","ساعة",{kind:"جماد",missing:2}),
 B(600,"أكمل الكلمة: خضار ورقي أخضر","خس",{kind:"نبات",missing:0}),
 B(600,"أكمل الكلمة: إنسان يعالج الأسنان","طبيب",{kind:"إنسان",missing:2})],
lista:[B(3600,"اذكر أكبر عدد من دول الخليج العربي","قائمة الإجابات الصحيحة",{items:["السعودية","الكويت","قطر","البحرين","الإمارات","عُمان","العراق"]}),
 B(3600,"اذكر أكبر عدد من الرياضات","قائمة الإجابات الصحيحة",{items:["كرة قدم","سلة","تنس","سباحة","ملاكمة","جودو","جولف","طائرة","يد","مصارعة"]}),
 B(3600,"اذكر أكبر عدد من الألوان","قائمة الإجابات الصحيحة",{items:["أحمر","أزرق","أخضر","أصفر","برتقالي","بنفسجي","وردي","أبيض","أسود","رمادي","بني","ذهبي"]}),
 B(3600,"اذكر أكبر عدد من حيوانات المزرعة","قائمة الإجابات الصحيحة",{items:["بقرة","خروف","ماعز","دجاجة","بطة","حصان","حمار","جمل","أرنب","ديك"]}),
 B(3600,"اذكر أكبر عدد من المواد الدراسية","قائمة الإجابات الصحيحة",{items:["رياضيات","علوم","عربي","إنجليزي","تاريخ","جغرافيا","فيزياء","كيمياء","أحياء","حاسب"]}),
 B(3600,"اذكر أكبر عدد من مدن السعودية","قائمة الإجابات الصحيحة",{items:["الرياض","جدة","مكة","المدينة","الدمام","الخبر","الطائف","أبها","تبوك","حائل","بريدة","نجران"]})],
"wala-football":[B(200,"من هذا اللاعب؟","نيمار",{name:"نيمار",emoji:"🎩"}),B(200,"من هذا اللاعب؟","كريم بنزيما",{name:"كريم بنزيما",emoji:"9️⃣"}),
 B(400,"من هذا اللاعب؟","لوكا مودريتش",{name:"لوكا مودريتش",emoji:"🎻"}),B(400,"من هذا اللاعب؟","هاري كين",{name:"هاري كين",emoji:"🎯"}),
 B(600,"من هذا اللاعب؟","زلاتان إبراهيموفيتش",{name:"زلاتان إبراهيموفيتش",emoji:"🦁"}),B(600,"من هذا اللاعب؟","تشافي هيرنانديز",{name:"تشافي هيرنانديز",emoji:"🧠"})],
restaurants:[B(200,"ما اسم المطعم السعودي المشهور بالمسحب الحار؟","البيك"),B(200,"ما اسم مطعم الشاورما السعودي المشهور بصوص الثوم؟","شاورمر"),
 B(400,"ما اسم سلسلة مطاعم الشاورما التي بدأت من الرياض وشعارها برتقالي؟","شاورمر"),B(400,"ما اسم المطعم السعودي المتخصص بالمندي والحنيذ؟","الرومانسية"),
 B(600,"ما اسم أول مطعم سعودي للوجبات السريعة تأسس في جدة عام 1974؟","البيك"),B(600,"ما اسم سلسلة البيتزا السعودية التي تأسست عام 2011؟","مايسترو بيتزا")],
prophets:[B(200,"من أول الأنبياء؟","آدم عليه السلام"),B(200,"من النبي صاحب قميص يوسف؟","يعقوب عليه السلام"),
 B(400,"من النبي الذي أُوتي الزبور؟","داود عليه السلام"),B(400,"من النبي الذي فسّر رؤيا الملك في مصر؟","يوسف عليه السلام"),
 B(600,"من النبي الذي بعثه الله إلى قوم عاد؟","هود عليه السلام"),B(600,"من النبي الذي بعثه الله إلى قوم ثمود؟","صالح عليه السلام")],
generic:[B(200,"كم عدد أيام الأسبوع؟","7 أيام"),B(200,"ما لون السماء في يوم صافٍ؟","الأزرق"),
 B(400,"كم عدد أضلاع الشكل السداسي؟","6 أضلاع"),B(400,"ما أسرع وسيلة نقل للمسافات الطويلة؟","الطائرة"),
 B(600,"ما أعمق نقطة في محيطات الأرض؟","خندق ماريانا"),B(600,"من أول من صعد إلى الفضاء؟","يوري غاغارين")]
};

// Pre-v158 wordtypes questions, reference ONLY: exact-replace purged
// them from selectable content, but ongoing/history boards that
// reference their ids must keep playing (qById fallback). Never
// merged into state, never counted, never picked for new games.
window.HABWAH_LEGACY_QUESTIONS=[{"id": "wordtypes-20261225-1", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "بيطار", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-2", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "حجام", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-3", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "خزاف", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-4", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "صباغ", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-5", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 1, "points": 200, "text": "أكمل الكلمة", "answer": "قطا", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-6", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "شاهين", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-7", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "حبارى", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-8", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 1, "points": 200, "text": "أكمل الكلمة", "answer": "خشف", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-9", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 1, "points": 200, "text": "أكمل الكلمة", "answer": "سدر", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-10", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "أراك", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-11", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 1, "points": 200, "text": "أكمل الكلمة", "answer": "شيح", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-12", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 1, "points": 200, "text": "أكمل الكلمة", "answer": "رمث", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-13", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "منجل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-14", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "هاون", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-15", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "قربة", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-16", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 200, "text": "أكمل الكلمة", "answer": "غربال", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-17", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "خراز", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-18", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "دباغ", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-19", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "سراج", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-20", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "قصار", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-21", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "يعفور", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-22", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "سرحان", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-23", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "ظليم", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-24", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "خنوص", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-25", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "عرفج", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-26", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "حنظل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-27", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "عوسج", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-28", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 1, "points": 400, "text": "أكمل الكلمة", "answer": "سمر", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-29", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "محراث", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-30", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "مثقب", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-31", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "مجذاف", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-32", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 400, "text": "أكمل الكلمة", "answer": "منخل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-33", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "سقاء", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-34", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "كحال", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-35", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "جهبذ", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-36", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "إنسان", "missing": 3, "points": 600, "text": "أكمل الكلمة", "answer": "صيرفي", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-37", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "جؤذر", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-38", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "هيثم", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-39", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 3, "points": 600, "text": "أكمل الكلمة", "answer": "عكرمة", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-40", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "حيوان", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "أروية", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-41", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "قيصوم", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-42", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "بشام", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-43", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "إسحل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-44", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "نبات", "missing": 1, "points": 600, "text": "أكمل الكلمة", "answer": "غاف", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-45", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "إزميل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-46", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "مرجل", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-47", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 3, "points": 600, "text": "أكمل الكلمة", "answer": "قسطاس", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}, {"id": "wordtypes-20261225-48", "categoryId": "wordtypes", "type": "wordtypes", "items": [], "letter": "", "kind": "جماد", "missing": 2, "points": 600, "text": "أكمل الكلمة", "answer": "فرجار", "name": "", "qImage": "", "qVideo": "", "qAudio": "", "aImage": "", "aVideo": "", "aAudio": ""}];
window.HABWAH_SECRET_IMG=secretImg;
window.HABWAH_LIFELINES=[
 {id:"call",name:"اتصال بصديق",icon:"📞",color:"#00a651",when:"بعد ما تشوف السؤال",desc:"اتصل بصديق يساعدك في الإجابة"},
 {id:"pit",name:"الحفرة",icon:"🕳️",color:"#1b6ac9",when:"قبل ما تشوف السؤال",desc:"فعّلها من اللوحة: إذا جاوبت صح تكسب نقاط السؤال وتنخصم نفس النقاط من خصمك"},
 {id:"double",name:"جاوب جوابين",icon:"↔️",color:"#e63329",when:"بعد ما تشوف السؤال",desc:"عندك فرصتين تجاوب فيهم على نفس السؤال"},
 {id:"bench",name:"استريح",icon:"🪑",color:"#f5600b",when:"بعد ما تشوف السؤال",desc:"استبعد أقوى لاعب عند خصمك من هذا السؤال"},
 {id:"trap",name:"الفخ",icon:"🪤",color:"#7c3aed",when:"بعد ما تشوف السؤال",desc:"مرّر السؤال لخصمك: إذا ما جاوب صح يخسر نقاطه"}
];
})();
