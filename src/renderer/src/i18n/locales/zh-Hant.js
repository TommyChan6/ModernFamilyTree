// 繁體中文 (Traditional Chinese)
import docs from './docs/zh-Hant.js'

export default {
  docs,
  // Custom calendars (shared/calendars.ts, components/calendars/)
  calendars: {
    gregorian: '公曆',
    menu: '曆法…',
    menuHint: '你的世界自己的曆法，以及日期用哪種曆法顯示',
    palette: {
      keywords: '曆法 日曆 月份 紀元 年 奇幻 陰曆 calendar'
    },
    plural: '{unit}',
    units: {
      year: '年',
      month: '月',
      day: '日'
    },
    input: {
      calendar: '曆法',
      year: '年份（{unit}）',
      era: '紀元',
      month: '月份（{unit}）',
      day: '日（{unit}）',
      unknown: '此日期所用的曆法已不存在——按原始數字顯示',
      calendarIs: '曆法：{name}',
      gregShort: '公曆'
    },
    switch: {
      label: '日期顯示為'
    },
    editor: {
      title: '曆法',
      tagline: '讓你的世界擁有自己的計時方式。',
      close: '關閉曆法',
      list: '本專案的曆法',
      displayBadge: '顯示中',
      new: '新建曆法',
      presetLead: '從現成的曆法或空白曆法開始——一切都可以修改。',
      gregNote:
        '內建的日常曆法。其他每種曆法都錨定在它上面，因此不同曆法的日期仍能排序、計算年齡，並在時間線上對齊。',
      useForDisplay: '用此曆法顯示本專案的日期',
      todayInWorld: '你的世界的今天',
      todayFromEarth: '由今天的日期換算——可在下方設定故事中的「現在」',
      tryDate: '試一個日期',
      yearBegins: '{year} 始於',
      delete: '刪除',
      revert: '還原',
      save: '儲存',
      discardTitle: '放棄更改？',
      discardBody: '曆法將保留上次儲存的樣子。',
      discard: '放棄',
      created: '已建立「{name}」',
      saved: '曆法已儲存',
      saveFailed: '無法儲存曆法'
    },
    field: {
      name: '名稱',
      unit: {
        year: '「年」叫作',
        month: '「月」叫作',
        day: '「日」叫作'
      },
      months: '一年中的{unit}',
      yearLength: '一年 {n} {unit}',
      monthName: '第 {n} 個月的名稱',
      monthDays: '第 {n} 個月的天數',
      intercalary: '月份之外的節日',
      moveUp: '上移',
      remove: '移除',
      addMonth: '新增{unit}',
      leap: '閏年',
      leapEvery: '每',
      leapEveryLabel: '每隔 N 年一個閏年',
      leapYears: '{unit}，',
      leapMonth: '哪個月變長',
      leapGains: '增加',
      leapDays: '額外天數',
      eras: '紀元',
      erasHint: '倒數的紀元從起點往回編號（登前1年是登後1年的前一年）。',
      eraLabel: '標記',
      eraName: '紀元名稱',
      eraStart: '元年為',
      eraDirection: '方向',
      countsUp: '順數',
      countsDown: '倒數',
      addEra: '新增紀元',
      eraLabelDefault: '元',
      anchor: '錨定到公曆',
      anchorYear: '{unit}',
      anchorYearLabel: '錨定的年份',
      anchorBegan: '始於',
      gYear: '公曆年',
      gMonth: '公曆月',
      gDay: '公曆日',
      anchorHint: '錨點讓混合專案能在曆法之間換算。任何日期都可以——選一個適合你故事的。',
      format: '日期寫法',
      order: '順序',
      orders: {
        dmy: '日 月 年',
        mdy: '月 日，年',
        ymd: '年，月 日'
      },
      monthStyle: '月份顯示為',
      monthStyles: {
        name: '名稱',
        number: '數字'
      },
      today: '你的世界的今天',
      clearToday: '使用今天的日期'
    },
    delete: {
      title: '刪除「{name}」？',
      body: '沒有日期使用此曆法。',
      inUse: '仍有 {n} 個日期或特徵在使用它。它們將被換算為公曆——同樣的日子，只是計法不同。',
      convert: '換算並刪除',
      confirm: '刪除',
      done: '已刪除「{name}」',
      doneConverted: '已刪除「{name}」——{n} 個日期已換算為公曆'
    },
    presets: {
      'twelve-moons': {
        name: '十二月曆',
        desc: '一年360天：十二個月，每月三十天。從「建國」起算（建後），之前倒數（建前）。',
        units: {
          year: '年',
          month: '月',
          day: '日'
        },
        months: [
          '深霜月',
          '解凍月',
          '播種月',
          '雨月',
          '花月',
          '盛陽月',
          '乾草月',
          '豐收月',
          '霧月',
          '落葉月',
          '餘燼月',
          '長夜月'
        ],
        eras: [
          {
            label: '建後',
            name: '建國之後'
          },
          {
            label: '建前',
            name: '建國之前'
          }
        ]
      },
      'thirteen-tides': {
        name: '十三潮曆',
        desc: '十三個二十八夜的「潮」，外加一個靜日；每四年多一個靜日。',
        units: {
          year: '年',
          month: '潮',
          day: '夜'
        },
        months: [
          '狼潮',
          '雪潮',
          '空潮',
          '種潮',
          '兔潮',
          '花潮',
          '蜜潮',
          '草潮',
          '穀潮',
          '果潮',
          '獵潮',
          '霜潮',
          '寒潮',
          '靜日'
        ],
        eras: []
      },
      'hearth-reckoning': {
        name: '爐火曆',
        desc: '十二個三十天的月份，另有五個不屬於任何月份的節日；每四年年中節多一天。',
        units: {
          year: '年',
          month: '月',
          day: '日'
        },
        months: [
          '初歲節',
          '晨霜月',
          '凍雨月',
          '返青月',
          '播種月',
          '明葉月',
          '集市月',
          '年中節',
          '刈草月',
          '束禾月',
          '落果月',
          '煙月',
          '暮光月',
          '守爐月',
          '歲末節'
        ],
        eras: [
          {
            label: '爐',
            name: '爐火紀年'
          }
        ]
      },
      'standard-cycle': {
        name: '標準週期',
        desc: '科幻：每週期400個自轉，分十個相位；從「登陸」起算（登後），之前倒數（登前）。',
        units: {
          year: '週期',
          month: '相位',
          day: '自轉'
        },
        months: ['火相', '水相', '土相', '風相', '光相', '影相', '鐵相', '晶相', '鹽相', '夜相'],
        eras: [
          {
            label: '登後',
            name: '登陸之後'
          },
          {
            label: '登前',
            name: '登陸之前'
          }
        ]
      },
      blank: {
        name: '新曆法',
        desc: '十二個月、每月三十天——從零開始塑造。',
        month: '{n}月'
      }
    }
  },
  // 來源與可信度 —— 特徵與關係上的引用、來源庫、圖譜的「可信度」透鏡
  sources: {
    kind: {
      document: '文書',
      census: '人口普查',
      church: '教會記錄',
      civil: '官方登記',
      letter: '書信',
      interview: '訪談',
      website: '網站',
      book: '書籍',
      photo: '照片',
      oral: '口述歷史',
      canon: '原作設定',
      other: '其他'
    },
    conf: {
      certain: '確定',
      certainHint: '已證實或無可置疑 —— 畫為實線',
      probable: '很可能',
      probableHint: '大概屬實 —— 畫為細密的點線',
      possible: '可能',
      possibleHint: '或許屬實 —— 畫為較疏的點',
      speculative: '推測',
      speculativeHint: '猜測或家族傳說 —— 畫為淡淡的散點'
    },
    rel: {
      primary: '一手',
      secondary: '二手',
      derivative: '轉錄',
      none: '未評定',
      primaryHint: '由親歷者在當時記錄',
      secondaryHint: '事後寫成，或由聽聞者記錄',
      derivativeHint: '另一來源的抄本、索引或謄錄'
    },
    field: {
      title: '標題',
      titlePh: '例如：1881 年卑爾根人口普查',
      kind: '類型',
      author: '作者',
      date: '日期',
      datePh: '例如：1881 或 1881 年 4 月 3 日',
      repository: '收藏於',
      repositoryPh: '檔案館、圖書館或收藏',
      url: '連結',
      reliability: '可靠程度',
      note: '備註',
      notePh: '內容摘要、頁碼或卷號、如何找到……'
    },
    control: {
      aria: '{what}的來源與可信度',
      thisValue: '此值',
      title: '來源與可信度',
      confidence: '有多確定？',
      sources: '已引用的來源',
      search: '查找來源',
      noMatch: '沒有符合的來源',
      none: '還沒有來源 —— 在下方新增',
      newPh: '新來源的標題',
      add: '新增並引用',
      new: '新來源',
      citedN: '引用了 {n} 個來源',
      cite: '引用來源'
    },
    library: {
      title: '來源',
      tagline: '每條事實從何而來',
      open: '開啟來源庫',
      close: '關閉來源庫',
      search: '搜尋來源',
      new: '新來源',
      noMatch: '沒有符合搜尋的來源',
      empty: '還沒有來源。新增你的事實所依據的文書、記錄和故事。',
      delete: '刪除來源',
      visit: '開啟連結',
      revert: '還原',
      save: '儲存',
      create: '建立來源',
      citedBy: '引用處',
      citedNone: '尚無任何內容引用此來源。',
      andMore: '另有 {n} 處',
      pick: '選擇一個來源，查看它在哪裡被引用。',
      why: '在任何特徵或關係旁的引號按鈕中引用來源。',
      deleteTitle: '刪除「{title}」？',
      deleteUsed: '它被引用了 {n} 次。這些引用會被移除，事實本身保留。',
      deleteUnused: '沒有內容引用它。',
      deleted: '已刪除「{title}」'
    },
    profile: {
      title: '來源'
    },
    lens: {
      name: '可信度',
      on: '顯示可信度透鏡',
      off: '隱藏可信度透鏡',
      hint: '確鑿的事實保持清晰；存疑的關係化為點點',
      legendTitle: '可信度',
      close: '關閉可信度透鏡',
      ripple: '重播漣漪',
      note: '點越疏越淡，越不確定。已結束的關係仍為虛線。',
      people: '{n} 人有存疑的事實（帶環）'
    },
    palette: {
      keywords: '來源 引用 證據 記錄 檔案 腳註 出處',
      lensKeywords: '可信度 不確定 存疑 點線 證據'
    },
    confAria: '可信度：{step}',
    citeAria: '來源 {n}：{title}',
    openHint: '點擊在來源庫中開啟',
    usedTimes: '引用 {n} 次',
    footnoteN: '註 {n}'
  },
  lore: {
    section: '人物誌',
    inPage: '本頁提及',
    railMore: '另有 {n} 項',
    defaultLabel: '人物誌',
    edit: '編輯',
    editHint: '編輯{label}',
    write: '撰寫人物誌',
    invite: '講述{name}的故事——並連結其中的人物、事件和時代。',
    mentionedIn: '被提及於',
    mentionCount: '被提及 {n} 次',
    moreMentions: '還有 {n} 條',
    more: '繼續閱讀',
    less: '收起',
    dead: '此連結指向的內容已不存在',
    missing: '已遺失',
    saveFailed: '無法儲存人物誌',
    backlink: {
      person: '{name} · {page}',
      event: '事件「{name}」',
      era: '時代「{name}」'
    },
    card: {
      cast: '{n} 位參與者'
    },
    field: {
      open: '開啟編輯器',
      openLabel: '開啟{label}的編輯器',
      empty: '尚無人物誌——寫下他們的故事'
    },
    editor: {
      title: '人物誌',
      layout: '版面',
      write: '書寫',
      split: '並排',
      preview: '預覽',
      toolbar: '格式',
      source: '人物誌內文',
      placeholder: '寫下他們的故事……輸入 [[ 可連結人物、事件或時代。',
      bold: '粗體（Ctrl+B）',
      boldPh: '粗體文字',
      italic: '斜體（Ctrl+I）',
      italicPh: '斜體文字',
      heading: '標題',
      list: '項目符號清單',
      numbered: '編號清單',
      quote: '引文',
      rule: '分隔線',
      link: '網頁連結（Ctrl+K）',
      linkPh: '連結文字',
      mention: '連結人物、事件或時代',
      mentionHint: '輸入 [[ 即可連結',
      acTitle: '連結到',
      acNone: '沒有與「{q}」相符的內容',
      acHint: '方向鍵選擇 · Enter 連結 · Esc 關閉',
      ac: {
        person: '人物',
        event: '事件',
        era: '時代'
      },
      words: '{n} 字',
      tooLong: '超出 {max} 字元上限',
      help: '**粗體**  *斜體*  # 標題  - 清單  > 引文',
      empty: '尚未書寫——預覽會隨輸入出現。',
      save: '儲存',
      cancel: '取消',
      discardTitle: '放棄修改？',
      discardText: '這篇人物誌有尚未儲存的修改。',
      discard: '放棄',
      keep: '繼續書寫'
    }
  },
  // 關係動態 —— 情感層 + 圖譜的「動態」透鏡
  sentiment: {
    lens: '動態',
    lensHint: '按情感把每段關係染成暖 ↔ 冷；線寬表示感情的強烈程度',
    legendTitle: '動態',
    close: '關閉動態透鏡',
    cold: '冷',
    neutral: '中性',
    warm: '暖',
    faint: '淡',
    strong: '濃',
    widthNote: '線寬 = 強度',
    ringNote: '圓環 = 每個人的整體溫度',
    counts: '{warm} 暖 · {neutral} 中性 · {cold} 冷',
    feeling: '情感',
    intensity: '強度',
    feelingAria: '情感，從冷到暖',
    intensityAria: '強度，從淡到濃',
    fromType: '沿用類型',
    fromTypeTitle: '使用該類型的預設情感',
    defaultIntensity: '預設',
    defaultIntensityTitle: '使用預設強度',
    typeFeelingHint: '這類關係預設的情感 —— 動態透鏡會按冷 ↔ 暖為它著色。單段關係可以單獨覆寫。',
    levels: {
      hostile: '敵對',
      cool: '冷淡',
      neutral: '中性',
      warm: '溫暖',
      loving: '深愛'
    },
    style: {
      title: '動態透鏡',
      warm: '暖色情感',
      cold: '冷色情感'
    }
  },
  topbar: {
    search: '搜尋與命令',
    export: '匯出',
    exportImage: '匯出家譜圖片',
    mode: '模式',
    modeHint: '程式模式 — 決定顯示多少功能',
    labs: '實驗室',
    labsOn: '實驗室已開啟 — 可使用實驗性功能',
    labsOff: '實驗室 — 開啟實驗性功能',
    settings: '設定',
    settingsHint: '設定、語言、說明與意見回饋',
    lightMode: '淺色模式',
    darkMode: '深色模式',
    inkOn: '水墨畫主題',
    inkOff: '退出水墨主題',
    medievalOn: '中世紀手抄本主題',
    medievalOff: '退出中世紀主題',
    newProject: '新增專案',
    closeProject: '關閉專案',
    undo: '復原上一次資料編輯',
    redo: '取消復原',
    projects: '專案',
    projectsHint: '瀏覽並管理你的全部專案'
  },
  billing: {
    title: '讓你的森林長大',
    eyebrow: '方案',
    subtitle:
      '你喜歡的一切都永久免費。升級即可獲得更多空間、告別廣告，並陸續解鎖專業工具——也幫助這片森林繼續生長。',
    close: '關閉',
    monthly: '按月',
    yearly: '按年',
    save: '省 {pct}%',
    popular: '最受歡迎',
    perMonth: '/ 月',
    forever: '永久',
    noCard: '無需綁卡，沒有陷阱',
    billedYearly: '每年一次過支付 {amount}',
    billedMonthly: '按月計費 · 隨時取消',
    freeIncludes: '所有視圖、所有佈局、實驗室',
    soon: '即將推出',
    compare: '比較全部功能',
    faqTitle: '常見問題',
    faq: {
      cancel: {
        q: '可以隨時取消嗎？',
        a: '可以。取消後不再續費；在已付費週期結束前仍可使用目前方案，之後回到免費版。'
      },
      downgrade: {
        q: '回到免費版後我的家譜會怎樣？',
        a: '不會刪除任何內容。所有項目、人物和相片都會保留——只是超出免費額度時無法繼續新增。'
      },
      secure: {
        q: '付款安全嗎？',
        a: '付款由我們的支付夥伴在其安全頁面完成。你的信用卡資料永遠不會經過我們的應用程式或伺服器。'
      },
      discounts: {
        q: '有優惠嗎？',
        a: '按年付費約可節省四分之一；推出活動、學校和社群的優惠碼可在結帳時使用。'
      }
    },
    fine: '價格以美元計。依法可能需另繳稅費。',
    sandboxChip: '沙盒模式 — 不會真實扣款',
    notLiveChip: '付款即將開放',
    reason: {
      quota: '你已達到免費版的上限',
      ads: '無廣告地暢遊森林。',
      feature: '該功能需要更高的方案。'
    },
    plans: {
      free: { name: '免費版', tagline: '開始種樹所需的一切。' },
      plus: { name: 'Plus', tagline: '十倍人物上限、零廣告，外加支持者徽章。' },
      pro: { name: 'Pro', tagline: '為王朝、研究者與世界構建者打造。' },
      guest: { name: '訪客', tagline: '' }
    },
    limits: {
      maxProjects: '個項目',
      maxPersons: '位人物',
      maxImages: '張相片',
      maxMedia: '個媒體檔案'
    },
    perks: {
      adFree: '全站無廣告',
      moreProjects: '更多項目',
      morePeople: '更大的家譜',
      morePhotos: '更多相片',
      supporterBadge: '支持者徽章',
      earlyLabs: '搶先體驗實驗室',
      coEdit: '共同編輯共耕林',
      hiresExport: '高清與列印匯出',
      gedcom: 'GEDCOM 匯入匯出',
      aiCredits: 'AI 家譜生成額度',
      prioritySupport: '優先支援'
    },
    cta: {
      guest: '請先建立帳戶',
      current: '目前方案',
      included: '已包含',
      switchInterval: '切換計費週期',
      upgrade: '升級到 {plan}',
      switch: '切換到 {plan}'
    },
    backToPlans: '全部方案',
    reviewTitle: '確認訂單',
    couponPh: '優惠碼',
    apply: '使用',
    couponOk: '已使用 {code}',
    couponErr: { unknown: '該優惠碼不存在。', interval: '該優惠碼只適用於按年付費。' },
    annualSavings: '相比按月節省',
    dueToday: '今日應付',
    renews: '將於 {date} 以 {amount} 續費，可隨時取消。',
    agree: '我同意服務條款，並明白方案會自動續費，直至我取消。',
    continue: '前往安全結帳',
    notifyMe: '付款開放時提醒我',
    waitlisted: '已加入輪候名單',
    notLiveBody: '付費方案尚未開售。你的意向已儲存在本裝置上，結帳開放後方案會在這裏等你。',
    waitlistToast: '已儲存 — 付款開放後可在這裏找到。',
    secureNote: '結帳在支付夥伴的安全頁面進行，我們永遠看不到你的信用卡。',
    sandboxRibbon: '測試模式 — 不會產生真實資金流動',
    contacting: '正在連接支付夥伴…',
    sandboxBrand: '支付夥伴（沙盒）',
    sandboxBody: '在正式付款功能完成前，這裏代替真實的託管結帳頁面。選擇一個結果來測試流程。',
    simSuccess: '模擬付款成功',
    simFail: '模擬信用卡被拒',
    simCancel: '取消並返回',
    welcome: '歡迎加入 {plan}！',
    welcomeBody: '感謝你幫助森林成長。以下功能已為你解鎖：',
    startExploring: '回到我的家譜',
    declined: '付款被拒',
    declinedBody: '未扣任何費用，你的方案也沒有變化。隨時可以再試一次。',
    tryAgain: '再試一次',
    yearWord: '年',
    monthWord: '月',
    upgradeShort: '升級 Plus',
    upgradeHint: '查看方案 — 更多空間、無廣告',
    limitToast: '這已超出免費版的額度。',
    seePlans: '查看方案',
    menu: {
      title: '升級 Plus',
      body: '十倍人物上限 · 無廣告',
      billing: '方案與帳單'
    },
    panel: {
      title: '方案與帳單',
      desc: '你的方案、續費與付款記錄。',
      renewsOn: '{date} 續費',
      endsOn: '{date} 到期 — 不再續費',
      free: '免費版 — 未綁定付款方式。',
      guest: '建立帳戶後即可選擇方案。',
      change: '更換方案',
      upgrade: '升級',
      cancel: '取消方案',
      resume: '保留我的方案',
      sandboxNote: '沙盒計費：此版本中的付款均為模擬。',
      history: '帳單記錄',
      date: '日期',
      number: '發票',
      item: '方案',
      amount: '金額',
      status: '狀態',
      inv: { paid: '已支付', failed: '失敗' },
      noInvoices: '暫無付款記錄。',
      cancelTitle: '確定取消方案？',
      cancelBody: '在 {date} 前一切照常；之後帳戶會回到免費版，不會刪除任何內容。',
      cancelConfirm: '取消方案',
      keep: '繼續保留',
      canceledToast: '你的方案將不再續費。感謝你對森林的支持',
      resumedToast: '歡迎回來 — 方案將照常續費。'
    }
  },
  ads: {
    label: '廣告',
    houseSponsor: '來自 千絲',
    remove: '移除廣告',
    dismiss: '隱藏此廣告',
    house: {
      goPlus: {
        title: '升級 Plus，告別廣告',
        body: '無廣告、十倍人物上限，外加支持者徽章——每月低至 $3。',
        cta: '了解 Plus'
      },
      room: {
        title: '容納 25,000 位人物',
        body: '大王朝需要大家譜。Plus 讓每個項目都有成長空間。',
        cta: '取得更多空間'
      },
      pro: {
        title: 'Pro：為王朝而生',
        body: '最高額度、搶先體驗實驗室，專業匯出與 GEDCOM 陸續推出。',
        cta: '認識 Pro'
      },
      browse: {
        title: '漫遊家譜森林',
        body: '探索動漫家族、王室貴胄與中國皇朝——還能嫁接到你的項目裏。',
        cta: '瀏覽家譜'
      }
    }
  },
  visit: {
    ariaLabel: '正在參觀 {title}（唯讀）',
    readOnly: '唯讀',
    visiting: '正在參觀',
    by: '作者 {author}',
    backToBrowse: '返回瀏覽',
    backToBrowseHint: '離開這棵家譜，回到它的瀏覽頁面',
    leave: '我的專案',
    leaveHint: '離開這棵家譜，回到你自己的專案',
    leaving: '正在返回你的專案',
    readOnlyToast: '你正在參觀這棵家譜——它是唯讀的，無法修改。'
  },
  browse: {
    button: '探索',
    buttonHint: '瀏覽社群分享的家譜',
    back: '返回',
    brand: '探索',
    eyebrow: '社群森林',
    recent: '最近動態',
    featured: '精選',
    openTree: '打開家譜',
    figCaption: '圖 {n} — {title}：{people} 人，{gens} 代',
    prevFeatured: '上一個精選家譜',
    nextFeatured: '下一個精選家譜',
    scrollLeft: '向左捲動',
    scrollRight: '向右捲動',
    title: '公開的家譜',
    subtitle:
      '其他使用者公開的家譜：動漫家族、王室、中國歷代皇朝、處境劇一家人。打開即可瀏覽，也可以下載或複製到你自己的專案。',
    searchPh: '搜尋家譜、人物、標籤或 @創作者',
    try: '試試',
    surprise: '隨機一個',
    mockNote: '預覽版 — 在託管社群推出前，這些創作者和家譜均為示例。下載與嫁接是真實可用的。',
    ladderTitle: '別人的家譜，我可以做甚麼？',
    ladderHint: '每位創作者決定訪客可帶走多少，每一級都包含之前所有權限。點擊模式即可篩選。',
    modes: {
      glasshouse: {
        name: '溫室',
        short: '僅瀏覽',
        desc: '隔着玻璃觀賞：每根枝條都能細看，但甚麼也帶不走。'
      },
      seedbank: {
        name: '種子庫',
        short: '瀏覽·下載',
        desc: '把種子帶回家：下載項目檔案，收藏、研究或離線開啟。'
      },
      graft: {
        name: '可嫁接',
        short: '複製到我的項目',
        desc: '嫁接到你自己的樹上：複製進你的項目，從此歸你所有。'
      },
      grove: {
        name: '共耕林',
        short: '一起編輯',
        desc: '共享的樹林：以園丁身份加入，和創作者一起把它種大。'
      }
    },
    caps: { view: '瀏覽', export: '下載', fork: '嫁接', edit: '共同編輯' },
    capsYes: {
      view: '開啟完整家譜——所有視圖，唯讀',
      export: '儲存項目檔案',
      fork: '複製到你的項目',
      edit: '以園丁身份加入'
    },
    capsNo: {
      view: '僅可預覽——創作者未開放完整家譜',
      export: '留在溫室裏',
      fork: '創作者保留唯一副本',
      edit: '僅創作者可編輯'
    },
    genres: {
      all: '全部',
      anime: '動漫',
      tv: '影視劇',
      history: '王室貴胄',
      dynasty: '中國皇朝',
      sitcom: '處境劇',
      myth: '神話'
    },
    sizeLabel: '家譜規模',
    sizes: { any: '不限', cozy: '小家', clan: '家族', dynasty: '王朝' },
    sizesHint: { any: '不限人數', cozy: '最多 15 人', clan: '16–21 人', dynasty: '22 人以上' },
    langs: {
      any: '所有語言',
      en: 'English',
      'zh-Hans': '简体中文',
      'zh-Hant': '繁體中文',
      ja: '日本語'
    },
    sortLabel: '排序',
    sort: {
      forYou: '為你推薦',
      relevance: '最佳配對',
      trending: '熱門',
      loved: '最受喜愛',
      fresh: '最近更新',
      largest: '人數最多',
      deepest: '代數最多',
      ancient: '源遠流長'
    },
    shelves: {
      forYou: '為你精選',
      forYouHint: '根據你的讚好、收藏、追蹤和瀏覽不斷學習',
      collections: '專題合集',
      collectionsHint: '由官方園丁精心挑選',
      creators: '值得追蹤的創作者',
      creatorsHint: '種下這片森林的人',
      yours: '你在森林裏的家譜',
      yoursHint: '訪客眼中的你的公開項目',
      all: '全部家譜'
    },
    reasons: {
      because: '因為你喜歡《{title}》',
      creator: '來自你追蹤的 {name}',
      yours: '與你的「{word}」項目相關',
      lang: '你的語言',
      trending: '正在流行'
    },
    results: '{n} 個家譜',
    resultsFor: '「{q}」找到 {n} 個家譜',
    clear: '清除篩選',
    emptyTitle: '這裏還甚麼都未長出來…',
    emptyBody: '換個關鍵字，或放寬篩選條件試試。',
    yoursEmpty: '分享你的家譜',
    yoursManage: '管理分享',
    yoursPrivate: '{n} 個私密 — 在項目頁中設為公開',
    badges: { staff: '官方精選', trending: '熱門', new: '新作' },
    stats: { people: '人物', gens: '代', likes: '讚好', forks: '嫁接', views: '瀏覽' },
    card: {
      no: '第 {n} 號',
      like: '讚好',
      unlike: '取消讚好',
      save: '稍後再看',
      unsave: '取消收藏',
      found: '找到'
    },
    activity: {
      grafted: '嫁接了',
      liked: '讚好了',
      joined: '加入了共耕林',
      downloaded: '下載了',
      commented: '評論了'
    },
    detail: {
      close: '關閉',
      updated: '{ago}更新',
      saved: '已收藏',
      zoomIn: '放大',
      zoomOut: '縮小',
      fit: '適應',
      zoomHint: '滾輪縮放 · 拖動平移 · 點擊人物',
      portraitNote: '畫像：維基共享資源，公有領域',
      legend: { parent: '親子', spouse: '伴侶', rival: '對手', other: '其他關係' },
      bonds: '關係',
      noBonds: '暫無記錄的關係。',
      cast: '人物',
      castPh: '尋找人物…',
      access: '你可以在這裏做甚麼',
      download: '下載項目檔案',
      downloaded: '已儲存 {file} — 隨時可透過 項目選單 → 匯入 開啟。',
      graft: '嫁接到我的項目',
      grafting: '嫁接中…',
      grafted: '「{name}」已嫁接到你的項目',
      graftFailed: '嫁接失敗：{error}',
      openCopy: '開啟我的副本',
      join: '以園丁身份加入',
      pending: '申請已發送，等待創作者批核…',
      member: '你已成為園丁',
      memberNote:
        '即時協作編輯將隨託管社群推出。在此之前，可以先嫁接一份副本，並在留言區分享想法。',
      glassNote: '創作者把這棵樹留在了溫室裏 — 想要一份的話，留言告訴 TA 吧。',
      facts: '趣味發現',
      comments: '留言',
      commentPh: '說點友善的話…',
      post: '發佈',
      you: '你',
      similar: '你可能也會喜歡',
      openTree: '開啟家譜',
      openTreeHint: '在應用程式的各個視圖中開啟完整家譜——隨意瀏覽，但無法修改',
      previewOnly: '僅可預覽',
      openFailed: '無法開啟家譜：{error}'
    },
    facts: {
      longest: '{name} 最長壽 — {n} 歲',
      children: '{name} 子女最多（{n} 位）',
      married: '{name} 結婚 {n} 次',
      connected: '{name} 關係最廣 — {n} 條關係',
      rivals: '記錄在案的對手關係 {n} 組',
      span: '橫跨 {n} 年歷史',
      gens: '共 {n} 代'
    },
    bonds: {
      parent_child: { fwd: '父母 →', back: '子女 ←' },
      adopted: { fwd: '養父母 →', back: '被收養 ←' },
      spouse: { fwd: '配偶', back: '配偶' },
      partner: { fwd: '伴侶', back: '伴侶' },
      sibling: { fwd: '兄弟姊妹', back: '兄弟姊妹' },
      friends: { fwd: '朋友', back: '朋友' },
      likes: { fwd: '暗戀', back: '被暗戀' },
      rival: { fwd: '對手', back: '對手' },
      mentor: { fwd: '師父 →', back: '徒弟 ←' },
      subordinate: { fwd: '上級 →', back: '效力於' }
    },
    profile: {
      follow: '追蹤',
      following: '已追蹤',
      followers: '粉絲',
      followingN: '追蹤中',
      trees: '家譜',
      likes: '獲讚',
      theirTrees: 'TA 的家譜',
      joined: '{date} 加入',
      badges: { staff: '官方', historian: '史學家', otaku: '宅', critic: '評論家', pioneer: '先鋒' }
    }
  },
  projectsPage: {
    title: '你的宇宙',
    subtitle: '你正在打造的每一個世界，都匯聚在這裡。',
    back: '返回',
    new: '新增專案',
    quota: '{used} / {max} 個專案',
    stats: {
      projects: '專案',
      people: '人物',
      bonds: '關係',
      photos: '相片'
    },
    searchPh: '搜尋專案…',
    filters: {
      all: '全部',
      favorites: '收藏',
      public: '公開',
      private: '私密'
    },
    sort: {
      updated: '最近更新',
      nameAsc: '名稱 A–Z',
      nameDesc: '名稱 Z–A',
      people: '人數最多',
      newest: '最新建立',
      oldest: '最早建立'
    },
    view: {
      grid: '網格檢視',
      list: '清單檢視'
    },
    live: '目前',
    open: '開啟',
    favorite: '收藏',
    actions: '專案操作',
    noDesc: '還沒有簡介 — 可在 ⋯ → 編輯詳情 中新增。',
    updated: '更新於 {date}',
    visibility: {
      private: '私密',
      public: '公開'
    },
    visibilityHint: '切換公開 / 私密',
    publicNote: '公開分享將隨託管版本推出 — 你的選擇會先保存下來。',
    menu: {
      open: '開啟',
      rename: '重新命名',
      edit: '編輯詳情',
      duplicate: '建立副本',
      delete: '刪除'
    },
    deleteTitle: '刪除「{name}」？',
    deleteBody: '這將永久刪除其中的 {persons} 位人物、{relationships} 條關係和 {images} 張相片。',
    deleteCancel: '保留',
    deleteConfirm: '永久刪除',
    editTitle: '專案詳情',
    editName: '名稱',
    editDesc: '簡介',
    editDescPh: '這個世界訴說著什麼？',
    editColor: '卡片顏色',
    editVisibility: '可見性',
    editAccess: '訪客可以',
    explore: '允許訪客開啟完整家譜',
    exploreOn: '訪客可在所有視圖中唯讀開啟——無法做任何修改。',
    exploreOff: '訪客只能在瀏覽頁面看到預覽。',
    exploreImplied: '已包含：可下載家譜的訪客也能開啟它。',
    save: '儲存',
    cancel: '取消',
    saved: '專案詳情已儲存',
    created: '專案已建立 — 正在網格中等你',
    duplicated: '已建立副本（相片保留在原專案中）',
    deleted: '專案已刪除',
    emptyTitle: '沒有符合的專案',
    emptySub: '換個搜尋詞或篩選條件試試。'
  },
  history: {
    undid: '已復原{what}',
    redid: '已重做{what}',
    kind: {
      persons: '人物編輯',
      relationships: '關係編輯',
      fields: '特徵編輯',
      relTypes: '關係類型編輯',
      tags: '標籤編輯',
      entity_tags: '標籤變更',
      scene_tags: '群組變更',
      images: '照片變更',
      characters: '角色編輯',
      generic: '一次變更',
      layout_move: '一次移動',
      layout_curve: '一次連線調整',
      layout_style: '一次節點樣式',
      layout_layout: '一次佈局刷新',
      layout_arrange: '一次重新排列',
      layout_background: '一次背景圖更改',
      layout_lanes: '一次泳道變更'
    }
  },
  dialog: {
    save: '儲存',
    confirm: '確認',
    cancel: '取消',
    ok: '好',
    delete: '刪除',
    dismiss: '關閉',
    notice: '提示',
    areYouSure: '確定嗎？',
    undo: '復原',
    undoHint: '可以用 Ctrl+Z 復原。'
  },
  // Right-click menus (lib/contextMenu.ts, lib/menus.ts)
  ctx: {
    menu: '右鍵選單',
    learnAbout: '了解{topic}',
    docs: '使用說明',
    copyName: '複製姓名',
    copyNames: '複製姓名',
    copied: '已複製「{text}」',
    copyFailed: '無法複製到剪貼簿',
    undo: '復原',
    redo: '重做',
    search: '搜尋與指令',
    addPerson: '新增人物',
    settings: '設定',
    styleView: '設定此檢視樣式…',
    exportImage: '匯出圖片…',
    open: '開啟',
    rename: '重新命名…',
    duplicate: '建立副本',
    delete: '刪除',
    more: '更多',
    person: {
      viewProfile: '查看資料',
      edit: '編輯…',
      addRelative: '新增親屬',
      addParent: '父母',
      addChild: '子女',
      addPartner: '伴侶',
      focus: '聚焦此人',
      trace: '從此人追溯',
      traceTo: '追溯到{name}',
      kinship: '親屬透鏡',
      spotlight: '設為主角',
      fan: '以此人為扇心',
      traceConn: '追溯與某人的關係…',
      pin: '固定位置',
      unpin: '取消固定',
      size: '節點大小',
      colour: '節點顏色',
      defaultColour: '預設顏色',
      select: '選取',
      addToSelection: '加入選取',
      removeFromSelection: '移出選取',
      clearSelection: '清除選取',
      delete: '刪除{noun}',
      deleteMany: '刪除所選 {n} 項',
      showOnGraph: '在關係圖中顯示',
      showOnTimeline: '在時間軸中顯示',
      tags: '標籤'
    },
    rel: {
      edit: '編輯關係…',
      details: '關係詳情',
      open: '開啟{name}',
      delete: '刪除關係',
      between: '{a} 與 {b}',
      solo: '只顯示此類型',
      showAll: '顯示所有類型'
    },
    canvas: {
      fit: '顯示全部',
      resetView: '重設檢視',
      refresh: '重新整理版面',
      arrange: '整理',
      layout: '版面',
      mode: '模式',
      selectAll: '全選',
      lockNodes: '鎖定位置',
      cleanView: '簡潔檢視',
      tilt: '透視傾斜',
      chronicle: '顯示編年史',
      timeDrag: '時間拖曳',
      newScene: '新增場景',
      addHere: '在此新增人物'
    },
    graph: {
      colours: {
        blue: '藍',
        pink: '粉',
        amber: '琥珀',
        green: '綠',
        violet: '紫',
        cyan: '青',
        red: '紅',
        slate: '石板灰',
        lime: '萊姆綠',
        coral: '珊瑚色',
        indigo: '靛藍'
      }
    },
    groups: {
      manage: '管理群組…',
      hide: '在此場景中隱藏',
      show: '顯示',
      remove: '從此場景移除',
      effect: '特效…',
      rename: '重新命名群組…',
      renameTitle: '重新命名群組',
      renameLabel: '群組名稱',
      recolour: '顏色',
      deleteTag: '刪除群組…',
      members: '{n} 名成員',
      removeFrom: '從{group}中移除',
      arrange: '整理群組',
      zones: '區域',
      rings: '圓環',
      venn: '文氏圖'
    },
    project: {
      rename: '重新命名專案…',
      renameTitle: '重新命名專案',
      renameLabel: '專案名稱',
      renameConfirm: '重新命名',
      renamed: '已重新命名為「{name}」',
      openPage: '開啟專案頁面',
      open: '開啟專案',
      current: '目前專案',
      save: '儲存檢查點',
      exportFile: '匯出專案檔',
      importFile: '匯入專案檔…',
      fingerprint: '家族指紋',
      duplicate: '建立副本',
      delete: '刪除專案…',
      editDetails: '編輯詳情…',
      favorite: '加入最愛',
      unfavorite: '從最愛移除',
      browse: '瀏覽社群家譜',
      renameHint: '重新命名此專案'
    },
    scene: {
      rename: '重新命名場景…',
      renameTitle: '重新命名場景',
      renameLabel: '場景名稱',
      duplicate: '複製場景',
      delete: '刪除場景…',
      open: '開啟場景',
      add: '新增場景'
    },
    dir: {
      viewMode: '瀏覽方式'
    },
    view: {
      open: '開啟{view}',
      style: '設定{view}樣式…'
    }
  },
  confirm: {
    deletePerson: '刪除 {name}？',
    deletePersonBody: '其關係、特徵和標籤會一併刪除。',
    deletePeople: '刪除 {count} 個人？',
    deletePeopleBody: '他們的所有關係會一併刪除。',
    deleteSelection: '刪除 {people} 個人和 {bonds} 條關係？',
    deleteBonds: '刪除 {count} 條關係？',
    deleteBond: '刪除這條「{kind}」關係？',
    deleteBondBetween: '{a} 與 {b} 之間的關係將被刪除；兩人都會保留。',
    deleteScene: '刪除場景「{name}」？',
    deleteSceneBody: '只刪除這個版面——人物和群組都會保留。',
    deleteSceneGroups: '其中 {count} 個群組擺放會一併刪除——人物和群組都會保留。',
    deleteGroup: '刪除群組「{name}」？',
    deleteGroupBody: '其 {count} 名成員仍保留在專案中。',
    deleteTrait: '刪除特徵「{name}」？',
    deleteTraitBody: '它在 {count} 個人身上的值也會被刪除。',
    deleteRelType: '刪除關係類型「{name}」？',
    deleteRelTypeBody: '此類型的 {count} 條關係也會被刪除。',
    revert: '還原到上一個存檔？',
    revertBody: '上次儲存之後的變更將被捨棄。',
    revertConfirm: '還原',
    deleteLook: '刪除此造型',
    deleteMap: '刪除此地圖'
  },
  toasts: {
    deletedPerson: '已刪除 {name}',
    deletedPeople: '已刪除 {count} 個人',
    deletedBond: '已刪除關係',
    deletedSelection: '已刪除所選內容',
    deleted: '已刪除',
    saved: '存檔已儲存',
    reverted: '已還原到上一個存檔',
    exported: '專案已匯出 — {file}',
    imported: '已將「{name}」匯入為新專案',
    importFailed: '匯入失敗：{error}',
    importPhotos: '專案檔案不包含相片。',
    accent: '強調色已更新'
  },
  fingerprint: {
    title: '家族指紋',
    menu: '家族指紋',
    open: '查看家族指紋',
    ariaOf: '{name}的家族指紋',
    close: '關閉',
    subtitle: '一枚由這棵樹的結構繪成的徽記。它為本專案獨有，並隨家族成長而重新繪製。',
    partial: '僅根據數量繪製——此處無法取得完整結構。',
    downloadPng: '下載 PNG',
    downloadSvg: '下載 SVG',
    saved: '已儲存 {name}',
    failed: '無法產生圖片',
    living: '同一棵樹，同一枚徽記：新增一個人，它只會輕輕變化。',
    legend: {
      rings: {
        label: '環',
        text: '每一代一環，每顆珠代表其中一人（{n} 代，{m} 人）'
      },
      petals: {
        label: '花瓣',
        text: '每個家庭一片，在星形的每個尖角重複，從父母所在的環生出（{n} 個家庭）'
      },
      shape: {
        label: '花瓣形狀',
        text: '越長表示每個家庭的子女越多（平均 {n}）；越尖表示家庭規模越不均'
      },
      symmetry: {
        label: '星形',
        text: '每條始祖支系一個尖角，至少三個（{m} 條始祖支系）'
      },
      rosette: {
        label: '玫瑰花飾',
        text: '交織的圓代表夫妻，菱形代表再婚（{n} 對夫妻，{m} 人再婚）'
      },
      core: {
        label: '核心',
        text: '按性別比例分割（{n}% / {m}%）'
      },
      threads: {
        label: '絲線',
        text: '友誼、競爭及其他社會關係（{n}）'
      },
      halo: {
        label: '光環',
        text: '跨越的每個十年一顆珠，世紀處為大珠（{n} 個十年）'
      },
      satellites: {
        label: '衛星',
        text: '未與主樹相連的群體；火花代表沒有任何關係的人（{n} 個群體，{m} 人獨處）'
      },
      tints: {
        label: '顏色',
        text: '花瓣採用最常用的標籤顏色（{m} 個標籤中的 {n} 個）'
      }
    }
  },
  projectMenu: {
    button: '專案',
    unsavedDot: '有未儲存的變更',
    save: '儲存',
    saveHint: '提交一個可以還原的存檔（Ctrl+S）',
    unsaved: '未儲存',
    revert: '還原到已儲存',
    revertHint: '還原上一個存檔儲存的版面',
    exportJson: '匯出專案檔案',
    exportHint: '將整個專案（人物、特徵、關係、群組、場景、地圖）下載為 JSON',
    importJson: '匯入專案檔案',
    importHint: '將本應用程式匯出的專案檔案作為新專案開啟',
    present: '目前',
    presentPh: '輸入年份…',
    presentReset: '重設為資料中的最新年份',
    presentAuto: '自動 · 資料中的最新年份',
    stats: '統計',
    members: '成員',
    relationships: '關係',
    couples: '夫妻',
    generations: '代數',
    generationsHint: '此專案中最長的父母 → 子女世系'
  },
  mode: {
    simple: '簡易',
    standard: '標準',
    advanced: '進階'
  },
  rail: {
    views: '檢視',
    graph: '關係圖',
    directory: '名錄',
    relationships: '關係',
    timeline: '時間軸',
    groups: '群組',
    character: '角色',
    map: '地圖',
    addPerson: '新增成員',
    style: '樣式'
  },
  map: {
    time: {
      more: '另有 {n} 項',
      era: '時代：{name}',
      play: '播放時間 (P)',
      pause: '暫停 (P)',
      prevEvent: '上一個時刻',
      nextEvent: '下一個時刻',
      stepBack: '後退一年 ([)',
      stepFwd: '前進一年 (])',
      typeYear: '輸入年份以跳轉',
      year: '年份',
      speed: '播放速度'
    },
    groups: {
      select: '選擇',
      terrain: '地形',
      realm: '疆域',
      lines: '路線與線條',
      places: '地點',
      events: '事件',
      text: '文字'
    },
    tools: {
      select: '選擇與移動',
      pan: '平移',
      measure: '測距',
      erase: '橡皮擦',
      land: '陸地',
      water: '水域 / 湖泊',
      forest: '森林',
      mountains: '山脈',
      hills: '丘陵',
      grass: '草原',
      desert: '沙漠',
      swamp: '沼澤',
      snow: '冰雪',
      territory: '王國 / 勢力',
      river: '河流',
      road: '道路',
      rail: '鐵路',
      searoute: '海路',
      wall: '城牆',
      border: '邊界',
      place_capital: '首都',
      place_city: '城市',
      place_town: '城鎮',
      place_village: '村莊',
      place_castle: '城堡',
      place_port: '港口',
      place_temple: '寺廟',
      place_tower: '塔樓',
      place_ruin: '遺跡',
      place_cave: '洞穴',
      place_camp: '營地',
      place_mine: '礦場',
      place_station: '車站',
      place_landmark: '地標',
      event_battle: '戰役',
      event_fire: '災難',
      event_crown: '加冕',
      event_heart: '相遇',
      event_skull: '死亡',
      event_star: '發現',
      event_flag: '建立',
      arrow: '行軍箭頭',
      zone: '事件區域',
      label: '標籤'
    },
    kinds: {
      land: '陸地',
      water: '水域',
      forest: '森林',
      mountains: '山脈',
      hills: '丘陵',
      desert: '沙漠',
      grass: '草原',
      swamp: '沼澤',
      snow: '冰雪',
      territory: '王國 / 勢力',
      zone: '事件區域',
      river: '河流',
      road: '道路',
      rail: '鐵路',
      wall: '城牆',
      border: '邊界',
      searoute: '海路',
      arrow: '行軍箭頭',
      place: '地點',
      label: '標籤',
      event: '事件'
    },
    people: {
      toggle: '人物 — 將他們放到地圖上 (G)',
      title: '放置{noun}',
      search: '搜索…',
      hint: '把人物拖到地圖上，或點擊將其放在中央。',
      autoPlace: '按「所在地」放置 {n} 人',
      flyTo: '已在地圖上 — 點擊飛過去',
      dragOrTap: '拖到地圖上，或點擊放置',
      none: '沒有匹配的人。',
      unnamed: '未命名'
    },
    inspector: {
      namePh: '起個名字…',
      length: '長度 {d}',
      area: '面積 {a} · 周長 {d}',
      close: '關閉',
      type: '類型',
      icon: '圖標',
      group: '分組',
      noGroup: '— 未關聯 —',
      groupHint: '關聯一個分組後，疆域會使用它的顏色；若沒有名字也會沿用分組名。',
      color: '顏色',
      styleColor: '風格預設',
      custom: '自訂顏色',
      size: '大小',
      rotate: '旋轉',
      when: '存在時間',
      from: '起',
      to: '止',
      always: '始終',
      fromNow: '自 {y} 年',
      untilNow: '至 {y} 年',
      whenHint: '留空則在任何時間都顯示。時間軸播放時會淡入淡出。',
      notes: '備注',
      notesPh: '傳說、歷史、誰住在這裡…',
      duplicate: '復制 (Ctrl+D)',
      front: '移到最前',
      back: '移到最後',
      newEra: '自 {y} 年開启新時代',
      newEraHint: '在前一年結束當前版本，並建立一個可編輯的副本 — 適合變動的邊界或重建的道路。',
      delete: '刪除 (Del)',
      onMap: '在地圖上',
      journey: '行程',
      stopNotePh: '這裡發生了什麼？',
      goTo: '前往此站',
      removeStop: '移除此站',
      journeyHint:
        '把時間軸移到另一年，再拖動人物頭像 — 每次拖動都會記錄一站。按住 Alt 拖動可整體移動行程。',
      follow: '跟隨',
      following: '跟隨中',
      profile: '資料',
      removeFromMap: '從地圖移除'
    },
    new: {
      kickerFirst: '地圖視圖',
      kicker: '新地圖',
      titleFirst: '繪制你的人物所生活的世界',
      title: '新建地圖',
      sub: '繪制陸地、疆域、河流與道路，再放置人物，看他們穿越時間旅行。',
      start: '起點',
      starts: {
        generate: '生成一個世界',
        ocean: '廣阔海洋',
        land: '廣袤陸地'
      },
      startsBlurb: {
        generate: '一片擁有王國、城市、道路和鐵路的大陸 — 全部可編輯。',
        ocean: '一片空曠的海。自己繪制海岸線。',
        land: '一片實地。繪制湖泊、海洋與一切。'
      },
      shapes: {
        landscape: '橫向',
        wide: '寬幅',
        square: '方形',
        portrait: '縱向'
      },
      reroll: '重新生成',
      style: '選擇風格 — 隨時可以切換',
      namePh: '為地圖命名（如「已知世界」）',
      create: '建立地圖',
      defaultName: '已知世界'
    },
    styles: {
      parchment: '羊皮紙',
      fantasy: '奇幻',
      ink: '水墨',
      shanshui: '山水',
      qinglu: '青綠',
      hightech: '科技',
      atlas: '地圖集'
    },
    stylesBlurb: {
      parchment: '探險家的褐墨海圖。',
      fantasy: '雲霧飄動的童話地圖集。',
      ink: '宣紙上的中國水墨。',
      shanshui: '裝裱成卷的宋人水墨山水。',
      qinglu: '王希孟筆下的青綠山水，設色於絹。',
      hightech: '全息戰術顯示屏。',
      atlas: '簡潔現代的政區圖。'
    },
    menu: {
      yourMaps: '你的地圖',
      rename: '重命名',
      new: '新建地圖…',
      duplicate: '復制地圖',
      delete: '刪除地圖',
      style: '風格',
      ground: '未繪制的區域是…',
      groundSea: '海洋',
      groundLand: '陸地',
      export: '匯出為 PNG',
      copyName: '{name}（副本）',
      confirmDelete: '刪除地圖「{name}」？此操作無法撤銷。'
    },
    toast: {
      created: '{name} 已就緒',
      undo: '已撤銷',
      minPoints: '無法刪除——形狀至少保留 3 個角，線條至少 2 個點',
      copied: '已複製 {name}——按 Ctrl+V 可貼到任何地圖',
      nothingToPaste: '尚未複製任何內容——先選取一項再按 Ctrl+C',
      layerShown: '已重新顯示「{layer}」圖層',
      exportFailed: '無法產生圖片——請改為匯出目前視圖',
      redo: '已重做',
      nothingToUndo: '沒有可撤銷的操作',
      nothingToRedo: '沒有可重做的操作',
      deleted: '已刪除 — 按 Ctrl+Z 可恢復',
      forkTooEarly: '請先把時間軸移到它的起始年份之後',
      forked: '自 {y} 年的新時代 — 可以自由調整',
      autoPlaced: '已按所在地放置 {n} 人',
      noLater: '此地圖上沒有更晚的時刻',
      noEarlier: '此地圖上沒有更早的時刻',
      firstJourney: '行程開始 — 按「播放」觀看',
      tooSmall: '太小了 — 請畫大一點',
      exported: '地圖已保存為 PNG'
    },
    zoom: {
      in: '放大 (+)',
      undo: '復原 (Ctrl+Z)',
      redo: '重做 (Ctrl+X)',
      out: '縮小 (−)',
      fit: '顯示整張地圖 (0)'
    },
    hover: {
      stops: '行程共 {n} 站',
      dragHint: '拖動以移動 · 雙擊查看資料'
    },
    defaults: {
      label: '標籤'
    },
    find: {
      title: '在此地圖中尋找 (Ctrl+F)',
      placeholder: '尋找地點、國度或人物…',
      none: '此地圖上沒有這個名字。',
      empty: '還沒有命名的內容——為地點和國度命名後會顯示在這裡。',
      foot: '↑ ↓ 選擇 · Enter 飛往',
      person: '在地圖上'
    },
    layers: {
      title: '圖層',
      terrain: '地形',
      realms: '國度',
      routes: '路線與線條',
      places: '地點',
      events: '事件',
      text: '標註',
      people: '人物',
      journeys: '旅程',
      names: '名稱',
      snap: '吸附到地點和角點',
      snapHint: '繪製的線條和形狀會吸附到附近的地點和角點。按住 Alt 可自由繪製。',
      showAll: '全部顯示'
    },
    export: {
      sheet: '整張地圖',
      sheetHint: '{y} 年時的完整圖紙',
      view: '目前視圖',
      viewHint: '與螢幕所見一致，2 倍清晰度'
    },
    keys: {
      title: '鍵盤快速鍵',
      tools: '工具',
      edit: '編輯',
      view: '檢視與時間',
      undo: '復原',
      redo: '重做',
      copy: '複製',
      paste: '貼到指標處',
      duplicate: '建立副本',
      delete: '刪除所選',
      nudge: '微移（Shift = 10 倍）',
      finish: '完成線條或測量',
      cancel: '取消 / 取消選取',
      removePoint: '刪除角點',
      noSnap: '不吸附繪製（按住）',
      pan: '平移',
      zoom: '放大 / 縮小',
      fit: '顯示整張地圖',
      find: '尋找',
      people: '人物抽屜',
      play: '播放 / 暫停時間',
      step: '後退 / 前進一年',
      sheet: '本快速鍵表'
    },
    units: {
      league: '{n} 里格',
      league2: '{n} 平方里格',
      li: '{n} 里',
      li2: '{n} 平方里',
      km: '{n} 公里',
      km2: '{n} 平方公里'
    },
    ctx: {
      altClick: 'Alt+按一下',
      deletePoint: '刪除此角點',
      rename: '重新命名',
      duplicate: '建立副本',
      copy: '複製',
      delete: '刪除',
      pasteHere: '貼到這裡',
      labelHere: '在此加入標註',
      measureFrom: '從這裡測量'
    },
    hint: {
      select: '點擊選擇 · 拖動移動 · 拖動空白處平移 · 滾轮縮放 · 雙擊陸地或海洋進行編輯',
      pan: '拖動平移 · 滾轮縮放',
      measure: '點擊開始測量 · 繼續點擊可測量路線 · 雙擊或按 Enter 結束',
      measuring: '目前 {d} · 點擊加入停靠點 · 雙擊或按 Enter 結束 · Esc 清除',
      measured: '總計 {d} · 點擊重新測量 · Esc 清除',
      shape: '拖曳方塊可移動角點 · 拖曳邊上的圓點可加入角點 · Alt+點擊角點可將其刪除',
      erase: '點擊或拖過要擦除的內容',
      area: '{name}：拖動繪制形狀 — 或逐點點擊後按 Enter',
      line: '{name}：拖動繪制 — 或逐點點擊後雙擊結束',
      point: '點擊放置{name}',
      clickMode: '點擊添加點 · Enter 或雙擊結束 · Backspace 刪除一點 · Esc 取消',
      token: '拖動{name}以記錄其在 {y} 年的位置 · 按住 Alt 拖動整體移動行程'
    }
  },
  character: {
    experimental: '實驗性',
    person: '成員',
    style: '風格',
    labelPh: '為這個形象命名…',
    lookName: '形象 {n}',
    addLook: '新形象',
    deleteLook: '刪除此形象',
    confirmDelete: '刪除「{name}」？此形象將永久消失。',
    create: '建立角色',
    emptyTitle: '為 {name} 畫一張臉',
    newLookTitle: '新的形象',
    chooseStyle: '選擇一種畫風 — 隨時可以切換。',
    startRandom: '從隨機形象開始',
    startInherit: '繼承父母的樣貌',
    emptyHint: '用可更換的部件搭建肖像 — 挑選部件、改顏色和大小，然後設為其在整個應用中的頭像。',
    noPersons: '請先新增一位成員，然後回來為 TA 畫像。',
    randomize: '隨機生成',
    mirror: '鏡像',
    undo: '復原',
    redo: '重做',
    zoomIn: '放大',
    zoomOut: '縮小',
    setPortrait: '設為肖像',
    portraitSet: '肖像已在各處更新',
    portraitBadge: '此形象是目前肖像',
    none: '無',
    size: '大小',
    colors: '顏色',
    body: '身體',
    height: '身高',
    build: '體型',
    headSize: '頭部',
    age: '年齡',
    ageStages: {
      child: '兒童',
      teen: '少年',
      adult: '成年',
      middle: '中年',
      elder: '老年'
    },
    resetHint: '雙擊滑桿可重設。',
    ages: '年齡段',
    ageHint: '可選：將此形象綁定到一個年齡段，例如年輕與年老各一張肖像。',
    ageFrom: '從',
    ageTo: '到',
    flipPart: '翻轉此部件',
    lockHint: '鎖定 — 隨機時保留',
    customColor: '自訂顏色',
    presets: '配色方案',
    applyPreset: '套用此配色',
    harmony: '服裝配色',
    harmonyHint: '以上裝顏色為基礎重新搭配服裝顏色。',
    harmonies: {
      complementary: '互補色',
      analogous: '鄰近色',
      triad: '三角色',
      mono: '單色'
    },
    groupColors: '穿上群組顏色',
    groupColorsHint: '用 TA 所屬群組的顏色打扮。',
    fxToggle: '環境動畫與粒子',
    tabs: {
      parts: '部件',
      colors: '顏色',
      body: '身體',
      genes: '基因'
    },
    groups: {
      face: '面部',
      hair: '頭髮',
      outfit: '服裝',
      extras: '其他'
    },
    cams: {
      auto: '自動',
      full: '全身',
      portrait: '半身',
      face: '臉部'
    },
    backdrops: {
      studio: '攝影棚',
      sunset: '日落',
      night: '星夜',
      sakura: '櫻花',
      forest: '螢火森林',
      arcade: '街機',
      paper: '紙張',
      none: '純色'
    },
    expr: {
      neutral: '平靜',
      happy: '開心',
      laugh: '大笑',
      surprised: '驚訝',
      angry: '生氣',
      sad: '難過',
      smug: '得意',
      shy: '害羞'
    },
    styleNames: {
      anime: '動漫',
      realistic: '寫實',
      simple: '簡約',
      cartoon: '卡通',
      human3d: '寫實 3D'
    },
    styleBlurbs: {
      anime: '賽璐珞上色、閃亮大眼，抽卡遊戲主角風。',
      realistic: '繪畫般的光影與自然比例。',
      simple: '扁平、幾何、親切 — 純粹的形狀。',
      cartoon: '粗描邊與開朗的大頭。',
      human3d: '可自由捏塑的 3D 真人 — 數百個臉部與身體滑桿、髮絲級頭髮、服裝、姿勢與攝影棚燈光。'
    },
    new3d: '全新 · 寫實 3D 捏人',
    inherit: '繼承父母的樣貌',
    resemblance: '相似度',
    rollChild: '生成家族面孔',
    inherited: '有家族相似感的面孔',
    noParents: '此成員尚未關聯父母。',
    parentsNoLooks: '請先為 TA 的父母建立形象 — 然後才能遺傳特徵。',
    genePool: '基因池',
    genePoolHint: '混合本專案中兩個隨機形象，讓新面孔屬於這個世界。',
    rollGenePool: '從基因池生成',
    dna: '角色代碼',
    dnaHint: '將此形象複製為代碼，或貼上代碼在此載入。',
    copyDna: '複製代碼',
    pasteDna: '貼上代碼…',
    apply: '套用',
    dnaCopied: '代碼已複製',
    dnaShown: '代碼已放入輸入框 — 請從那裡複製',
    dnaApplied: '形象已載入',
    dnaBad: '這不是有效的角色代碼',
    export: '匯出',
    photo: {
      open: '拍照模式',
      portrait: '半身',
      full: '全身',
      download: '下載卡片',
      setFramed: '用作帶背景的肖像',
      close: '關閉'
    },
    slots: {
      back: '背部',
      head: '臉型',
      hair: '髮型',
      eyes: '眼睛',
      brows: '眉毛',
      nose: '鼻子',
      mouth: '嘴巴',
      facialHair: '鬍鬚',
      marks: '印記',
      torso: '上裝',
      legs: '下裝',
      feet: '鞋子',
      headwear: '頭飾',
      accessory: '配飾'
    },
    palette: {
      skin: '膚色',
      hair: '髮色',
      eyes: '瞳色',
      outfitA: '上裝',
      outfitB: '下裝',
      accent: '點綴'
    }
  },
  settings: {
    title: '設定',
    tabs: {
      general: '一般',
      help: '說明與文件',
      feedback: '意見回饋',
      about: '關於'
    },
    language: {
      title: '語言',
      desc: '選擇應用程式的顯示語言。此設定會套用至整個程式並儲存供下次使用。'
    },
    appearance: {
      title: '外觀'
    },
    theme: {
      title: '主題',
      desc: '在深色、淺色、水墨畫與中世紀泥金手抄本介面之間切換。',
      light: '淺色',
      dark: '深色',
      ink: '水墨',
      medieval: '中世紀'
    },
    accent: {
      title: '強調色',
      desc: '為整個應用程式的按鈕、醒目提示和選取狀態著色。',
      inkNote: '水墨主題始終使用硃砂印泥紅。',
      medievalNote: '中世紀主題始終以青金石藍與金箔裝飾。',
      custom: '自訂顏色',
      reset: '恢復預設',
      presets: {
        vermilion: '宮牆紅',
        periwinkle: '長春花藍',
        violet: '紫羅蘭',
        rose: '玫瑰',
        coral: '珊瑚',
        amber: '琥珀',
        emerald: '翡翠',
        teal: '青綠',
        sky: '天藍'
      }
    },
    programMode: {
      title: '程式模式',
      desc: '控制顯示多少功能。簡易模式保持介面精簡；進階模式解鎖所有工具。'
    },
    noun: {
      title: '成員的稱呼',
      desc: '此專案對條目的稱呼——人物、角色、船艦、家族……僅套用於此專案。',
      placeholder: '人物'
    },
    close: '關閉'
  },
  help: {
    title: '說明與文件',
    intro: '千絲協助你梳理人物、彼此之間的關係，以及這些關係隨時間的變化。以下是使用指南。',
    gettingStarted: {
      title: '快速上手',
      steps: [
        '使用左側列的 ＋ 按鈕新增成員，或點選「新增成員」按鈕。',
        '開啟某位成員以填寫日期、相片與備註。',
        '在關係圖檢視中連接兩個人以建立關係。',
        '從左側列切換檢視，以關係圖、名錄、時間軸或群組方式檢視你的家庭。',
        '按 Ctrl+S 儲存一個可隨時還原的存檔 — 其餘變更皆會自動儲存。'
      ]
    },
    views: {
      title: '五種檢視',
      items: [
        { name: '關係圖', desc: '人物與關係的互動式網路。可拖曳重新排列。' },
        { name: '名錄', desc: '可搜尋的成員卡片清單。' },
        { name: '關係', desc: '在單一清晰清單中檢視所有關係。' },
        { name: '時間軸', desc: '依年份排列的生命線 — 出生、婚姻等。' },
        { name: '群組', desc: '依共用的標籤將人物分群。' }
      ]
    },
    shortcuts: {
      title: '鍵盤快速鍵',
      items: [
        { keys: 'Ctrl / ⌘ + K', desc: '搜尋成員並執行命令' },
        { keys: 'Ctrl / ⌘ + S', desc: '儲存存檔' },
        { keys: 'Ctrl / ⌘ + Z', desc: '復原上一次資料編輯' },
        { keys: 'Ctrl / ⌘ + X · Ctrl + Y · Ctrl + Shift + Z', desc: '重做' },
        { keys: 'Alt + 1 … 7', desc: '切換檢視（關係圖、名錄、關係……）' },
        { keys: 'Alt + N', desc: '新增人物' },
        { keys: '按住 W', desc: '關係圖操作輪盤' },
        { keys: 'Ctrl + 點擊兩個人', desc: '追蹤兩人之間的聯繫' },
        { keys: '?', desc: '顯示此說明' },
        { keys: 'Esc', desc: '關閉對話方塊' }
      ]
    }
  },
  feedback: {
    title: '傳送意見回饋',
    intro: '發現問題或有好點子？本程式的作者很樂意聽取你的意見。',
    typeLabel: '類型',
    type: {
      bug: '問題回報',
      idea: '功能建議',
      praise: '我喜歡的地方',
      other: '其他'
    },
    messageLabel: '你的留言',
    placeholder: '描述你喜歡什麼、哪裡出了問題，或希望應用程式能做到什麼……',
    send: '透過電子郵件傳送',
    note: '這會開啟你的電子郵件應用程式並預先填入留言 — 不會自動傳送任何內容。',
    empty: '請先寫一段簡短的留言，再傳送。'
  },
  account: {
    myProfile: '我的主頁',
    back: '返回應用程式',
    memberSince: '註冊於 {date}',
    planFree: '免費版',
    profile: {
      title: '個人資料',
      desc: '你在應用程式中的展示形象 — 分享功能推出後，也會展示給你分享的對象。',
      displayName: '顯示名稱',
      displayNamePh: '希望我們如何稱呼你？',
      bio: '關於你',
      bioPh: '簡單介紹一下你自己或你的家譜研究……',
      avatar: '頭像顏色',
      auto: '自動 — 依使用者名稱產生',
      save: '儲存資料',
      saved: '已儲存'
    },
    security: {
      title: '安全性',
      desc: '你的登入資訊。變更密碼後，其他裝置將被登出。',
      username: '使用者名稱',
      usernameNote: '使用者名稱無法變更。',
      currentPassword: '目前密碼',
      newPassword: '新密碼',
      confirmPassword: '再次輸入新密碼',
      change: '變更密碼',
      changed: '密碼已變更 — 你的其他裝置已登出。',
      mismatch: '兩次輸入的新密碼不一致',
      signOut: '登出'
    },
    usage: {
      title: '方案與用量',
      desc: '目前方案包含的內容以及你已使用的額度。',
      people: '成員',
      projects: '專案',
      photos: '照片',
      media: '影音與文獻'
    },
    projects: {
      title: '你的專案',
      desc: '你建立的所有內容都在這裡。點擊專案即可開啟。',
      open: '開啟',
      current: '目前開啟',
      updated: '更新於 {date}',
      new: '新增專案'
    },
    sharing: {
      title: '分享',
      soon: '即將推出',
      desc: '分享專案的唯讀連結，或發佈家譜的快照圖片。功能推出後，你將在這裡管理所有已分享的內容。',
      kindProject: '專案連結',
      kindImage: '圖片快照',
      visibility: {
        private: '私密',
        link: '擁有連結的任何人',
        public: '公開'
      },
      copyLink: '複製連結',
      mockNote: '這是計畫功能的預覽 — 目前尚未分享任何內容，你的所有資料仍保存在本機裝置上。'
    }
  },
  about: {
    title: '關於千絲',
    tagline: '一款以本機為優先的家庭與關係圖譜工具。',
    versionLabel: '版本',
    creatorLabel: '作者',
    contactLabel: '聯絡方式',
    tech: '使用 Vue 3、Three.js 與 Electron 建置。',
    privacy: '你的資料保存在本機裝置上 — 本機使用無需帳戶。',
    copyright: '{holder} — 保留所有權利。'
  },
  // The 3D character creator (Character view, 3D style)
  human3d: {
    categories: '分類',
    loading: '正在塑造你的角色…',
    loadFailed: '無法載入 3D 模型。',
    camera: '鏡頭',
    lighting: '燈光',
    dragToSculpt: '拖曳以塑形 · 點擊以編輯',
    handleDepthHint: '轉到側面可拖曳深度',
    handle: {
      crown: '頭頂',
      headSide: '頭側',
      forehead: '額頭',
      temple: '太陽穴',
      brow: '眉毛',
      browTail: '眉尾',
      eyeInner: '內眼角',
      eyeOuter: '外眼角',
      lid: '上眼瞼',
      noseBridge: '鼻樑',
      noseTip: '鼻尖',
      noseWing: '鼻翼',
      cheekbone: '顴骨',
      cheek: '臉頰',
      upperLip: '上唇',
      lowerLip: '下唇',
      mouthCorner: '嘴角',
      chin: '下巴',
      chinSide: '下巴側',
      jawCorner: '下顎角',
      chinCrease: '唇頦溝',
      chinTip: '下巴尖',
      jawline: '下顎線',
      cheekHollow: '面頰凹陷',
      ear: '耳朵',
      neck: '脖子',
      shoulder: '肩膀',
      bust: '胸部',
      waist: '腰部',
      belly: '腹部',
      hip: '胯部',
      glutes: '臀部',
      upperArm: '上臂',
      thigh: '大腿',
      calf: '小腿'
    },
    clickToEdit: '點擊編輯',
    expression: '表情',
    undo: '復原',
    redo: '重做',
    randomizeAll: '全部隨機',
    sculptMode: '捏臉模式：直接拖曳臉部特徵',
    turntable: '自動旋轉',
    gaze: '注視鏡頭',
    photo: '儲存照片',
    setPortrait: '設為頭像',
    searchSliders: '搜尋滑桿…',
    asymmetry: '左右分別調整',
    resetGroup: '重設此組',
    randomizeGroup: '隨機此組',
    archetypes: '原型',
    family: '家族相似度',
    familyHint: '依據父母的 3D 外觀混合出這張臉。',
    resemblance: '相似度',
    end: {
      'Wild card': '隨機',
      'Spitting image': '酷似',
      'Cool pink': '冷調粉',
      'Warm golden': '暖調金',
      Narrow: '窄',
      Wide: '寬',
      Smaller: '小',
      Bigger: '大',
      Less: '少',
      More: '多',
      Younger: '年輕',
      Older: '年長',
      In: '內',
      Out: '外',
      Down: '下',
      Up: '上',
      Back: '後',
      Forward: '前',
      Low: '低',
      High: '高',
      Hollow: '凹陷',
      Full: '飽滿',
      Close: '近',
      Apart: '遠',
      Open: '開',
      Short: '短',
      Long: '長',
      Flat: '平',
      Prominent: '突出',
      Concave: '凹',
      Convex: '凸',
      Pinched: '收緊',
      Relaxed: '放鬆',
      Thin: '瘦',
      Soft: '柔',
      Receding: '後縮',
      Strong: '硬朗',
      Defined: '分明',
      Pointed: '尖',
      Triangle: '三角',
      Square: '方',
      Round: '圓',
      Thick: '粗',
      Slim: '細',
      Slender: '纖細',
      Spread: '張開',
      Bowed: 'O 型',
      Knock: 'X 型',
      Female: '女',
      Male: '男',
      Tall: '高',
      Heavy: '胖',
      Athletic: '健壯',
      Uncommon: '獨特',
      Ideal: '理想',
      Small: '小',
      Firm: '挺',
      Straight: '直',
      Coily: '捲',
      Left: '左',
      Right: '右',
      Petite: '矮',
      Subtle: '含蓄',
      Bold: '誇張'
    },
    rollChild: '隨機生成家族臉',
    noParents3d: '先為此人的父母設定 3D 外觀，才能繼承他們的特徵。',
    randomize: '隨機',
    randomizeHint: '鎖定的部分在隨機時會保持原樣。',
    reset: '重新開始',
    resetFace: '中性臉',
    resetAll: '預設人物',
    heritage: '血統混合',
    heritageHint: '影響臉型與體型；三者總和始終為 100%。',
    left: '左',
    right: '右',
    noMatches: '沒有符合的滑桿。',
    skinTone: '膚色',
    skinBaseTitle: '膚底',
    skinBase: {
      auto: '自動',
      classic: '經典',
      'east-asian': '東亞',
      african: '非洲',
      clean: '無瑕'
    },
    skinBaseHint: {
      auto: '隨血統混合自動選擇。',
      classic: '照片皮膚，按年齡與性別混合。',
      'east-asian': '通透均勻的韓系美肌，帶柔和的紅潤光澤。',
      african: '取自深膚色照片，深膚色上最為細膩。',
      clean: '任何臉上都沒有鬍青，只保留細小毛孔。'
    },
    skinTypeTitle: '膚質類型',
    skinType: {
      natural: '自然',
      porcelain: '水光肌',
      matte: '霧面',
      dewy: '水潤',
      sunkissed: '日曬',
      freckled: '雀斑',
      rugged: '粗獷'
    },
    skinGroup: {
      finish: '妝感',
      colour: '色調',
      marks: '印記'
    },
    style: '樣式',
    fringeTitle: '瀏海',
    hairColor: '髮色',
    ombre: '漸層髮尾',
    highlights: '挑染',
    brows: {
      thickness: '粗細',
      density: '濃密度',
      arch: '弧度'
    },
    beard: {
      length: '長度',
      density: '濃密度',
      stubble: '鬍渣',
      none: '無鬍子',
      'short-beard': '短鬍',
      'full-beard': '落腮鬍',
      goatee: '山羊鬍',
      'van-dyke': '范戴克鬍',
      mustache: '小鬍子',
      chevron: '一字鬍',
      handlebar: '翹角鬍',
      'chin-strap': '下顎線鬍',
      mutton: '連鬢鬍'
    },
    iris: '虹膜',
    irisRing: '外環',
    hetero: '右眼異色（異色瞳）',
    mainColor: '主色',
    secondColor: '副色',
    patternTitle: '圖案',
    metal: '金屬與飾邊',
    poseTitle: '姿勢',
    qualityTitle: '渲染品質',
    qualityHint: '高畫質會開啟環境光遮蔽、4× 反鋸齒和完整髮量。',
    content: {
      title: '內容',
      censored: '遮擋',
      uncensored: '無遮擋',
      hint: '無遮擋僅在此檢視中顯示不穿內衣的成年角色。儲存的頭像和縮圖一律為遮擋版本。',
      minorHint: '此角色未滿 18 歲，內衣一律保留。',
      confirmTitle: '顯示無遮擋？',
      confirmBody:
        '成年角色（18 歲以上）將在此檢視中不穿內衣顯示。未滿 18 歲的角色一律保持遮擋，儲存的頭像和縮圖也一律為遮擋版本。',
      confirmOk: '顯示無遮擋'
    },
    photoPortrait: '肖像',
    photoFull: '全身',
    photoView: '目前視角',
    transparent: '透明背景',
    credits: '關於此模型',
    creditsText:
      '人體基礎網格、變形目標與骨架綁定來自 MakeHuman（CC0）。頭髮、皮膚、眼睛和服裝均為程序化生成。',
    group: {
      shape: '比例',
      head: '頭型',
      forehead: '額頭',
      eyes: '眼睛',
      nose: '鼻子',
      mouth: '嘴唇',
      cheeks: '臉頰',
      jaw: '下顎與下巴',
      ears: '耳朵',
      neck: '頸部',
      torso: '軀幹',
      hips: '臀部',
      arms: '手臂與手',
      legs: '腿與腳'
    },
    sub: {
      hair: '髮型',
      brows: '眉毛',
      beard: '鬍子',
      top: '上衣',
      bottom: '下身',
      shoes: '鞋子',
      acc: '配件'
    },
    years: '歲',
    slider: {
      'head-oval': '橢圓',
      'head-round': '圓形',
      'head-rectangular': '長方',
      'head-square': '方形',
      'head-triangular': '三角',
      'head-invertedtriangular': '倒三角',
      'head-diamond': '菱形',
      'head-scale-horiz-decr-incr': '寬度',
      'head-scale-vert-decr-incr': '高度',
      'head-scale-depth-decr-incr': '深度',
      'head-back-scale-depth-decr-incr': '後腦',
      'head-fat-decr-incr': '飽滿度',
      'head-age-decr-incr': '臉部年齡',
      'head-angle-in-out': '傾斜',
      'head-trans-down-up': '頭部高度',
      'head-trans-backward-forward': '頭部前後',
      'head-trans-in-out': '頭部左右',
      'forehead-scale-vert-decr-incr': '高度',
      'forehead-trans-backward-forward': '傾斜度',
      'forehead-nubian-decr-incr': '額頭隆起',
      'forehead-temple-decr-incr': '太陽穴',
      'eyebrows-trans-down-up': '眉毛高度',
      'eyebrows-trans-backward-forward': '眉骨',
      'eyebrows-angle-down-up': '眉毛角度',
      'eye-scale-decr-incr': '大小',
      'eye-trans-in-out': '眼距',
      'eye-trans-down-up': '高度',
      'eye-height1-decr-incr': '內側開度',
      'eye-height2-decr-incr': '中段開度',
      'eye-height3-decr-incr': '外側開度',
      'eye-corner1-down-up': '外眼角（傾斜）',
      'eye-corner2-down-up': '內眼角',
      'eye-push1-in-out': '內側深度',
      'eye-push2-in-out': '外側深度',
      'eye-epicanthus-in-out': '內眥贅皮',
      'eye-eyefold-down-up': '眼皮摺',
      'eye-eyefold-concave-convex': '眼皮飽滿度',
      'eye-eyefold-angle-down-up': '眼皮角度',
      'eye-bag-decr-incr': '眼袋',
      'eye-bag-height-decr-incr': '眼袋高度',
      'eye-bag-in-out': '眼袋深度',
      'nose-scale-vert-decr-incr': '長度',
      'nose-scale-horiz-decr-incr': '寬度',
      'nose-scale-depth-decr-incr': '挺度',
      'nose-trans-down-up': '高度',
      'nose-trans-backward-forward': '深度',
      'nose-trans-in-out': '左右位置',
      'nose-width1-decr-incr': '鼻樑寬度',
      'nose-width2-decr-incr': '中段寬度',
      'nose-width3-decr-incr': '鼻底寬度',
      'nose-hump-decr-incr': '駝峰',
      'nose-curve-concave-convex': '側面弧度',
      'nose-greek-decr-incr': '希臘鼻線',
      'nose-point-width-decr-incr': '鼻尖寬度',
      'nose-point-down-up': '鼻尖角度',
      'nose-volume-decr-incr': '體積',
      'nose-nostrils-width-decr-incr': '鼻孔寬度',
      'nose-nostrils-angle-down-up': '鼻孔角度',
      'nose-flaring-decr-incr': '鼻翼張開',
      'nose-base-down-up': '鼻底',
      'nose-septumangle-decr-incr': '鼻中隔角度',
      'nose-compression-compress-uncompress': '壓縮',
      'mouth-scale-horiz-decr-incr': '寬度',
      'mouth-scale-vert-decr-incr': '高度',
      'mouth-scale-depth-decr-incr': '深度',
      'mouth-trans-down-up': '位置',
      'mouth-trans-backward-forward': '突出度',
      'mouth-trans-in-out': '左右位置',
      'mouth-upperlip-volume-decr-incr': '上唇厚度',
      'mouth-lowerlip-volume-decr-incr': '下唇厚度',
      'mouth-upperlip-height-decr-incr': '上唇高度',
      'mouth-lowerlip-height-decr-incr': '下唇高度',
      'mouth-upperlip-width-decr-incr': '上唇寬度',
      'mouth-lowerlip-width-decr-incr': '下唇寬度',
      'mouth-upperlip-middle-down-up': '上唇中央',
      'mouth-lowerlip-middle-down-up': '下唇中央',
      'mouth-upperlip-ext-down-up': '上唇兩端',
      'mouth-lowerlip-ext-down-up': '下唇兩端',
      'mouth-cupidsbow-decr-incr': '唇峰',
      'mouth-cupidsbow-width-decr-incr': '唇峰寬度',
      'mouth-angles-down-up': '嘴角',
      'mouth-philtrum-volume-decr-incr': '人中',
      'mouth-dimples-in-out': '酒窩',
      'mouth-laugh-lines-in-out': '法令紋',
      'cheek-bones-decr-incr': '顴骨',
      'cheek-volume-decr-incr': '飽滿度',
      'cheek-inner-decr-incr': '內頰',
      'cheek-trans-down-up': '高度',
      'chin-width-decr-incr': '下巴寬度',
      'chin-height-decr-incr': '下巴高度',
      'chin-prominent-decr-incr': '下巴突出度',
      'chin-cleft-decr-incr': '下巴溝',
      'chin-jaw-drop-decr-incr': '下顎深度',
      'chin-bones-decr-incr': '下顎角高度',
      'chin-prognathism-decr-incr': '戽斗',
      'x-chin-shape': '下巴形狀',
      'x-jaw-angle-in-out': '下顎角寬度',
      'x-jaw-angle-backward-forward': '下顎角前後',
      'x-jawline-decr-incr': '下顎線清晰度',
      'x-vline-decr-incr': 'V 臉收窄',
      'x-jowl-decr-incr': '下顎贅肉',
      'x-lowerface-decr-incr': '下庭長度',
      'x-chinfront': '下巴正面',
      'x-chinpoint-decr-incr': '下巴尖度',
      'x-chinpad-decr-incr': '下巴軟組織',
      'x-sulcus-decr-incr': '唇頦溝',
      'x-chintilt-back-forward': '下巴傾斜',
      'x-facesize-decr-incr': '下半臉大小',
      'x-cheekhollow-decr-incr': '面頰凹陷',
      'x-aegyosal-decr-incr': '臥蠶',
      'ear-scale-decr-incr': '大小',
      'ear-scale-vert-decr-incr': '高度',
      'ear-scale-depth-decr-incr': '深度',
      'ear-trans-down-up': '位置',
      'ear-trans-backward-forward': '前後',
      'ear-rot-backward-forward': '旋轉',
      'ear-lobe-decr-incr': '耳垂',
      'ear-shape-pointed-triangle': '尖 ↔ 三角',
      'ear-shape-square-round': '方 ↔ 圓',
      'ear-wing-decr-incr': '招風耳',
      'ear-flap-decr-incr': '耳廓',
      'neck-scale-horiz-decr-incr': '寬度',
      'neck-scale-depth-decr-incr': '深度',
      'neck-scale-vert-decr-incr': '長度',
      'neck-double-decr-incr': '雙下巴',
      'neck-back-scale-depth-decr-incr': '後頸',
      'neck-trans-backward-forward': '前後',
      'neck-trans-down-up': '高度',
      'measure-neck-circ-decr-incr': '粗細',
      'measure-shoulder-dist-decr-incr': '肩寬',
      'torso-vshape-decr-incr': 'V 形',
      'torso-scale-horiz-decr-incr': '軀幹寬度',
      'torso-scale-depth-decr-incr': '軀幹厚度',
      'torso-scale-vert-decr-incr': '軀幹長度',
      'measure-napetowaist-dist-decr-incr': '背長',
      'torso-muscle-pectoral-decr-incr': '胸肌',
      'torso-muscle-dorsi-decr-incr': '背闊肌',
      'measure-bust-circ-decr-incr': '胸圍',
      'measure-underbust-circ-decr-incr': '下胸圍',
      'measure-frontchest-dist-decr-incr': '胸寬',
      'breast-dist-decr-incr': '胸距',
      'breast-point-decr-incr': '胸型',
      'breast-trans-down-up': '胸部高度',
      'breast-volume-vert-down-up': '胸部上提',
      'measure-waist-circ-decr-incr': '腰圍',
      'stomach-pregnant-decr-incr': '腹部',
      'stomach-tone-decr-incr': '腹部緊實',
      'stomach-navel-down-up': '肚臍高度',
      'measure-hips-circ-decr-incr': '臀圍',
      'hip-scale-horiz-decr-incr': '髖寬',
      'hip-scale-depth-decr-incr': '髖部厚度',
      'hip-scale-vert-decr-incr': '髖部高度',
      'hip-waist-down-up': '腰線',
      'measure-waisttohip-dist-decr-incr': '腰臀距離',
      'buttocks-volume-decr-incr': '臀部',
      'hip-trans-backward-forward': '骨盆傾斜',
      'measure-upperarm-length-decr-incr': '上臂長度',
      'measure-lowerarm-length-decr-incr': '前臂長度',
      'measure-upperarm-circ-decr-incr': '上臂圍度',
      'upperarm-muscle-decr-incr': '二頭肌',
      'upperarm-shoulder-muscle-decr-incr': '三角肌',
      'upperarm-fat-decr-incr': '上臂贅肉',
      'lowerarm-muscle-decr-incr': '前臂肌肉',
      'lowerarm-fat-decr-incr': '前臂贅肉',
      'measure-wrist-circ-decr-incr': '手腕',
      'hand-scale-decr-incr': '手掌大小',
      'hand-fingers-length-decr-incr': '手指長度',
      'hand-fingers-diameter-decr-incr': '手指粗細',
      'hand-fingers-distance-decr-incr': '手指間距',
      'upperlegs-height-decr-incr': '大腿長度',
      'lowerlegs-height-decr-incr': '小腿長度',
      'measure-thigh-circ-decr-incr': '大腿圍',
      'upperleg-muscle-decr-incr': '股四頭肌',
      'upperleg-fat-decr-incr': '大腿贅肉',
      'measure-knee-circ-decr-incr': '膝蓋',
      'measure-calf-circ-decr-incr': '小腿圍',
      'lowerleg-muscle-decr-incr': '小腿肌肉',
      'measure-ankle-circ-decr-incr': '腳踝',
      'leg-valgus-decr-incr': '膝蓋角度',
      'foot-scale-decr-incr': '腳掌大小'
    },
    macro: {
      gender: '性別',
      age: '年齡',
      height: '身高',
      weight: '體重',
      muscle: '肌肉',
      proportions: '比例',
      breastSize: '胸部',
      breastFirmness: '胸部挺度',
      ideal: '美化',
      stylize: '風格強度'
    },
    bodyStyleTitle: '身材風格',
    bodyStyle: {
      realistic: '寫實',
      natural: '自然',
      heroic: '英雄',
      idol: '偶像',
      stylized: '風格化'
    },
    bodyStyleHint: {
      realistic: '真實人體的實測比例（約 7.5 頭身）。',
      natural: '遊戲角色比例：約 8 頭身，腿更長，腰線更俐落，仍然像真人。',
      heroic: '動作英雄身材：頭小、肩寬、腰窄，肌肉線條分明。',
      idol: '像偶像或網遊角色一樣纖細修長：頭小、頸長，手腳纖巧。',
      stylized: '動畫電影式的造型：更誇張的沙漏或倒三角身形，四肢纖長。',
      age: '兒童保持兒童的比例；風格隨年齡增長而減弱。'
    },
    anc: {
      african: '非洲',
      asian: '東亞',
      caucasian: '歐洲'
    },
    cat: {
      presets: '預設',
      body: '體型',
      face: '臉部',
      skin: '肌膚',
      makeup: '妝容',
      hair: '頭髮',
      eyes: '眼睛',
      outfit: '服裝',
      pose: '姿勢',
      studio: '攝影棚'
    },
    cam: {
      full: '全身',
      torso: '半身',
      portrait: '肖像',
      eyes: '特寫'
    },
    quality: {
      high: '高',
      balanced: '均衡',
      fast: '流暢'
    },
    skin: {
      flush: '臉頰紅潤',
      freckles: '雀斑',
      moles: '痣與美人痣',
      circles: '黑眼圈',
      wrinkles: '細紋與皺紋',
      sheen: '水光感',
      detail: '毛孔與紋理',
      sss: '通透感',
      smooth: '磨皮',
      evenness: '膚色均勻',
      glow: '光澤高光',
      poreSize: '毛孔大小',
      undertone: '膚色底調',
      redness: '鼻頭與耳朵泛紅'
    },
    makeup: {
      lips: '口紅',
      eyes: '眼妝',
      cheeks: '臉頰',
      gloss: '光澤',
      shadow: '眼影',
      liner: '眼線',
      mascara: '睫毛膏',
      blush: '腮紅'
    },
    hair: {
      length: '長度',
      volume: '蓬鬆度',
      curl: '捲度',
      frizz: '毛躁',
      part: '分線',
      density: '髮量',
      gloss: '光澤',
      grey: '白髮'
    },
    eyes: {
      pupil: '瞳孔大小',
      pattern: '虹膜細節',
      scleraRed: '血絲',
      lashLength: '睫毛長度',
      lashDensity: '睫毛濃密度'
    },
    pattern: {
      solid: '素色',
      stripes: '條紋',
      pinstripe: '細條紋',
      plaid: '格紋',
      dots: '圓點',
      gradient: '漸層',
      camo: '迷彩'
    },
    lock: {
      body: '體型',
      face: '臉部',
      skin: '肌膚',
      hair: '頭髮',
      eyes: '眼睛',
      makeup: '妝容',
      outfit: '服裝'
    },
    hairStyle: {
      bald: '光頭',
      buzz: '平頭',
      crew: '美式平頭',
      'side-part': '旁分',
      'two-block': '兩塊式',
      'slick-back': '油頭',
      pompadour: '飛機頭',
      undercut: '兩側鏟青',
      messy: '凌亂',
      'curly-short': '短捲髮',
      mohawk: '莫霍克頭',
      pixie: '精靈短髮',
      bob: '鮑伯頭',
      shoulder: '及肩髮',
      long: '長直髮',
      'long-wavy': '長波浪',
      'curly-long': '長捲髮',
      hime: '公主切',
      afro: '爆炸頭',
      ponytail: '高馬尾',
      'low-ponytail': '低馬尾',
      'twin-tails': '雙馬尾',
      bun: '丸子頭',
      'man-bun': '男生丸子頭',
      braid: '辮子',
      topknot: '束髮冠',
      'half-up': '半披髮',
      'twin-buns': '雙丫髻',
      'hanging-loops': '垂鬟分肖髻',
      'tang-high-bun': '高髻',
      'side-bun': '墮馬髻'
    },
    fringe: {
      none: '無',
      blunt: '齊瀏海',
      'see-through': '空氣瀏海',
      side: '斜瀏海',
      curtain: '八字瀏海',
      wispy: '碎瀏海'
    },
    brow: {
      natural: '自然',
      straight: '一字眉',
      arched: '挑眉',
      thick: '粗眉',
      thin: '細眉',
      bushy: '濃眉',
      none: '無'
    },
    pose: {
      apose: 'A 字姿勢',
      relaxed: '放鬆',
      contrapposto: '對立式平衡',
      wave: '揮手',
      thinking: '思考',
      heroic: '英姿',
      shy: '害羞',
      clasped: '雙手交握'
    },
    expr: {
      neutral: '平靜',
      smile: '微笑',
      grin: '咧嘴笑',
      laugh: '大笑',
      sad: '悲傷',
      angry: '憤怒',
      surprised: '驚訝',
      fear: '恐懼',
      disgust: '厭惡',
      smirk: '壞笑',
      pout: '嘟嘴',
      determined: '堅定',
      sleepy: '想睡',
      wink: '眨眼'
    },
    light: {
      studio: '攝影棚',
      beauty: '美顏',
      atelier: '畫室',
      cinematic: '電影感',
      daylight: '日光',
      golden: '魔幻時刻',
      moonlight: '月光',
      neon: '霓虹',
      noir: '黑色電影',
      candle: '燭光'
    },
    preset: {
      'young-woman': '年輕女性',
      'young-man': '年輕男性',
      elder: '長者',
      child: '孩童',
      athlete: '運動員',
      scholar: '學者',
      royal: '皇室',
      knight: '騎士',
      wuxia: '武俠',
      'tang-lady': '唐朝仕女',
      'idol-f': '偶像（女）',
      'idol-m': '偶像（男）',
      actress: '影視女星',
      cute: '甜美少女'
    },
    region: {
      portrait: '肖像',
      head: '頭部',
      forehead: '額頭與眉毛',
      eyes: '眼睛',
      nose: '鼻子',
      mouth: '嘴巴',
      cheeks: '臉頰',
      jaw: '下顎與下巴',
      ears: '耳朵',
      neck: '頸部',
      torso: '軀幹',
      hips: '臀部',
      arms: '手臂',
      legs: '腿部',
      hair: '頭髮'
    },
    top: {
      none: '無',
      tank: '背心',
      tee: 'T 恤',
      longsleeve: '長袖',
      shirt: '襯衫',
      sweater: '毛衣',
      turtleneck: '高領毛衣',
      vneck: 'V 領',
      crop: '短版上衣',
      dress: '洋裝',
      gown: '禮服',
      oversized: '寬鬆襯衫',
      blouse: '女式襯衫',
      hoodie: '連帽衛衣',
      cardigan: '開襟衫',
      blazer: '西裝外套',
      coat: '大衣',
      qipao: '旗袍',
      ruqun: '襦裙',
      robe: '漢服長袍',
      armor: '板甲'
    },
    bottom: {
      none: '內褲',
      trousers: '長褲',
      jeans: '牛仔褲',
      shorts: '短褲',
      leggings: '內搭褲',
      skirt: '短裙',
      'midi-skirt': '中長裙',
      'wide-leg': '闊腿褲',
      pleated: '百褶裙',
      'a-line': 'A字裙',
      'long-skirt': '長裙'
    },
    shoes: {
      none: '赤腳',
      sneakers: '球鞋',
      boots: '靴子',
      loafers: '樂福鞋',
      socks: '襪子'
    },
    acc: {
      glasses: '眼鏡',
      sunglasses: '太陽眼鏡',
      earrings: '耳環',
      necklace: '項鍊',
      beanie: '毛帽',
      cap: '棒球帽',
      crown: '王冠',
      headband: '髮帶',
      watch: '手錶'
    }
  },
  data: {
    relTypes: {
      parent_child: '父母 / 子女',
      adopted: '收養',
      spouse: '配偶',
      sibling: '兄弟姐妹',
      partner: '伴侶',
      friends: '朋友',
      likes: '愛慕',
      rival: '對手',
      mentor: '師徒',
      subordinate: '上下級'
    },
    relRoles: {
      parent_child: {
        a: '父母',
        b: '子女'
      },
      adopted: {
        a: '養父母',
        b: '養子女'
      },
      likes: {
        a: '愛慕者',
        b: '心上人'
      },
      mentor: {
        a: '師父',
        b: '徒弟'
      },
      subordinate: {
        a: '上級',
        b: '下屬'
      }
    },
    relStatus: {
      active: '進行中',
      engaged: '訂婚',
      divorced: '離婚',
      widowed: '喪偶',
      ended: '已結束',
      estranged: '疏遠',
      resolved: '已和解'
    },
    fields: {
      name: '全名',
      gender: '性別',
      birth: '出生',
      death: '去世',
      occupation: '職業',
      location: '所在地',
      bio: '簡介'
    },
    gender: {
      male: '男',
      female: '女'
    },
    noun: {
      person: '人物'
    },
    defaults: {
      untitledEvent: '未命名事件',
      untitledEra: '未命名時代',
      untitledMap: '未命名地圖',
      newTag: '新標籤',
      unnamedProject: '未命名專案',
      newScene: '新場景',
      scene1: '場景 1',
      guest: '訪客',
      timeline: '時間軸'
    }
  },
  graph: {
    searchPh: '搜尋家族成員…',
    nameThis: '為{noun}命名…',
    newNoun: '新{noun}',
    unnamed: '未命名',
    fan: {
      toolbar: '扇形圖',
      of: '扇心',
      choose: '選擇居於扇心的人',
      put: '將{name}置於扇心',
      span: '扇面角度',
      spanTitle: '將扇面展開為{n}°',
      descendants: '後代',
      descendantsTitle: '在下方展開後代（蝴蝶結式）',
      descendantsFull: '整圓扇面沒有放置後代的空間',
      compact: '緊湊扇區',
      compactOnTitle: '緊湊——空缺的分支會收窄（點擊切換為經典等分）',
      compactOffTitle: '經典——每個父母位置平分扇面（點擊切換為緊湊）',
      pickerPh: '誰居於扇心？',
      takes: '{name}居於扇心',
      gallery: '其他人 · {n}',
      echo: '{name}再次出現——這位祖先出現了兩次',
      unknown: '父母未知',
      addParent: '為{name}新增父母',
      gen: {
        parents: '父母',
        grandparents: '祖父母',
        greatGrandparents: '曾祖父母',
        gen4Up: '高祖父母',
        gen5Up: '天祖父母',
        nthUp: '第{n}代祖先',
        children: '子女',
        grandchildren: '孫輩',
        greatGrandchildren: '曾孫輩',
        gen4Down: '玄孫輩',
        gen5Down: '來孫輩',
        nthDown: '第{n}代後代'
      }
    },
    spot: {
      on: '聚光燈下',
      choose: '選擇聚光燈下的人物',
      put: '讓{name}站到聚光燈下',
      titles: '稱謂——每個人與主角的關係',
      titlesAria: '顯示稱謂',
      pickerPh: '誰站到聚光燈下？',
      takes: '{name}成為焦點'
    },
    lanes: {
      toggle: '泳道',
      toggleHint: '每個人站在一欄中；放下時會把別人推到一旁',
      onTitle: '泳道已開啟——泳道寬度、合併空隙（L 切換）',
      offTitle: '泳道——把人物對齊到欄中（L）',
      options: '泳道選項',
      width: '泳道寬度',
      widths: { narrow: '窄', normal: '標準', wide: '寬' },
      tidy: '合併空隙',
      tidyHint: '移除空泳道，保持順序',
      tip: '放在泳道左半邊會把其中的人推向右側，放在右半邊則推向左側。放下時按住 Shift 可插入一整條新泳道。',
      flashOn: '泳道已開啟',
      flashOff: '泳道已關閉',
      flashRestored: '泳道已關閉，所有人回到原來的位置',
      insert: '總是插入新泳道',
      insertOffHint: '未勾選：放下時把人推開（按住 Shift 插入新泳道）',
      insertOnHint: '已勾選：每次放下都會插入新泳道（按住 Shift 改為推開）',
      tipInsert: '放下人物時會在該處插入一整條新泳道。放下時按住 Shift 則改為把泳道裡的人推開。',
      keep: '保留位置',
      keepOffHint: '未勾選：關閉泳道時，所有人回到開啟前的位置',
      keepOnHint: '已勾選：關閉泳道時，所有人留在各自的泳道裡'
    },
    ctrl: {
      tiltOffTitle: '回到平面檢視（T）',
      tiltOnTitle: '傾斜成 3D——把畫面平放，讓每個人站起來（T · Q/E 旋轉 · 按住 Alt 拖曳調整）',
      tilt: '3D 傾斜',
      zoomIn: '放大',
      zoomOut: '縮小',
      stretchWideTitle: '水平放大——將版面拉寬（或按住 X 捲動）',
      stretchWide: '拉寬',
      squeezeNarrowTitle: '水平縮小——將版面壓窄',
      squeezeNarrow: '壓窄',
      stretchTallTitle: '垂直放大——將版面拉高（或按住 Z 捲動）',
      stretchTall: '拉高',
      squeezeShortTitle: '垂直縮小——將版面壓矮',
      squeezeShort: '壓矮',
      fitAll: '全部顯示',
      resetView: '重設檢視',
      frameSelection: '聚焦所選',
      frameSelectionTitle: '將鏡頭對準所選人物及其直系親屬（F）',
      refreshTitle: '重新整理版面——重新執行家譜演算法',
      refresh: '重新整理版面',
      lockNodes: '鎖定節點點擊',
      unlockNodes: '解鎖節點點擊',
      lockLines: '鎖定連線點擊',
      unlockLines: '解鎖連線點擊',
      autoRotateTitle: '自動旋轉（R）',
      autoRotate: '自動旋轉',
      layersTitle: '世代分層（G）',
      layers: '世代分層',
      help3dTitle: '如何在 3D 中瀏覽（?）',
      help3d: '如何在 3D 中瀏覽'
    },
    modes: {
      free: {
        label: '自由',
        title: '自由——節點停留在你放置的位置'
      },
      organic: {
        label: '有機',
        title: '有機——力導向佈局'
      },
      birth: {
        label: '出生',
        title: '出生——依出生日期縱向排列'
      },
      generations: {
        label: '世代',
        title: '世代——由上而下的階層'
      },
      spotlight: {
        label: '聚光燈',
        title: '聚光燈——主角居中，其他人依親疏排成圓環'
      },
      fan: {
        label: '扇形',
        title: '扇形圖——一人居中，祖先沿弧線層層展開'
      },
      space: {
        label: '空間',
        title: '空間——實驗性 3D 佈局（實驗室）'
      }
    },
    scenes: {
      label: '場景',
      add: '新增場景',
      duplicate: '複製目前場景',
      delete: '刪除場景',
      nameN: '場景 {n}'
    },
    hud: {
      customize: '自訂輪盤',
      exit: '結束編輯模式（Esc）',
      exitAria: '結束編輯模式',
      linkNext: '再點擊要與{name}建立關係的人',
      deleteConfirm: '再次點擊以確認',
      pinOrganic: '固定僅在有機佈局中有作用'
    },
    path: {
      armedHint: 'Ctrl+點擊另一個人以追溯關係',
      cancel: '取消（Esc）',
      dismiss: '關閉（Esc）',
      clear: '清除（Esc）',
      clearAria: '清除',
      noConnPre: '',
      noConnMid: '與',
      noConnPost: '之間沒有關聯',
      title: '關係鏈',
      hopOne: '{n} 步',
      hopOther: '{n} 步',
      view: '檢視{name}',
      roleOf: '是…的{role}'
    },
    focus: {
      title: '聚焦',
      lineage: '世系',
      marriage: '婚姻',
      deceased: '已故',
      orbit: '環繞',
      default: '預設',
      paternal: '父系',
      maternal: '母系',
      married: '已婚',
      single: '單身',
      living: '在世',
      needDate: '請先設定目前日期再使用此篩選',
      needSel: '請先選擇一個人',
      off: '關',
      orbitOne: '選取者周圍 {n} 步',
      orbitOther: '選取者周圍 {n} 步'
    },
    loops: {
      title: '家族圈',
      around: '圍繞',
      anchor: { mother: '母親', father: '父親', parents: '父母' },
      children: '子女',
      kids: { all: '全部', daughters: '女兒', sons: '兒子' },
      depth: '代數',
      gensOne: '{n} 代',
      gensOther: '{n} 代',
      show: '顯示',
      scope: { all: '所有人', selection: '選取者' },
      style: '圈線樣式',
      styles: {
        halo: '光暈',
        lasso: '套索',
        ants: '行軍',
        aurora: '極光',
        bubble: '泡泡',
        comet: '彗星',
        haze: '薄霧',
        watercolor: '水彩',
        dotted: '點線'
      },
      colour: '顏色',
      colours: { spectrum: '光譜', lineage: '世系', accent: '主題色' },
      shape: '形狀',
      shapes: { round: '圓潤', square: '方形', cloud: '雲朵' },
      tune: {
        title: '微調',
        line: '線寬',
        room: '留白',
        waist: '腰身',
        lineHint: '圈線的粗細（薄霧：柔和程度；點線：圓點大小）',
        roomHint: '每個人與圈線之間的距離',
        waistHint: '兩人之間圈的粗細',
        thin: '細',
        thick: '粗',
        reset: '重設',
        preview: '圈形預覽：一位家長和兩個孩子'
      },
      countOne: '{n} 個圈',
      countOther: '{n} 個圈',
      hint: '懸停在圈或人物上，突顯其所屬的家族。',
      needSel: '選取人物，圈出他們所屬的家族。',
      label: '{name} · {n} 人 · {g} 代',
      line: {
        one: {
          mother: {
            all: '每位母親及其所有子女',
            daughters: '每位母親及其女兒',
            sons: '每位母親及其兒子'
          },
          father: {
            all: '每位父親及其所有子女',
            daughters: '每位父親及其女兒',
            sons: '每位父親及其兒子'
          },
          parents: {
            all: '每對夫婦及其所有子女',
            daughters: '每對夫婦及其女兒',
            sons: '每對夫婦及其兒子'
          }
        },
        deep: {
          daughters: '向下 {n} 代，沿女兒延續',
          sons: '向下 {n} 代，沿兒子延續',
          all: '向下 {n} 代，沿所有子女延續'
        }
      }
    },
    rel: {
      rowTitle: '已使用 {count} 條——點擊以在畫布上單獨顯示',
      weight: '權重——向右為結構性，向左為排斥',
      romance: '戀情',
      pinesFor: '暗戀',
      vieFor: '爭奪',
      gravityTitle: '增強有機佈局中社交連線的彈力',
      gravity: '社交引力',
      hintSolo: '正在單獨顯示一種類型——再次點擊以重設',
      hint: '點擊類型以單獨顯示 · Ctrl+點擊兩個人以追溯關係'
    },
    legend: {
      title: '圖例',
      nodes: '節點',
      lines: '連線'
    },
    shape: {
      flash: {
        full: '一條連線最多 {n} 個節點'
      },
      menu: {
        corner: '設為轉角',
        smooth: '設為平滑',
        remove: '刪除節點',
        straighten: '拉直連線',
        reset: '重設形狀',
        edit: '塑形這條連線…',
        pointTitle: '節點 {n}'
      }
    },
    flash: {
      curveReset: '曲線已重設',
      unavailable: '目前無法使用',
      emptySpot: '請點擊空白處',
      bondNotNode: '請點擊連線，而不是節點',
      typeGone: '該關係類型已不存在',
      alreadyLinked: '已經關聯',
      linked: '已關聯——{type}',
      node: '節點',
      released: '{name}已解除固定',
      pinned: '{name}已固定',
      tagAdded: '已新增「{tag}」',
      tagRemoved: '已移除「{tag}」',
      alreadyEnded: '已經結束',
      needYear: '請先設定目前年份',
      ended: '於 {year} 年結束',
      noDirection: '該關係沒有方向',
      flipped: '方向已翻轉',
      restored: '已還原{type}佈局',
      curveHint: '拖曳連線或其控制點 · 按兩下重設',
      timeDrag: '上下拖曳人物以變更出生年份'
    },
    canvas: {
      gen: '第{n}代',
      newGen: '新世代',
      now: '現在 · {year}'
    },
    rings: {
      main: '主角',
      inner: '核心圈',
      close: '近親',
      extended: '大家族',
      distant: '遠親',
      far: '遠方',
      edge: '故事邊緣',
      outside: '無關聯'
    },
    timeDrag: {
      badge: '生於 {year}（{delta}）',
      badgeMany: '{n} 人 · {delta} 年',
      movedManyLater: '{count} 人的一生延後了 {n} 年',
      movedManyEarlier: '{count} 人的一生提前了 {n} 年',
      badgeBirths: '{n} 人出生 · {delta} 年',
      birthsLater: '{count} 人的出生延後了 {n} 年',
      birthsEarlier: '{count} 人的出生提前了 {n} 年'
    },
    toggles: {
      aria: '畫布疊加層',
      select: '選取',
      edit: '編輯',
      modeTitle: '{label}——{hint}',
      gear: '自訂編輯模式（或按住 W 開啟輪盤）',
      gearAria: '自訂編輯模式',
      focus: '聚焦——醒目顯示人物',
      legend: '圖例',
      relTypes: '關係——類型、權重與透鏡',
      chronicle: '編年史——時代與故事事件',
      style: '樣式——生命線外觀、畫布與氛圍',
      kinship: '親屬——稱呼每位親人，以其視角觀看',
      clean: '簡潔檢視——隱藏畫布疊加層',
      box: '框選——按住 Shift 在畫布上拖曳',
      lasso: '套索選取——按住 Shift 拖出任意形狀',
      timeDrag: '時間拖曳——上下拖曳人物以變更出生年份（壽命隨之平移）'
    }
  },
  tagCluster: {
    toggle: '標籤聚類 — 按標籤把人聚成鄰里',
    title: '按標籤聚類',
    activeCount: '已開 {n}',
    clear: '清除聚類',
    close: '關閉標籤條',
    unsupported: '聚類適用於自由、有機、出生和世代佈局。',
    noTags: '還沒有標籤。先在人物表單或群組視圖裡給人加標籤，再到這裡聚類。',
    types: '標籤類型',
    untyped: '未分類',
    all: '聚類全部{type}',
    allHint: '讓這個類型的每個標籤各成一片鄰里',
    people: '{n} 人',
    chipHint: '聚類「{name}」：把成員拉到一起',
    emptyTag: '還沒有人帶這個標籤',
    strength: '引力'
  },
  physics: {
    gravity: '中心引力',
    genPull: '世代引力',
    linkStrength: '連線強度',
    collidePad: '碰撞間距',
    clusterStrength: '聚類引力',
    note: '這些力塑造有機佈局。聚類引力也決定標籤條在其他佈局中把人聚攏多遠。',
    help: {
      aria: '{name}有什麼作用？',
      gravity: '把所有人拉向中心，離得越遠拉得越緊。調高能讓鋪開的家譜更緊湊。',
      linkDistance: '每條關係線想要的長度。調高讓家庭散開，調低讓它們擠緊。',
      genPull: '按世代把人排成行，始祖在上、每代依次在下。調高讓各行更整齊。',
      linkStrength: '連線有多硬：低時像橡皮筋一樣能拉長，高時把親屬穩穩保持在連線距離。',
      repulsion: '每個人相互推開的力度。調高讓佈局更舒展。',
      collidePad: '每個人周圍保留的額外空間，避免重疊。調高讓鄰居之間的間隙更大。',
      clusterStrength: '標籤聚類把成員拉到一起的力度。調高鄰里更緊密。'
    }
  },
  graphWheel: {
    addMode: '新增模式…',
    hubIdle: '編輯',
    tipRelease: '放開以選取',
    tipCustomize: '自訂',
    tipCancel: '取消',
    empty: {
      label: '空',
      hint: '這裡什麼也沒有'
    },
    kinds: {
      add: {
        label: '新增{noun}',
        hint: '點擊空白處新增{noun}'
      },
      delete: {
        label: '刪除',
        hint: '點擊節點或連線——再次點擊以確認'
      },
      pin: {
        label: '固定',
        hint: '點擊人物以固定 / 解除固定'
      },
      end: {
        label: '結束關係',
        hint: '點擊連線將其標記為已結束'
      },
      swap: {
        label: '翻轉關係',
        hint: '點擊有向連線以反轉方向'
      },
      retime: {
        label: '調整時間',
        hint: '上下拖曳人物以變更出生年份'
      },
      shape: {
        label: '塑形連線',
        hint: '點擊連線新增節點 · 雙擊：轉角 ↔ 平滑',
        disabled: '塑形連線需要標準模式'
      },
      paint: {
        label: '上色',
        hint: '點擊人物為其上色——再次使用同一顏色可清除',
        disabled: '節點樣式需要標準模式'
      },
      tag: {
        hint: '點擊人物以切換「{tag}」',
        disabled: '標籤需要標準模式'
      },
      link: {
        hint: '依序點擊兩個人，將其關聯為{type}',
        disabled: '此關係類型需要標準模式'
      }
    },
    config: {
      aria: '自訂操作輪盤',
      title: '操作輪盤',
      subPre: '在畫布上按住',
      subPost: '後朝某個模式劃動並放開。在下方選擇一個方向，為它指定功能。',
      close: '關閉（Esc）',
      closeAria: '關閉',
      emptySlot: '空槽位',
      mode: '模式',
      forge: '建立關係',
      forgeNote: '依序點擊兩個人即可將其關聯。',
      paint: '節點上色',
      paintTitle: '將人物塗成 {color}',
      tag: '切換標籤',
      reset: '還原預設',
      done: '完成'
    },
    dirs: {
      N: '北',
      NE: '東北',
      E: '東',
      SE: '東南',
      S: '南',
      SW: '西南',
      W: '西',
      NW: '西北'
    }
  },
  viewWheel: {
    readOnly: '正在參觀家譜——編輯已關閉',
    flash: {
      on: '{name}：開',
      off: '{name}：關'
    },
    config: {
      recolour: '為分組換色',
      recolourTitle: '將分組染成 {color}',
      join: '切換某個分組',
      joinNote: '點擊人物，把他們加入此分組或移出。'
    },
    timeline: {
      trace: {
        label: '追溯',
        hint: '先點一條生命線，再點另一條——兩者之間的關係鏈會亮起',
        next: '再點一條生命線，從 {name} 開始追溯'
      },
      kinship: {
        label: '親屬透鏡',
        hint: '以選中之人的視角看整個家族',
        pick: '先選中一個人，以其視角查看'
      },
      timeDrag: {
        label: '時間拖動',
        hint: '上下拖動生命線，在時間中移動它們'
      },
      select: {
        label: '選擇',
        hint: '回到普通的點擊與選擇'
      }
    },
    groups: {
      add: {
        label: '新增{noun}',
        hint: '點擊空白處——若在分組內，則直接加入該組',
        joins: '加入 {group}'
      },
      assign: {
        label: '加入分組',
        hint: '先點一個{noun}，再點要加入的分組',
        next: '現在點擊 {name} 要加入的分組'
      },
      remove: {
        label: '移出分組',
        hint: '點擊成員，把他移出所在的分組'
      },
      join: {
        label: '切換分組',
        hint: '點擊人物，把他們加入「{group}」或移出'
      },
      newGroup: {
        label: '新建分組',
        hint: '點擊空白處——新分組就出現在那裡'
      },
      place: {
        label: '放置分組',
        hint: '點擊空白處，選擇要在此顯示的標籤'
      },
      unplace: {
        label: '移出場景',
        hint: '點擊分組，將其移出此場景——標籤和成員都保留'
      },
      paint: {
        label: '換色',
        hint: '點擊分組，賦予它這個顏色'
      },
      edit: {
        label: '編輯分組',
        hint: '點擊分組，修改名稱、顏色或圖示'
      },
      delete: {
        label: '刪除{noun}',
        hint: '點擊一個{noun}，再點一次確認'
      },
      flash: {
        clickPerson: '請點擊一個{noun}',
        clickGroup: '請點擊一個分組',
        emptySpot: '請點擊空白處',
        clickInside: '請在 {name} 要離開的分組內點擊他',
        noGroup: '{name} 不在任何分組中',
        left: '{name} 已離開 {group}',
        already: '{name} 已在該分組中',
        joined: '{name} 已加入 {group}',
        added: '已新增 {name}',
        painted: '已為 {group} 換色',
        samePaint: '該分組已是這個顏色',
        unplaced: '{group} 已移出此場景',
        allPlaced: '所有標籤都已在此場景中'
      }
    }
  },
  graph3d: {
    badge: '實驗性 · 空間',
    help: {
      close: '關閉',
      title: '在空間中瀏覽',
      sub: '三維中的家譜——同樣的人物與連線，多了一個維度。操作遵循常見的 3D 慣例：',
      mouse: '滑鼠',
      keys: '按鍵',
      leftDrag: {
        key: '左鍵拖曳',
        desc: '環繞家族旋轉'
      },
      rightDrag: {
        key: '右鍵拖曳',
        desc: '平移'
      },
      scroll: {
        key: '滾輪',
        desc: '放大 / 縮小'
      },
      dragPerson: {
        key: '拖曳人物',
        desc: '在空間中移動'
      },
      click: {
        key: '點擊',
        desc: '選取人物或連線'
      },
      dblClick: {
        key: '按兩下',
        desc: '飛向某人'
      },
      frame: '顯示全部',
      rotate: '自動旋轉 開 / 關',
      layers: '世代分層',
      hints: '顯示這些提示',
      tipLabel: '提示：',
      tipMid: '（工具列中的圖層按鈕，或',
      tipEnd: '）會把每一代疊放在各自的樓層上——最年長的在最上層。',
      gotIt: '知道了'
    }
  },
  minimap: {
    title: '概覽——拖曳以移動檢視'
  },
  brand: {
    tagline: '一線牽，千人緣。'
  },
  loadingTips: {
    label: '小提示',
    list: [
      '在關係圖上按住 Tab 鍵，開啟編輯模式輪盤。',
      '按住 Ctrl 點選兩個人，追溯連接他們的那條線。',
      '雙擊任何人即可開啟其人物資料。',
      'Ctrl+Z 可以復原任何操作——連在關係圖上拖動人物也可以。',
      'Ctrl+S 儲存一個檢查點，隨時可以回到這裡。',
      '在關係圖上按 T 把它傾斜成一塊棋盤，Q 和 E 可以旋轉。',
      'Alt+1 到 Alt+7 可在各個視圖之間直接切換。',
      '在表格視圖中，可以從任何試算表貼上列——超出末尾的列會成為新的人物。',
      '點一下名字欄旁的骰子，產生一個適合這個家族的名字。',
      '親緣透鏡會標出每個人與某人的關係——支援英文、挪威文和中文。',
      '主角佈局把一個人放在舞台中央，其他人按親疏排在周圍的圓環上。',
      '時間滑桿上的人口普查，會統計你拖到的那一年有誰在世。',
      '在風格工作室中，可以為標籤或特徵加上特效——光環、火焰、冰霜。',
      '每個專案都有自己的指紋：一幅根據家族形態繪製的曼陀羅。',
      '在地圖上，選定某一年後拖動人物，即可記錄他們旅程中的一站。',
      '在編年史中可以一次加入整套紀元——世界歷史、世紀、奇幻時代。',
      '關係動態透鏡會按冷暖為每段關係上色。',
      '點擊頂欄的「墨」字印章切換水墨主題，點擊盾牌切換中世紀手抄本主題。',
      '在風格工作室 → 圖示中，可以改變所有圖示的畫法——水墨、印章、描金、霓虹。',
      '從「探索」開啟的家譜是唯讀參觀：盡情瀏覽吧。'
    ]
  },
  graphLooks: {
    sides: {
      title: '按父系/母系為親子線著色',
      toggle: '按父母一方為親子線著色',
      hint: '每條父母到子女的連線都取父母一方的顏色：父親一種顏色，母親另一種顏色。',
      father: '父系',
      mother: '母系',
      fade: '向子女漸淡',
      lensNote: '「世系」聚焦也使用這些顏色。',
      follow: '跟隨性別顏色',
      fatherSide: '父系連線',
      motherSide: '母系連線'
    },
    breath: {
      toggle: '醒目人物呼吸',
      hint: '醒目人物的邊環會緩緩脹縮。在減少動態效果和效能模式下保持靜止。'
    },
    bg: {
      title: '背景圖片',
      intro: '在此場景下鋪一張圖片：地圖、族徽或一張老照片。它會隨家譜一同平移、縮放和傾斜。',
      noGraph: '開啟關係圖檢視即可設定背景圖片。',
      choose: '選擇圖片…',
      chooseHint: '也可以把圖片檔案拖到關係圖上。',
      current: '此場景的圖片',
      loading: '載入中…',
      missing: '找不到圖片',
      missingHint: '圖片檔案已不存在。請替換或移除。',
      replace: '替換',
      remove: '移除',
      fit: '適配家譜',
      place: '擺放…',
      opacity: '不透明度',
      blend: '混合',
      blends: {
        normal: '正常',
        multiply: '色彩增值',
        'soft-light': '柔光',
        tint: '著色'
      },
      blendHints: {
        normal: '圖片原樣顯示',
        multiply: '像墨落在紙上一樣融入底色；深色主題下是一張暗淡的印片',
        'soft-light': '在底色上輕輕一層',
        tint: '重新著色以融入目前主題'
      },
      lock: '鎖定位置',
      lockHint: '解鎖前無法移動、縮放或適配。',
      readOnly: '你正在參觀這棵家譜：背景會顯示，但無法更改。',
      placeTitle: '擺放背景',
      placeHint: '拖曳移動 · 拖角縮放 · 圓點旋轉',
      straighten: '擺正',
      done: '完成',
      dropHint: '放開即可把圖片用作此場景的背景',
      dropTitle: '用作背景？',
      dropNote: '它將鋪在此場景下方，並適配家譜大小。',
      dropReplaceNote: '它將替換此場景目前的圖片，位置不變。',
      useAsBackground: '用作背景',
      cancel: '取消',
      notImage: '該檔案不是圖片。',
      decodeFailed: '無法讀取這張圖片。',
      saveFailed: '無法儲存這張圖片。'
    }
  },
  styleStudio: {
    icons: {
      title: '圖示風格',
      intro:
        '應用程式中的每個圖示，都能以十種風格之一來繪製。印章、剪紙與柔和底塊還會裝點左側視圖欄；其他地方保持線條，並以強調色點出「結」。',
      styles: {
        line: '線條',
        knot: '點結',
        tile: '柔和底塊',
        duo: '雙色',
        seal: '印章',
        paper: '剪紙',
        stitch: '針腳',
        brush: '水墨筆觸',
        gilt: '描金',
        neon: '霓虹'
      }
    },
    loading: {
      title: '載入動畫',
      intro: '千絲準備內容時播放的動畫：登入、切換專案、開啟人物資料時。',
      motions: {
        weave: '織布',
        heartbeat: '心跳',
        bloom: '千絲',
        knotspin: '盤長',
        ripple: '漣漪',
        sway: '燈籠',
        rotate: '每次換一個'
      },
      preview: '預覽',
      previewLabel: '僅為預覽',
      tips: '載入時顯示小提示',
      tipsHint: '在載入動畫下方顯示一則功能小提示'
    },
    title: '風格工作室',
    close: '關閉風格工作室',
    search: '尋找風格設定…',
    noResults: '沒有與「{q}」相符的風格設定',
    reach: '此圖層作用的視圖',
    tuned: '已調整 {n} 項 · 重設',
    resetChapterHint: '將本章節還原為預設值',
    layers: {
      app: '整個應用程式',
      appTag: '全域',
      appDesc: '所有視圖共用的基礎',
      viewTag: '目前視圖',
      viewDesc: '只影響{view}視圖',
      viewNone: '沒有自己的風格 — 沿用應用程式風格',
      bringForward: '將此圖層移到前方'
    },
    chapters: {
      icons: '圖示',
      loading: '載入',
      theme: '主題',
      palette: '調色盤',
      profiles: '檔案',
      looks: '風格預設',
      nodes: '節點',
      lines: '連線',
      effects: '特效',
      air: '氛圍',
      camera: '鏡頭',
      physics: '物理',
      lifelines: '生命線',
      time: '時間',
      canvas: '畫布',
      cards: '卡片',
      mapStyle: '地圖風格',
      shapes: '形狀',
      auras: '特效',
      surface: '材質'
    },
    surface: {
      intro: '這個視圖所繪的材質。選一種材質，家族便像寫在、壓在或刻在上面。',
      pickLabel: '材質',
      themeDefault: '跟隨主題',
      themeDefaultHint: '主題自帶的背景',
      texture: '紋理',
      carving: '刻痕',
      carvingHint: '刻痕讓節點和連線嵌進材質裡，光從左上方照來。',
      frame: '邊框',
      frameHint: '材質自帶的邊框，圍在視圖四周',
      perfNote: '效能模式下畫面保持平面——刻痕已關閉。',
      materials: {
        paper: { name: '紙', tagline: '手工紙，纖維交織' },
        papyrus: { name: '莎草紙', tagline: '壓合的蘆葦髓條' },
        silk: { name: '絹', tagline: '畫絹，以綾裝裱' },
        bamboo: { name: '竹簡', tagline: '以繩編聯的竹簡' },
        stone: { name: '石碑', tagline: '鑿刻的石碑，回紋邊框' },
        marble: { name: '大理石', tagline: '拋光，淡淡的紋理' },
        slate: { name: '板岩', tagline: '劈開的灰色板岩' },
        bronze: { name: '青銅', tagline: '鑄銅，雲雷紋飾帶' },
        clay: { name: '泥板', tagline: '邊緣刻滿楔形文字的泥板' },
        wood: { name: '木', tagline: '木紋、木節與雕花邊框' }
      }
    },
    saved: {
      deviceAll: '儲存在此裝置 · 所有專案、所有視圖',
      projectAll: '隨此專案儲存 · 所有視圖',
      projectView: '隨此專案儲存 · 僅{view}',
      mapView: '隨此地圖儲存 · 每張地圖各自獨立'
    },
    results: {
      app: '整個應用程式',
      view: '目前視圖 · {view}',
      other: '其他視圖'
    },
    inherit: {
      title: '{view}沿用應用程式風格',
      body: '此視圖暫時沒有自己的風格，使用應用程式圖層：主題、強調色和共用調色盤。',
      cta: '設定整個應用程式的風格'
    },
    palette: {
      intro: '所有視圖都用這些顏色繪製人物及其關係。',
      specimen: '用共用調色盤繪製的小家庭',
      people: '人物',
      bonds: '關係',
      lookNote: '選擇圖譜風格預設也會重繪此調色盤。'
    },
    profile: {
      title: '檔案呈現方式',
      intro: '在任何視圖中開啟人物檔案時的樣式。'
    },
    looks: {
      paletteNote: '每個風格預設也會重繪共用調色盤。',
      openPalette: '開啟調色盤'
    },
    lines: {
      colorsNote: '連線顏色由所有視圖共用。'
    },
    air: {
      quality: '算繪品質'
    },
    map: {
      none: '開啟一張地圖即可設定其風格。'
    },
    directory: {
      cardModesOnly: '卡片樣式在格狀與卡片舞台模式中顯示。'
    },
    groups: {
      shape: '群組形狀',
      shapeSub: '群組的繪製方式，以及它如何顯示與其他群組共有的成員。',
      ringsBlurb: '固定的圓圈。共有成員位於各群組之間，並以連線牽向每個群組。',
      vennBlurb: '有生命的薄膜。每個群組都會伸展包住自己的成員，共有成員便落在群組重疊之處。',
      preview: '{style}樣式預覽',
      softness: '柔軟度',
      softTaut: '緊繃',
      softFluid: '流動',
      lens: '透鏡光暈',
      lensHint: '將重疊部分繪成發光的透鏡',
      arrangeTip: '工具列中的「排列」會讓共有成員的群組彼此重疊，其餘群組則保持分開。',
      ringsTip: '切換到文氏樣式，以重疊而非連線來顯示共有成員。'
    }
  },
  auras: {
    pieces: '部件',
    pieceTabs: { crest: '頂飾', sides: '兩側', underline: '底線' },
    pieceHints: {
      crest: '懸浮在節點上方、輕輕浮動的形狀。',
      sides: '從節點兩側伸出的形狀。',
      underline: '名字下方的線條，顯示在關係圖和時間軸中。'
    },
    crests: {
      none: { label: '無', hint: '節點上方不顯示任何東西' },
      cross: { label: '十字', hint: '輕輕搖擺、放射光芒的十字' },
      arrow: { label: '箭頭', hint: '指向此人的跳動任務標記' },
      star: { label: '星星', hint: '像硬幣一樣旋轉的星星' },
      heart: { label: '愛心', hint: '跳動的心' },
      diamond: { label: '鑽石', hint: '旋轉閃耀的多面寶石' },
      crescent: { label: '新月', hint: '搖曳的月亮，懷抱一顆星' },
      flame: { label: '火焰', hint: '飄浮的一縷火苗' },
      sword: { label: '寶劍', hint: '劍尖朝下懸掛、寒光流轉的劍' },
      eye: { label: '眼睛', hint: '會環顧、會眨眼的全視之眼' }
    },
    sides: {
      none: { label: '無', hint: '兩側不顯示任何東西' },
      wings: { label: '羽翼', hint: '緩緩扇動的羽毛翅膀' },
      batwings: { label: '蝠翼', hint: '微微顫動的膜翼' },
      horns: { label: '犄角', hint: '尖端發光的螺紋犄角' },
      laurel: { label: '桂冠', hint: '一片片長出葉子的月桂枝' },
      blades: { label: '雙刃', hint: '節點後交叉的兩把劍' },
      spikes: { label: '尖刺', hint: '依次脈動伸出的一圈尖刺' },
      ribbons: { label: '飄帶', hint: '隨風起伏的飄帶' }
    },
    underlines: {
      none: { label: '無', hint: '名字下方不加線' },
      glow: { label: '霓虹', hint: '呼吸般閃爍的霓虹燈管' },
      gradient: { label: '漸層', hint: '雙色漸層，流光掠過' },
      wave: { label: '波浪', hint: '流動的波浪線' },
      double: { label: '雙線', hint: '兩條細線和一顆流動的光珠' },
      sparkle: { label: '閃光', hint: '細線上閃爍的星光' },
      brush: { label: '筆觸', hint: '書法般的筆觸' },
      flourish: { label: '花飾', hint: '兩端捲曲的花體線' },
      rainbow: { label: '彩虹', hint: '流動的七彩' }
    },
    color2: '第二顏色',
    color2Hint: '用於底線的漸層。留空則自動搭配一個相稱的顏色。',
    panel: {
      title: '特效 · {trait}',
      studio: '在樣式工作室中開啟',
      close: '關閉特效',
      introSelect: '為每個選項設定不同的外觀——值相符的人會在關係圖和時間軸中顯示它。',
      introOrdered:
        '這個特徵有大小之分，所以特效可以跟隨數值：數值越高越強、顏色隨之變化，或在範圍內分成幾個等級。',
      introBoolean: '勾選了此項的人都會在關係圖和時間軸中顯示這個特效。',
      introText: '有值（或包含特定詞語）的人都會顯示這個特效。',
      wears: '此{noun}',
      chip: '特效',
      chipLive: '這個值會顯示特效',
      chipAdd: '為這個特徵添加特效',
      addRule: '新增規則',
      ideas: '靈感',
      starters: {
        glow: '隨數值發光',
        glowHint: '數值越高，光芒越強，由冷色變暖色',
        tiers: '金、銀、銅',
        tiersHint: '在 {lo} – {hi} 內分三個等級',
        options: '每個選項一種',
        optionsHint: '{n} 個選項各有自己的外觀',
        single: '單個特效',
        singleHint: '選擇外觀以及誰會顯示它',
        singleOrdered: '一種外觀，大小和顏色隨數值變化'
      }
    },
    intro: '為標籤或特徵加上特效。擁有它的每個人都會在關係圖和時間軸中帶上這個特效。',
    active: '已啟用的特效',
    add: '新增特效',
    addTitle: '為誰新增特效…',
    cancel: '取消',
    kinds: { tag: '標籤', trait: '特徵' },
    searchTags: '尋找標籤…',
    searchTraits: '尋找特徵…',
    noTags: '還沒有標籤。先在{noun}的資料中加上標籤，再在這裡為標籤加特效。',
    noTraits: '還沒有特徵。',
    noMatch: '沒有與「{q}」相符的結果',
    hasEffect: '已有特效',
    ruleCount: '特效：{n}',
    empty: {
      title: '還沒有特效',
      body: '為王族戴上王冠，讓法師燃起火焰，讓北境之民覆上寒霜。選擇一個標籤或特徵開始吧。',
      cta: '新增第一個特效'
    },
    bearersNone: '暫無',
    bearersOne: '{n}個{noun}',
    bearersOther: '{n}個{noun}',
    draft: '未儲存',
    draftHint: '這是建議的樣式。可以隨意修改，或直接保留。',
    keep: '保留',
    edit: '編輯此特效',
    collapse: '收合',
    remove: '移除此特效',
    discard: '捨棄',
    removed: '已從「{name}」移除特效',
    saveFailed: '無法儲存特效',
    tagMembers: '帶此標籤的所有人',
    preview: {
      name: '若蘭',
      label: '即時預覽',
      replay: '重新點燃',
      sample: '一個帶有此特效的範例{noun}'
    },
    presets: {
      seraph: '熾天使',
      fiend: '惡魔',
      nightwing: '夜翼',
      champion: '冠軍',
      knight: '騎士',
      sweetheart: '心上人',
      oracle: '先知',
      questgiver: '任務標記',
      title: '預設',
      royal: '王族',
      saint: '聖者',
      inferno: '烈焰',
      frostborn: '霜裔',
      arcane: '奧秘',
      cursed: '詛咒',
      stormcaller: '喚雷者',
      blossom: '花開',
      bloodline: '血脈'
    },
    ornament: '裝飾',
    ornaments: {
      none: { label: '無', hint: '不加裝飾——只有線條和著色' },
      halo: { label: '光輪', hint: '頭後一圈聖者的光輪' },
      flame: { label: '火焰', hint: '節點周圍升騰的火焰' },
      frost: { label: '寒霜', hint: '冰晶爬滿邊緣' },
      sparkle: { label: '星光', hint: '閃爍的星星環繞飄動' },
      crown: { label: '王冠', hint: '頂上戴著一頂王冠' },
      shadow: { label: '暗影', hint: '身後捲起的黑煙' },
      storm: { label: '雷暴', hint: '邊緣劈啪作響的閃電' },
      bloom: { label: '花瓣', hint: '花瓣緩緩環繞飄落' },
      aura: { label: '光環', hint: '邊緣閃爍的雙層金環' },
      runes: { label: '符文', hint: '緩緩旋轉的符文環' },
      orbit: { label: '環繞', hint: '繞著節點飛行的火花' },
      burst: { label: '星芒', hint: '節點身後的尖角星芒' },
      pulse: { label: '脈動', hint: '向外擴散的回聲波紋' }
    },
    color: '顏色',
    tint: '著色',
    tintHint: '用此顏色為節點描邊、為生命線上色',
    line: '線條特效',
    lineHint: '沿生命線流動，也會出現在兩位持有者之間的關係線上。',
    noLine: '普通',
    when: {
      ramp: '顏色隨數值變化',
      rampHint: '低值顯示第一種顏色，高值顯示第二種，中間平滑過渡',
      rampLow: '低端',
      rampHigh: '高端',
      rampLowest: '最低',
      rampHighest: '最高',
      title: '誰會帶上它',
      any: '任意值',
      is: '是其中之一',
      contains: '包含',
      range: '範圍內',
      checkedNote: '勾選了此項的每個人都會帶上特效。',
      pickOptions: '請至少選擇一個選項。',
      noOptions: '此特徵還沒有選項。',
      containsPh: '輸入一個詞，按 Enter',
      addWord: '新增',
      removeWord: '移除「{v}」',
      needWord: '請至少新增一個詞。',
      needBound: '請設定下限或上限。',
      min: '從',
      max: '到',
      minYear: '起始年份',
      maxYear: '結束年份',
      scale: '隨數值增強',
      scaleHint: '數值越高，裝飾越強烈',
      sumAny: '有任意值',
      sumChecked: '勾選時',
      sumIs: '是 {v}',
      sumContains: '包含「{v}」',
      sumBetween: '{min} 至 {max}',
      sumAtLeast: '{min} 以上',
      sumAtMost: '最多 {max}',
      sumYearBetween: '{min}–{max} 年',
      sumYearFrom: '{min} 年起',
      sumYearUntil: '至 {max} 年',
      sumScaled: '隨數值增強'
    },
    entry: {
      trait: '特效…',
      traitHint: '讓擁有它的每個人發光',
      tag: '特效'
    }
  },
  graphStyle: {
    tiltHint:
      '把版面像從上方俯視的棋盤一樣平放，每個人都站在上面。T 切換；Q / E 旋轉棋盤；按住 Alt 上下拖曳調整傾斜、左右拖曳旋轉。',
    title: '樣式',
    close: '關閉樣式面板',
    quality: '畫質',
    qualityHint: '全解析度，含裝飾、氛圍與環境動效',
    performance: '效能',
    performanceHint: '降低解析度，裝飾靜止，關閉氛圍——適合低階電腦',
    groups: {
      perspective: '透視',
      themes: '主題',
      nodes: '節點外觀',
      colors: '節點顏色',
      lines: '關係連線',
      fx: '連線特效',
      atmosphere: '氛圍',
      physics: '物理 / 佈局'
    },
    chips: {
      custom: '自訂',
      live: '已啟用',
      off: '關閉'
    },
    atmosphereOffHint: '效能模式下氛圍效果已關閉',
    inkNote:
      '水墨——在水墨主題下，所有外觀都以筆墨暈染繪於宣紙之上；形狀、連線與氛圍仍沿用你所選的主題。',
    labels: {
      tiltYaw: '旋轉',
      tiltAngle: '角度',
      tilt: '3D 傾斜',
      shape: '形狀',
      ornament: '裝飾',
      ornamentColor: '裝飾顏色',
      nodeSize: '節點大小',
      nodeOpacity: '節點不透明度',
      labelSize: '標籤大小',
      showLabels: '顯示標籤',
      showAge: '顯示年齡',
      glowOnHover: '懸停發光',
      starTwinkle: '逝者之星閃爍',
      unknown: '未知',
      lineType: '連線類型',
      lineStyle: '連線樣式',
      lineOpacity: '連線不透明度',
      lineCurvature: '連線彎曲度',
      color: '顏色',
      width: '粗細',
      appliesTo: '套用於',
      palette: '配色',
      effectColors: '特效配色',
      relColors: '關係配色',
      speed: '速度',
      glow: '光暈',
      effect: '效果',
      colors: '顏色',
      density: '密度',
      linkDistance: '連線距離',
      repulsion: '斥力'
    },
    brushOwns: '目前連線由筆觸繪製——切換到其他連線樣式後特效即恢復。',
    starHint: '星越亮越大，後代越多。懸停時顯示照片。',
    useOrganic: '改用自然曲線',
    reset: '全部重設',
    shapes: {
      gravestone: '墓碑',
      plate: '立牌',
      flatplate: '簡約立牌',
      star: '星辰',
      circle: '圓形',
      square: '方形',
      diamond: '菱形',
      hexagon: '六邊形',
      shield: '盾形',
      oval: '橢圓',
      octagon: '八邊形',
      heart: '心形'
    },
    decors: {
      none: '無',
      aura: '光環',
      runes: '符文',
      orbit: '軌道',
      burst: '星芒',
      pulse: '脈衝',
      enso: '圓相'
    },
    routes: {
      organic: {
        label: '自然',
        hint: '柔和的曲線，每條線自然彎曲'
      },
      straight: {
        label: '直線',
        hint: '筆直的連線'
      },
      arc: {
        label: '弧線',
        hint: '舒展的半月形曲線'
      },
      elbow: {
        label: '折線',
        hint: '直角走線，類似流程圖'
      },
      trident: {
        label: '族譜',
        hint: '經典族譜：夫妻橫槓 → 豎線 → 兄弟姊妹橫軌 → 子女'
      },
      circuit: {
        label: '電路',
        hint: '先沿軸線再轉45°，類似電路板走線'
      },
      wave: {
        label: '波浪',
        hint: '人物之間蜿蜒的波紋'
      },
      bezier: {
        label: '貝茲',
        hint: '由你親手塑形的平滑曲線——選取一條線，再拖曳它或其控制點（按兩下復原）'
      },
      brush: {
        label: '筆觸',
        hint: '水墨——書法筆觸，帶枯筆飛白'
      }
    },
    ambients: {
      none: '無',
      fireflies: '螢火',
      stars: '星辰',
      petals: '花瓣',
      snow: '飄雪',
      embers: '餘燼',
      rain: '雨',
      motes: '微塵',
      mist: '山嵐',
      plum: '梅花',
      nightsky: '夜空'
    },
    lineLooks: {
      hint: '連線如何繪製：起點、線身和終點。可以統一設定所有關係，也可以單獨為某種關係設定樣式。',
      scope: '關係',
      all: '所有關係',
      custom: '已單獨設定',
      reset: '使用通用樣式',
      inherit: '同所有',
      inheritHint: '跟隨「所有關係」（{style}）',
      natural: '自然',
      reverse: '反向',
      reverseHint: '讓線身樣式反過來：從終點走向起點',
      reverseOff: '只有漸細、漸隱、筆刷和箭頭串線身有方向',
      fxNote: '單獨設定了連線樣式的關係會保留其樣式；連線特效只作用於自然連線。',
      parts: {
        start: '起點',
        body: '線身',
        end: '終點'
      },
      naturalHint: {
        start: '起點不加標記',
        body: '該關係的常規連線：實線，夫妻、領養和社交關係為虛線',
        end: '單向關係（父母到子女、喜歡、師徒…）帶箭頭'
      },
      bodies: {
        auto: '自然',
        solid: '實線',
        dashed: '虛線',
        dotted: '點線',
        double: '雙線',
        glow: '發光',
        taper: '漸細',
        fade: '漸隱',
        brush: '筆刷',
        arrows: '箭頭串'
      },
      caps: {
        auto: '自然',
        none: '無',
        arrow: '箭頭',
        chevron: '開口箭頭',
        dart: '尖鏢',
        dot: '圓點',
        circle: '圓環',
        diamond: '菱形',
        bar: '短槓',
        fade: '漸隱'
      }
    },
    fxScopes: {
      lineage: {
        label: '血脈',
        hint: '父母 → 子女連線（所有縱向關係類型）'
      },
      family: {
        label: '家庭',
        hint: '血脈連線加上夫妻'
      },
      all: {
        label: '全部',
        hint: '所有關係，包括社交關係'
      }
    },
    fx: {
      none: {
        label: '經典',
        hint: '普通連線'
      },
      blood: {
        label: '血脈流',
        hint: '一條鮮活的血管——紅血球隨心跳沿世代流淌'
      },
      river: {
        label: '河流',
        hint: '流水——焦散光影、水流紋路、岸邊浪花'
      },
      neon: {
        label: '霓虹',
        hint: '賽博導管——白熱核心、資料封包飛馳、電路刻痕'
      },
      helix: {
        label: '雙螺旋',
        hint: 'DNA雙螺旋沿線扭轉，鹼基對閃閃發光'
      },
      ember: {
        label: '烈焰',
        hint: '一道火線——火舌舔舐，火星飛入黑暗'
      },
      aurora: {
        label: '極光',
        hint: '北極光——綠紫交織的光幕緩緩變幻'
      },
      storm: {
        label: '雷暴',
        hint: '劈啪作響的閃電，在你眼前反覆劈落'
      },
      stars: {
        label: '星光',
        hint: '一片星座——閃爍的星辰串在銀線上'
      },
      gilded: {
        label: '鎏金',
        hint: '一條皇家金繩，光澤沿著它流轉'
      },
      starline: {
        label: '星圖',
        hint: '星座連線——纖細的銀線，在每顆星前留出空隙'
      }
    },
    themes: {
      stele: { name: '石碑', tagline: '石碑——家族鑿刻在石碑之上' },
      tablet: { name: '泥板', tagline: '壓印在泥板上，如書吏的帳冊般成行' },
      woodcut: { name: '木刻', tagline: '雕刻在木板之上' },
      scroll: { name: '長卷', tagline: '手工紙上的墨跡與硃紅絲線' },
      constellation: {
        name: '星座',
        tagline: '一片夜空——後代越多，星越亮'
      },
      graveyard: {
        name: '墓園',
        tagline: '墓碑立在各自出生年份的土地上——在出生版面中最佳'
      },
      heraldry: {
        name: '紋章',
        tagline: '盾徽 — 鎏金線上的盾牌，風中餘燼'
      },
      illuminated: {
        name: '泥金手抄本',
        tagline: '手抄本書頁 — 青金石與金箔，燭光中的微塵'
      },
      classic: {
        name: '經典',
        tagline: '招牌外觀——簡潔圓點，自然連線'
      },
      lineage: {
        name: '族譜',
        tagline: '正式族譜——兄弟姊妹橫軌與夫妻橫槓'
      },
      storybook: {
        name: '童話書',
        tagline: '奇幻——黑暗中的鎏金盾牌與螢火'
      },
      neon: {
        name: '霓虹電路',
        tagline: '科幻——星光下發光走線上的六邊形單元'
      },
      noir: {
        name: '黑色電影',
        tagline: '犯罪劇——硬朗線條，黑白畫面，無盡的雨'
      },
      dynasty: {
        name: '朝代',
        tagline: '朝代——朱紅、翠玉與金；花瓣隨風'
      },
      wuxia: {
        name: '武俠',
        tagline: '武俠——筆意從容，墨點在水中漂浮'
      },
      shuimo: {
        name: '水墨',
        tagline: '水墨——筆觸、墨暈，遠山雲霧'
      },
      qinglu: {
        name: '青綠',
        tagline: '青綠——石青石綠暈染，雲霧遮掩的峰巒'
      },
      meihua: {
        name: '墨梅',
        tagline: '墨梅——枯筆枝幹，梅花隨風'
      },
      celestial: {
        name: '仙俠',
        tagline: '仙俠——弧形排布的玉晶，靈氣裊裊上升'
      },
      rosewater: {
        name: '玫瑰水',
        tagline: '浪漫——愛心、紅暈弧線與飄落的花瓣'
      },
      winter: {
        name: '冬堡',
        tagline: '北境史詩——星芒王冠與靜靜落雪'
      },
      minimal: {
        name: '極簡',
        tagline: '現代而安靜——簡潔線條，沒有裝飾'
      },
      heirloom: {
        name: '傳家寶',
        tagline: '家族檔案——棕褐浮雕與飄浮的塵埃'
      },
      blueprint: {
        name: '藍圖',
        tagline: '製圖桌——直角走線上清晰的八邊形'
      },
      wildwood: {
        name: '野林',
        tagline: '魔法森林——蜿蜒藤蔓上的符文環'
      },
      harvest: {
        name: '豐收',
        tagline: '秋天——爐火旁閃耀的琥珀紋章'
      },
      sakura: {
        name: '櫻花',
        tagline: '櫻——春風中環繞飛舞的花瓣'
      },
      pharaoh: {
        name: '時光之沙',
        tagline: '古老帝國——流沙上的青金石與黃金'
      },
      ember: {
        name: '餘燼王座',
        tagline: '黑暗奇幻戰爭——燃燒的紋章與升騰的火星'
      },
      nocturne: {
        name: '夜曲',
        tagline: '哥德——月光雨下的深紅紋章'
      },
      grimoire: {
        name: '魔典',
        tagline: '奧術——符印縛定的晶體與遊蕩的靈光'
      },
      abyss: {
        name: '深淵',
        tagline: '深海——浮游生物間的生物螢光脈衝'
      },
      nebula: {
        name: '星雲',
        tagline: '太空歌劇——紫色星空中環繞運行的星球'
      }
    }
  },
  graphActions: {
    dismissHint: '關閉（Esc）',
    clearSelHint: '清除選取（Esc）',
    clearSel: '清除選取',
    status: '狀態',
    pick: '選取',
    size: '大小',
    color: '顏色',
    link: '連結',
    swap: '對調',
    swapHint: '對調這段關係中雙方的角色',
    isolate: '單獨顯示',
    isolateHint: '在畫布上只顯示這種關係類型',
    allBonds: '所有關係',
    allBondsHint: '開啟關係檢視',
    deleteBond: '刪除關係',
    filters: {
      both: {
        label: '全部',
        title: '同時選取節點和關係'
      },
      nodes: {
        label: '節點',
        title: '只選取人物'
      },
      bonds: {
        label: '關係',
        title: '只選取關係'
      }
    },
    setAllStatus: '將全部{count}條關係設為{status}',
    sizes: {
      s: {
        label: '小',
        title: '小'
      },
      m: {
        label: '中',
        title: '預設'
      },
      l: {
        label: '大',
        title: '大'
      },
      xl: {
        label: '特大',
        title: '特大'
      }
    },
    autoColor: '自動——依性別漸層著色',
    delete: '刪除',
    deleteN: '刪除 {n}',
    clear: '清除',
    clearKeepAll: '保留所有內容，只取消選取',
    clearKeepPeople: '保留所有人，只取消選取',
    details: '詳情',
    detailsHint: '開啟資料卡',
    edit: '編輯',
    editHint: '編輯此{noun}',
    focus: '聚焦',
    focusHint: '將鏡頭移到此節點',
    trace: '追溯',
    traceHint: '追溯關聯——然後點選另一個人',
    kin: '親屬',
    kinHint: '親屬透鏡——依與此人的關係標註每個人',
    spotlight: '主角',
    spotlightHint: '主角——將此人設為主角，其他人環繞四周',
    pin: '固定',
    unpin: '取消固定',
    pinHint: '將節點固定在原位',
    unpinHint: '將節點交還給物理模擬',
    pairKinHint: '顯示他們的親屬關係',
    swapDirHint: '對調方向（對父母 → 子女、愛慕者 → 心上人等有影響）',
    linked: '已連結——{label}',
    traceConnection: '追溯關聯',
    traceConnectionHint: '點亮兩人之間最短的關係鏈',
    selected: '已選 {n} 項',
    nounCountOne: '{n}個{noun}',
    nounCountOther: '{n}個{noun}',
    bondCountOne: '{n}條關係',
    bondCountOther: '{n}條關係',
    nothingInRange: '範圍內沒有內容',
    pairTitle: '{a}與{b}',
    born: '生於 {year}',
    died: '卒於 {year}',
    pairSub: '建立關係，或一起設定樣式',
    multiSub: '樣式將套用於所有已選對象',
    unnamed: '未命名',
    alreadyLinked: '已連結',
    becomes: '{a}成為{b}的{role}',
    linkAs: '將{a}和{b}連結為{type}',
    married: '已婚',
    marriedYear: '{year}年結婚',
    sinceYear: '始於{year}年',
    range: '{from} — {to}',
    endedYear: '{year}年結束'
  },
  relTypesPanel: {
    title: '關係類型',
    close: '關閉',
    hint: '每段關係都指向一種類型。可在此調整類型的外觀',
    hintAffinityPre: '——以及它的',
    hintAffinityBold: '結構 ↔ 親和',
    hintAffinityPost:
      '權重：結構型類型對佈局有很強的拉力（家族骨架），親和型類型只是裝飾性疊加，負權重會把人推開（如對手）。',
    symmetric: '對稱',
    typeColor: '類型顏色',
    styleColor: '由樣式面板著色',
    deleteType: '刪除此類型（同時刪除其所有關係）',
    deleteTypeAria: '刪除類型',
    builtinHint: '內建——可調整，不可刪除',
    builtin: '內建',
    generations: '世代',
    generationsHint: '世代佈局如何處理這種類型的連線',
    repel: '排斥',
    structural: '結構',
    newTitle: '新增自訂類型',
    labelPh: '名稱（如：死敵）',
    hideIcons: '隱藏圖示',
    chooseIcon: '選擇圖示',
    directed: '有方向',
    roleAPh: '角色A（如：主人）',
    roleBPh: '角色B（如：僕人）',
    addType: '新增類型',
    typeIcon: '類型圖示',
    roles: {
      vertical: {
        label: '跨代',
        hint: '父母 → 子女——子女位於下一代。'
      },
      horizontal: {
        label: '同代',
        hint: '夫妻——雙方並排在同一列。'
      },
      none: {
        label: '不分代',
        hint: '世代佈局會忽略它（仍會繪製，並在力導向佈局中產生拉力）。'
      }
    }
  },
  timeline: {
    undated: '{n} 人無日期',
    undatedHint: '沒有出生年份的人物無法放上時間軸。在其資料中新增出生年份即可顯示。',
    hint: '拖曳生命線以移動 · 拖曳空白處平移 · 滾輪縮放 · 1–6：編輯工具',
    hintReadOnly: '拖曳空白處平移 · 滾輪縮放 · 點擊生命線查看人物',
    empty: {
      noDatable: '沒有可定年的人物',
      noPeople: '還沒有人物',
      noDatableText: '為家族成員新增出生年份，即可在時間軸上看到他們的一生。',
      noPeopleText: '在關係圖檢視中新增家族成員後，即可在此看到他們。'
    },
    searchPh: '搜尋人物…',
    zoomIn: '放大',
    zoomOut: '縮小',
    fitAll: '全部符合',
    refresh: '重新整理版面——重新執行家譜演算法',
    refreshAria: '重新整理版面',
    warpToggle: '拉伸密集年份——出生集中處放寬時間軸',
    tiltToggle: '將時間線傾斜為 3D（T）',
    modes: {
      lanes: {
        label: '泳道',
        title: '每個人獨佔一條泳道——家族主幹與跨線分支標明誰是誰的後代'
      },
      sprout: {
        label: '萌芽',
        title: '生命線從父母的家族主幹中萌發，並在前一位主人離世後重複使用泳道——緊湊而流暢'
      },
      rivers: {
        label: '家河',
        title: '家庭河流——每個家庭是一條河道：孩子在父母的河道中出生，生命線只在結婚或離家時跨越'
      }
    },
    river: {
      household: '{names}的家庭',
      own: '{name}自己的家',
      joined: '遷入：{names}'
    },
    bond: {
      born: '生於 {year}',
      childOf: '{names} 之子女',
      adoptedBy: '由 {names} 收養',
      ageAt: '{name} 時年 {age} 歲',
      oneChild: '1 個子女',
      children: '{n} 個子女'
    },
    zoomAxes: '時間軸 {v} · 泳道 {h}',
    focus: {
      title: '聚焦',
      gender: '性別',
      life: '生死',
      all: '全部',
      unknown: '未知',
      living: '在世',
      remembered: '已故',
      needYear: '請先設定目前年份'
    },
    legend: {
      title: '圖例',
      people: '人物',
      lines: '連線',
      marriage: '婚姻',
      divorced: '離婚',
      birth: '出生',
      adopted: '收養'
    },
    tip: {
      dragToMove: '拖曳以移動',
      clickToEdit: '點擊編輯',
      undated: '無日期',
      now: '至今'
    },
    marriage: {
      year: '年份',
      married: '已婚',
      divorced: '離婚',
      save: '儲存'
    },
    traceArmed: '按住 Ctrl 點擊另一條生命線以追溯關係',
    hud: {
      exit: '退出工具（Esc）',
      exitAria: '退出工具',
      linkPick: '選擇兩人的關係——交換可反轉方向',
      linkNext: '現在點擊與{name}相連的生命線——在關係開始的年份處'
    },
    tools: {
      add: {
        label: '新增',
        hint: '點擊任意位置——新的生命從該年份開始'
      },
      child: {
        label: '子女',
        hint: '在孩子出生的年份點擊一條生命線'
      },
      link: {
        label: '連結',
        hint: '先點擊一條生命線，再點擊另一條——選擇兩人的關係'
      },
      event: {
        label: '事件',
        hint: '點擊新增時刻 · 上下拖曳新增時段'
      },
      retime: {
        label: '調整時間',
        hint: '拖曳出生、過世、婚姻或事件——或整段生命'
      },
      delete: {
        label: '刪除',
        hint: '點擊生命線、婚姻或事件即可刪除'
      }
    },
    bubble: {
      namePh: '為此{noun}命名…',
      with: '與',
      create: '建立',
      createHint: '建立（Enter）',
      newLife: '新的生命 · 生於 {year}',
      childOf: '{name}的孩子 · 生於 {year}'
    },
    link: {
      swap: '交換方向（父母 → 子女…）',
      swapAria: '交換方向',
      directed: '{a}是{b}的{role}',
      failed: '無法連結他們'
    },
    scenes: {
      label: '場景',
      add: '新增場景',
      duplicate: '複製目前場景',
      delete: '刪除場景'
    },
    ghost: {
      born: '生於 {year}',
      died: '卒於 {year}',
      stillLiving: '仍在世',
      dragToDate: '拖曳以設定日期',
      dragToEnd: '向上拖曳以結束此生命',
      shiftLife: '平移整段生命',
      between: '{a}與{b}之間',
      after: '{name}之後',
      before: '{name}之前',
      firstLane: '第一條泳道',
      lives: '{n} 條生命 · {where}'
    },
    confirm: {
      deleteMarriage: '移除 {names} 的婚姻？',
      deleteMarriageBody: '兩人都會保留——只移除這段關係。',
      deleteEvent: '刪除「{name}」？'
    },
    toasts: {
      marriageRemoved: '婚姻已移除',
      bornIn: '{name}現在生於 {year}',
      diesIn: '{name}現在卒於 {year}',
      movedLater: '{name}的一生延後了 {n} 年',
      movedEarlier: '{name}的一生提前了 {n} 年',
      marriedIn: '於 {year} 結婚',
      eventMoved: '「{name}」已移至 {year}',
      calendarUnsupported: '該日期使用的曆法暫時無法在時間軸上移動'
    },
    canvas: {
      unnamed: '未命名',
      yearsDead: '{b}–{d} · 享年{age}',
      yearsLiving: '生於 {b} · {age}歲',
      addYear: '新增年份',
      now: '至今'
    },
    style: {
      title: '樣式',
      reset: '重設',
      resetHint: '恢復預設值',
      tabs: {
        lines: '生命線',
        canvas: '畫布',
        air: '氛圍'
      },
      inkLines: '水墨主題下生命線為筆刷效果——外觀在其他主題中生效。',
      inkAir: '水墨主題自帶雲霧——氛圍在其他主題中生效。',
      thickness: '粗細',
      portraits: '頭像',
      shadows: '陰影',
      shadowsHint: '陰影僅適用於實體、有光照的外觀',
      flowSpeed: '流動速度',
      glow: '光暈',
      palette: '配色',
      paletteEffect: '特效',
      palettePerson: '人物',
      ageTicks: '年齡刻度',
      ageTicksHint: '每段生命每十年一個刻度',
      eraWash: '時代底色',
      leaveHome: '離家年齡',
      leaveHomeHint: '家庭河流：未婚的成年人在這個年齡遷入自己的河道',
      ageYears: '{n} 歲',
      timeWarp: '拉伸密集年份',
      timeWarpHint: '相隔一年出生的兄弟姊妹得以分開；空白的年代被壓縮',
      warpStrength: '拉伸強度',
      warpNote:
        '格線仍按真實年份繪製——只是在時間被拉伸處更密。年份欄邊的色條標示：強調色為拉伸，灰色為壓縮。',
      tilt: '傾斜為 3D',
      tiltAngle: '傾斜角度',
      tiltYaw: '旋轉',
      arcLift: '弧線高度',
      tiltHint:
        'T 傾斜，Q / E 旋轉，按住 Alt 拖曳可調角度與旋轉。家族弧線會從平面升起——轉動視角即可分開重疊的弧線。',
      density: '密度',
      colours: '顏色',
      segs: {
        connectors: '關係線',
        grid: '年份格線',
        labels: '姓名',
        eventMarkers: '事件'
      },
      opts: {
        curve: '曲線',
        straight: '直線',
        hidden: '隱藏',
        bands: '色帶',
        lines: '線條',
        none: '無',
        full: '完整',
        fullHint: '姓名 + 年份',
        compact: '緊湊',
        compactHint: '僅顯示簡短姓名',
        pills: '標籤',
        dots: '圖示'
      },
      ambients: {
        none: '無',
        fireflies: '螢火蟲',
        stars: '星空',
        petals: '花瓣',
        snow: '飄雪',
        embers: '餘燼',
        rain: '雨',
        motes: '光塵',
        mist: '霧',
        plum: '梅花'
      },
      looks: {
        clean: {
          label: '簡潔',
          hint: '平面線條，無氛圍'
        },
        bloodline: {
          label: '血脈',
          hint: '血液沿每段生命脈動，餘燼飄散'
        },
        tides: {
          label: '潮汐',
          hint: '飄霧下的時間之河'
        },
        cosmos: {
          label: '星河',
          hint: '閃爍夜空中的星光人生'
        },
        neon: {
          label: '霓虹都市',
          hint: '資料流、雨與硬朗線條'
        },
        gilded: {
          label: '鎏金',
          hint: '金箔王朝，點點光塵'
        },
        glasshouse: {
          label: '玻璃屋',
          hint: '映光的玻璃棒，輕柔飄雪'
        },
        stele: { label: '石碑', hint: '生命線鑿刻在石碑上' },
        tablet: { label: '泥板', hint: '一行行壓印在泥板上' },
        woodcut: { label: '木刻', hint: '雕刻在木板之上' },
        scroll: { label: '長卷', hint: '手工紙上的墨色生命線' },
        sakura: {
          label: '櫻花',
          hint: '飄落花瓣下的發光管線'
        }
      },
      lifelines: {
        classic: {
          label: '經典',
          hint: '平面簡潔的線條'
        },
        tube: {
          label: '管狀',
          hint: '帶陰影的立體光照圓柱'
        },
        glass: {
          label: '玻璃',
          hint: '玻璃棒——光澤沿每段生命流動'
        },
        glow: {
          label: '光暈',
          hint: '彩色光暈中的熾白核心'
        }
      }
    }
  },
  timeSlider: {
    activeHint: '時間旅行進行中',
    presentHint: '正在顯示現在',
    capYear: '年份',
    capNow: '現在',
    from: '自 {year}',
    trackHint: '拖曳任一控點以框選時間段',
    pause: '暫停',
    playBack: '倒放',
    play: '播放時間流逝',
    stop: '停止——回到現在',
    stopAria: '停止',
    prevEvent: '上一個事件',
    nextEvent: '下一個事件',
    backYear: '後退一年',
    fwdYear: '前進一年',
    speed: '播放速度——{speed}',
    reverse: '反轉播放方向',
    loop: '循環播放'
  },
  census: {
    toggle: '人口普查：這一年的即時人口統計',
    title: '人口普查',
    close: '關閉人口普查',
    emptyTitle: '暫時無人可統計',
    emptyBody: '為人物填寫出生年份，人口普查就會統計你穿越到的每一年有誰在世。',
    alive: '在世',
    couples: '伴侶',
    meanAge: '平均年齡',
    medianAge: '年齡中位數',
    nobody: '{year} 年無人在世',
    trend: '與十年前相比 {delta}',
    genderSplit: '男：{male} · 女：{female} · 其他或未知：{other}',
    decade: '{decade}年代',
    decadeSpan: '{from}–{to}',
    bornIn: '{decade}出生',
    diedIn: '{decade}去世',
    generations: '在世世代',
    oldest: '在世最年長者',
    ageShort: '{age} 歲',
    selectPerson: '選擇{name}',
    population: '人口',
    populationAria: '人口隨時間變化。點擊可穿越到某一年。',
    mortality: '每十年死亡人數',
    noDeaths: '暫無死亡記錄',
    mortalityAria: '每十年有記錄的死亡人數。點擊可穿越到某一年。',
    ages: '年齡',
    pyramidAria: '{year} 年在世者的年齡金字塔：左為男性，右為女性。',
    pyramidRow: '{band} 歲：男 {male} · 女 {female} · 其他 {other}',
    band: '{from}–{to}',
    bandOpen: '{from}+',
    hoverValue: '{year}：{value}',
    hoverDeaths: '{decade}：{value}'
  },
  chronicle: {
    now: '至今',
    undated: '無日期',
    deleted: '已刪除「{name}」',
    pane: {
      title: '編年史',
      era: '時代',
      event: '事件',
      eras: '時代',
      events: '事件',
      quickStart: '快速開始',
      erasEmpty:
        '為故事中的各個階段命名——一場戰爭、一個王朝、一段黃金時代——它們會以色帶標示在時間軸和出生佈局上。',
      searchPh: '搜尋事件…',
      noMatch: '沒有符合的項目。',
      eventsEmpty: '戰役、加冕、遷徙、初遇——新增塑造了人物命運的時刻。',
      nothingNew: '「{pack}」在 {min}–{max} 期間沒有新的時代',
      addedOne: '已新增 {n} 個時代',
      addedMany: '已新增 {n} 個時代',
      addFailed: '無法新增時代'
    },
    editor: {
      discardTitle: '放棄這些修改？',
      discardBody: '你在這裡輸入的內容還沒有儲存。',
      discard: '放棄',
      keepEditing: '繼續編輯',
      newEra: '新增時代',
      editEra: '編輯時代',
      newEvent: '新增事件',
      editEvent: '編輯事件',
      close: '關閉（Esc）',
      closeAria: '關閉',
      eraNamePh: '為這個時代命名——「攝政時期」「巨龍時代」…',
      from: '始於',
      until: '止於',
      beginning: '時間的開端',
      open: '不限',
      ongoing: '持續中',
      colour: '顏色',
      anyColour: '自訂顏色',
      icon: '圖示',
      eraIcon: '時代圖示',
      eventTitlePh: '發生了什麼？——「漫長的冬天」「奶奶抵達紐約」…',
      when: '時間',
      lasts: '持續一段時間',
      weight: '重要性',
      importance: {
        minor: '次要',
        minorHint: '放大時顯示',
        notable: '值得注意',
        notableHint: '大多數縮放層級下顯示',
        major: '重大',
        majorHint: '永遠顯示，粗體'
      },
      who: '人物',
      remove: '移除',
      removeName: '移除{name}',
      addNoun: '新增{noun}',
      whoPh: '誰參與了？',
      where: '地點',
      placePh: '地點（選填）',
      eraDescPh: '這個時代有何特徵？',
      eventDescPh: '事情的經過…',
      add: '加入編年史',
      save: '儲存',
      saveEraFailed: '無法儲存時代',
      saveEventFailed: '無法儲存事件',
      added: '已新增{name}',
      saved: '已儲存{name}',
      deleteEra: '刪除時代「{name}」？',
      deleteEvent: '刪除事件「{name}」？',
      deleteEraBody: '該色帶將從所有檢視中移除，人物不受影響。',
      deleteEventBody: '它將從時間軸和所有人物資料中移除。'
    },
    date: {
      year: '年份',
      month: '月份',
      day: '日',
      months: [
        '1月',
        '2月',
        '3月',
        '4月',
        '5月',
        '6月',
        '7月',
        '8月',
        '9月',
        '10月',
        '11月',
        '12月'
      ]
    },
    kinds: {
      milestone: '里程碑',
      battle: '戰役',
      war: '戰爭',
      coronation: '加冕',
      founding: '建立',
      migration: '遷徙',
      journey: '旅程',
      meeting: '初遇',
      wedding: '婚禮',
      treaty: '條約',
      discovery: '發現',
      disaster: '災難',
      betrayal: '背叛',
      prophecy: '預言',
      celebration: '慶典',
      loss: '離世',
      custom: '其他'
    },
    packs: {
      world: {
        label: '世界歷史',
        hint: '戰爭、王朝與革命，1700 → 今天'
      },
      generations: {
        label: '世代',
        hint: '失落的一代 → 阿爾法世代'
      },
      centuries: {
        label: '世紀',
        hint: '在整個專案中每個世紀一條色帶'
      },
      fantasy: {
        label: '奇幻紀元',
        hint: '神話 → 王者 → 黑鐵 → 黃昏，依你的年份分配'
      }
    },
    presets: {
      century: '{n}世紀',
      eras: {
        ageOfEnlightenment: {
          name: '啟蒙時代',
          description: '理性、科學與人權。'
        },
        industrialRevolution: {
          name: '工業革命',
          description: '蒸汽、工廠與都市化。'
        },
        napoleonicWars: {
          name: '拿破崙戰爭',
          description: '歐洲與拿破崙為敵，也為他而戰。'
        },
        victorianEra: {
          name: '維多利亞時代',
          description: '維多利亞女王統治時期。'
        },
        theGildedAge: {
          name: '鍍金時代',
          description: '鐵路、財富與急劇變革。'
        },
        worldWarI: {
          name: '第一次世界大戰',
          description: '一戰。'
        },
        theRoaringTwenties: {
          name: '咆哮的二〇年代',
          description: '爵士樂、繁榮與新的自由。'
        },
        theGreatDepression: {
          name: '大蕭條',
          description: '全球經濟困頓。'
        },
        worldWarII: {
          name: '第二次世界大戰',
          description: '二戰。'
        },
        coldWar: {
          name: '冷戰',
          description: '核陰影下的東西方對峙。'
        },
        spaceAge: {
          name: '太空時代',
          description: '從人造衛星到登月。'
        },
        digitalAge: {
          name: '數位時代',
          description: '網際網路改變一切。'
        },
        lostGeneration: {
          name: '失落的一代',
          description: '在一戰中成年。'
        },
        greatestGeneration: {
          name: '最偉大的一代',
          description: '在大蕭條中長大，經歷了二戰。'
        },
        silentGeneration: {
          name: '沉默的一代',
          description: '大蕭條與戰爭中的孩子。'
        },
        babyBoomers: {
          name: '嬰兒潮世代',
          description: '戰後嬰兒潮。'
        },
        generationX: {
          name: 'X世代',
          description: '冷戰後期的「鑰匙兒童」。'
        },
        millennials: {
          name: '千禧世代',
          description: '伴隨網際網路成年。'
        },
        generationZ: {
          name: 'Z世代',
          description: '首批真正的數位原生代。'
        },
        generationAlpha: {
          name: '阿爾法世代',
          description: '生於智慧型手機與人工智慧時代。'
        },
        ageOfMyth: {
          name: '神話紀元',
          description: '傳說行走於大地之時。'
        },
        ageOfKings: {
          name: '王者紀元',
          description: '王冠崛起，家族建立。'
        },
        ageOfIron: {
          name: '黑鐵紀元',
          description: '戰爭、征服與鋼鐵。'
        },
        ageOfTwilight: {
          name: '黃昏紀元',
          description: '舊日力量逐漸消逝。'
        }
      }
    }
  },
  groups: {
    title: '群組',
    hint: '把成員拖入圓環 · 拖曳圓環排列 · 點擊成員進行管理',
    arrangeTitle: '將群組排成一圈',
    arrangeVennTitle: '讓共有成員的群組彼此重疊，其餘保持分開',
    style: {
      label: '群組樣式',
      rings: '圓環',
      venn: '文氏',
      ringsHint: '固定的圓圈，共有成員以連線牽在中間',
      vennHint: '圓圈伸展包住共有成員，像文氏圖一樣重疊'
    },
    arrange: '排列',
    newGroup: '新增群組',
    emptySceneTitle: '此場景中沒有群組',
    emptyTitle: '尚無群組',
    emptyText:
      '把成員分成家族、公司、學校、公會——任何你喜歡的陣營。同屬多個群組的成員會停留在它們之間的中間地帶。',
    createGroup: '建立群組',
    createFirstGroup: '建立第一個群組',
    zoomIn: '放大',
    zoomOut: '縮小',
    fitAll: '顯示全部',
    focus: '聚焦',
    gender: '性別',
    life: '生死',
    all: '全部',
    unknown: '未知',
    living: '在世',
    remembered: '已故',
    showGroup: '顯示群組',
    hideGroup: '隱藏群組',
    editGroup: '編輯群組',
    sharedCount: '{n}人屬於多個群組',
    unassigned: '未分組',
    trayHint: '拖到圓環上',
    trayMoreTitle: '在右側成員列表中篩選，再從那裡拖入成員',
    trayMore: '另有{n}人',
    groupName: '群組名稱',
    groupIcon: '群組圖示',
    save: '儲存',
    unnamed: '未命名',
    removeFromGroup: '移出群組',
    addToGroup: '加入群組…',
    openProfile: '查看資料',
    close: '關閉',
    scenes: '場景',
    scenesHint: '每個場景保留各自的群組位置——成員歸屬是共用的',
    addScene: '新增空白場景',
    duplicateScene: '複製目前場景',
    deleteScene: '刪除場景',
    defaultGroupName: '群組{n}',
    unnamedGroup: '未命名群組',
    sceneGroupsOne: '{n}個群組',
    sceneGroupsOther: '{n}個群組',
    sceneTooltip: '{groups} · 場景中{n}人',
    defaultSceneName: '場景{n}',
    manage: {
      button: '管理',
      open: '管理標籤和特徵',
      title: '標籤與特徵',
      hint: '用來為人分組、描述人的一切，集中在這裡。',
      close: '關閉',
      tablist: '標籤與特徵',
      tabs: { tags: '標籤', traits: '特徵' },
      searchTags: '搜尋標籤',
      searchTraits: '搜尋特徵',
      filterLabel: '篩選標籤',
      filter: {
        all: '全部',
        placed: '在此場景',
        unplaced: '不在場景',
        empty: '無成員',
        smart: '智慧'
      },
      newTag: '新標籤名稱',
      addTag: '新增標籤',
      tagName: '標籤名稱',
      tagColor: '標籤顏色',
      memberOne: '{n} 位成員',
      memberOther: '{n} 位成員',
      onScene: '在場景中',
      addToScene: '加入此場景',
      removeFromScene: '從此場景移除（成員保留標籤）',
      effects: '特效…',
      deleteTag: '刪除標籤',
      deleteTagTitle: '刪除標籤「{name}」？',
      deleteTagBody: '成員將失去它（{count}），並且它會從所有場景中消失。',
      tagDeleted: '已刪除「{name}」',
      emptyTags: '還沒有標籤',
      emptyFilter: '這裡沒有標籤',
      emptyTagsText:
        '標籤可把人分入家族、公會、學校等任何陣營。在上方新增一個，它也會出現在舞台上。',
      noMatch: '沒有符合「{q}」的內容',
      traitsNote: '這裡的順序就是每個人物表單中的順序。',
      traitName: '特徵名稱',
      usedOne: '已為 {n} 個{noun}設定',
      usedOther: '已為 {n} 個{noun}設定',
      slotted: '決定圖譜中的{slot}',
      lock: '鎖定：在每個表單中顯示',
      unlock: '解鎖：僅在有值時顯示',
      lockedBySlot: '已鎖定：槽位特徵一律顯示',
      moveUp: '上移',
      moveDown: '下移',
      deleteTrait: '刪除特徵',
      slottedKeep: '請先在人物表單中把它移出槽位，再刪除',
      traitDeleted: '已刪除「{name}」',
      emptyTraits: '還沒有特徵',
      saveFailed: '無法儲存該變更',
      typePlaceholder: '類型',
      tagType: '標籤類型',
      traitType: '特徵類型',
      typeFilterLabel: '依類型篩選',
      allTypes: '所有類型',
      noType: '無類型'
    },
    newScene: {
      title: '新增場景',
      hint: '可以從空白開始，也可以用標籤類型中的群組填充。',
      emptyPreview: '選擇類型即可預覽其群組',
      fromTypes: '從標籤類型填充',
      all: '全選',
      clear: '清除',
      noType: '無類型',
      createEmpty: '建立空場景',
      createOne: '建立含 {n} 個群組的場景',
      createMany: '建立含 {n} 個群組的場景',
      placeFailed: '場景已建立，但無法放置其群組'
    }
  },
  kinship: {
    title: '親屬',
    unnamed: '未命名',
    tabs: {
      lens: '視角',
      walk: '推算',
      insights: '洞察'
    },
    pane: {
      quizTitle: '親屬測驗——你有多了解這個家族？',
      quiz: '測驗',
      throughEyes: '視角人物',
      startingFrom: '起點',
      selectToBegin: '在關係圖上選擇一個人開始',
      useName: '改用{name}',
      lensOn: '視角已開啟',
      lensOff: '以此人的視角看家族',
      lensOnSub: '每個節點都標出與{name}的關係',
      lensOffSub: '為每個人標註親屬關係',
      closestKin: '最近親屬'
    },
    filters: {
      all: {
        label: '全部',
        title: '所有人，均已標註'
      },
      blood: {
        label: '血親',
        title: '僅血親'
      },
      marriage: {
        label: '姻親',
        title: '配偶、姻親和繼親'
      },
      ancestors: {
        label: '祖先',
        title: '向上的直系'
      },
      descendants: {
        label: '後代',
        title: '此人的所有後代'
      }
    },
    classes: {
      blood: '血親',
      spouse: '配偶',
      marriage: '姻親',
      step: '繼親',
      social: '社交',
      distant: '更遠'
    },
    walk: {
      up: '向上',
      across: '平輩',
      down: '向下',
      married: '婚姻',
      removeStep: '移除這一步',
      tapSteps: '點擊步驟組成關係鏈…',
      clear: '清空關係鏈',
      found: '找到{n}人',
      nobody: '沒有符合的人'
    },
    insights: {
      family: '家族',
      islands: '孤島',
      linchpinsStat: '關鍵人物',
      tangledStat: '交纏',
      linchpinsTitle: '移除其中任何一人，家族就會分裂',
      linchpins: '關鍵人物',
      cutOffOne: '沒有{name}，{n}人將被隔斷',
      cutOffOther: '沒有{name}，{n}人將被隔斷',
      holds: '維繫{n}人',
      founders: '家族始祖',
      founderStat: '{d}名後代 · {g}代',
      tangledTitle: '同時也是血親的伴侶',
      tangled: '交纏的根',
      islandsTitle: '彼此毫無聯繫的群體',
      islandsHead: '孤島',
      islandOne: '{n}人——{name}…',
      islandOther: '{n}人——{name}…',
      empty: '新增一些父母和子女，即可看到家族結構。'
    },
    quiz: {
      title: '親屬測驗',
      score: '得分',
      streak: '連對',
      closeEsc: '關閉（Esc）',
      close: '關閉',
      emptyTitle: '先讓家族樹長大一點',
      emptyText: '測驗需要一些父母、子女和配偶才能出題。',
      correct: '答對',
      bestStreak: '最佳連對：',
      playAgain: '再玩一次',
      kinds: {
        name: '說出關係',
        who: '找出親屬',
        hops: '六度分隔'
      },
      questions: {
        name: '{b}是{a}的什麼人？',
        who: '誰是{a}的{rel}？',
        hops: '從{a}到{b}要經過幾層關係？'
      },
      notQuite: '不太對——',
      hopsNoteOne: '相隔{n}層關係——在關係圖上追溯即可看到整條鏈。',
      hopsNoteOther: '相隔{n}層關係——在關係圖上追溯即可看到整條鏈。',
      seeResults: '查看結果',
      next: '下一題',
      cheers: ['完全正確！', '答對了！', '家族史專家！', '一點不差！', '沒錯！'],
      grades: {
        keeper: {
          title: '家譜守護者',
          sub: '沒人比你更了解這個家族。'
        },
        historian: {
          title: '家族史學家',
          sub: '家族聚會可以交給你主持了。'
        },
        cousin: {
          title: '表親計數員',
          sub: '不錯——隔代的親戚確實難算。'
        },
        distant: {
          title: '遠房親戚',
          sub: '認得人，卻分不清關係。'
        },
        stranger: {
          title: '失散多年的陌生人',
          sub: '該好好研究一下親屬視角了！'
        }
      }
    },
    card: {
      flip: '反過來問',
      notFamily: '{b}和{a}不是親屬——相隔{n}層關係',
      noConnection: '{b}和{a}之間毫無聯繫',
      degree: '親等',
      degreeValue: '{n}親等親屬',
      sharedDna: '共享DNA',
      dnaNoneStep: '無——繼親關係',
      dnaNoneMarriage: '無——姻親關係',
      also: '亦為',
      bloodline: '血緣',
      commonAncestors: '共同祖先',
      commonAncestor: '共同祖先',
      through: '經由',
      explicitSibling: '明確的兄弟姊妹關係',
      directLine: '直系'
    },
    section: {
      groups: {
        ancestors: '祖先',
        siblings: '兄弟姊妹',
        descendants: '後代',
        collateral: '叔伯姑姨與姪甥',
        cousins: '堂表親',
        marriage: '配偶與姻親',
        step: '繼親'
      },
      less: '收起',
      empty: '尚無家族紀錄。',
      pedigreeKnown: '已知世系',
      generationsBack: '上溯代數',
      collapseTitle: '祖先位置中由已在別處出現的人填補的比例',
      collapse: '世系重疊',
      inbreeding: '自身近交係數（F）'
    },
    trace: {
      armedHint: '按住Shift點擊另一人以追溯關係',
      cancelEsc: '取消（Esc）',
      dismissEsc: '關閉（Esc）',
      clearEsc: '清除（Esc）',
      clear: '清除',
      noConnection: '{a}和{b}之間沒有聯繫',
      connection: '關係鏈',
      hopsOne: '{n}步',
      hopsOther: '{n}步',
      view: '查看{name}',
      roleOf: '{role}',
      pickEyebrow: '追溯關係',
      pickTitle: '從{name}到…',
      pickerPh: '搜尋另一個人…',
      pickHint: '也可以在畫布上按住Ctrl點擊某人'
    },
    blood: {
      none: {
        label: '無共同血緣',
        note: '他們的孩子不會有近交。'
      },
      echo: {
        label: '遙遠回聲',
        note: '約為第三代表親——在任何古老村落都很常見。'
      },
      distant: {
        label: '遠房表親',
        note: '約為第二代表親（1.56%）。'
      },
      cousins: {
        label: '表親婚',
        note: '堂表兄弟姊妹為6.25%。'
      },
      close: {
        label: '近親',
        note: '相當於叔姪或雙重表親（12.5%）。'
      },
      royal: {
        label: '王室級別',
        note: '只有世代內婚才會這麼高。'
      },
      habsburg: {
        label: '哈布斯堡下巴',
        note: '西班牙卡洛斯二世：25.4%。'
      }
    },
    fan: {
      aria: '祖先扇形圖',
      dup: '{name}——出現不只一次',
      unknown: '未知'
    },
    lang: {
      aria: '親屬稱謂語言',
      nameIn: '用{lang}稱呼親屬'
    }
  },
  profile: {
    viewPortrait: '查看肖像',
    present: '至今',
    ageYears: '{n}歲',
    ageYrs: '{n}歲',
    datesUnrecorded: '生卒不詳',
    inscription: '題字',
    scrollToUnroll: '捲動展開',
    unroll: '展開',
    leaves: {
      story: '傳記',
      family: '家庭',
      bonds: '關係',
      kin: '親屬',
      traits: '特徵',
      chron: '編年',
      gallery: '畫廊'
    },
    withinTwoBonds: '兩層關係內{n}人',
    endedYear: '{year}年結束',
    familyNamed: '家人稱謂',
    yes: '是',
    no: '否',
    primary: '主圖',
    blankTitle: '一卷待墨',
    blankText: '還沒有特徵、關係或照片——開啟編輯器，為{name}落墨。',
    blankTextAnon: '還沒有特徵、關係或照片——開啟編輯器開始落墨。',
    startEditing: '開始編輯',
    unnamed: '未命名',
    stats: {
      bonds: '關係',
      circle: '親友圈',
      traits: '特徵',
      photos: '照片'
    },
    months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
    dateDay: '{y}年{mn}月{d}日',
    dateMonth: '{y}年{mn}月'
  },
  directory: {
    toolbar: {
      search: '搜尋成員…',
      filters: '篩選',
      countOf: '顯示 {n} / {total}'
    },
    sort: {
      name: 'A–Z',
      year: '年份',
      age: '年齡'
    },
    filters: {
      life: '生平',
      all: '全部',
      living: '在世',
      remembered: '已故',
      gender: '性別',
      unknown: '未知',
      ties: '聯繫',
      everyone: '所有人',
      connected: '有聯繫',
      unlinked: '無聯繫',
      clearOne: '清除{n}個篩選',
      clearOther: '清除{n}個篩選',
      traits: '特徵',
      addTrait: '新增特徵篩選…',
      removeTrait: '移除篩選',
      yes: '是',
      no: '否',
      from: '從',
      to: '到',
      contains: '包含…',
      noType: '無類型',
      typeToggle: '切換所有「{type}」類型的群組'
    },
    empty: {
      noMatches: '無符合結果',
      noPeople: '還沒有成員',
      noMatchesHint: '試試其他搜尋詞。',
      noPeopleHint: '在關係圖檢視中新增家庭成員後，會顯示在這裡。'
    },
    modes: {
      switchLabel: '名錄檢視模式',
      showcaseViews: '展示檢視',
      showcase: '展示',
      showcaseSub: '換個方式認識每個人',
      showcaseTitle: '展示 — 更多檢視所有人的方式',
      grid: {
        label: '網格',
        blurb: '經典的捲動卡片牆'
      },
      wheel: {
        label: '轉盤',
        blurb: '3D卡片環 — 拖曳即可旋轉'
      },
      flow: {
        label: '封面流',
        blurb: '帶地面倒影的封面流'
      },
      fan: {
        label: '手牌',
        blurb: '扇形展開的一手牌'
      },
      deck: {
        label: '牌堆',
        blurb: '逐張滑過整副牌'
      },
      hive: {
        label: '蜂巢',
        blurb: '蜂巢 — 每人一個六邊形'
      },
      reel: {
        label: '膠捲',
        blurb: '旋轉的膠捲滾筒'
      },
      sheet: {
        label: '表格',
        blurb: '試算表 — 輸入、貼上並排序每項特徵'
      },
      roster: {
        label: '陣容',
        blurb: '格鬥遊戲的選角畫面'
      },
      codex: {
        label: '圖鑑',
        blurb: '逐頁翻閱的插圖圖鑑'
      },
      board: {
        label: '線索板',
        blurb: '軟木板上的拍立得和紅線'
      },
      elements: {
        label: '元素',
        blurb: '家族元素週期表'
      },
      ranks: {
        label: '排行',
        blurb: '頒獎台與排行榜競賽'
      },
      bubbles: {
        label: '氣泡',
        blurb: '可重新分組的密集氣泡'
      },
      handscroll: {
        label: '長卷',
        blurb: '長卷 — 整個家族繪於一幅畫卷，自右向左閱讀'
      }
    },
    common: {
      unnamed: '未命名',
      born: '生於{year}',
      died: '卒於{year}',
      deceased: '已故'
    },
    stage: {
      emptyTitle: '沒有可發的牌',
      emptyText: '沒有符合的成員 — 請清除搜尋或新增成員。',
      prev: '上一個',
      prevHint: '上一個（左方向鍵）',
      next: '下一個',
      nextHint: '下一個（右方向鍵）'
    },
    cardStyle: {
      current: '卡片樣式：{style}',
      title: '卡片樣式',
      sub: '名錄如何發牌',
      styles: {
        classic: {
          label: '經典',
          blurb: '原版 — 橫幅、頭像和數據。'
        },
        poster: {
          label: '全圖',
          blurb: '照片鋪滿卡片，資訊浮於其上。'
        },
        holo: {
          label: '閃卡',
          blurb: '燙金集換卡，附HP、招式和稀有度。'
        },
        neon: {
          label: '霓虹',
          blurb: '賽博龐克檔案 — 掃描線、故障效果、條碼。'
        },
        arcana: {
          label: '塔羅',
          blurb: '家族塔羅 — 鎏金邊框與星光。'
        },
        scroll: {
          label: '立軸',
          blurb: '立軸 — 配有書法與印章的水墨掛軸。'
        },
        moonfan: {
          label: '團扇',
          blurb: '團扇 — 繪有梅、竹與明月的圓形絹扇。'
        }
      }
    },
    hive: {
      emptyTitle: '蜂巢是空的'
    },
    reel: {
      emptyTitle: '膠捲是空白的',
      relations: '關係數',
      prevHint: '上一個（上方向鍵）',
      nextHint: '下一個（下方向鍵）'
    },
    board: {
      emptyTitle: '尚無線索',
      emptyText: '沒有符合的人物——請清除搜尋或新增成員。',
      evidence: '證物',
      subjects: {
        one: '{n}位人物',
        other: '{n}位人物'
      },
      strings: {
        one: '{n}條線',
        other: '{n}條線'
      },
      zoomIn: '放大',
      zoomOut: '縮小',
      fit: '全覽',
      fitTitle: '讓所有人顯示在畫面上',
      tidy: '整理',
      tidyTitle: '把每張照片放回家族位置',
      hint: '拖曳面板平移 · 滾輪縮放 · 拖曳照片重新排列',
      deceasedStamp: '已故',
      unnamed: '未命名',
      born: '生於{year}',
      died: '卒於{year}',
      diedAt: '享年{age}歲',
      age: '{age}歲',
      kin: '{n}位親屬',
      children: {
        one: '{n}個子女',
        other: '{n}個子女'
      }
    },
    bubbles: {
      emptyTitle: '沒有可吹的泡泡',
      emptyText: '沒有符合的人物——請清除搜尋或新增成員。',
      unnamed: '未命名',
      size: '大小',
      group: '群組',
      sizeModes: {
        kin: '關係數',
        children: '子女',
        age: '年齡',
        equal: '等大'
      },
      groupModes: {
        gender: '性別',
        decade: '年代',
        tag: '群組',
        life: '生死',
        family: '家族',
        none: '無'
      },
      everyone: '所有人',
      zoomIn: '放大',
      zoomOut: '縮小',
      fitTitle: '顯示全部 (Esc)',
      fitAria: '顯示全部',
      foot: {
        people: {
          one: '人',
          other: '人'
        },
        groups: {
          one: '個群組',
          other: '個群組'
        }
      },
      footHint: '滾輪縮放 · 拖曳平移 · 點擊圓圈深入檢視',
      deceased: '已故',
      born: '生於{year}',
      died: '卒於{year}',
      datesUnknown: '日期未知',
      metric: {
        ageUnknown: '年齡未知',
        age: '{n}歲',
        children: {
          one: '{n}個子女',
          other: '{n}個子女'
        },
        connections: {
          one: '{n}個關係',
          other: '{n}個關係'
        }
      },
      groups: {
        other: '其他 / 未知',
        deceased: '已故',
        living: '在世',
        unknownBirth: '出生未知',
        decade: '{n}年代',
        ungrouped: '未分組',
        unconnected: '無關聯',
        surnameFamily: '{name}家族',
        familyN: '家族{n}'
      }
    },
    card: {
      unnamed: '未命名',
      datesUnknown: '生卒不詳',
      born: '生於 {year}',
      died: '卒於 {year}',
      yr: '歲',
      yrDeceased: '歲†',
      ageYr: '{age} 歲',
      relations: '關係',
      children: '子女',
      deceased: '已故',
      ties: {
        one: '條關係',
        other: '條關係'
      },
      heirs: {
        one: '位後嗣',
        other: '位後嗣'
      },
      tiesCount: {
        one: '{n} 條關係',
        other: '{n} 條關係'
      },
      childrenCount: {
        one: '{n} 個子女',
        other: '{n} 個子女'
      },
      holo: {
        legend: '傳奇',
        basic: '基礎',
        kinship: '親緣',
        kinshipText: '從每一段羈絆中汲取力量。',
        legacy: '傳承',
        legacyText: '將故事傳給下一代。',
        rarity: '稀有度 {n}/5'
      },
      neon: {
        archived: '已封存',
        online: '線上',
        unnamed: '未命名',
        age: '年齡',
        links: '關係',
        heirs: '後嗣',
        origin: '籍貫',
        unknown: '未知'
      }
    },
    handscroll: {
      emptyTitle: '長卷空白',
      emptyText: '沒有相符的成員——清除搜尋或新增成員。',
      decade: '{year}年代',
      undated: '年代不詳',
      people: {
        one: '{n} 人',
        other: '{n} 人'
      },
      scenes: {
        one: '{n} 個場景',
        other: '{n} 個場景'
      },
      hint: '拖曳 · 滾輪 · 方向鍵'
    },
    codex: {
      title: '圖鑑',
      emptyTitle: '圖鑑尚未落筆',
      emptyText: '沒有符合的條目——清除搜尋或新增人物。',
      entries: {
        one: '{n}條',
        other: '{n}條'
      },
      chronicledCount: '{n}條已立傳',
      jumpTo: '跳到 {ch}',
      jumpNo: '編號',
      jumpToNumber: '跳到條目編號',
      entryNo: '第{n}號',
      unnamed: '未命名',
      deceased: '已故',
      living: '在世',
      openProfile: '開啟完整檔案',
      born: '出生',
      died: '逝世',
      age: '年齡',
      unrecorded: '未記載',
      lifespan: '壽命',
      spanUnrecorded: '壽命未記載',
      ageUnknown: '未知',
      ageYears: '{n}歲',
      ageLiving: '{n}歲 · 在世',
      captionUnrecorded: '未記載',
      caption: '{from} – {to} · {age}/{max}歲',
      now: '至今',
      kinship: '親屬',
      kinCap: '親屬',
      groups: {
        parents: '父母',
        partners: '伴侶',
        children: '子女',
        siblings: '兄弟姊妹'
      },
      bond: '關係',
      turnTo: '翻到{name}',
      notInFilter: '不在目前篩選中',
      more: '另有{n}人',
      noBonds: '孑然一身——沒有記錄任何關係。',
      chronicle: '紀事',
      noBio: '此人的事蹟未有記載，這一頁仍在等待執筆之人。',
      prev: '上一條',
      prevTitle: '上一條（上或左方向鍵）',
      next: '下一條',
      nextTitle: '下一條（下或右方向鍵）',
      folio: '— {i} / {n} —',
      seal: {
        undated: '年代不詳',
        discovered: '收錄',
        discoveredBce: '收錄 · 西元前'
      },
      date: {
        months: [
          '1月',
          '2月',
          '3月',
          '4月',
          '5月',
          '6月',
          '7月',
          '8月',
          '9月',
          '10月',
          '11月',
          '12月'
        ],
        year: '{y}年',
        month: '{y}年{m}',
        day: '{y}年{m}{d}日',
        bce: '西元前{y}'
      }
    },
    roster: {
      emptyTitle: '沒有挑戰者',
      emptyText: '沒有符合的人物——清除搜尋或新增人物。',
      no: '第{n}號',
      departed: '已故',
      unnamed: '未命名',
      selected: '已選定！',
      lockIn: '鎖定',
      selectTitle: '選擇你的角色',
      keys: {
        left: '左',
        up: '上',
        down: '下',
        right: '右'
      },
      hintMove: '移動',
      hintLock: '鎖定',
      fighters: {
        one: '{n}名鬥士',
        other: '{n}名鬥士'
      },
      life: {
        span: '{b} – {d}',
        born: '生於{y}',
        died: '卒於{y}'
      },
      diedAged: '享年{n}歲',
      ageN: '{n}歲',
      stats: {
        age: '年齡',
        kin: '親屬',
        children: '子女'
      }
    },
    ranks: {
      metricAria: '排名指標',
      metrics: {
        age: {
          label: '年齡',
          blurb: '參考年份時的年齡；已故者按享年計',
          unit: {
            one: '歲',
            other: '歲'
          }
        },
        connections: {
          label: '關係數',
          blurb: '此人參與的全部關係',
          unit: {
            one: '條',
            other: '條'
          }
        },
        children: {
          label: '子女',
          blurb: '記錄在案的直系子女',
          unit: {
            one: '人',
            other: '人'
          }
        },
        descendants: {
          label: '後代',
          blurb: '子女、孫輩及以下每一代',
          unit: {
            one: '人',
            other: '人'
          }
        },
        depth: {
          label: '世系',
          blurb: '其上有記錄的祖先代數',
          unit: {
            one: '代',
            other: '代'
          }
        },
        siblings: {
          label: '兄弟姊妹',
          blurb: '至少有一位共同父母的人',
          unit: {
            one: '人',
            other: '人'
          }
        }
      },
      ranked: '人上榜',
      unranked: '人未上榜',
      avg: '平均',
      emptyTitle: '暫無競爭者',
      emptyText: '沒有符合的成員——清除搜尋或新增成員。',
      topThree: '前三名',
      unnamed: '未命名',
      deceased: '已故',
      podiumNote: '還沒有人在「{metric}」上得分',
      colName: '姓名',
      unrankedDivider: '未上榜 · {n}——沒有「{metric}」記錄',
      tied: '並列',
      deltaNew: '新',
      bornShort: '生於{year}',
      diedShort: '卒於{year}'
    },
    elements: {
      emptyTitle: '尚未發現元素',
      emptyText: '沒有符合的成員——清除搜尋或新增成員。',
      deceased: '已故',
      unnamed: '未命名',
      stats: {
        born: '出生',
        died: '去世',
        age: '年齡',
        kin: '親屬',
        children: '子女',
        group: '族'
      },
      groupByAria: '欄分組依據',
      groupsLabel: '族',
      colourByAria: '方塊著色依據',
      colourLabel: '顏色',
      groupings: {
        decade: '出生年代',
        generation: '世代',
        tag: '群組標籤'
      },
      colorings: {
        gender: '性別',
        life: '生存狀態',
        group: '群組'
      },
      cats: {
        other: '其他 / 未知',
        living: '在世',
        deceased: '已故',
        undated: '無日期',
        untagged: '無標籤'
      },
      tagFallback: '標籤',
      hint: '{elements} 個元素 · {groups} 個族 · {periods} 個週期——懸停檢視，點擊開啟',
      gen: '第{n}代',
      decade: '{d}年代',
      massYears: '{age}歲',
      ageAtDeath: '{age}（享年）',
      periodShort: '第{n}週期',
      monthsShort: [
        '1月',
        '2月',
        '3月',
        '4月',
        '5月',
        '6月',
        '7月',
        '8月',
        '9月',
        '10月',
        '11月',
        '12月'
      ],
      dateDay: '{y}年{m}{d}日',
      dateMonth: '{y}年{m}'
    }
  },
  dock: {
    resize: '調整側邊欄寬度（方向鍵；按兩下恢復預設）',
    family: '家人',
    selectKin: '選取{name}',
    otherTies: '另有 {n} 條關係',
    kin: {
      parents: '父母',
      partners: '伴侶',
      siblings: '兄弟姊妹',
      children: '子女'
    },
    expand: '展開面板',
    collapse: '收合面板',
    inspector: '檢查器',
    noDates: '未記錄日期',
    tags: '標籤',
    openProfile: '開啟檔案',
    edit: '編輯',
    emptyHint: '在畫布上選擇一位成員（或從「名錄」分頁中挑選），即可在此檢視和編輯。',
    noPeopleFound: '找不到成員',
    addNoun: '新增{noun}'
  },
  physicalAge: {
    body: '身體',
    calendar: '日曆',
    physical: '身體年齡 {n}',
    diedAt: '去世時身體年齡 {n}',
    sinceBirth: '出生後 {n} 年',
    beforeBirth: '出生前 {n} 年',
    calendarLife: '從出生到去世歷經 {n} 個日曆年',
    calendarLifeBack: '在出生前 {n} 個日曆年去世',
    rateX: '×{n}',
    rates: {
      frozen: '凍結',
      normal: '正常'
    },
    editAging: '編輯衰老',
    state: {
      lost: '{year} 年出發後迷失於時間之中，時年 {n} 歲',
      twice: '這一年也在此處，時年 {n} 歲',
      frozen: '自 {year} 年起凍結在 {n} 歲',
      rate: '以 ×{n} 的速度衰老',
      jumps: '時間跳躍：{n} 次'
    },
    rebirth: {
      lifeOf: '第 {n} 世，共 {total} 世',
      prev: '前世',
      next: '來世',
      soulAge: '靈魂年齡 {n}'
    },
    chart: {
      year: '年份',
      age: '年齡',
      ordinary: '尋常一生',
      aria: '衰老曲線：橫軸為日曆年份，縱軸為身體年齡',
      jumps: '時間跳躍：{n} 次'
    },
    editor: {
      title: '衰老',
      help: {
        time_traveler:
          '年齡隨人穿越：每次跳躍前後不變。可新增時間對其流速不同的時段，或設定停止衰老的年齡。',
        immortal: '不死之身會在某個年齡停止衰老（預設 25 歲）。關閉此項則讓其繼續衰老。',
        revenant: '歸來之身如何衰老：可新增自歸來之年起凍結的時段，或設定停止衰老的年齡。',
        stasis:
          '身體以其他速度衰老的時段：沉眠凍結、變慢或加快。拖動曲線：拖時段邊緣移動它，上下拖中間設定速度。'
      },
      noBirth: '為 {name} 填寫出生年份後即可繪製衰老曲線。',
      noPerson: '選擇人物後即可繪製衰老曲線。',
      stopAt: '停止衰老於',
      stopAge: '停止衰老的年齡',
      years: '歲',
      from: '從',
      to: '到',
      since: '出生',
      forGood: '永遠',
      speed: '衰老速度',
      addSpan: '新增時段',
      removeSpan: '刪除此時段'
    },
    tip: {
      physical: '身體年齡 {n}',
      absent: '這一年不在此處'
    },
    census: {
      label: '身體',
      onTitle: '年齡按各自身體的時鐘計算（{n} 人衰老方式不同）。點擊改用日曆年齡。',
      offTitle: '年齡為出生後的日曆年數。點擊改按身體年齡統計。'
    },
    canvas: {
      frozen: '凍結於 {n} 歲',
      left: '{n} 歲離開',
      landed: '{n} 歲抵達'
    }
  },
  anomalies: {
    title: '異象',
    tagline: '改寫一生的特殊身份：靈魂、時間、輪迴',
    new: '新建異象',
    give: '賦予特殊身份…',
    edit: '編輯異象',
    editNamed: '編輯「{name}」',
    delete: '刪除異象',
    deleteConfirm: '刪除「{name}」？人物都會保留，只去掉這個特殊身份。',
    deleted: '已刪除異象',
    saved: '已儲存異象',
    save: '儲存',
    create: '建立',
    cancel: '取消',
    kinds: {
      twin_soul: {
        name: '一魂雙身',
        short: '一魂雙身',
        desc: '同一個靈魂同時活在兩個或更多的身體裡。'
      },
      time_traveler: {
        name: '時間旅人',
        short: '時間旅人',
        desc: '離開自己的時代，落在另一個時代的人。'
      },
      possession: {
        name: '魂入他身',
        short: '附身',
        desc: '一個人的靈魂進入了另一個人的身體。'
      },
      reborn: {
        name: '轉世',
        short: '轉世',
        desc: '同一個靈魂一世又一世地按序重生。'
      },
      parallel: {
        name: '平行自我',
        short: '平行自我',
        desc: '來自不同世界或時間線的同一個人。'
      },
      revenant: {
        name: '死而復生',
        short: '復生者',
        desc: '死去之後又回來了。'
      },
      immortal: {
        name: '不死之身',
        short: '不死',
        desc: '不會衰老，也不會死去。'
      },
      stasis: {
        name: '異速衰老',
        short: '異速衰老',
        desc: '身體走著自己的時鐘：在沉眠中停滯、變慢、加快，或停在某個年紀。'
      }
    },
    roles: {
      body: '肉身',
      traveler: '旅人',
      soul: '靈魂',
      vessel: '宿主',
      life: '第{n}世',
      version: '分身',
      revenant: '復生',
      immortal: '不死',
      sleeper: '沉睡者'
    },
    peopleHelp: {
      twin_soul: '共享一個靈魂的身體（2 至 6 人）。',
      time_traveler: '穿越時間的人。',
      possession: '先選靈魂，再選它所寄住的身體。',
      reborn: '按順序排列每一世，最早的在前（2 至 12 人）。',
      parallel: '同一個人的不同版本（2 至 6 人）。',
      revenant: '死而復生的人。',
      immortal: '不會死去的人。',
      stasis: '誰的身體走著自己的時鐘。'
    },
    fields: {
      kind: '類型',
      name: '稱號',
      namePlaceholder: '可選，例如「流浪者」',
      people: '人物',
      addPerson: '新增人物',
      removePerson: '移除{name}',
      moveUp: '把{name}往前移',
      moveDown: '把{name}往後移',
      color: '顏色',
      kindColor: '類型預設色',
      note: '備註',
      notePlaceholder: '它是怎樣發生的，又意味著什麼…',
      jumps: '時間跳躍',
      jumpFrom: '離開於',
      jumpTo: '抵達於',
      addJump: '新增一次跳躍',
      removeJump: '移除這次跳躍',
      noJumps: '還沒有跳躍。新增一次，時間線上就會出現蟲洞。',
      year: '年份'
    },
    span: {
      possession: { when: '進入身體', until: '離開身體' },
      revenant: { when: '復生', until: '再次安息' }
    },
    problems: {
      tooFew: '請至少選擇 {n} 人。',
      tooFewOne: '請選擇一個人。'
    },
    pane: {
      show: '顯示異象',
      motion: '動效',
      full: '完整',
      calm: '平靜',
      labels: '身份標籤',
      empty: '還沒有特殊人物。賦予某人特殊身份後，就會在這裡和關係圖上看到。',
      count: '圖上 {n} 個',
      focus: '在關係圖上顯示'
    },
    canvas: {
      jump: '{from} → {to}',
      unknown: '?',
      entered: '始於 {year}',
      returned: '{year} 復生',
      life: '{n}'
    },
    badge: '{kind}：{role}',
    profile: {
      title: '特殊身份',
      with: '與{names}',
      alone: '獨自'
    },
    gatherUnavailable: '除聚光燈外，聚攏在所有二維佈局中都可用。',
    alt: '{n} 人身邊繪有異象效果'
  },
  roster: {
    newFolder: '新增資料夾',
    newFolderEllipsis: '新增資料夾…',
    newFolderTitle: '新增資料夾',
    newSubfolderTitle: '新增子資料夾',
    newSubfolder: '新增子資料夾…',
    newFolderWith: '{who}將移入其中。',
    newFolderDefault: '新資料夾',
    folderName: '資料夾名稱',
    create: '建立',
    renameTitle: '重新命名資料夾',
    rename: '重新命名…',
    color: '顏色',
    colors: {
      none: '無顏色',
      blue: '藍',
      pink: '粉',
      amber: '琥珀',
      green: '綠',
      violet: '紫',
      teal: '青',
      red: '紅',
      lime: '黃綠',
      coral: '珊瑚',
      indigo: '靛藍'
    },
    moveTo: '移到資料夾',
    moveFolder: '將資料夾移入',
    topLevel: '最上層',
    moveUp: '上移',
    moveDown: '下移',
    selectPeople: '選取其中所有人',
    addHere: '在此新增{noun}',
    delete: '刪除資料夾',
    deleteTitle: '刪除資料夾「{name}」？',
    deleteBodyTop: '不會刪除任何人：其子資料夾移到最上層，其中的人變為未歸檔。',
    deleteBodyNested: '不會刪除任何人：其中的人和子資料夾將上移到「{parent}」。',
    deleteConfirm: '刪除資料夾',
    unfiled: '未歸檔',
    unfiledAria: '未歸檔，{count}',
    folderAria: '資料夾 {name}，{count}',
    folderMenu: '資料夾選項',
    folderMenuFor: '資料夾 {name} 的選項',
    expandAll: '展開所有資料夾',
    collapseAll: '收合所有資料夾',
    dropHere: '空資料夾 — 把人拖到這裡',
    failed: '無法更新資料夾',
    graph: {
      filterTitle: '依是否在關係圖上顯示',
      all: '所有人',
      placed: '目前在關係圖上',
      unplaced: '目前不在關係圖上',
      badge: '目前在關係圖上',
      notBornYet: '不在關係圖上：時間旅行停在 {year} 年，而此人生於 {born} 年',
      outsideWindow: '不在關係圖上：出生時間不在時間旅行的範圍內',
      everyoneNow: '時間旅行未開啟，所以所有人都在關係圖上',
      noneHidden: '此刻所有人都在關係圖上',
      noneShown: '此時間點關係圖上沒有任何人'
    },
    toast: {
      createdWith: '已建立資料夾「{name}」，含 {who}',
      moved: '已將 {who} 移到「{folder}」',
      unfiled: '已將 {who} 移出資料夾',
      deleted: '已刪除資料夾「{name}」'
    }
  },
  sheet: {
    aria: '試算表',
    bar: {
      addRowTitle: '新增一列（空白表格時按 Enter）',
      addTraitTitle: '新增特徵欄',
      trait: '特徵',
      columnsTitle: '顯示或隱藏欄',
      columns: '欄',
      hidden: '已隱藏 {n}',
      fillDownTitle: '向下填滿（Ctrl+D）',
      confirmDelete: '再按一次以刪除'
    },
    deleteRows: '刪除 {n} 個{nouns}',
    head: {
      selectAll: '全選（Ctrl+A）',
      options: '欄選項',
      resize: '拖曳調整寬度 · 按兩下自動調整',
      titleAge: '{year} 年時的年齡（自動計算）— 點按排序',
      titleTies: '關係數量（自動計算）— 點按排序',
      titleGroups: '所屬群組 — 點按排序',
      titleField: '{label}（{type}）— 點按排序',
      titleFieldSlot: '{label}（{type} · {slot}槽位）— 點按排序'
    },
    typeNames: {
      text: '文字',
      boolean: '是/否',
      number: '數字',
      number_range: '數值範圍',
      select: '選項',
      slider: '滑桿',
      date: '日期',
      date_range: '日期範圍',
      custom_date: '自訂日期',
      custom_date_range: '自訂日期範圍',
      markdown: '人物誌'
    },
    slots: {
      name: '姓名',
      gender: '性別',
      birth: '出生',
      death: '逝世',
      highlight: '醒目'
    },
    types: {
      text: '文字',
      number: '數字',
      date: '日期',
      select: '選項',
      boolean: '是 / 否',
      slider: '滑桿',
      number_range: '數值範圍',
      date_range: '日期範圍',
      markdown: '人物誌',
      custom_date: '曆法日期',
      custom_date_range: '曆法區間'
    },
    cols: {
      age: '年齡',
      ties: '關係數',
      groups: '群組',
      showAll: '顯示所有欄'
    },
    people: {
      one: '人',
      other: '人'
    },
    customNoun: {
      one: '{noun}',
      other: '{noun}'
    },
    addNoun: '新增{noun}',
    addRowHint: '或將多列貼到最後一列下方',
    unnamed: '未命名',
    empty: {
      noMatches: '沒有符合的結果',
      emptyTitle: '空白表格',
      noMatchesText: '沒有人符合目前的搜尋或篩選條件。',
      emptyText: '新增第一列，或從任何試算表貼上一欄姓名。'
    },
    status: {
      rows: '{n} 個{nouns}',
      cols: {
        one: '{n} 欄',
        other: '{n} 欄'
      },
      resort: '重新排序',
      resortTitle: '排序後資料已有變動',
      hint: 'Enter 編輯 · Tab 下一格 · Ctrl+C / Ctrl+V · Del 清除 · Ctrl+D 向下填滿 · 按右鍵查看更多',
      saving: '正在儲存…',
      notSaved: '未儲存',
      saved: '所有變更已儲存'
    },
    addCol: {
      title: '新增特徵欄',
      placeholder: '特徵名稱，例如：暱稱',
      add: '新增欄'
    },
    menu: {
      confirm: '再按一次以確認',
      sortAsc: '遞增排序',
      sortDesc: '遞減排序',
      clearSort: '清除排序',
      fit: '依內容調整寬度',
      selectColumn: '選取整欄',
      rename: '重新命名特徵',
      hide: '隱藏欄',
      deleteTrait: '為所有人刪除此特徵',
      deleteTraitArmed: '再按一次 — 將刪除所有值',
      copy: '複製',
      paste: '貼上',
      clear: '清除內容',
      fillDown: '向下填滿',
      openProfile: '開啟資料頁',
      editForm: '在完整表單中編輯',
      deleteRowsArmed: '再按一次以刪除 {n} 個'
    },
    summary: {
      cells: '{n} 個儲存格',
      count: '計數 {n}',
      sum: '加總 {n}',
      avg: '平均 {n}',
      min: '最小 {n}',
      max: '最大 {n}'
    },
    fx: {
      selectCell: '選取一個儲存格',
      pickGroups: '按兩下儲存格以選擇群組',
      calculated: '自動計算',
      pick: '按兩下以選擇',
      empty: '空白 — 輸入以填寫'
    },
    ref: {
      cells: '儲存格',
      row: '{name} · 第 {n} 列'
    },
    notice: {
      genericError: '發生錯誤',
      saveFailed: '無法儲存 — {error}',
      projectChanged: '此編輯儲存前專案已切換',
      calculated: '{label}為自動計算，無法直接輸入',
      cleared: '已清除 {n} 個儲存格',
      cantClear: '計算欄與群組儲存格無法在此清除',
      filled: {
        one: '已向下填滿 {n} 個儲存格',
        other: '已向下填滿 {n} 個儲存格'
      },
      copied: {
        one: '已複製 {n} 個儲存格',
        other: '已複製 {n} 個儲存格'
      },
      pressCopy: '請按 Ctrl+C 複製',
      pressPaste: '請按 Ctrl+V 貼上',
      pasted: {
        one: '已貼上 {n} 個儲存格',
        other: '已貼上 {n} 個儲存格'
      },
      pastedAdded: '新增 {n} 個{nouns}',
      pastedBad: '{n} 個不符合特徵類型',
      pastedSkipped: '{n} 個落在計算欄上',
      nothing: '沒有需要變更的內容',
      deletedRows: '已刪除 {n} 個{nouns} — Ctrl+Z 復原',
      colAdded: '已新增「{label}」— 現在每個{noun}都有此特徵',
      traitDeleted: '已刪除「{label}」— Ctrl+Z 復原',
      discarded: '此輸入不符合特徵類型 — 已捨棄變更'
    },
    parse: {
      notNumber: '不是數字',
      numRangeShape: '請使用「最小–最大」格式',
      numRangeNumbers: '請輸入數字，例如「10–20」',
      yesNo: '請輸入 yes / no 或 1 / 0',
      notOption: '「{text}」不是可選項目',
      dateShape: '請輸入年份，或 YYYY-MM-DD',
      dateRangeShape: '請使用「起–迄」格式',
      dateRangeDates: '請輸入日期，例如「1950–1960」',
      notEditable: '此特徵類型暫不支援在此編輯'
    },
    picker: {
      findGroup: '尋找或新增群組…',
      findOption: '尋找或新增選項…',
      newGroup: '新增群組',
      addOption: '新增選項',
      empty: '尚無可選項目',
      clear: '清除',
      hintMulti: '移動 · Enter 切換 · Esc 關閉',
      hintSingle: '移動 · Enter 選擇 · Esc 關閉'
    }
  },
  personForm: {
    input: {
      notSetHint: '未設定——點擊設定',
      notSet: '未設定',
      yes: '是',
      no: '否',
      clear: '清除',
      from: '從',
      to: '至',
      year: '年份',
      reserved: '將隨自訂曆法推出'
    },
    types: {
      text: '文字',
      boolean: '是 / 否',
      number: '數字',
      number_range: '數字範圍',
      select: '選項',
      slider: '滑桿',
      date: '日期',
      date_range: '日期範圍',
      markdown: '人物誌',
      custom_date: '曆法日期',
      custom_date_range: '曆法區間'
    },
    typeHints: {
      text: '自由文字',
      boolean: '是/否開關',
      number: '單一數字，可附單位',
      number_range: '不確定的區間（a–b）',
      select: '從選項中選一個',
      slider: '兩端之間的數值',
      date: '某個時間點',
      date_range: '不確定的時間段',
      markdown: '富文字，可連結人物、事件和時代',
      custom_date: '用你的某種曆法記錄的日期',
      custom_date_range: '用你的某種曆法記錄的不確定時段'
    },
    slots: {
      name: '姓名',
      gender: '性別',
      birth: '出生',
      death: '去世',
      highlight: '醒目標示'
    },
    slotHints: {
      name: '文字特徵 · 順序即詞序',
      gender: '對應到顏色漸層',
      birth: '日期、年份或範圍',
      death: '日期、年份或範圍',
      highlight: '有任何值即為節點加環'
    },
    addTrait: '新增特徵',
    close: '關閉',
    changeType: '變更類型',
    nameTraitPh: '為這個{type}特徵命名…',
    lock: '鎖定',
    lockHint: '鎖定的特徵會出現在每個成員的表單上',
    create: '建立',
    optionN: '選項 {n}',
    row: {
      dragHint: '拖曳以排序——放到槽位上即可指定',
      templateHint: '範本特徵——出現在每張表單上',
      shownInGraph: '顯示在關係圖標籤中',
      timeframeHint: '此特徵適用的時間',
      label: '名稱',
      unit: '單位',
      multiline: '多行',
      min: '最小',
      max: '最大',
      step: '間距',
      leftLabel: '左側標籤',
      rightLabel: '右側標籤',
      icon: '圖示',
      traitIcon: '特徵圖示',
      optionColor: '選項顏色',
      optionPh: '選項…',
      removeOption: '移除選項',
      addOption: '新增選項',
      apply: '套用',
      options: '特徵選項',
      editTrait: '編輯特徵',
      editTraitHint: '名稱 · 圖示 · 選項',
      unlock: '解鎖',
      thisPersonOnly: '僅限此{noun}',
      onEveryForm: '出現在每張表單上',
      showInGraph: '在關係圖中顯示',
      applyAllHint: '對所有成員的此特徵生效',
      applyAll: '套用到全部',
      removeTimeframe: '移除時間範圍',
      setTimeframe: '設定時間範圍',
      moveToSlot: '移到槽位',
      slotRejects: '{type}特徵不能放在這裡',
      duplicate: '複製',
      removeFromThis: '從此{noun}移除',
      deleteTrait: '刪除特徵',
      copyName: '{name}副本'
    },
    unnamed: '未命名',
    bornAbbr: '生於{year}',
    picker: {
      placeholder: '輸入姓名…',
      noMatches: '沒有符合的人',
      creating: '正在建立…',
      createAs: '將「{name}」建立為新{noun}'
    },
    dock: {
      leftColor: '漸層左端顏色',
      rightColor: '漸層右端顏色',
      reorder: '調整「{name}」在姓名中的位置（拖曳或使用方向鍵）',
      reorderHint: '拖曳以排序 · 方向鍵可移動',
      more: '更多',
      moreOf: '「{name}」的更多操作',
      ringColor: '光環顏色',
      ejectHint: '移出槽位（回到特徵清單）',
      eject: '移出槽位',
      dropHere: '放到這裡',
      dragHere: '將特徵拖到這裡'
    },
    livePreview: '即時預覽',
    identitySlots: '身分槽位',
    traits: '特徵',
    traitsHint: '拖曳列的把手排序 · 放到槽位上即可指定',
    removeRel: '移除關係',
    status: '狀態',
    married: '已婚',
    since: '始於',
    ended: '結束',
    siblings: '兄弟姊妹',
    siblingHint: '由共同的父母推算——無需單獨的關係',
    viaSharedParents: '經由共同父母',
    new: '新',
    discardLink: '捨棄此關聯',
    images: '圖片',
    imagesLater: '建立後才能新增圖片——請先儲存。',
    removeImage: '移除圖片',
    useAs: '用作{slot}',
    deleteImage: '刪除圖片',
    addExtraImage: '新增額外圖片',
    extra: '額外',
    tags: '標籤',
    tagsLater: '建立後才能新增標籤——請先儲存。',
    saving: '正在儲存…',
    saveChanges: '儲存變更',
    intentHintDirected: '誰是這位{noun}的{role}？',
    intentHintSym: '{type}：選擇另一位{noun}',
    bands: {
      family: '家庭',
      social: '社交',
      power: '權力',
      custom: '自訂'
    },
    roleOf: '{role}',
    imageSlots: {
      portrait: '頭像',
      fullbody: '全身',
      background: '背景'
    },
    imageSlotHints: {
      portrait: '頭肩像——用作頭像',
      fullbody: '站立全身像',
      background: '場景或背景'
    },
    sections: {
      identity: '身分',
      traits: '特徵',
      relations: '關係',
      images: '圖片',
      tags: '標籤'
    },
    editTitle: '編輯：{name}',
    addTitle: '新增{noun}',
    present: '至今',
    onlyTextInName: '只有文字特徵才能出現在關係圖的姓名中',
    slotRejectsType: '該特徵類型不能放入「{slot}」槽位',
    couldNotSave: '無法儲存',
    couldNotCreate: '無法建立'
  },
  smartTags: {
    asOf: '跟隨時間滑桿',
    asOfHint: '有歷史記錄的特徵按滑桿所在年份讀取',
    inYear: '於 {year} 年',
    sliderYear: '時間滑桿所在年份',
    sliderYearPh: '滑桿年份',
    followsSlider: '{rule}（按時間滑桿年份）',
    editTitle: '智慧標籤',
    newTitle: '新增智慧標籤',
    hint: '成員由規則決定——不能手動加入或移除。',
    close: '關閉',
    color: '顏色',
    namePh: '標籤名稱，例如：生於1880年代',
    name: '標籤名稱',
    typePh: '類型（選填）',
    type: '標籤類型',
    matchLead: '納入符合',
    matchLabel: '條件的組合方式',
    match: {
      all: '全部',
      any: '任一'
    },
    matchTail: '條件的所有人',
    emptyRule: '還沒有條件——空規則沒有成員。',
    addCondition: '新增條件…',
    traitsGroup: '特徵',
    builtinsGroup: '生平與家族',
    liveLabel: '即時成員',
    matchOne: '人符合',
    matchOther: '人符合',
    liveOne: '{n} 人符合規則',
    liveOther: '{n} 人符合規則',
    convertHint: '固定目前成員，此後改為手動編輯',
    convert: '改為一般標籤',
    save: '儲存',
    create: '建立智慧標籤',
    saveFailed: '無法儲存智慧標籤',
    converted: '已改為一般標籤——成員保留',
    refused: '「{name}」是智慧標籤——成員由規則決定。請改為編輯規則。',
    createEntry: '智慧標籤…',
    createHint: '成員由你設定的規則決定的標籤',
    chipTitle: '智慧標籤：{rule}',
    editRuleOf: '編輯「{name}」的規則',
    chooseField: '條件對象',
    chooseOp: '比較方式',
    valuePh: '值',
    min: '從',
    max: '到',
    removeCondition: '刪除條件',
    pickOptions: '要比對的選項',
    noOptions: '此特徵還沒有選項',
    decadePh: '例如 1880',
    generationPh: '1 = 始祖',
    yearPh: '年份',
    numberPh: '數字',
    pickTag: '選擇標籤…',
    pickType: '選擇關係類型…',
    issue: {
      missingTrait: '此特徵已被刪除——該條件不符合任何人。',
      missingOption: '這裡的某個選項已被刪除——請重新選擇。',
      missingTag: '該標籤已被刪除——該條件不符合任何人。',
      badOp: '此比較方式已不適用於該特徵的類型。',
      incomplete: '填寫後才能使用此條件。'
    },
    op: {
      contains: '包含',
      not_contains: '不包含',
      equals: '恰好是',
      any_of: '是以下之一',
      none_of: '不是以下任何',
      is_true: '為是',
      is_false: '為否',
      range: '在',
      gt: '大於',
      lt: '小於',
      before: '早於',
      after: '晚於',
      set: '已填寫',
      unset: '為空',
      is: '是',
      has: '包含',
      has_not: '不包含',
      in: '包含',
      not_in: '不包含'
    },
    opFor: {
      birthDecade: {
        is: '是',
        before: '早於',
        after: '晚於'
      },
      aliveIn: {
        is: '這一年',
        range: '某一年'
      },
      generation: {
        is: '是',
        range: '在'
      },
      relType: {
        has: '包含',
        has_not: '不包含'
      },
      tag: {
        in: '包含',
        not_in: '不包含'
      }
    },
    builtin: {
      birthDecade: '出生年代',
      aliveIn: '在世於',
      generation: '世代',
      relType: '關係',
      tag: '標籤'
    },
    decade: '{n}年代',
    rangeBoth: '{a} 至 {b}',
    rangeFrom: '至少 {a}',
    rangeTo: '至多 {b}',
    listSep: '、',
    noRule: '還沒有條件',
    and: '且',
    or: '或',
    missingTrait: '遺失的特徵'
  },
  traitMenu: {
    changeType: '變更類型…',
    changeTypeMenuHint: '轉換所有值',
    changeTypeTitle: '變更「{name}」的類型',
    changeTypeHint:
      '目前為{type}。選擇新類型——所有已儲存的值都會轉換，生效前可先查看會有哪些變化。',
    close: '關閉',
    noTargetsSlot: '「{slot}」槽位不接受其他類型。將特徵移出槽位後才能轉換。',
    noTargets: '{type}特徵無法轉換為其他類型。',
    convertTo: '轉換為',
    slotNarrows: '只列出「{slot}」槽位接受的類型。',
    planOk: '{n} 個值可準確轉換',
    planLossy: '{n} 個值會改變或遺失',
    planOptions: '將建立 {n} 個選項',
    colPerson: '人物',
    colNow: '目前',
    colAfter: '轉換後',
    cleared: '已清空',
    moreRows: '…另有 {n} 項',
    planEmpty: '還沒有人填寫此值——只會變更特徵本身。',
    failed: '操作未成功',
    commitLossy: '仍然轉換',
    commit: '轉換',
    changed: '「{name}」現為{type}',
    defaultValue: '預設值…',
    defaultMenuHint: '為每個新{noun}預先填寫',
    defaultSet: '已設定',
    defaultTitle: '「{name}」的預設值',
    defaultHint: '每個新{noun}都會以此值開始，仍可在表單中修改。',
    defaultPh: '無預設值',
    defaultExisting: '已有的人物不會被變更。',
    defaultClear: '清除預設值',
    defaultCleared: '「{name}」已無預設值',
    defaultSaved: '已儲存「{name}」的預設值',
    defaultBadge: '預設',
    defaultBadgeTitle: '已按特徵預設值預填——可保留或修改'
  },
  tagChips: {
    color: '標籤顏色',
    typeTitle: '標籤類型：{type}',
    remove: '移除標籤',
    empty: '還沒有標籤。',
    addExisting: '新增既有標籤…',
    assign: '指派',
    newLabelPh: '新標籤名稱…',
    typePh: '類型（選填）',
    typeHint: '同類型的標籤可在群組檢視中比較（例如「family」）',
    add: '新增'
  },
  personModal: {
    inMemoriam: '謹此紀念',
    present: '至今',
    ageYrs: '{n}歲',
    noDates: '未記錄日期',
    stats: {
      bonds: '關係',
      circle: '圈子',
      traits: '特徵',
      photos: '照片'
    },
    constellation: '星座圖',
    withinTwo: '兩層關係內共{n}人',
    twoHops: '隔2層',
    kinship: '親屬',
    kinshipSub: '家人稱謂',
    story: '故事',
    traits: '特徵',
    chronicle: '編年史',
    addEventHint: '新增其參與的故事事件',
    addEvent: '新增事件',
    livedThrough: '經歷的時代',
    bonds: '關係',
    endedYear: '結束於{year}',
    gallery: '相簿',
    primaryPhoto: '主照片',
    blankTitle: '一段等待書寫的故事',
    blankText: '還沒有特徵、關係或照片——打開編輯器，讓{name}鮮活起來。',
    them: '此人',
    startEditing: '開始編輯',
    profileStyle: '檔案樣式',
    styles: {
      cinematic: '電影',
      scroll: '卷軸'
    },
    styleTitles: {
      cinematic: '電影式檔案',
      scroll: '手卷——水墨畫風格的檔案'
    },
    editNoun: '編輯{noun}',
    edit: '編輯',
    deleteNoun: '刪除{noun}',
    closeProfile: '關閉檔案',
    prevPhoto: '上一張照片',
    nextPhoto: '下一張照片',
    kin: {
      husband: '丈夫',
      wife: '妻子',
      spouse: '配偶',
      son: '兒子',
      daughter: '女兒',
      child: '子女',
      father: '父親',
      mother: '母親',
      parent: '父母',
      adoptedChild: '養子女',
      adoptiveParent: '養父母',
      brother: '兄弟',
      sister: '姊妹',
      sibling: '兄弟姊妹'
    },
    bands: {
      family: '家庭',
      social: '社交',
      power: '權力',
      custom: '其他'
    },
    ev: {
      born: '出生',
      married: '與{name}結婚',
      childBorn: '{name}出生',
      bond: '{role}——{name}',
      bondEnded: '{role}關係結束——{name}',
      with: '與{names}',
      eraBegins: '{name}開始',
      aged: '時年{n}歲',
      died: '去世',
      atAge: '享年{n}歲'
    },
    listSep: '、',
    back: '返回',
    view: '檢視',
    backTo: '返回{view}'
  },
  relsView: {
    searchPh: '依姓名搜尋…',
    issuesHint: '需要留意的關係',
    issues: '問題',
    filters: '篩選',
    manageTypes: '管理關係類型',
    types: '類型',
    addRel: '新增關係',
    dates: '日期',
    any: '不限',
    dated: '有日期',
    undated: '無日期',
    marriage: '婚姻',
    together: '在一起',
    groupLens: '群組透鏡',
    endpointsHint: '哪一端必須在該群組中',
    either: '任一方',
    both: '雙方',
    clearFilters: {
      one: '清除{n}個篩選',
      other: '清除{n}個篩選'
    },
    newRel: '新關係',
    personA: '成員 A',
    personB: '成員 B',
    relationship: '關係',
    swapAB: '交換 A 和 B',
    marriedYear: '結婚（年份）',
    sinceYear: '始於（年份）',
    endedYear: '結束（年份）',
    save: '儲存',
    colFrom: '從',
    colRelation: '關係',
    colTo: '至',
    viewPerson: '檢視{name}',
    unknown: '未知',
    toggleMarried: '點擊切換已婚 / 離婚',
    formedHint: '關係建立的年份',
    swapDirection: '反轉方向',
    editRel: '編輯關係',
    deleteRel: '刪除關係',
    empty: {
      noIssues: '未發現問題',
      noMatches: '沒有符合項目',
      noRels: '還沒有關係',
      noIssuesText: '所有關係看起來都一致。做得好！',
      noMatchesText: '試試其他搜尋字詞或篩選條件。',
      noRelsText: '連結兩位家庭成員即可開始。'
    },
    selectPerson: '選擇成員…',
    nameBorn: '{name}（{born}）',
    parentOf: '父母',
    partner: '伴侶',
    all: '全部',
    issue: {
      self: '將一個人與其自身關聯',
      missing: '引用了已不存在的成員',
      duplicate: '重複——這兩人已有此關係',
      parentYounger: '父母（生於{a}）出生晚於或同年於子女（生於{b}）',
      tooManyParents: '{name}有超過兩位親生父母',
      thisChild: '此子女',
      redundantSibling: '多餘——這兩人已因共同父母而是兄弟姊妹'
    },
    preview: {
      divorced: '{a}與{b}曾結婚，現已離婚',
      married: '{a}與{b}已婚',
      adopted: '{a}收養了{b}',
      parent: '{a}是{b}的父母',
      generic: '{a}——{b}',
      directed: '{a}是{b}的{role}',
      symmetric: '{a}與{b}是{type}關係'
    },
    err: {
      chooseBoth: '請選擇兩位成員。',
      self: '成員不能與自己關聯。',
      exists: '此關係已存在。',
      couldNotSave: '無法儲存。'
    },
    kind: {
      marriage: '婚姻',
      adoption: '收養',
      parentChild: '親子'
    }
  },
  app: {
    homepage: '首頁',
    exportFailed: '匯出失敗',
    langName: {
      en: '英語',
      'zh-Hans': '簡體中文',
      'zh-Hant': '繁體中文',
      nb: '挪威語'
    }
  },
  scenes: {
    label: '場景',
    add: '新增場景',
    duplicate: '複製目前場景',
    remove: '刪除場景'
  },
  commands: {
    searchPh: '搜尋成員或執行命令…',
    unnamed: '未命名',
    born: '生於{year}',
    noMatches: '沒有符合的結果',
    goTo: '前往{view}',
    openStyle: '開啟樣式工作室',
    theme: '主題 外觀',
    help: '說明 快速鍵',
    sectionActions: '命令',
    sectionPeople: '成員',
    footMove: '移動',
    footOpen: '開啟',
    footSelect: '僅選取'
  },
  starChart: {
    section: '星圖海報',
    toggle: '以星圖裝裱',
    frame: {
      circle: '星盤',
      rect: '星圖圖版'
    },
    hint: '印在夜空上，配有時角刻度環和圖例。',
    autoSubtitle: '{count} 顆星的星圖',
    legend: '亮度 = 後代數量',
    hour: '{h}時'
  },
  exportModal: {
    title: '匯出圖片',
    sub: '為專案合成一張圖片並儲存到任意位置',
    closeEsc: '關閉（Esc）',
    dragReframe: '拖曳以調整取景',
    dragFrame: '拖曳框選想要的部分',
    empty: '{view}檢視中尚無可匯出的內容。',
    cropped: '已裁切',
    reset: '重設',
    view: '檢視',
    size: '尺寸',
    preset: {
      fhd: '全高清',
      qhd: 'QHD',
      '4k': '4K 超高畫質',
      square: '正方形',
      portrait: '直式',
      a4: '列印 A4 · 300dpi'
    },
    custom: '自訂…',
    format: '格式',
    quality: '品質',
    colours: '配色',
    noAlpha: 'JPEG 不支援透明——請選擇 PNG 或 WebP',
    scheme: {
      app: '跟隨應用程式',
      none: '無'
    },
    tint: '環境色暈染',
    margin: '邊距',
    text: '文字',
    titlePh: '標題（顯示在圖片中）',
    subtitlePh: '副標題（選填）',
    stamp: '角落印記——{stamp}',
    crop: '裁切',
    done: '完成',
    saved: '已儲存',
    rendering: '算繪中…',
    download: '下載',
    defaultStamp: '家譜'
  },
  auth: {
    termsPrivacy: '條款與隱私',
    home: '首頁',
    back: '返回',
    loginSubtitle: '歡迎回來——登入以繼續',
    registerSubtitle: '建立帳號，開始你的家譜',
    signIn: '登入',
    createAccount: '建立帳號',
    username: '使用者名稱',
    password: '密碼',
    hidePassword: '隱藏密碼',
    showPassword: '顯示密碼',
    confirmPassword: '確認密碼',
    agreePre: '我同意',
    terms: '服務條款',
    agreeAnd: '和',
    privacyPolicy: '隱私權政策',
    agreePost: '',
    or: '或',
    guest: '以訪客身分繼續',
    guestNote: '使用範例資料體驗——進階模式維持鎖定。',
    footPre: '你的資料保存在本裝置上——詳見',
    footPost: '',
    strength: {
      tooShort: '太短',
      okay: '普通',
      good: '良好',
      strong: '很強'
    },
    err: {
      mismatch: '兩次輸入的密碼不一致',
      acceptTerms: '請接受服務條款和隱私權政策',
      generic: '發生錯誤',
      guest: '無法開始訪客工作階段',
      usernameMin: '使用者名稱至少需要{n}個字元',
      usernameMax: '使用者名稱最多{n}個字元',
      usernameChars: '使用者名稱只能包含字母、數字、點、連字號和底線',
      passwordMin: '密碼至少需要{n}個字元',
      passwordMax: '密碼最多{n}個字元',
      taken: '此使用者名稱已被使用',
      invalid: '使用者名稱或密碼錯誤',
      locked: '失敗次數過多——請幾分鐘後再試'
    },
    email: '電子郵件',
    emailPh: 'you@example.com',
    sb: {
      createTitle: '建立你的帳號',
      welcomeTitle: '歡迎回來',
      createSub: '註冊後即可開始建立家譜。',
      welcomeSub: '登入以存取你的家譜。',
      wait: '請稍候…',
      signUp: '註冊',
      haveAccount: '已有帳號？',
      noAccount: '還沒有帳號？',
      genericError: '發生錯誤，請再試一次。',
      confirmSent: '我們已向{email}寄出確認連結。確認後即可登入。'
    }
  },
  ui: {
    search: '搜尋…',
    clearSearch: '清除搜尋',
    icon: '圖示',
    noIcon: '無圖示',
    searchIcons: '搜尋所有圖示…',
    noIconMatch: '沒有符合「{query}」的圖示。'
  },
  storeMsg: {
    welcome: '歡迎',
    welcomeName: '歡迎，{name}',
    welcomeGuest: '歡迎，訪客',
    growingTree: '正在織網…',
    notProjectFile: '不是專案檔案',
    opening: '正在開啟{name}',
    switchingProject: '正在切換專案…',
    loadingData: '正在載入成員與關係…',
    yourProfile: '你的個人資料',
    gatheringAccount: '正在取得你的帳號…',
    signingOut: '正在登出…',
    seeYouSoon: '再見'
  },
  home: {
    born: '{year}年生',
    nav: {
      features: '功能',
      views: '檢視',
      explore: '探索',
      about: '關於',
      openEditor: '開啟編輯器',
      signIn: '登入',
      getStarted: '立即開始'
    },
    hero: {
      eyebrow: '每個家族都是一個宇宙',
      titleWords: ['把你的', '家族', '化作', '一幅', '*鮮活的', '*星圖。'],
      titleLabel: '把你的家族化作一幅鮮活的星圖。',
      sub: '描繪真實的祖先，或虛構的王朝。在電影般的時間軸上看一生徐徐展開，把親人聚成發光的家族，在 3D 中漫遊你的家族樹——即使數千人也絲滑流暢。',
      ctaOpen: '開啟你的家族樹',
      ctaStart: '免費開始你的家族樹',
      ctaDemo: '試玩線上展示',
      demoError: '無法啟動展示，請再試一次',
      trust: '永久免費 · 預設私密 · 桌面與網頁',
      scroll: '向下捲動',
      hint: '噓——點一下夜空'
    },
    features: {
      kicker: '為何與眾不同',
      titleLead: '家譜，',
      titleEm: '活起來了',
      titleTail: '。',
      sub: '大多數家譜軟體用起來像報稅軟體。而這一個，像一片任你布置的夜空。',
      items: {
        breathes: {
          title: '會呼吸的家族樹',
          text: '物理驅動的關係圖：拖動一位祖父母，整個家族隨之搖曳。五種佈局，從嚴謹的世代排列到自由漂浮的太空。'
        },
        time: {
          title: '時光旅行',
          text: '拖動時間滑桿，看人們出生、成婚、老去。生命線、婚姻緞帶與誕生火花——全部帶動畫。'
        },
        houses: {
          title: '家族與氏族',
          text: '用標籤把任何人編入群組——農莊、王朝、船員——看他們聚成可隨意重排的發光星團。'
        },
        faces: {
          title: '面孔與故事',
          text: '每個人都有肖像、照片、日期與筆記。打造家族的完整群像，而不只是一張名字表。'
        },
        smooth: {
          title: '流暢得離譜',
          text: '一切基於 WebGL。一萬位親人以 60fps 流暢滑動，環境動畫閒置時 CPU 佔用為 0%，檢視切換如同電影轉場。'
        },
        yours: {
          title: '完全屬於你',
          text: '預設私密，離線可用。資料留在你身邊，可匯出為一般檔案。沒有廣告，不探勘資料，無需信用卡。'
        }
      }
    },
    views: {
      kicker: '五種視角',
      titleLead: '一個家族，',
      titleEm: '五種觀看方式。',
      sub: '看同樣的十二個人自行重新排列——這是即時展示，儘管點吧。'
    },
    stats: {
      people: '人同在一棵樹上——依然絲滑',
      lenses: '種視角看每個家族',
      languages: '種語言，三種主題',
      fps: '環境動畫，閒置 CPU 佔用 0%'
    },
    marquee: {
      title: '容得下每一種家庭'
    },
    explore: {
      kicker: '社群 · 即將推出',
      titleLead: '探索家族',
      titleEm: '宇宙',
      titleTail: '。',
      sub: '搶先一窺大家正在培育怎樣的家族樹。瀏覽、按讚、留言和追蹤將隨線上版一同推出——下方每張封面都是程式生成的藝術圖，並非截圖。'
    },
    about: {
      kicker: '關於作者',
      title: '由一個人親手打造——他相信家族歷史值得更好的軟體。',
      body: '你好，我是 Tommy。我做 {app}，是因為我自己的家族怎麼也塞不進一張試算表，而我試過的每個工具都像在填表格。背後沒有公司，沒有追蹤，沒有創投——只是一份從挪威寄出的、漫長的熱愛。如果它讓你為所愛之人（或某個凌晨兩點編出來的王朝）畫出一張圖，那它就盡到了本分。',
      hello: '打個招呼',
      idea: '建議新功能'
    },
    final: {
      titleAuthed: '你的家族在等你。',
      titleGuest: '開啟你的家族故事。',
      subAuthed: '回到編輯器，讓星圖繼續生長。',
      subGuest: '兩分鐘後，你的前三代人就能出現在畫布上。',
      ctaAuthed: '回到你的家族樹',
      ctaGuest: '開始你的家族樹——免費',
      note: '無需下載 · 無需信用卡 · 只需你的親人'
    },
    footer: {
      tag: '每個家族都是一幅星圖。',
      product: '產品',
      maker: '作者',
      legal: '法律',
      contact: '聯絡',
      terms: '使用條款',
      privacy: '隱私權政策',
      madeWith: '用',
      madeAfter: '與零創投打造',
      love: '愛'
    },
    showcase: {
      live: '即時',
      sep: '：',
      spaceName: '3D 空間',
      groups: {
        farm: '農莊',
        seafarers: '航海人',
        musicians: '音樂家'
      },
      views: {
        tree: {
          title: '鮮活的關係圖',
          caption: '由物理驅動、連結每個人的網路——拖動一人，整個家族隨之搖曳。'
        },
        timeline: {
          title: '生命線',
          caption: '每個人化作一段壽命——看誰曾同時在世，誰從未相遇。'
        },
        groups: {
          title: '家族與氏族',
          caption: '替人們加上標籤編入群組，看他們聚成發光的星座。'
        },
        grid: {
          title: '名錄',
          caption: '全體成員的可搜尋卡片索引——數千張也能順暢捲動。'
        },
        space: {
          title: '太空模式',
          caption: '實驗性視角——你的王朝在三維空間中漂浮。'
        }
      }
    },
    gallery: {
      filters: {
        all: '全部',
        trending: '熱門',
        fictional: '虛構',
        historical: '歷史',
        personal: '個人'
      },
      badges: {
        trending: '熱門',
        staffPick: '編輯精選',
        new: '新作'
      },
      coverMeta: '{people}人 · {generations}代',
      peoplePill: '{people}人',
      liked: '已按讚！（社群同步即將推出）',
      like: '按讚',
      comments: '留言',
      favorites: '收藏',
      followers: '追蹤者',
      close: '關閉',
      peekTitle: '社群瀏覽即將推出',
      peekBody:
        '很快，你就能走進這樣的家族樹——逐一檢視探索，追蹤作者，發表留言，收藏你喜愛的家族。',
      follow: '追蹤',
      comment: '留言',
      favorite: '收藏',
      cta: '不如開始你自己的家族樹',
      ago: {
        m: '{n}分鐘前',
        h: '{n}小時前',
        d: '{n}天前'
      }
    },
    projects: {
      atreides: {
        title: '亞崔迪家族',
        blurb: '從雷托公爵到雷托二世——厄拉科斯上的每條血脈，盡收圖中。'
      },
      medici: {
        title: '麥地奇王朝',
        blurb: '銀行家、教宗與藝術贊助人——文藝復興時期的佛羅倫斯，盡在一張圖中。'
      },
      vestlandet: {
        title: 'Slekta mi — Vestlandet',
        blurb: '四座農莊，七代人，還有一位非常倔強的姑婆。'
      },
      westeros: {
        title: '維斯特洛：各大家族',
        blurb: '史塔克、坦格利安、蘭尼斯特——聯盟、背叛，一應俱全。'
      },
      bronte: {
        title: '勃朗特一家',
        blurb: '霍沃斯牧師公館，以及每一位曾踏進它的人。'
      },
      kattegat: {
        title: '卡特加特血脈',
        blurb: '拉格納的兒子們與他們之間的傳奇，一次劫掠接一次劫掠。'
      },
      village: {
        title: '外婆的村莊',
        blurb: '克里特島一面山坡上的每戶人家，一路追溯到1840年。'
      },
      bridgerton: {
        title: '柏捷頓家族',
        blurb: '八個兄弟姊妹、一位女王，還有整個上流社會——親愛的讀者。'
      },
      romanov: {
        title: '羅曼諾夫：末代沙皇',
        blurb: '三個世紀的皇室血脈，終結於葉卡捷琳堡。'
      },
      corleone: {
        title: '柯里昂家族',
        blurb: '只談生意，無關私人——從西西里到太浩湖。'
      },
      curie: {
        title: '居禮家族的傳承',
        blurb: '一棵家族樹，五座諾貝爾獎。孩子們，別有壓力。'
      },
      durin: {
        title: '中土世界：都靈一脈',
        blurb: '矮人的七位先祖，以及其間的每一把鬍子。'
      }
    }
  },
  characterX: {
    parts: {
      afro: '爆炸頭',
      angry: '怒眉',
      arched: '彎眉',
      armor: '盔甲',
      backpack: '背包',
      bags: '眼袋',
      balloon: '氣球',
      bandage: '繃帶',
      bandaid: 'OK繃',
      bandaids: '多片OK繃',
      batwings: '蝙蝠翅膀',
      beanie: '毛線帽',
      bell: '喇叭褲',
      beret: '貝雷帽',
      blazer: '西裝外套',
      blep: '吐舌',
      blush: '腮紅',
      bob: '鮑伯頭',
      boots: '靴子',
      bow: '蝴蝶結',
      bowl: '鍋蓋頭',
      bowtie: '領結',
      braid: '辮子',
      buns: '丸子頭',
      button: '鈕扣鼻',
      cap: '鴨舌帽',
      cape: '斗篷',
      cat: '貓咪嘴',
      catears: '貓耳',
      chin: '下巴鬍',
      choker: '頸鍊',
      chubby: '圓潤',
      circlet: '頭環',
      closed: '閉眼',
      coat: '大衣',
      cowboy: '牛仔帽',
      crown: '王冠',
      cuffed: '捲邊褲',
      curly: '捲曲',
      diamond: '菱形',
      dot: '圓點',
      dots: '點點',
      dress: '連身裙',
      earrings: '耳環',
      egg: '蛋形',
      elf: '精靈',
      eyepatch: '眼罩',
      facemask: '口罩',
      fang: '小虎牙',
      fedora: '軟呢帽',
      flattop: '平頭',
      flower: '花飾',
      foxmask: '狐狸面具',
      foxtail: '狐狸尾巴',
      freckles: '雀斑',
      frown: '撇嘴',
      full: '飽滿',
      gakuran: '學蘭服',
      geta: '木屐',
      glasses: '眼鏡',
      goatee: '山羊鬍',
      gown: '禮服',
      grin: '咧嘴笑',
      hairclip: '髮夾',
      hakama: '袴',
      halo: '光環',
      happy: '開心',
      headband: '髮帶',
      headphones: '耳機',
      heart: '心形',
      hearts: '愛心',
      heels: '高跟鞋',
      hime: '姬髮式',
      hooded: '內雙',
      hoodie: '連帽衫',
      idol: '偶像裝',
      jacket: '夾克',
      jeans: '牛仔褲',
      jetpack: '噴射背包',
      kimono: '和服',
      kneesocks: '及膝襪',
      lash: '睫毛',
      lashes: '濃睫毛',
      leggings: '內搭褲',
      loafers: '樂福鞋',
      long: '長',
      longbangs: '長瀏海',
      longskirt: '長裙',
      maryjanes: '瑪莉珍鞋',
      messy: '凌亂',
      mohawk: '莫霍克頭',
      mole: '痣',
      monocle: '單片眼鏡',
      monolid: '單眼皮',
      mustache: '八字鬍',
      necklace: '項鍊',
      neutral: '平靜',
      none: '無',
      o: 'O形',
      open: '張嘴',
      oval: '橢圓',
      overalls: '吊帶褲',
      oxfords: '牛津鞋',
      paint: '彩繪',
      pants: '長褲',
      party: '派對帽',
      pearls: '珍珠',
      pirate: '海盜帽',
      plaid: '格紋',
      pleated: '百褶裙',
      pointy: '尖鼻',
      ponytail: '馬尾',
      pout: '嘟嘴',
      puffy: '燈籠褲',
      quiver: '箭袋',
      rainboots: '雨靴',
      raised: '挑眉',
      ribbon: '緞帶',
      robe: '長袍',
      roman: '羅馬鼻',
      round: '圓形',
      sad: '難過',
      sailor: '水手服',
      sandals: '涼鞋',
      scar: '傷疤',
      scarf: '圍巾',
      shades: '墨鏡',
      sharp: '銳利',
      short: '短髮',
      shorts: '短褲',
      sidepart: '側分',
      skirt: '短裙',
      sleepy: '睏倦',
      slickback: '油頭',
      slim: '瘦長',
      slippers: '拖鞋',
      small: '小巧',
      smile: '微笑',
      smirk: '壞笑',
      sneakers: '運動鞋',
      soft: '柔和',
      spark: '閃亮',
      spiky: '刺蝟頭',
      square: '方形',
      star: '星星',
      stars: '群星',
      straight: '平眉',
      stripes: '條紋',
      stubble: '鬍渣',
      suit: '西裝',
      sweater: '毛衣',
      sword: '劍',
      tail: '尾巴',
      tank: '背心',
      tareme: '垂眼',
      tee: 'T恤',
      teeth: '露齒',
      thick: '濃眉',
      thighhigh: '過膝襪',
      tights: '褲襪',
      tiny: '小眼',
      tongue: '舌頭',
      toothy: '露齒笑',
      top: '禮帽',
      triangle: '三角',
      tsurime: '吊眼',
      tunic: '束腰外衣',
      twintails: '雙馬尾',
      undercut: '削邊頭',
      unibrow: '一字眉',
      uniform: '制服',
      wavy: '波浪',
      wide: '寬',
      wings: '翅膀',
      wink: '眨眼',
      witch: '女巫帽',
      wizard: '巫師長鬚'
    },
    partIds: {
      'beard-full': '絡腮鬍'
    }
  },
  human3dX: {
    reset: '重設'
  },
  pagesX: {
    couldNotRename: '無法重新命名',
    couldNotSave: '無法儲存',
    couldNotDuplicate: '無法複製',
    couldNotChangePassword: '無法變更密碼',
    sandbox: '沙盒',
    quotaDetail: {
      people: '{n}名成員',
      projects: '{n}個專案',
      photos: '{n}張照片'
    }
  },
  // 名字產生器（WILD_IDEAS C2）—— 名字槽旁的骰子
  // Arrange — sort siblings by age / arrange couples (graph + timeline)
  timeframes: {
    no: '否',
    since: '{year} 起',
    until: '至 {year}',
    always: '一直',
    now: '現在',
    inYear: '{year} 年',
    historyHint: '此特徵隨時間變化——展開它的歷史',
    overlapHint: '有些時段重疊——重疊處以開始較晚者為準',
    from: '起始年份',
    fromPh: '起',
    to: '結束年份',
    toPh: '止',
    removePeriod: '刪除此時段',
    addPeriod: '新增時段',
    gapHint: '時段之間有 {n} 段未知，顯示為 —',
    dragHint: '拖動時段兩端即可調整時間',
    none: '尚無歷史',
    alwaysSummary: '始終不變',
    periods: '{n} 個時段',
    empty: '（空）',
    unknown: '未知',
    unknownDash: '—',
    offTitle: '關閉「{name}」的時間範圍？',
    offBody: '有 {count} 人記錄了此特徵的歷史。每人只保留目前的值。',
    offConfirm: '保留目前的值',
    a11y: {
      start: '「{value}」的開始——方向鍵按年移動',
      end: '「{value}」的結束——方向鍵按年移動'
    },
    profile: {
      title: '歲月流轉',
      scrub: '在此生中拖動年份',
      backToNow: '回到現在'
    },
    sheet: {
      asOf: '顯示 {year} 年時的值（時間滑桿）'
    },
    tick: {
      title: '{year} · {value}',
      whose: '{name} 的{trait}',
      was: '此前：{value}'
    },
    labelsAsOf: '標籤顯示 {year} 年時的值'
  },
  arrange: {
    siblings: '按年齡排列兄弟姊妹',
    siblingsTitle: '按年齡排列兄弟姊妹——同父或同母的子女依出生先後排列',
    couples: '排列夫妻',
    couplesTitle: '排列夫妻——伴侶並排',
    ltr: '年長者在左',
    ltrHint: '從左到右',
    rtl: '年長者在右',
    rtlHint: '從右到左',
    maleLeft: '男左女右',
    maleRight: '女左男右',
    random: '隨機左右',
    scopeAll: '作用於所有人——選取人物可限定範圍',
    scopeSel: '僅作用於選取的 {n} 人',
    scopeSelSiblings: '作用於選取的 {n} 人及其子女',
    noSiblings: '這裡沒有可排序的兄弟姊妹',
    noCouples: '這裡沒有可排列的夫妻',
    refreshSel: '重新整理選取 {n} 人的版面'
  },
  media: {
    section: '影音與文獻',
    kinds: {
      audio: '錄音',
      video: '影片',
      pdf: '文獻'
    },
    add: '加入附件',
    addLong: '加入音訊、影片或 PDF',
    addHint: '錄音、影片片段與掃描的書信——音訊、影片或 PDF',
    emptyCta: '留下一段聲音、一段影像或一封書信',
    emptyHint: '音訊、影片或 PDF——也可以把檔案拖到這份檔案頁上',
    attachments: '附件',
    openNamed: '開啟 {title}',
    untitled: '未命名',
    play: '播放',
    pause: '暫停',
    pages: '{n} 頁',
    pageOne: '1 頁',
    position: '播放位置',
    missing: '檔案遺失',
    missingText: '此附件的檔案不在這台裝置上。',
    notShared: '未共享',
    notSharedText: '附件檔案保留在家譜主人處——只共享標題和備註。',
    cantPlay: '無法在此播放',
    cantPlayText: '此處不支援該檔案的格式，請改用其他應用程式開啟。',
    viewer: '媒體檢視器',
    prev: '上一個附件',
    next: '下一個附件',
    close: '關閉',
    edit: '編輯詳情',
    save: '儲存',
    cancel: '取消',
    delete: '刪除附件',
    openExternal: '用預設應用程式開啟',
    download: '下載',
    fieldTitle: '標題',
    fieldYear: '年份',
    yearPlaceholder: '例如 1962',
    fieldEvent: '故事事件',
    noEvent: '無',
    fieldNote: '備註',
    badYear: '年份必須是數字。',
    keysPlayer:
      '空白鍵 播放/暫停 · ← → 快轉倒轉 5 秒（Shift：15 秒）· Page Up/Down：上一個/下一個 · Esc 關閉',
    keysPdf: 'Page Up/Down：上一個/下一個 · Esc 關閉',
    confirmDelete: {
      title: '刪除此附件？',
      text: '「{title}」將從{name}的檔案頁中移除。',
      ok: '刪除'
    },
    deleted: '已刪除「{title}」',
    addedOne: '已加入 1 個檔案',
    addedMany: '已加入 {n} 個檔案',
    tooLarge: '檔案太大——上限為 {size}。',
    unsupported: '無法加入這類檔案。',
    failed: '無法加入該檔案。',
    dropUnsupported: '只能加入音訊、影片和 PDF 檔案。',
    dropHere: '放開即可加入{name}的檔案頁',
    dropKinds: '音訊、影片或 PDF'
  },
  nameGen: {
    dice: '推薦名字',
    title: '名字產生器',
    close: '關閉',
    source: '取名風格',
    ownTags: '推薦標籤',
    otherTags: '其他標籤',
    cultures: '文化',
    tagOption: '{label}（{n}）',
    blendNote: '從 {n} 個名字中學習，並融合{culture}風格。',
    useName: '使用「{name}」',
    empty: '沒有產生名字，換個來源試試。',
    reroll: '重新產生',
    surnameFrom: {
      patronym: '姓氏取自父親的名字',
      parent: '姓氏隨父母',
      tag: '該標籤最常見的姓氏',
      generated: '自動產生的姓氏'
    },
    corpus: {
      english: '英格蘭與盎格魯-撒克遜',
      norse: '北歐',
      roman: '古羅馬',
      slavic: '斯拉夫',
      celtic: '凱爾特',
      elvish: '奇幻（精靈）',
      dwarven: '矮人與獸人',
      japanese: '日本',
      chinese: '中文（拼音）'
    }
  },
  // a11y:begin
  a11y: {
    shell: {
      skipToContent: '跳到主要內容'
    },
    settings: {
      singleKey: '單鍵快捷鍵',
      singleKeyHint:
        '僅用單一字母、數字或符號的快捷鍵（如 T、Q、E 或 1–6）可以關閉，以免與語音輸入或螢幕閱讀器衝突。Ctrl/Alt 組合鍵、Esc 與方向鍵仍然有效。'
    },
    export: {
      preview: '匯出預覽',
      width: '寬度（像素）',
      height: '高度（像素）',
      filename: '檔案名稱'
    },
    billing: {
      interval: '計費週期',
      included: '包含',
      notIncluded: '不包含'
    },
    account: {
      menu: '帳戶'
    },
    user: {
      avatarColour: '頭像顏色 {n}'
    },
    projects: {
      filter: '篩選專案',
      sortBy: '專案排序方式',
      view: '版面配置',
      colourAuto: '自動顏色',
      colourN: '顏色 {n}'
    },
    auth: {
      mode: '登入或建立帳戶',
      working: '處理中…'
    },
    directory: {
      addToGroup: '將 {name} 加入群組',
      chooseGroup: '選擇群組…'
    },
    scenes: {
      rename: '場景名稱'
    },
    palette: {
      title: '跳轉到某人',
      results: '符合的人物',
      count: '{n} 個結果'
    },
    chronicle: {
      jump: '跳轉到該日期',
      kind: '事件類型'
    },
    relTypes: {
      name: '類型名稱',
      weight: '結構權重（排斥到結構）'
    },
    quiz: {
      correctAnswer: '正確答案',
      yourAnswer: '你的答案（錯誤）'
    },
    kinship: {
      filter: '按親屬類型篩選'
    },
    time: {
      group: '時間旅行',
      year: '年份',
      startYear: '起始年份'
    },
    personForm: {
      sections: '表單分區',
      reorder: '重新排序 {name}（上、下方向鍵）',
      moved: '{name} 已移到第 {pos} 位（共 {n} 項）'
    },
    profile: {
      openPortrait: '查看肖像',
      photoN: '第 {n} 張照片，共 {total} 張 {role}',
      photoViewer: '照片檢視器'
    },
    rels: {
      typeFilter: '按關係類型篩選',
      sortedAsc: '{column}，升序',
      sortedDesc: '{column}，降序'
    },
    people: {
      sortBy: '排序方式',
      stage: '人物輪播。使用方向鍵瀏覽，按 Enter 開啟。',
      stagePosition: '清單中的位置',
      jumpToLetter: '跳轉到字母',
      boardMoveHint: '按 Enter 開啟。使用方向鍵移動此卡片。',
      zoomToGroup: '縮放到分組 {group}（{n}）'
    },
    sheet: {
      formulaBar: '儲存格內容',
      renameColumn: '欄名稱',
      editCell: '編輯 {name} 的 {col}',
      cellMenu: '儲存格操作',
      widen: '加寬此欄',
      narrow: '收窄此欄'
    },
    style: {
      chapters: '樣式章節'
    },
    browse: {
      tree: '共 {n} 人的家譜。選擇一個人查看其關係。'
    },
    home: {
      skip: '跳到頁面內容',
      sections: '頁面欄目',
      galleryFilter: '篩選社群家譜',
      viewTabs: '檢視',
      pauseDemo: '暫停自動示範'
    },
    graph: {
      canvasLabel: '家族關係圖',
      altLabel: '家族關係圖的文字清單',
      altSummary:
        '共 {count} 人。方向鍵平移檢視，按住 Shift 步幅更大。Alt 加方向鍵移動所選人物。Ctrl 加方向鍵跳到該方向上最近的人。Enter 開啟檔案，空白鍵將目前人物加入或移出選取，Esc 清除選取。加號、減號、0 和 Home 用於縮放與符合視窗；F 鍵聚焦所選人物；方括號或 Page Up、Page Down 在人物之間移動；按住 W 開啟操作輪盤（單鍵快速鍵可在設定中關閉）。Tab 鍵離開畫布。',
      altNoSelection: '未選取任何人。',
      altSelected: '已選取：{names}。',
      altOpenDirectory: '開啟人物目錄',
      altTruncated: '顯示 {total} 人中的前 {shown} 人，依出生先後排列。開啟人物目錄檢視全部。',
      altParents: '父母：{names}',
      altPartners: '配偶：{names}',
      altChildren: '子女：{n}',
      altDynamics: '動態鏡頭已開啟：關係與人物依感情從冷（負）到暖（正）著色。',
      born: '生於',
      died: '卒於',
      focusNode: '{name}，第 {index} 位，共 {total} 位',
      noPeople: '沒有可選取的人。',
      nobodyThatWay: '該方向上沒有人。',
      locked: '人物已鎖定。解鎖後才能移動。',
      nothingSelected: '請先選取一個人。',
      moved: '已移動 {name}',
      movedMany: '已移動 {count} 人',
      selected: '已選取 {name}',
      selectedAdd: '已將 {name} 加入選取',
      deselected: '已將 {name} 移出選取',
      wheelLabel: '操作輪盤。用方向鍵選擇編輯模式；按 Enter 或放開按鍵即可套用。',
      wcfgDirections: '輪盤方向',
      actionPane: '所選內容的操作',
      dynamicsRamp: '感情色帶：從冷（負）到暖（正）'
    },
    graph3d: {
      canvasLabel: '三維家族關係圖',
      altSummary:
        '三維檢視中共 {count} 人。左右方向鍵環繞相機（按住 Shift 轉動幅度更大）；上下方向鍵拉近或拉遠。F 取景所有人，R 切換自動旋轉，G 切換世代分層，? 開啟說明（單鍵快速鍵可在設定中關閉）。Tab 鍵離開畫布。'
    },
    groups: {
      canvasLabel: '分組畫布',
      altLabel: '分組及其成員的文字清單',
      altSummary:
        '專案中有 {groups} 個分組、{people} 人。方向鍵平移畫布（按住 Shift 步幅更大）；加號、減號縮放，0 符合全部。Tab 鍵離開畫布。無需拖曳，可使用下方表單把人物加入分組。',
      chipHint: '拖到分組上，或按 Enter 選擇分組',
      colorSwatch: '顏色 {color}',
      addButton: '加入',
      genderUnknown: '性別未記錄',
      added: '已將 {name} 加入 {group}',
      addPerson: '要加入的人物',
      choosePerson: '選擇人物',
      chooseGroup: '選擇分組',
      memberCount: '{n} 名成員',
      hiddenGroup: '已隱藏',
      moreMembers: '另有 {n} 名成員未在此列出',
      altOverflow: '有 {n} 名成員未列出。完整名單請查看人物目錄。'
    },
    timeline: {
      canvasLabel: '時間線畫布。方向鍵平移，加減號縮放，方括號逐個切換人物，Enter 開啟資料。',
      altLabel: '時間線文字版',
      summary:
        '時間線上有 {people} 位人物、{couples} 段婚姻、{families} 個有子女的家庭、{eras} 個時代和 {events} 個事件。',
      keysHelp:
        '焦點在時間線上時：方向鍵平移（按住 Shift 步幅更大），加號、減號和 0 用於縮放與符合視窗，[ 和 ] 依出生年份選擇上一位或下一位人物，Enter 開啟其資料，Alt+Shift+方向鍵將所選人物提前或延後一年。',
      openDirectory: '開啟名錄（完整人物清單）',
      livesHeading: '人物（依出生年份）',
      living: '在世',
      more: '……還有 {n} 位。開啟名錄查看全部。',
      erasHeading: '時代',
      eventsHeading: '事件',
      lifeSelected: '{name}，{span}',
      marriageDialog: '編輯婚姻：{names}',
      marriageStatus: '婚姻狀態',
      linkDialog: '選擇這兩位人物之間的關係'
    },
    map: {
      canvasLabel:
        '地圖畫布。方向鍵平移視圖或微調所選物件，Page Up 和 Page Down 選擇上一個或下一個地物或人物，Enter 開啟檢視器。',
      altLabel: '地圖文字版',
      summary: '{name}：{features} 個地物、{people} 位已放置的人物，目前顯示 {year} 年。',
      keysHelp:
        '在下方選擇一項，或在地圖上按 Page Down / Page Up 來選擇。方向鍵平移視圖，或移動所選項目。Enter 開啟其檢視器。',
      more: '……還有 {n} 項。使用尋找（Ctrl+F）存取其餘項目。',
      selected: '已選擇 {name}',
      contextMenu: '地圖操作',
      inspectorLabel: '檢視器',
      keysPan: '平移視圖（未選擇物件時）',
      keysSelect: '選擇上一個 / 下一個項目',
      keysInspector: '開啟所選項目的檢視器',
      singleKeyNote: '如果單字母快速鍵與語音輸入或輔助技術衝突，可在「設定 → 一般」中將其關閉。',
      notAlive: '該年份尚未出生或已去世',
      placePerson: '{name}：放置到地圖上',
      flyToPerson: '{name}：已在地圖上，前往',
      stopYear: '第 {n} 站年份',
      stopNote: '第 {n} 站備註',
      swatch: '顏色 {color}',
      toolsLabel: '地圖工具',
      yearValue: '{year} 年'
    },
    character: {
      stageLabel: '角色預覽：{name}，{style}風格',
      untitled: '未命名造型',
      stage3d: '3D 角色預覽。請使用旁邊的控制項修改造型。',
      cardLabel: '{name}，角色卡，{style}風格',
      stylesLabel: '美術風格',
      inspectorTabs: '檢視器分區',
      wardrobe: '衣櫥部件',
      locked: '已鎖定',
      preset: '配色預設 {n}',
      swatch: '顏色 {color}'
    }
  }
  // a11y:end
}
