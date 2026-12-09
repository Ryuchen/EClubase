const numberFormat = new Intl.NumberFormat('zh-CN');

function priceTable(name, post, columns, rows, note = '') {
  return { name, post, columns, rows, note };
}

const cargoColumns = ['订单价（元）', '累计带出（万）'];
const medicineColumns = ['订单价（元）', '基础保底（万）', '止痛药（粒）'];
const goldColumns = ['套餐', '订单价（元）', '金红格数', '过程金额计入保底'];
const materialColumns = ['订单价（元）', '基础保底（万）'];
const companionColumns = ['档位', '机密（元/人·小时）', '绝密（元/人·小时）'];
const pcCargoAbsolute = priceTable('常规物资单', '145442956914983936', cargoColumns, [
  [188, 1088], [288, 1688], [488, 2888], [688, 4088], [888, 5288], [1688, 10088],
]);
const pcCargoSecret = priceTable('常规物资单', '145443285362541312', cargoColumns, [
  [138, 1088], [238, 1888], [438, 3488], [638, 5088], [838, 6688], [1238, 9888],
]);
const mobileCargoAbsolute = priceTable('常规物资单', '145453877255209216', cargoColumns, [
  [168, 1488], [268, 2488], [368, 3588], [468, 4688], [668, 6888], [868, 9088],
]);
const bossRates = priceTable('撬开 BOSS 的保险柜', '154532488897627136', ['套餐', '订单价（元）', '基础保底（万）', '任务次数'], [
  ['基础版', 788, 2088, 2], ['进阶版', 1688, 5888, 5],
]);

const mobileExperience = '147637617893049088';
const experienceColumns = ['套餐', '订单价（元）', '累计保底（万）'];

const kookPriceGroups = {
  pc: [
    {
      name: '绝密价目', channel: '6005992498433727', tables: [
        pcCargoAbsolute,
        bossRates,
        priceTable('止痛药大王', '147584585885024768', medicineColumns, [
          [288, 888, 33], [488, 1888, 66], [688, 2888, 100], [888, 3888, 138],
        ]),
      ],
    },
    {
      name: '机密价目', channel: '4688057708982492', tables: [
        pcCargoSecret,
        priceTable('黄金矿工·机密版', '150575227582021888', goldColumns, [
          ['体验版', 388, 88, '计入'], ['标准版', 488, 88, '不计入'],
          ['基础版', 688, 188, '计入'], ['进阶版', 988, 188, '不计入'],
        ]),
        priceTable('止痛药大王', '147584601471058688', medicineColumns, [
          [188, 1088, 44], [288, 2288, 88], [488, 2888, 132], [688, 3888, 176],
        ]),
      ],
    },
    {
      name: '陪玩价目', channel: '6730156561432080', tables: [
        priceTable('三角洲常规陪玩', '142257884246311680', companionColumns, [
          ['娱乐', 60, '—'], ['技术', 80, '—'], ['大师', 90, 100], ['王者', 110, 120],
          ['传奇', 130, 140], ['荣耀', 140, 160], ['明星', 160, 200],
        ], '表内为每人每小时基础价。单陪加价、包天及对应计时规则见下方海报。'),
      ],
    },
  ],
  mobile: [
    {
      name: '绝密价目', channel: '2978212186032698', tables: [
        mobileCargoAbsolute,
        priceTable('体验单', '147637617893049088', experienceColumns, [
          ['新客专享', 88, 788], ['新客超值券', 98, 1314], ['每日一单', 128, 1088], ['每日超值券', 188, 1688],
        ], '新客专享按同一三角洲 UID 限一次。每日档按公告适用条件办理。'),
        priceTable('沙色保险单', '145463384769298688', ['订单价（元）', '沙色保险', '常规大保险', '保底（万）'], [
          [108, 2, 3, 688], [308, 6, 8, 1688], [508, 10, 15, 3288],
        ]),
        priceTable('黄金矿工·常规版', '145507781712019968', goldColumns, [
          ['体验版', 288, 50, '计入'], ['标准版', 388, 50, '不计入'], ['基础版', 588, 108, '计入'],
          ['进阶版', 788, 108, '不计入'], ['豪华版', 1088, 218, '计入'], ['终极版', 1488, 218, '不计入'],
        ]),
        priceTable('止痛药大王', '149526715989754112', medicineColumns, [
          [188, 888, 33], [388, 1888, 66], [588, 2888, 100],
        ]),
      ],
    },
    {
      name: '机密价目', channel: '7620991733293040', tables: [
        priceTable('体验单', mobileExperience, experienceColumns, [
          ['新客专享', 68, 788], ['每日一单', 108, 1088],
        ], '新客专享按同一三角洲 UID 限一次。每日档按公告适用条件办理。'),
        priceTable('物资银行单', '145454858839785984', ['订单价（元）', '带出（万）', '限局（局）', '超局追加（万）'], [
          [138, 1188, 8, 600], [288, 2588, 16, 1300], [438, 4088, 26, 2200], [568, 5588, 36, 3200], [1088, 9488, 60, 5700],
        ], '本单限机密航天。达到表列局数仍未完成，按档追加保底。'),
        priceTable('止痛药大王', '149526814253908224', medicineColumns, [
          [168, 1088, 22], [268, 2288, 44], [468, 2888, 66],
        ]),
      ],
    },
    {
      name: '陪玩价目', channel: '3314131381249551', tables: [
        priceTable('三角洲常规陪玩', '145464184136532992', companionColumns, [
          ['娱乐', 60, '—'], ['技术', 80, '—'], ['大师', '—', 100], ['传奇', '—', 140],
        ], '表内为每人每小时基础价。单陪加价、包天及对应计时规则见下方海报。'),
      ],
    },
  ],
};

// 同一张原图明确列了两种难度。机密专区引用同一原帖，商品清单仍按实际发帖频道计数。
const pcTrialPost = '127663269358862592';
const pcDuoPost = '150880232939716864';
const trialNote = '新客专享限同一三角洲 UID 一次。每日套餐的适用条件见下方海报。';
kookPriceGroups.pc[0].tables.push(
  priceTable('体验单', pcTrialPost, experienceColumns, [
    ['新客专享', 108, 688], ['每日一单', 138, 788], ['每日超值券', 188, 1188],
  ], trialNote),
  priceTable('男女搭配 干活好累', pcDuoPost, ['难度', '订单价（元）', '初始时间（分钟）'], [['绝密', 488, 120]]),
);
kookPriceGroups.pc[1].tables.push(
  priceTable('体验单', pcTrialPost, experienceColumns, [
    ['新客专享', 68, 428], ['新客超值券', 98, 988], ['每日一单', 108, 988],
  ], trialNote),
  priceTable('男女搭配 干活好累', pcDuoPost, ['难度', '订单价（元）', '初始时间（分钟）'], [['机密', 388, 120]]),
);

// 追加经当前商品海报核实的套餐，保留旧书签使用的原表序号。
kookPriceGroups.pc[0].tables.push(
  priceTable('大富翁', '150880868309664256', ['玩法', '圈数', '订单价（元）', '基础保底（万）'], [
    ['欧美版', '一圈', 488, 1688], ['欧美版', '两圈', 888, 4288],
    ['欧皇版', '一圈', 888, 4288], ['欧皇版', '两圈', 1688, 6488],
  ]),
  priceTable('黄金矿工·常规版', '146033345401192960', goldColumns, [
    ['体验版', 388, 50, '计入'], ['标准版', 488, 50, '不计入'], ['基础版', 688, 108, '计入'],
    ['进阶版', 988, 108, '不计入'], ['豪华版', 1188, 208, '计入'], ['终极版', 1688, 208, '不计入'],
  ]),
  priceTable('寻枪令', '150879995676328192', ['订单价（元）', '不同枪械（把）', '基础保底（万）', '灯牌另加（万）'], [
    [688, 12, 1688, 888], [1288, 15, 2688, 1288], [2388, 18, 3688, 2288],
  ]),
  priceTable('这局你买单', '150880753989714688', materialColumns, [[288, 688], [488, 1088], [888, 1888]]),
);
kookPriceGroups.pc[1].tables.push(
  priceTable('这局你买单', '150880792443093504', materialColumns, [[188, 688], [288, 1088], [488, 1888]]),
);

// 速览价绑定到当次核对的正文附件。KOOK 换图后自动回退到新海报，等待复核。
const kookCardQuotes = {
  // 端游绝密
  "154532488897627136": ["0pJ8duabdF0rn1tu.jpeg","¥788 起"],
  "150881105556276224": ["8jknMkMvtL1480u6.jpg","¥288 起","最低档为机房拓荒者。"],
  "150880985347522816": ["Bka9CSHG5b0m11j3.png","¥688 起"],
  "150880868309664256": ["5S3WMYSaEA1480u6.jpg","¥488 起"],
  "150880753989714688": ["zCqysIv07N0rg188.jpg","¥288 起"],
  "150880628680688384": ["hgZ3nHDyVq0sg16o.png","¥588 起"],
  "150880413781328640": ["u01RgCJHHs0on1da.png","¥688 起"],
  "150880232939716864": ["J8Jsl10gjT0q51ag.png","¥488 / 初始120分钟","绝密 488 元、机密 388 元，初始均为 120 分钟。有效时间随对局表现调整。"],
  "150880124777005568": ["nernEw3fTR0kp1mo.jpg","¥488 起"],
  "150879995676328192": ["WM9mUfmbyv0m11j3.png","¥688 起"],
  "149355961310511616": ["RizUWfRAGU1xo3xi.jpeg","¥188 起"],
  "147951362770993408": ["Gsk9QMAfiw2gwanc.jpg","¥388 起"],
  "147950984193114368": ["pLUegbWMOw1uo5k0.jpg","¥288 起"],
  "147586658038972672": ["AmcMnhXjjS2805xc.jpeg","¥688 起"],
  "147585683081396736": ["GNNZ5DynWk1z451j.png","¥15 / 盒起","巴克什支援位按击杀干员盒计费。下单前店内余额至少 500 元。"],
  "147584692906886144": ["6a6fctiNES1z43pb.png","¥288 起"],
  "147584585885024768": ["Rv0kKDik2w1z4559.png","¥288 起"],
  "147584456666907136": ["39G5KRK9ep1z4468.png","¥388 起"],
  "147584345383633664": ["ZcLXVT8JjC1z455r.png","¥288 起"],
  "147580108784272384": ["uWafbeFttr2gw7eo.png","¥288 起"],
  "147574943566004736": ["0ipxlE2sAQ1uo5k0.png","¥288 起"],
  "147565960390247168": ["PjUBFx6ori0a013h.png","¥328 起","巴克什体验档 328 元。预言为选购项目。"],
  "147563046573704192": ["sYp1ldt7pC0n81ga.png","¥218 起"],
  "146033345401192960": ["9zQB1KHiAQ2gw5k0.png","¥388 起"],
  "145509718457057536": ["dofPwHYgwc20847g.png","¥2,288 / 12小时"],
  "145509394069586176": ["yXwvflxh8V2gw7eo.png","¥388 起"],
  "145507599846998272": ["VBqFZRQmeU1uo4mo.jpg","¥188 起"],
  "145507346796249600": ["nob4rJY2Wn1uo5k0.png","¥288 起"],
  "145464080084238592": ["WmiLc1bXFu0au10p.png","¥688 起"],
  "145453226416669696": ["iE7TGsNnvk1e03u3.png","¥188 起","加仓为可选附加项目，按海报所列档位另算。"],
  "145442956914983936": ["0WpGMgyzoj1e040c.png","¥188 起"],
  "144891775088067584": ["L8dm44tycQ0zk2rk.jpg","¥328 起"],
  "144440240914838016": ["JuEQmn5Boa1uo4y0.png","¥288 起"],
  "144440106411905792": ["OZjz1eNPAo1uo4mo.png","¥288 起"],
  "144435292726633216": ["oIML6XW1ZA2bc5sc.png","¥188 起","商品标题写作「金蛋收集者」，海报使用「金弹收集者」。"],
  "144322339012649984": ["a0uMDHKWE12bc6y0.png","¥588 起"],
  "144188581819188224": ["mqs5ybQ2Vh1uo5k0.png","¥888 起"],
  "143883463064290048": ["puJhpQ700F2305u0.png","¥588 起"],
  "143883233384203008": ["NlHbjSQdtL23057i.png","¥1,288 起"],
  "143858136933990912": ["jJaONJB4Mn0au0wi.png","¥488 起"],
  "142245165237534976": ["8ZATWLXTEM2gw3pc.png","¥148 起"],
  "142244555452842496": ["0ARZEELSxd1xo3xi.png","¥188 起"],
  "142243369236562688": ["Uzsqr1HiaD2gw5k0.png","¥268 起"],
  "142243332880335616": ["0tKqminHwK2gw5k0.png","¥388 起"],
  "142243304409400320": ["kWkspaDFMd2gw5v3.png","常规 ¥168 起","常规清图 168 元，限时清图档 388 元起。"],
  "142164150057959936": ["LaMsYcFmQM1uo4k0.jpeg","¥288 起"],
  "142164120613945600": ["4DiJQWCBmf2gw652.png","¥388 起"],
  "142164040636957696": ["184Gj6ZfQY2gw7eo.png","¥388 起"],
  "142163824328311040": ["GZcWlevWal2gw7eo.png","¥288 起"],
  "139721164875367168": ["cNUHkSbRzW0u01x0.png","任务陪玩 ¥80 / 小时起"],
  "127663269358862592": ["D2Ls3ek38h1uo3pc.png","新客 ¥108 起","同一三角洲 UID 的新客专享限一次。绝密每日一单 138 元起。"],
  // 端游机密
  "150881176423236608": ["ruzE2JUIN31480u6.jpg","¥168 起"],
  "150881017475891968": ["brZ93UdfA80m11j3.png","¥388 起"],
  "150880792443093504": ["eQ8If0XvbB0rf189.jpg","¥188 起"],
  "150575227582021888": ["iyhUc9T6ZE0on1da.jpg","¥388 起"],
  "149356082240684544": ["DDKvvt3IiB1xo3xi.jpeg","¥188 起","商品标题写 800 万，正文海报标注机密巴克什单局收益大于 500 万。点单前请确认累计门槛。"],
  "147951205232935168": ["7lTsuN02121uo5k0.jpg","¥188 起"],
  "147586213811847680": ["kXWNUxPTeR1z451j.png","¥10 / 盒起","巴克什支援位按击杀干员盒计费。下单前店内余额至少 300 元。"],
  "147584711496041216": ["StqjekKS3f1z43pb.png","¥288 起"],
  "147584601471058688": ["tF5FzNrUGE1z4559.png","¥188 起"],
  "147584437373108992": ["02TRnkzu5b1z4468.png","¥188 起"],
  "147580140912640256": ["CatwhcZmkK2gw7eo.png","¥188 起"],
  "147578979493086208": ["VEoUuIMqoh1uo5k0.png","¥188 起"],
  "147578124073173760": ["jhrqEuzfaz0au16r.png","¥188 起"],
  "145509742851129600": ["sUb7qdWYvC20847g.png","¥1,288 / 8小时"],
  "145509439854609152": ["LSOYnZIoVB2gw7eo.png","¥288 起"],
  "145507747922707456": ["OHLL5p1gIY1uo4mo.png","¥188 起"],
  "145507648165380864": ["bV4Blh6zif1uo4mo.png","¥188 起"],
  "145453339260223744": ["H19z6ZEuq41e03u3.png","¥188 起","加仓为可选附加项目，按海报所列档位另算。"],
  "145443285362541312": ["gbRDQ0Bv9K1e03y0.png","¥138 起"],
  "144892004566827520": ["LSs36pL5hq1uo56o.png","¥248 起"],
  "144772060088894208": ["ETcpeXAVaj1uo5k0.png","¥188 起"],
  "144440274049836032": ["icV8bwUan41uo4y0.png","¥188 起"],
  "144436501491486976": ["dfo9BP9gFI0u02g3.png","¥288 起"],
  "144322462090273536": ["x2U1Fj4BpI2bc6y0.png","¥388 起"],
  "144188603411464704": ["GPjYa1kfzg1uo5k0.png","¥488 起"],
  "143883682426389504": ["IZdeOiVWD623057i.png","¥888 起"],
  "143858170941407488": ["OQMX8tyShA0au0wi.png","¥288 起"],
  "143745977067504384": ["9enjNz4I9e1uo4k0.jpeg","¥188 起"],
  "143471576522686720": ["BrFGdShf7Z2gw5uz.png","常规 ¥108 起","常规清图 108 元，限时清图档 288 元起。"],
  "142258228279902720": ["VQgb8eQo4J1xo3xi.png","¥188 起","商品标题写 1000 万，正文海报标注机密航天单局收益大于 600 万。点单前请确认累计门槛。"],
  "142258179156214784": ["ZUwZjSCifU2gw5k0.png","¥168 起"],
  "142258116392649216": ["H19z6ZEuq41e03u3.png","报价待确认","本商品配图为《物资银行单·端游机密版》。物资对赌单的独立报价请向接待确认。"],
  "142257935081275648": ["iOd74ymdJY2gw652.png","¥288 起"],
  "142257840055124736": ["yQQrufEn7M2gw7eo.png","¥188 起"],
  "142257690553353216": ["K7QCwJwFtC2gw7eo.png","¥188 起"],
  // 端游陪玩
  "142270762303095296": ["faZQ2l6UNU0u03a3.png","单陪 ¥40 / 小时起","海报按单陪、双陪和陪 2 分别计时。"],
  "146020455365476608": ["31ZgVtPIil0u01bn.jpg","按小时或局计费","计时档 40 元/小时起，排位档 20 元/把起。对应赔付条件见海报。"],
  "145920593852629504": ["gTjpN8oTIW2gw7x1.png","¥800 / 28局起"],
  "145920554224845824": ["YCey6MQimQ2gw7fv.png","¥140 起","新赛季单双定位赛，同下双号的折扣见海报。"],
  "145920474415628544": ["9r4mU8agGY2gw7ug.png","¥388 / 8小时起"],
  "145920397173326848": ["P8arn9Yl5J2gw8g5.png","按段位或分数计费","外服代练 100 元/小段、388 元/大段起，打分 6 元/分起，按区服确认。"],
  "145920332765593856": ["9DrrmFuBfk2gw7gg.png","¥3.5 / 分起","大师 100 分、宗师 80 分、王者 60 分起接。"],
  "145920292131176960": ["EXsDLufJA72gw8js.png","¥40 / 小段起"],
  "145920225710179072": ["JU0qWMPfZc2gw67x.png","¥35 / 小时起"],
  "145920196048060672": ["kQM7pTvhu12gw4pv.png","组排 ¥40 / 小时起","同一张海报的匹配价为 35 元/小时起。"],
  "145920153987580672": ["93KrgxIQdo2gw6u8.png","¥35 / 小时起"],
  "143528813219808000": ["zIE0lEKn7m2gw543.png","¥40 / 小时起"],
  "143528460277515264": ["cdTGYkgp1g0zk8mc.jpg","按局或小时计费","技术区 30 元/局起，计时档 40 元/小时起。教学和包天另列。"],
  "142814215135035904": ["TAivOPFejl0p01w3.png"],
  "142814050365997824": ["XiDyMJYsbe0p01s9.png","门票及陪玩费","门票 48.8 元起，另需预付半小时陪玩费。结算按对局结果核算。"],
  "142456588223906816": ["b5Hzt9OpCg0q9215.png","按物资或任务计费","常规跑刀 55 元/1000 万起，高阶 70 元/1000 万起，部门任务 1.5 元/点起。"],
  "142257884246311680": ["Tg2JtMhgRG0rs2lp.jpg","¥60 / 人·小时起","机密娱乐双陪的每人基础价为 60 元/小时，绝密大师档 100 元/人·小时起。"],
  // 手游绝密
  "149526715989754112": ["XaZzKl6esN1z4559.png","¥188 起"],
  "149356130475180800": ["mUanqFwVmG1xo3xi.jpeg","¥188 起"],
  "147637617893049088": ["apXLfGjCt61uo3pc.png","新客 ¥88 起","同一三角洲 UID 的新客专享限一次。绝密每日一单 128 元起。"],
  "147581826771190528": ["l5JKNZGE1H0au0wb.png","¥268 起"],
  "147580295145587456": ["2IoBHlA8iF0n81ga.png","¥108 起"],
  "145568384002556672": ["dZBkSAhKDP2bc6y0.png","¥488 起"],
  "145560212625949184": ["aGeBxHBShl1uo4mo.jpg","¥188 起"],
  "145559939526426880": ["sR7lGms3NO1uo5k0.png","¥288 起"],
  "145559809670775296": ["sVPzPs3ov52gw6dc.png","¥288 起"],
  "145509626954121728": ["gLmXQay0ch0o21eh.png","¥1,688 / 12小时"],
  "145507781712019968": ["PijG9UafV02gw5k0.png","¥288 起"],
  "145464123939881984": ["mSl7Jf8EtF2gw8d2.png","¥588 起"],
  "145463384769298688": ["0NF2RXezu12gw3pc.png","¥108 起"],
  "145462930358404096": ["RLOZSwBejF2gw7eo.png","¥228 起"],
  "145461255270826240": ["y0kE6N8Ofh2gw5v3.png","常规 ¥108 起","常规清图 108 元，限时清图档 228 元起。"],
  "145459596104827136": ["tFABnjcDDV2gw5k0.png","¥188 起"],
  "145456107232428800": ["jdVCapqaWL2gw5k0.png","¥168 起"],
  "145455571938575104": ["otb4Alk6yS1xo3xi.png","¥188 起"],
  "145454790472630528": ["HLmWaO9zYL1e03u3.png","¥148 起"],
  "145453877255209216": ["odDGAHGs9S1e040c.png","¥168 起"],
  // 手游机密
  "149526814253908224": ["l4Pe9icffM1z4559.png","¥168 起"],
  "149507512989647616": ["MoJcKnTJjG1e03u3.png","¥138 起"],
  "149502639946597376": ["EDcg1kRu5k1xo3xi.jpg","¥188 起","商品标题写 1000 万，正文海报标注机密航天单局收益大于 600 万。点单前请确认累计门槛。"],
  "149356183742841088": ["SDhGQjIVWK1xo3xi.jpeg","¥188 起","商品标题写 800 万，正文海报标注机密巴克什单局收益大于 500 万。点单前请确认累计门槛。"],
  "147581862758319104": ["NavYhgLfIn0au0wb.png","¥168 起"],
  "145568430056014080": ["JZqryTq8Fw2bc6y0.png","¥288 起"],
  "145560328187413504": ["CvjphO0DVe1uo4mo.png","¥188 起"],
  "145559986519409408": ["C9d48X87o71uo5k0.png","¥188 起"],
  "145559868995011328": ["zu621GoqeD1uo4mo.png","¥188 起"],
  "145509660122677760": ["RzxyXth68j20847g.png","¥1,288 / 10小时"],
  "145463142959284480": ["DAYEgrqKP52gw7eo.png","¥128 起"],
  "145461326221672704": ["2yuKfoOec72gw5uz.png","常规 ¥88 起","常规清图 88 元，限时清图档 128 元起。"],
  "145459630481342976": ["JxnKBsp1PH2gw5k0.png","¥188 起"],
  "145456190497752064": ["6oHeIdlC9k2gw5k0.png","¥128 起"],
  "145454858839785984": ["d8NCeYYbkE1e03u3.png","¥138 起"],
  // 手游陪玩
  "145485066804396288": ["28YBPc6aMm2gw8fb.png"],
  "145464230542311680": ["plVqCtMFHN2gw9pw.png","单陪 ¥40 / 小时起","单陪 40 元/小时，双陪 78 元/小时，陪 2 为 45 元/小时。"],
  "145464184136532992": ["CjT5iaLqSw1uo677.png","¥60 / 人·小时起","机密娱乐双陪的每人基础价为 60 元/小时，绝密大师档 100 元/人·小时起。"],
};

function renderPriceTable(entry) {
  const section = document.createElement('div');
  section.className = 'price-table';
  const table = document.createElement('table');
  table.className = 'rates-table';
  table.createCaption().textContent = entry.name;

  const heading = table.createTHead().insertRow();
  for (const column of entry.columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = column;
    heading.append(cell);
  }

  const body = table.createTBody();
  for (const values of entry.rows) {
    const row = body.insertRow();
    for (const [index, value] of values.entries()) {
      const cell = row.insertCell();
      cell.textContent = typeof value === 'number' ? numberFormat.format(value) : value;
      if (entry.columns[index].includes('（元')) cell.classList.add('rate-money');
    }
  }

  section.append(table);
  if (entry.note) {
    const note = document.createElement('p');
    note.className = 'channel-note';
    note.textContent = entry.note;
    section.append(note);
  }
  return section;
}

const priceModeKeys = ['absolute', 'secret', 'companion'];

// A rate transcription applies only to the same edition and the checked poster attachment.
function currentEdition(entry) {
  const key = entry.nativeMode ? entry.id + '/' + entry.mode : entry.id;
  const edition = productEditions[key];
  return entry.verified && edition && entry.posters.some((poster) => poster[4].endsWith('/' + edition.art)) ? edition : null;
}

const hourlyModeColumn = (mode) => modeNames[mode] + '（元/人·小时）';

function detailModes(entry) {
  const tables = currentEdition(entry)?.tables || [];
  if (entry.mode !== 'companion') return [entry.mode];
  const hourly = tables.find(t => t.columns.includes(hourlyModeColumn('secret')));
  if (!hourly) return [entry.mode];
  const modes = ['secret', 'absolute'].filter(mode => {
    const column = hourly.columns.indexOf(hourlyModeColumn(mode));
    return column >= 0 && hourly.rows.some(row => typeof row[column] === 'number');
  });
  if (tables.some(t => t.name.endsWith('包天'))) modes.push('package');
  return modes.length ? modes : [entry.mode];
}

function detailRateTables(entry, mode) {
  const tables = currentEdition(entry)?.tables || [];
  if (entry.mode !== 'companion' || mode === 'companion') return tables;
  if (mode === 'package') return tables.filter(t => t.name.endsWith('包天'));
  const hourly = tables.find(t => t.columns.includes(hourlyModeColumn(mode)));
  if (!hourly) return [];
  const column = hourly.columns.indexOf(hourlyModeColumn(mode));
  const rows = hourly.rows.filter(row => row[column] !== '—').map(row => [row[0], row[column]]);
  return [{ ...hourly, columns: [hourly.columns[0], hourly.columns[column]], rows }, ...tables.filter(t => t.supplement)];
}

function rateField(column, value) {
  const [, label, unit] = column.match(/^([^（]+)(?:（(.+)）)?$/);
  return label + ' ' + (typeof value === 'number' ? numberFormat.format(value) : value) + (unit || '');
}

function selectableRates(tables) {
  const options = [];
  tables.forEach((table, tableIndex) => {
    if (table.supplement) return;
    const prices = table.columns.flatMap((heading, index) => {
      const match = heading.match(/^(.+)（元(?:\/(.+))?）$/);
      return match ? [{ index, name: match[1], unit: match[2] }] : [];
    });
    if (!prices.length) return;
    table.rows.forEach((row, rowIndex) => {
      for (const { index, name, unit } of prices) {
        const value = row[index];
        if (value === '—' || value === '未列价') continue;
        const amount = typeof value === 'number' ? numberFormat.format(value) : value;
        const price = value === '咨询' ? '询价' : '¥' + amount + (unit ? ' / ' + unit : '');
        const labels = row.slice(0, prices[0].index).map((v, i) =>
          typeof v === 'number' ? rateField(table.columns[i], v) : v);
        if (prices.length > 1) labels.push(name);
        if (!labels.length && row.length > 1) labels.push(rateField(table.columns[1], row[1]));
        options.push({ key: [tableIndex, rowIndex, index].join('-'), table, row, column: index, price, value, label: labels.join(' · ') });
      }
    });
  });
  return options;
}

function productPriceContent(entry) {
  const section = productSection('product-prices', '价目海报');
  if (entry.posterMismatch) {
    section.append(elementWithText('p', 'price-notice', entry.note));
    return section;
  }
  if (entry.note) section.append(elementWithText('p', 'price-notice', entry.note));
  const gallery = kookPosterGallery(entry.id, familyName(entry) + '价目海报', undefined, false);
  if (gallery) section.append(gallery);
  else section.append(elementWithText('p', 'price-notice', '该版本的价目海报待补充，报价请向接待确认。'));
  return section;
}
