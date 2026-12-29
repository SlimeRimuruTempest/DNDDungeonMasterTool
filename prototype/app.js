(function () {
      const Core = window.DNDCore;
      const signed = Core.signed;
      const clampInt = Core.clampInt;
      const STORAGE_KEY = 'dnd_console_campaigns_v1';
      const PROFILE_KEY = 'dnd_console_profile_v1';
      const PL_PROFILE_KEY = 'dnd_console_profile_pl_v1';
      const appRole = new URLSearchParams(window.location.search).get('role') === 'pl' ? 'pl' : 'dm';
      const isDM = appRole === 'dm';
      const CHARACTERS_KEY = 'dnd_console_characters_v1';
      const SESSIONS_KEY = 'dnd_console_sessions_v1';
      const NOTES_KEY = 'dnd_console_notes_v1';
      const ENCOUNTERS_KEY = 'dnd_console_encounters_v1';

      const safeStore = Core.createSafeStore(window.localStorage, (message) => showToast(message, 4800));

      const MEDIA_DB_NAME = 'dnd_console_media_v1';
      const MEDIA_STORE_NAME = 'images';
      let mediaDbPromise = null;

      function openMediaDb() {
        if (mediaDbPromise) return mediaDbPromise;
        mediaDbPromise = new Promise((resolve, reject) => {
          if (!window.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
          let req;
          try { req = indexedDB.open(MEDIA_DB_NAME, 1); } catch (e) { reject(e); return; }
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) db.createObjectStore(MEDIA_STORE_NAME);
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('IndexedDB 打开失败'));
          req.onblocked = () => reject(new Error('IndexedDB 被占用'));
        });
        mediaDbPromise.catch(() => { mediaDbPromise = null; });
        return mediaDbPromise;
      }

      function mediaRequest(mode, action) {
        return openMediaDb().then((db) => new Promise((resolve, reject) => {
          let tx;
          try {
            tx = db.transaction(MEDIA_STORE_NAME, mode);
          } catch (e) { reject(e); return; }
          const req = action(tx.objectStore(MEDIA_STORE_NAME));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = () => reject(tx.error || new Error('IndexedDB 操作失败'));
          tx.onabort = () => reject(tx.error || new Error('IndexedDB 操作中止'));
        }));
      }

      function mediaPut(id, dataUrl) {
        return mediaRequest('readwrite', (os) => os.put(dataUrl, id)).then(() => true);
      }

      function mediaGet(id) {
        return mediaRequest('readonly', (os) => os.get(id)).then((value) => value || '');
      }

      function mediaDelete(id) {
        return mediaRequest('readwrite', (os) => os.delete(id)).then(() => true);
      }

      const RULE_LABELS = {
        'dnd5e-2014': 'D&D 5E 2014',
        'dnd5e-2024': 'D&D 5E 2024（5R）'
      };

      const RULES_DATA = [
        { title: '属性与调整值', tag: '基础', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '六项属性为力量、敏捷、体质、智力、感知、魅力。调整值 = floor((属性值 - 10) / 2)。', example: '属性 16 → 调整值 +3；属性 8 → 调整值 -1。' },
        { title: '熟练加值', tag: '基础', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '熟练加值由角色等级决定：1–4 级 +2，5–8 级 +3，9–12 级 +4，13–16 级 +5，17–20 级 +6。', example: '5 级角色使用熟练技能时加 +3。' },
        { title: '属性检定', tag: '检定', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '掷 d20 + 相关属性调整值 + 可能有的熟练/加值，结果大于等于 DC 即成功。自然 20 / 自然 1 只对攻击检定有自动命中/失手规则，不等于属性检定自动成功/失败。', example: 'DC 15 的察觉检定：d20 + 感知调整值 + 熟练加值。' },
        { title: '优势与劣势', tag: '检定', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '优势掷两个 d20 取高，劣势取低。同时存在优势与劣势时互相抵消，只掷一个 d20。', example: '隐匿检定有优势：掷 2d20 取较高值。' },
        { title: '被动察觉', tag: '检定', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '被动察觉 = 10 + 感知（察觉）调整值。用于 DM 不想公开掷骰时判断角色是否注意到事物。', example: '感知 +3、察觉熟练 +2 → 被动察觉 15。' },
        { title: '攻击检定', tag: '战斗', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '近战或远程攻击：d20 + 属性调整值 + 熟练加值（若熟练）。结果大于等于目标 AC 命中，然后掷伤害骰。', example: 'd20 + 5 对抗 AC 15，掷出 10 即命中。' },
        { title: '豁免检定', tag: '检定', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '面对法术或危险效果时掷对应属性豁免：d20 + 属性调整值（若熟练则加熟练加值）。', example: '敏捷豁免 DC 14，d20 + 敏捷调整值。' },
        { title: '常用动作', tag: '战斗', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '攻击、施法、冲刺、撤离、闪避、协助、躲藏、准备、搜索、使用物品。冲刺使本回合移动力翻倍；闪避使针对你的攻击有劣势。', example: '角色用动作闪避后，敌人攻击其有劣势。' },
        { title: '附赠动作', tag: '战斗', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '附赠动作不是每个角色每回合都有，必须由职业能力、法术或特性明确提供；每回合最多一个。', example: '游荡者的灵巧动作可以使用附赠动作。' },
        { title: '反应与借机攻击', tag: '战斗', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '每轮一个反应。当敌人离开你的近战触及且没有使用撤离动作时，你可以用反应进行借机攻击。', example: '敌人从相邻格离开 → 触发借机攻击。' },
        { title: '死亡豁免', tag: '生命', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '角色 HP 为 0 时陷入失能并开始掷死亡豁免。累计 3 次成功稳定，3 次失败死亡；受到伤害会记录失败，暴击记 2 次。', example: 'HP 0 时每回合掷 d20：10 以上成功。' },
        { title: '短休与长休', tag: '恢复', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '短休约 1 小时，可花生命骰恢复 HP；长休约 8 小时，恢复全部 HP 和生命骰上限的一半。', example: '短休花费 1 个生命骰：d8 + 体质调整值。' },
        { title: '常用状态：倒地', tag: '状态', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '倒地的角色只能爬行移动，攻击有劣势；5 尺内攻击倒地者有优势，超过 5 尺有劣势。站起需要消耗一半移动力。', example: '近战攻击倒地目标：攻击有优势。' },
        { title: '常用状态：恐慌 / 中毒 / 目盲', tag: '状态', editions: ['dnd5e-2014', 'dnd5e-2024'], body: '恐慌：无法向恐惧源靠近，攻击与检定有劣势。中毒：攻击与检定有劣势。目盲：看不见，攻击有劣势，敌人攻击其有优势。', example: '目盲状态下搜索和远程攻击会受影响。' },
        { title: '2024：起源专长', tag: '5R 变化', editions: ['dnd5e-2024'], body: '2024 版角色在建立背景时选择起源专长，常与属性提升绑定。', example: '选择「警觉」起源专长获得先攻加值。' },
        { title: '2024：武器精通', tag: '5R 变化', editions: ['dnd5e-2024'], body: '2024 版中具有武器精通特性的职业可以掌握武器精通属性，例如推撞、削弱、劈砍等。', example: '使用长剑的 Sap 精通削弱目标下一次攻击。' },
        { title: '2024：药水使用', tag: '5R 变化', editions: ['dnd5e-2024'], body: '2024 版规则允许角色以附赠动作使用治疗药水，部分职业或专长会进一步扩展。', example: '战斗中喝治疗药水可作为附赠动作。' }
      ];

      const SKILL_DEFS = [
        { key: 'athletics', name: '运动', ability: 'str', group: '力量系' },
        { key: 'acrobatics', name: '特技', ability: 'dex', group: '敏捷系' },
        { key: 'sleightOfHand', name: '巧手', ability: 'dex', group: '敏捷系' },
        { key: 'stealth', name: '隐匿', ability: 'dex', group: '敏捷系' },
        { key: 'investigation', name: '调查', ability: 'int', group: '智力系' },
        { key: 'arcana', name: '奥秘', ability: 'int', group: '智力系' },
        { key: 'history', name: '历史', ability: 'int', group: '智力系' },
        { key: 'nature', name: '自然', ability: 'int', group: '智力系' },
        { key: 'religion', name: '宗教', ability: 'int', group: '智力系' },
        { key: 'perception', name: '察觉', ability: 'wis', group: '感知系' },
        { key: 'insight', name: '洞悉', ability: 'wis', group: '感知系' },
        { key: 'animalHandling', name: '驯养', ability: 'wis', group: '感知系' },
        { key: 'medicine', name: '医疗', ability: 'wis', group: '感知系' },
        { key: 'survival', name: '生存', ability: 'wis', group: '感知系' },
        { key: 'persuasion', name: '说服', ability: 'cha', group: '魅力系' },
        { key: 'deception', name: '欺诈', ability: 'cha', group: '魅力系' },
        { key: 'intimidation', name: '威吓', ability: 'cha', group: '魅力系' },
        { key: 'performance', name: '表演', ability: 'cha', group: '魅力系' }
      ];

      const SKILL_GROUPS = ['力量系', '敏捷系', '智力系', '感知系', '魅力系'];

      const views = {
        home: document.getElementById('homeView'),
        create: document.getElementById('createView'),
        detail: document.getElementById('detailView'),
        campaign: document.getElementById('campaignView'),
        character: document.getElementById('characterView'),
        notes: document.getElementById('notesView'),
        rules: document.getElementById('rulesView'),
        combat: document.getElementById('combatView')
      };

      const navHome = document.getElementById('navHome');
      const navCreate = document.getElementById('navCreate');
      const newCampaignBtn = document.getElementById('newCampaignBtn');
      const closeCreate = document.getElementById('closeCreate');
      const backBtn = document.getElementById('backBtn');
      const nextBtn = document.getElementById('nextBtn');
      const wizardTitle = document.getElementById('wizardTitle');
      const wizardSub = document.getElementById('wizardSub');
      const campaignName = document.getElementById('campaignName');
      const campaignBackground = document.getElementById('campaignBackground');
      const nameError = document.getElementById('nameError');
      const rulesError = document.getElementById('rulesError');
      const previewTitle = document.getElementById('previewTitle');
      const previewRules = document.getElementById('previewRules');
      const previewStory = document.getElementById('previewStory');
      const progress1 = document.getElementById('progress1');
      const progress2 = document.getElementById('progress2');
      const progress3 = document.getElementById('progress3');
      const recentCampaigns = document.getElementById('recentCampaigns');
      const recentGrid = document.getElementById('recentGrid');
      const campaignGrid = document.getElementById('campaignGrid');
      const detailEmpty = document.getElementById('detailEmpty');
      const storyModal = document.getElementById('storyModal');
      const storyModalTitle = document.getElementById('storyModalTitle');
      const storyModalRules = document.getElementById('storyModalRules');
      const storyModalTime = document.getElementById('storyModalTime');
      const storyModalText = document.getElementById('storyModalText');
      const storyClose = document.getElementById('storyClose');
      const detailBackHome = document.getElementById('detailBackHome');
      const detailCreateAnother = document.getElementById('detailCreateAnother');
      const campaignBackBtn = document.getElementById('campaignBackBtn');
      const campaignRulePill = document.getElementById('campaignRulePill');
      const campaignTitle = document.getElementById('campaignTitle');
      const campaignIntro = document.getElementById('campaignIntro');
      const campaignStoryText = document.getElementById('campaignStoryText');
      const campaignNewCharacterBtn = document.getElementById('campaignNewCharacterBtn');
      const campaignHostAvatar = document.getElementById('campaignHostAvatar');
      const campaignHostName = document.getElementById('campaignHostName');
      const campaignAddLocationBtn = document.getElementById('campaignAddLocationBtn');
      const campaignLocationEditor = document.getElementById('campaignLocationEditor');
      const campaignLocationInput = document.getElementById('campaignLocationInput');
      const campaignLocationConfirmBtn = document.getElementById('campaignLocationConfirmBtn');
      const campaignLocationCancelBtn = document.getElementById('campaignLocationCancelBtn');
      const campaignInviteBtn = document.getElementById('campaignInviteBtn');
      const campaignNotesBtn = document.getElementById('campaignNotesBtn');
      const partyEmpty = document.getElementById('partyEmpty');
      const partyGrid = document.getElementById('partyGrid');
      const characterBackBtn = document.getElementById('characterBackBtn');
      const characterKicker = document.getElementById('characterKicker');
      const characterPageTitle = document.getElementById('characterPageTitle');
      const characterRulePill = document.getElementById('characterRulePill');
      const characterSaveBtn = document.getElementById('characterSaveBtn');
      const sheetPortrait = document.getElementById('sheetPortrait');
      const sheetPortraitInitial = document.getElementById('sheetPortraitInitial');
      const sheetPortraitImg = document.getElementById('sheetPortraitImg');
      const charImagePickBtn = document.getElementById('charImagePickBtn');
      const charImageRemoveBtn = document.getElementById('charImageRemoveBtn');
      const charImageInput = document.getElementById('charImageInput');
      const sheetRuleBadge = document.getElementById('sheetRuleBadge');
      const charName = document.getElementById('charName');
      const charPlayer = document.getElementById('charPlayer');
      const charRace = document.getElementById('charRace');
      const charGender = document.getElementById('charGender');
      const charAlignment = document.getElementById('charAlignment');
      const charClass = document.getElementById('charClass');
      const charSubclass = document.getElementById('charSubclass');
      const charDeity = document.getElementById('charDeity');
      const charLevel = document.getElementById('charLevel');
      const charStr = document.getElementById('charStr');
      const charDex = document.getElementById('charDex');
      const charCon = document.getElementById('charCon');
      const charInt = document.getElementById('charInt');
      const charWis = document.getElementById('charWis');
      const charCha = document.getElementById('charCha');
      const modStr = document.getElementById('modStr');
      const modDex = document.getElementById('modDex');
      const modCon = document.getElementById('modCon');
      const modInt = document.getElementById('modInt');
      const modWis = document.getElementById('modWis');
      const modCha = document.getElementById('modCha');
      const charAc = document.getElementById('charAc');
      const charSpeed = document.getElementById('charSpeed');
      const sheetInitiative = document.getElementById('sheetInitiative');
      const charCurrentHp = document.getElementById('charCurrentHp');
      const charMaxHp = document.getElementById('charMaxHp');
      const sheetHpBar = document.getElementById('sheetHpBar');
      const charEquipmentTable = document.getElementById('charEquipmentTable');
      const charSkillGroups = document.getElementById('charSkillGroups');
      const charTools = document.getElementById('charTools');
      const charRaceFeatures = document.getElementById('charRaceFeatures');
      const charClassFeatures = document.getElementById('charClassFeatures');
      const charFeatFeatures = document.getElementById('charFeatFeatures');
      const charFeatures = document.getElementById('charFeatures');
      const charPersonality = document.getElementById('charPersonality');
      const charIdeals = document.getElementById('charIdeals');
      const charBonds = document.getElementById('charBonds');
      const charFlaws = document.getElementById('charFlaws');
      const charBackground = document.getElementById('charBackground');
      const charNotes = document.getElementById('charNotes');
      const notesSaveHint = document.getElementById('notesSaveHint');
      const charTabBackground = document.getElementById('charTabBackground');
      const charTabNotes = document.getElementById('charTabNotes');
      const sessionTimeline = document.getElementById('sessionTimeline');
      const sessionModal = document.getElementById('sessionModal');
      const sessionModalTitle = document.getElementById('sessionModalTitle');
      const sessionTimeInput = document.getElementById('sessionTimeInput');
      const sessionLocationInput = document.getElementById('sessionLocationInput');
      const sessionTitleInput = document.getElementById('sessionTitleInput');
      const sessionNoteInput = document.getElementById('sessionNoteInput');
      const sessionDeleteBtn = document.getElementById('sessionDeleteBtn');
      const sessionCloseBtn = document.getElementById('sessionCloseBtn');
      const sessionCancelBtn = document.getElementById('sessionCancelBtn');
      const sessionSaveBtn = document.getElementById('sessionSaveBtn');
      const sessionOpenNotesBtn = document.getElementById('sessionOpenNotesBtn');
      const sessionCombatBtn = document.getElementById('sessionCombatBtn');
      const notesBackBtn = document.getElementById('notesBackBtn');
      const notesCampaignPill = document.getElementById('notesCampaignPill');
      const notesOverviewCount = document.getElementById('notesOverviewCount');
      const notesOverviewList = document.getElementById('notesOverviewList');
      const notesPanelKicker = document.getElementById('notesPanelKicker');
      const notesPanelTitle = document.getElementById('notesPanelTitle');
      const notesPanelSub = document.getElementById('notesPanelSub');
      const notesDraftBtn = document.getElementById('notesDraftBtn');
      const notesSaveBtn = document.getElementById('notesSaveBtn');
      const notesStatusBadge = document.getElementById('notesStatusBadge');
      const notesEditor = document.getElementById('notesEditor');
      const notesSaveStatus = document.getElementById('notesSaveStatus');
      const notesWordCount = document.getElementById('notesWordCount');
      const accountBtn = document.getElementById('accountBtn');
      const accountPopover = document.getElementById('accountPopover');
      const accountNameInput = document.getElementById('accountNameInput');
      const accountSaveBtn = document.getElementById('accountSaveBtn');
      const accountNameText = document.getElementById('accountNameText');
      const accountAvatarLarge = document.getElementById('accountAvatarLarge');
      const accountRoleText = document.querySelector('.account-role');
      const avatarInitial = document.getElementById('avatarInitial');
      const clockText = document.getElementById('clockText');
      const toast = document.getElementById('toast');
      const roleBadge = document.getElementById('roleBadge');
      const homeTitle = document.getElementById('homeTitle');
      const plHomeEmpty = document.getElementById('plHomeEmpty');
      const detailHeading = document.querySelector('.detail-heading');
      const detailKicker = document.querySelector('.detail-kicker');
      const navRules = document.getElementById('navRules');
      const campaignFilterActive = document.getElementById('campaignFilterActive');
      const campaignFilterArchived = document.getElementById('campaignFilterArchived');
      const exportBackupBtn = document.getElementById('exportBackupBtn');
      const importBackupBtn = document.getElementById('importBackupBtn');
      const importBackupInput = document.getElementById('importBackupInput');
      const campaignSettingsBtn = document.getElementById('campaignSettingsBtn');
      const settingsModal = document.getElementById('settingsModal');
      const settingsName = document.getElementById('settingsName');
      const settingsRules = document.getElementById('settingsRules');
      const settingsBackground = document.getElementById('settingsBackground');
      const settingsArchiveBtn = document.getElementById('settingsArchiveBtn');
      const settingsDeleteBtn = document.getElementById('settingsDeleteBtn');
      const settingsSaveBtn = document.getElementById('settingsSaveBtn');
      const settingsCloseBtn = document.getElementById('settingsCloseBtn');
      const settingsCancelBtn = document.getElementById('settingsCancelBtn');
      const charExportBtn = document.getElementById('charExportBtn');
      const charImportBtn = document.getElementById('charImportBtn');
      const charImportInput = document.getElementById('charImportInput');
      const sessionLogInput = document.getElementById('sessionLogInput');
      const sessionRecapInput = document.getElementById('sessionRecapInput');
      const encyclopediaStats = document.getElementById('encyclopediaStats');
      const encyclopediaSourceTabs = document.getElementById('encyclopediaSourceTabs');
      const encyclopediaCategoryList = document.getElementById('encyclopediaCategoryList');
      const encyclopediaResultCount = document.getElementById('encyclopediaResultCount');
      const encyclopediaReaderEmpty = document.getElementById('encyclopediaReaderEmpty');
      const encyclopediaArticle = document.getElementById('encyclopediaArticle');
      const encyclopediaArticleSource = document.getElementById('encyclopediaArticleSource');
      const encyclopediaArticleCategory = document.getElementById('encyclopediaArticleCategory');
      const encyclopediaArticleMeta = document.getElementById('encyclopediaArticleMeta');
      const encyclopediaArticleTitle = document.getElementById('encyclopediaArticleTitle');
      const encyclopediaArticleBody = document.getElementById('encyclopediaArticleBody');
      const encyclopediaArticleExtra = document.getElementById('encyclopediaArticleExtra');
      const encyclopediaShell = document.getElementById('encyclopediaShell');
      const encyclopediaNavHead = document.getElementById('encyclopediaNavHead');
      const encyclopediaFrame = document.getElementById('encyclopediaFrame');
      const libraryUserActions = document.getElementById('libraryUserActions');
      const libraryNewFolderBtn = document.getElementById('libraryNewFolderBtn');
      const libraryImportBtn = document.getElementById('libraryImportBtn');
      const libraryRenameBtn = document.getElementById('libraryRenameBtn');
      const libraryDeleteBtn = document.getElementById('libraryDeleteBtn');
      const libraryImportInput = document.getElementById('libraryImportInput');
      const rulesSearchInput = document.getElementById('rulesSearchInput');
      const rulesList = document.getElementById('rulesList');
      const rulesEmpty = document.getElementById('rulesEmpty');
      const encyclopediaLanguageSelect = document.getElementById('encyclopediaLanguageSelect');
      const encyclopediaBuwuVersionSelect = document.getElementById('encyclopediaBuwuVersionSelect');
      const combatCampaignPill = document.getElementById('combatCampaignPill');
      const combatBackBtn = document.getElementById('combatBackBtn');
      const encounterSelect = document.getElementById('encounterSelect');
      const encounterNewBtn = document.getElementById('encounterNewBtn');
      const encounterDeleteBtn = document.getElementById('encounterDeleteBtn');
      const combatRoundInfo = document.getElementById('combatRoundInfo');
      const encounterNextTurnBtn = document.getElementById('encounterNextTurnBtn');
      const encounterRollInitBtn = document.getElementById('encounterRollInitBtn');
      const combatantForm = document.getElementById('combatantForm');
      const combatantNameInput = document.getElementById('combatantNameInput');
      const combatantInitInput = document.getElementById('combatantInitInput');
      const combatantHpInput = document.getElementById('combatantHpInput');
      const combatantAcInput = document.getElementById('combatantAcInput');
      const combatantList = document.getElementById('combatantList');
      const combatantEmpty = document.getElementById('combatantEmpty');
      const diceButtons = document.getElementById('diceButtons');
      const diceModifierInput = document.getElementById('diceModifierInput');
      const diceRollBtn = document.getElementById('diceRollBtn');
      const diceResult = document.getElementById('diceResult');
      const combatLog = document.getElementById('combatLog');

      let currentView = 'home';
      let step = 1;
      let selectedRules = '';
      let toastTimer = null;
      let currentCampaignId = null;
      let currentCampaign = null;
      let currentCharacterId = null;
      let currentCharacterImage = '';
      let currentSkillState = {};
      let currentFeatureDetails = [];
      let currentEquipment = [];
      let currentSessionId = null;
      let characterReadOnly = false;
      let notesAutosaveTimer = null;
      let notesActiveType = 'global';
      let notesSelectedSessionId = null;
      let campaignFilter = 'active';
      let rulesEdition = 'all';
      let rulesQuery = '';
      let encyclopediaLanguage = 'zh';
      let buwuVersion = 'dnd5e-2014';
      let encyclopediaSource = 'buwu';
      let encyclopediaCategory = 'all';
      let encyclopediaSelectedId = null;
      let encyclopediaRequestId = 0;
      const encyclopediaPageCache = {};
      const buwuExpanded = {};
      let buwuSelectedPath = null;
      let userLibraryNodes = null;
      let userLibraryFolderId = null;
      let userLibrarySelectedId = null;
      let userLibraryDbPromise = null;
      let currentEncounterId = null;
      let currentCombatSessionId = null;
      let instantNoteDrafts = {};
      let combatLogLines = [];
      let currentDiceSides = 20;

      function readCampaigns() {
        return safeStore.readArray(STORAGE_KEY, '战役');
      }

      function writeCampaigns(list) {
        return safeStore.write(STORAGE_KEY, list, '战役');
      }

      function getProfileKey() {
        return isDM ? PROFILE_KEY : PL_PROFILE_KEY;
      }

      function storedProfileName(key, fallback) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) return fallback;
          const data = JSON.parse(raw);
          return (data && data.name) || fallback;
        } catch (e) {
          return fallback;
        }
      }

      function readProfile() {
        const fallback = isDM ? '巡天流星' : '巡星';
        return { name: storedProfileName(getProfileKey(), fallback) };
      }

      function writeProfile(profile) {
        try { localStorage.setItem(getProfileKey(), JSON.stringify(profile)); } catch (e) {}
      }

      function getDmName() {
        return storedProfileName(PROFILE_KEY, '巡天流星');
      }

      function getCurrentPlayerName() {
        return (readProfile().name || '巡星').trim();
      }

      function canEditCharacter(character) {
        if (isDM) return true;
        if (!character) return false;
        return (character.playerName || '').trim() === getCurrentPlayerName();
      }

      function readCharacters() {
        return safeStore.readArray(CHARACTERS_KEY, '角色');
      }

      function writeCharacters(list) {
        return safeStore.write(CHARACTERS_KEY, list, '角色');
      }

      function readSessions() {
        return safeStore.readArray(SESSIONS_KEY, '会话');
      }

      function writeSessions(list) {
        return safeStore.write(SESSIONS_KEY, list, '会话');
      }

      function readNotesStore() {
        const data = safeStore.readObject(NOTES_KEY, '笔记', () => ({}));
        return {
          global: data.global && typeof data.global === 'object' ? data.global : {},
          session: data.session && typeof data.session === 'object' ? data.session : {}
        };
      }

      function writeNotesStore(notes) {
        return safeStore.write(NOTES_KEY, notes, '笔记');
      }

      function readEncounters() {
        return safeStore.readArray(ENCOUNTERS_KEY, '遭遇');
      }

      function writeEncounters(list) {
        return safeStore.write(ENCOUNTERS_KEY, list, '遭遇');
      }

      function showToast(message, duration) {
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('show'), duration || 2200);
      }

      function setView(name) {
        storyModal.hidden = true;
        currentView = name;
        document.body.classList.toggle('character-view-active', name === 'character');
        Object.keys(views).forEach((key) => {
          views[key].hidden = key !== name;
        });
        navHome.classList.toggle('active', name === 'home');
        navCreate.classList.toggle('active', name === 'create');
        navRules.classList.toggle('active', name === 'rules');
        if (name === 'home') {
          renderRecent();
        } else if (name === 'rules') {
          renderRulesPage();
        } else if (name === 'combat') {
          renderCombatPage();
        }
      }

      function setStep(nextStep) {
        step = nextStep;
        document.querySelectorAll('.step-panel').forEach((el) => {
          el.classList.toggle('active', Number(el.dataset.step) === step);
        });
        progress1.classList.toggle('active', step >= 1);
        progress2.classList.toggle('active', step >= 2);
        progress3.classList.toggle('active', step >= 3);
        backBtn.hidden = step === 1;
        nextBtn.textContent = step === 3 ? '创建战役' : '下一步';
        nameError.classList.remove('show');
        rulesError.classList.remove('show');

        if (step === 1) {
          wizardTitle.textContent = '为这场战役命名';
          wizardSub.textContent = '先给它一个名字，后续可以随时修改。';
          setTimeout(() => campaignName.focus(), 20);
        } else if (step === 2) {
          wizardTitle.textContent = '选择规则版本';
          wizardSub.textContent = '规则版本会影响后续角色、资料库与内容；当前只提供 D&D 5E 两个版本。';
        } else {
          wizardTitle.textContent = '写下背景故事';
          wizardSub.textContent = '世界、主要冲突、故事开端都可以放在这里，稍后还能补充。';
          setTimeout(() => campaignBackground.focus(), 20);
        }
      }

      function updatePreview() {
        const name = campaignName.value.trim();
        if (name) {
          previewTitle.textContent = name;
          previewTitle.classList.remove('placeholder');
        } else {
          previewTitle.textContent = '你的战役名称';
          previewTitle.classList.add('placeholder');
        }

        if (selectedRules) {
          previewRules.textContent = RULE_LABELS[selectedRules] || selectedRules;
        } else {
          previewRules.textContent = '尚未选择规则版本';
        }

        const story = campaignBackground.value.trim();
        if (story) {
          previewStory.textContent = story;
          previewStory.classList.remove('placeholder');
        } else {
          previewStory.textContent = '背景故事会显示在这里……';
          previewStory.classList.add('placeholder');
        }
      }

      function selectRules(value) {
        selectedRules = value;
        document.querySelectorAll('.rule-option').forEach((btn) => {
          const picked = btn.dataset.rules === value;
          btn.classList.toggle('selected', picked);
          btn.setAttribute('aria-checked', String(picked));
        });
        rulesError.classList.remove('show');
        updatePreview();
      }

      function openCreate() {
        if (!isDM) {
          showToast('仅 DM 可创建战役');
          return;
        }
        campaignName.value = '';
        campaignBackground.value = '';
        selectedRules = '';
        document.querySelectorAll('.rule-option').forEach((btn) => {
          btn.classList.remove('selected');
          btn.setAttribute('aria-checked', 'false');
        });
        updatePreview();
        setStep(1);
        setView('create');
      }

      function createCampaign() {
        const name = campaignName.value.trim();
        if (!name) {
          setStep(1);
          nameError.classList.add('show');
          showToast('请填写战役名称');
          return;
        }
        if (!selectedRules || !RULE_LABELS[selectedRules]) {
          setStep(2);
          rulesError.classList.add('show');
          showToast('请选择一个规则版本');
          return;
        }

        const campaigns = readCampaigns();
        const campaign = {
          id: 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
          name,
          rulesVersion: selectedRules,
          background: campaignBackground.value.trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          archivedAt: null
        };
        campaigns.unshift(campaign);
        if (!writeCampaigns(campaigns)) return;
        currentCampaignId = campaign.id;
        openDetail(campaign);
        showToast('战役已创建');
      }

      function formatTime(iso) {
        try {
          const d = new Date(iso);
          return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
        } catch (e) { return ''; }
      }

      function openDetail(campaign) {
        if (!campaign) return;
        currentCampaignId = campaign.id;
        renderCampaignCards();
        setView('detail');
      }

      function renderCampaignCards() {
        const allCampaigns = readCampaigns();
        const campaigns = allCampaigns.filter((c) => campaignFilter === 'archived' ? !!c.archivedAt : !c.archivedAt);
        campaignGrid.innerHTML = '';
        detailEmpty.hidden = campaigns.length > 0;
        detailEmpty.textContent = campaignFilter === 'archived'
          ? '还没有归档的战役。'
          : '还没有战役。点击「再创建一个战役」开始。';
        campaignFilterActive.classList.toggle('active', campaignFilter === 'active');
        campaignFilterArchived.classList.toggle('active', campaignFilter === 'archived');
        campaigns.forEach((campaign) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'campaign-card';
          if (campaign.id === currentCampaignId) card.classList.add('is-current');

          const kicker = document.createElement('div');
          kicker.className = 'campaign-card-kicker';
          kicker.textContent = '战役已创建 · 测试预览';

          const name = document.createElement('div');
          name.className = 'campaign-card-name';
          name.textContent = campaign.name;
          name.title = campaign.name;

          const badges = document.createElement('div');
          badges.className = 'campaign-card-badges';
          const rules = document.createElement('span');
          rules.className = 'detail-badge';
          rules.textContent = RULE_LABELS[campaign.rulesVersion] || campaign.rulesVersion;
          const time = document.createElement('span');
          time.className = 'detail-badge';
          time.textContent = campaign.createdAt ? ('创建于 ' + formatTime(campaign.createdAt)) : '刚刚创建';
          badges.appendChild(rules);
          badges.appendChild(time);
          if (campaign.archivedAt) {
            const archived = document.createElement('span');
            archived.className = 'detail-badge';
            archived.textContent = '已归档';
            badges.appendChild(archived);
          }

          card.appendChild(kicker);
          card.appendChild(name);
          card.appendChild(badges);
          card.addEventListener('click', () => openCampaign(campaign));
          campaignGrid.appendChild(card);
        });
      }

      function openStory(campaign) {
        if (!campaign) return;
        storyModalTitle.textContent = campaign.name;
        storyModalRules.textContent = RULE_LABELS[campaign.rulesVersion] || campaign.rulesVersion;
        storyModalTime.textContent = campaign.createdAt ? ('创建于 ' + formatTime(campaign.createdAt)) : '刚刚创建';
        if (campaign.background) {
          storyModalText.textContent = campaign.background;
          storyModalText.classList.remove('empty');
        } else {
          storyModalText.textContent = '暂无背景故事。';
          storyModalText.classList.add('empty');
        }
        storyModal.hidden = false;
      }

      function closeStory() {
        storyModal.hidden = true;
      }

      function defaultCharacter() {
        return {
          name: '', playerName: '', race: '', gender: '', alignment: '',
          className: '', subclass: '', deity: '', level: 1,
          image: '',
          abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
          saves: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
          ac: 10, speed: 30, currentHp: 10, maxHp: 10,
          tools: '', skills: {}, featureDetails: [], equipment: [],
          personality: '', ideals: '', bonds: '', flaws: '',
          features: '', background: '', notes: ''
        };
      }

      function openCampaign(campaign) {
        if (!campaign) return;
        currentCampaignId = campaign.id;
        currentCampaign = campaign;
        const ruleLabel = RULE_LABELS[campaign.rulesVersion] || campaign.rulesVersion || '未知规则';
        campaignRulePill.textContent = ruleLabel;
        campaignTitle.textContent = campaign.name || '未命名战役';
        campaignIntro.textContent = campaign.background || '暂无背景故事';
        campaignStoryText.textContent = campaign.background || '暂无背景故事。';
        campaignStoryText.classList.toggle('empty', !campaign.background);
        const hostName = getDmName();
        campaignHostName.textContent = hostName;
        campaignHostAvatar.textContent = hostName.trim().slice(0, 1) || '巡';
        campaignLocationEditor.hidden = true;
        campaignAddLocationBtn.hidden = false;
        campaignAddLocationBtn.disabled = !isDM;
        campaignBackBtn.textContent = isDM ? '← 返回战役列表' : '← 返回我的战役';
        campaignNewCharacterBtn.hidden = false;
        campaignInviteBtn.hidden = !isDM;
        campaignNotesBtn.hidden = !isDM;
        campaignSettingsBtn.hidden = !isDM;
        updateCampaignLocationUI(campaign.location || '');
        renderPartyGrid();
        renderSessionTimeline();
        setView('campaign');
        views.campaign.scrollTop = 0;
      }

      function updateCampaignLocationUI(location) {
        const text = (location || '').trim();
        campaignAddLocationBtn.textContent = text ? ('游戏地点 · ' + text) : '+ 添加游戏地点';
      }

      function openCampaignLocationEditor() {
        if (!isDM) return;
        const current = (currentCampaign && currentCampaign.location) || '';
        campaignLocationInput.value = current;
        campaignLocationEditor.hidden = false;
        campaignAddLocationBtn.hidden = true;
        setTimeout(() => {
          campaignLocationInput.focus();
          campaignLocationInput.select();
        }, 20);
      }

      function closeCampaignLocationEditor() {
        campaignLocationEditor.hidden = true;
        campaignAddLocationBtn.hidden = false;
      }

      function saveCampaignLocation() {
        if (!isDM) return;
        const location = campaignLocationInput.value.trim();
        if (!location) {
          showToast('请输入游戏地点');
          campaignLocationInput.focus();
          return;
        }
        const campaigns = readCampaigns();
        const idx = campaigns.findIndex((c) => c.id === currentCampaignId);
        if (idx >= 0) {
          campaigns[idx] = Object.assign({}, campaigns[idx], {
            location,
            updatedAt: new Date().toISOString()
          });
          if (!writeCampaigns(campaigns)) return;
          currentCampaign = campaigns[idx];
        } else if (currentCampaign) {
          currentCampaign.location = location;
        }
        updateCampaignLocationUI(location);
        closeCampaignLocationEditor();
        showToast('游戏地点已保存');
      }

      function campaignHasContent(campaignId) {
        if (readCharacters().some((c) => c.campaignId === campaignId)) return true;
        if (readSessions().some((s) => s.campaignId === campaignId)) return true;
        if (readEncounters().some((e) => e.campaignId === campaignId)) return true;
        const notes = readNotesStore();
        if (notes.global[campaignId]) return true;
        return readSessions().some((s) => s.campaignId === campaignId && notes.session[s.id]);
      }

      function openSettings() {
        if (!isDM || !currentCampaign) return;
        settingsName.value = currentCampaign.name || '';
        settingsRules.value = currentCampaign.rulesVersion || 'dnd5e-2014';
        settingsBackground.value = currentCampaign.background || '';
        settingsArchiveBtn.textContent = currentCampaign.archivedAt ? '取消归档' : '归档战役';
        settingsArchiveBtn.classList.toggle('settings-archive-on', !!currentCampaign.archivedAt);
        settingsModal.hidden = false;
        setTimeout(() => settingsName.focus(), 30);
      }

      function closeSettings() {
        settingsModal.hidden = true;
      }

      function saveSettings() {
        if (!isDM || !currentCampaign) return;
        const name = settingsName.value.trim();
        if (!name) {
          showToast('战役名称不能为空');
          settingsName.focus();
          return;
        }
        const nextRules = settingsRules.value;
        if (!RULE_LABELS[nextRules]) {
          showToast('请选择有效的规则版本');
          return;
        }
        if (nextRules !== currentCampaign.rulesVersion) {
          const warn = campaignHasContent(currentCampaign.id)
            ? '该战役已有角色、会话或笔记内容。修改规则版本可能影响这些内容，确认修改？'
            : '确认修改规则版本？';
          if (!window.confirm(warn)) return;
        }
        const campaigns = readCampaigns();
        const idx = campaigns.findIndex((c) => c.id === currentCampaign.id);
        if (idx < 0) return;
        campaigns[idx] = Object.assign({}, campaigns[idx], {
          name,
          rulesVersion: nextRules,
          background: settingsBackground.value.trim(),
          updatedAt: new Date().toISOString()
        });
        if (!writeCampaigns(campaigns)) return;
        currentCampaign = campaigns[idx];
        closeSettings();
        openCampaign(currentCampaign);
        renderCampaignCards();
        showToast('战役设置已保存');
      }

      function toggleArchiveCurrent() {
        if (!isDM || !currentCampaign) return;
        const archiving = !currentCampaign.archivedAt;
        if (!window.confirm(archiving ? '归档后该战役会从默认列表隐藏，确认归档？' : '确认取消归档并恢复到进行中列表？')) return;
        const campaigns = readCampaigns();
        const idx = campaigns.findIndex((c) => c.id === currentCampaign.id);
        if (idx < 0) return;
        campaigns[idx] = Object.assign({}, campaigns[idx], {
          archivedAt: archiving ? new Date().toISOString() : null,
          updatedAt: new Date().toISOString()
        });
        if (!writeCampaigns(campaigns)) return;
        currentCampaign = campaigns[idx];
        closeSettings();
        campaignFilter = archiving ? 'archived' : 'active';
        currentCampaignId = null;
        currentCampaign = null;
        renderCampaignCards();
        setView('detail');
        showToast(archiving ? '战役已归档' : '战役已取消归档');
      }

      function deleteCampaignData(campaignId) {
        const campaigns = readCampaigns().filter((c) => c.id !== campaignId);
        writeCampaigns(campaigns);
        const sessions = readSessions();
        const removingSessions = sessions.filter((s) => s.campaignId === campaignId);
        writeSessions(sessions.filter((s) => s.campaignId !== campaignId));
        const chars = readCharacters();
        chars.filter((c) => c.campaignId === campaignId).forEach((c) => { mediaDelete(c.id).catch(() => {}); });
        writeCharacters(chars.filter((c) => c.campaignId !== campaignId));
        writeEncounters(readEncounters().filter((e) => e.campaignId !== campaignId));
        const notes = readNotesStore();
        if (notes.global[campaignId]) delete notes.global[campaignId];
        removingSessions.forEach((s) => { if (notes.session[s.id]) delete notes.session[s.id]; });
        writeNotesStore(notes);
      }

      function deleteCurrentCampaign() {
        if (!isDM || !currentCampaign) return;
        const name = currentCampaign.name || '未命名战役';
        if (!window.confirm('确定删除战役「' + name + '」？\n角色、会话、笔记与遭遇都会被移除，且不可恢复。')) return;
        const id = currentCampaign.id;
        closeSettings();
        deleteCampaignData(id);
        currentCampaign = null;
        currentCampaignId = null;
        campaignFilter = 'active';
        renderCampaignCards();
        setView('detail');
        showToast('战役已删除');
      }

      function downloadJsonFile(filename, data) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      function exportBackup() {
        if (!isDM) return;
        const payload = {
          app: 'DNDDungeonMasterTool',
          version: 1,
          exportedAt: new Date().toISOString(),
          campaigns: readCampaigns(),
          characters: readCharacters(),
          sessions: readSessions(),
          notes: readNotesStore(),
          encounters: readEncounters()
        };
        const stamp = new Date().toISOString().slice(0, 10);
        downloadJsonFile('dnd-backup-' + stamp + '.json', payload);
        showToast('备份已导出（角色立绘文件不包含在 JSON 中）', 3600);
      }

      function importBackupFile(file) {
        if (!isDM || !file) return;
        const reader = new FileReader();
        reader.onload = () => {
          let data;
          try {
            data = JSON.parse(String(reader.result || ''));
          } catch (e) {
            showToast('导入失败：文件不是有效的 JSON');
            return;
          }
          if (!data || typeof data !== 'object' || !Array.isArray(data.campaigns)) {
            showToast('导入失败：缺少 campaigns 战役数据');
            return;
          }
          const characters = Array.isArray(data.characters) ? data.characters : [];
          const sessions = Array.isArray(data.sessions) ? data.sessions : [];
          const encounters = Array.isArray(data.encounters) ? data.encounters : [];
          const notes = data.notes && typeof data.notes === 'object'
            ? { global: data.notes.global || {}, session: data.notes.session || {} }
            : { global: {}, session: {} };
          if (!window.confirm('导入将覆盖当前本地全部数据（战役、角色、会话、笔记、遭遇），确认继续？')) return;
          if (!writeCampaigns(data.campaigns) || !writeCharacters(characters) || !writeSessions(sessions) || !writeNotesStore(notes) || !writeEncounters(encounters)) {
            showToast('导入写入失败，请检查浏览器存储空间');
            return;
          }
          currentCampaign = null;
          currentCampaignId = null;
          campaignFilter = 'active';
          renderCampaignCards();
          setView('detail');
          showToast('备份已导入');
        };
        reader.onerror = () => showToast('导入失败：无法读取文件');
        reader.readAsText(file);
      }

      function renderPartyGrid() {
        const allCharacters = readCharacters();
        const party = allCharacters.filter((ch) => ch.campaignId === currentCampaignId);
        partyEmpty.hidden = party.length > 0;
        partyGrid.innerHTML = '';

        party.forEach((character) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'party-card';

          const visual = document.createElement('div');
          visual.className = 'party-card-visual';

          if (character.image) {
            const img = document.createElement('img');
            img.className = 'party-card-image';
            img.src = character.image;
            img.alt = (character.name || '角色') + '立绘';
            visual.appendChild(img);
          } else {
            const fallback = document.createElement('div');
            fallback.className = 'party-card-fallback';
            const nameEl = document.createElement('div');
            nameEl.className = 'party-fallback-name';
            nameEl.textContent = character.name || '未命名角色';
            fallback.appendChild(nameEl);

            const list = document.createElement('div');
            list.className = 'party-fallback-list';
            const valueOf = (value) => {
              const text = value == null ? '' : String(value).trim();
              return text || '—';
            };
            const subclass = (character.subclass || '').trim();
            const classText = (character.className || '未知职业') + (subclass ? '（' + subclass + '）' : '');
            const rows = [
              ['种族', valueOf(character.race)],
              ['阵营', valueOf(character.alignment)],
              ['性别', valueOf(character.gender)],
              ['职业', classText],
              ['信仰', valueOf(character.deity)]
            ];
            rows.forEach(([label, value]) => {
              const row = document.createElement('div');
              row.className = 'party-fallback-row';
              const labelEl = document.createElement('span');
              labelEl.className = 'party-fallback-label';
              labelEl.textContent = label + '：';
              const valueEl = document.createElement('span');
              valueEl.className = 'party-fallback-value';
              valueEl.textContent = value;
              row.appendChild(labelEl);
              row.appendChild(valueEl);
              list.appendChild(row);
            });
            fallback.appendChild(list);
            visual.appendChild(fallback);
            if (character.imageStored) {
              mediaGet(character.id).then((url) => {
                if (!url) return;
                const img = document.createElement('img');
                img.className = 'party-card-image';
                img.src = url;
                img.alt = (character.name || '角色') + '立绘';
                visual.innerHTML = '';
                visual.appendChild(img);
              }).catch(() => {});
            }
          }

          const caption = document.createElement('div');
          caption.className = 'party-card-caption';
          const captionName = document.createElement('div');
          captionName.className = 'party-card-caption-name';
          captionName.textContent = character.name || '未命名角色';
          const captionMeta = document.createElement('div');
          captionMeta.className = 'party-card-caption-meta';
          const raceText = (character.race || '').trim();
          const clsText = (character.className || '').trim();
          captionMeta.textContent = [raceText, clsText].filter(Boolean).join(' · ') || '角色卡';
          caption.appendChild(captionName);
          caption.appendChild(captionMeta);

          card.appendChild(visual);
          card.appendChild(caption);
          card.addEventListener('click', () => openCharacter(character));
          partyGrid.appendChild(card);
        });

        const addCard = document.createElement('button');
        addCard.type = 'button';
        addCard.className = 'party-card party-card-add';
        const addVisual = document.createElement('div');
        addVisual.className = 'party-card-visual';
        const plus = document.createElement('span');
        plus.className = 'party-add-plus';
        plus.textContent = '+';
        const label = document.createElement('span');
        label.textContent = '新建角色卡';
        addVisual.appendChild(plus);
        addVisual.appendChild(label);
        addCard.appendChild(addVisual);
        addCard.addEventListener('click', () => openCharacter(null));
        partyGrid.appendChild(addCard);
      }

      function formatSessionTime(value) {
        if (!value) return '待定';
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return String(value).replace('T', ' ');
        return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      }

      function toLocalDatetimeValue(date) {
        const d = date instanceof Date ? date : new Date(date);
        const pad = (n) => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
      }

      function renderSessionTimeline() {
        const sessions = readSessions()
          .filter((s) => s.campaignId === currentCampaignId)
          .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
        sessionTimeline.innerHTML = '';

        sessions.forEach((session, index) => {
          const point = document.createElement('div');
          point.className = 'session-point';
          point.title = [session.note, session.recap, session.log].filter(Boolean).join('\n').slice(0, 300) || '点击编辑会话';

          const time = document.createElement('span');
          time.className = 'session-time';
          time.textContent = formatSessionTime(session.scheduledAt);

          const node = document.createElement('span');
          node.className = 'session-node';
          node.textContent = String(index + 1);

          const label = document.createElement('span');
          label.className = 'session-label';
          label.textContent = session.title || ('会话 ' + (index + 1));

          point.appendChild(time);
          point.appendChild(node);
          point.appendChild(label);
          if (session.location) {
            const loc = document.createElement('span');
            loc.className = 'session-location';
            loc.textContent = session.location;
            point.appendChild(loc);
          }
          if (isDM) {
            point.setAttribute('role', 'button');
            point.tabIndex = 0;
            point.addEventListener('click', () => openSessionEditor(session));
            point.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openSessionEditor(session);
              }
            });
            const noteBtn = document.createElement('button');
            noteBtn.type = 'button';
            noteBtn.className = 'session-note-link';
            noteBtn.textContent = '会话笔记';
            noteBtn.title = '打开该会话的笔记';
            noteBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              openNotes('session', session.id);
            });
            point.appendChild(noteBtn);
            const combatBtn = document.createElement('button');
            combatBtn.type = 'button';
            combatBtn.className = 'session-note-link';
            combatBtn.textContent = '遭遇与战斗';
            combatBtn.title = '打开该会话的遭遇与战斗';
            combatBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              openCombatForSession(session);
            });
            point.appendChild(combatBtn);
          } else {
            point.style.cursor = 'default';
            point.title = session.note || '';
          }
          sessionTimeline.appendChild(point);
        });

        if (isDM) {
          const addPoint = document.createElement('button');
          addPoint.type = 'button';
          addPoint.className = 'session-point session-add';
          addPoint.title = '添加一场新会话';
          const addTime = document.createElement('span');
          addTime.className = 'session-time';
          addTime.textContent = sessions.length ? '下一场' : '新会话';
          const addNode = document.createElement('span');
          addNode.className = 'session-node';
          addNode.textContent = '+';
          const addLabel = document.createElement('span');
          addLabel.className = 'session-label';
          addLabel.textContent = '添加会话';
          addPoint.appendChild(addTime);
          addPoint.appendChild(addNode);
          addPoint.appendChild(addLabel);
          addPoint.addEventListener('click', () => openSessionEditor(null));
          sessionTimeline.appendChild(addPoint);
        }
      }

      function openSessionEditor(session) {
        if (!isDM) {
          showToast('仅主持人可编辑会话');
          return;
        }
        currentSessionId = session ? session.id : null;
        sessionModalTitle.textContent = session ? '编辑会话' : '添加会话';
        sessionTimeInput.value = session && session.scheduledAt ? toLocalDatetimeValue(session.scheduledAt) : toLocalDatetimeValue(new Date());
        sessionLocationInput.value = session ? (session.location || '') : ((currentCampaign && currentCampaign.location) || '');
        sessionTitleInput.value = session ? (session.title || '') : '';
        sessionNoteInput.value = session ? (session.note || '') : '';
        sessionLogInput.value = session ? (session.log || '') : '';
        sessionRecapInput.value = session ? (session.recap || '') : '';
        sessionDeleteBtn.hidden = !session;
        sessionOpenNotesBtn.hidden = !session;
        sessionCombatBtn.hidden = !session;
        sessionModal.hidden = false;
        setTimeout(() => sessionTimeInput.focus(), 30);
      }

      function closeSessionModal() {
        sessionModal.hidden = true;
        currentSessionId = null;
      }

      function saveSession() {
        if (!isDM) return;
        if (!currentCampaignId) return;
        const scheduledAt = sessionTimeInput.value;
        if (!scheduledAt) {
          showToast('请选择会话时间');
          sessionTimeInput.focus();
          return;
        }
        const sessions = readSessions();
        const existingIndex = currentSessionId
          ? sessions.findIndex((s) => s.id === currentSessionId)
          : -1;
        const now = new Date().toISOString();
        const session = {
          id: existingIndex >= 0 ? sessions[existingIndex].id : ('s_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7)),
          campaignId: currentCampaignId,
          scheduledAt,
          location: sessionLocationInput.value.trim(),
          title: sessionTitleInput.value.trim(),
          note: sessionNoteInput.value.trim(),
          log: sessionLogInput.value.trim(),
          recap: sessionRecapInput.value.trim(),
          createdAt: existingIndex >= 0 ? sessions[existingIndex].createdAt : now,
          updatedAt: now
        };
        if (existingIndex >= 0) sessions[existingIndex] = session;
        else sessions.push(session);
        if (!writeSessions(sessions)) return;
        closeSessionModal();
        renderSessionTimeline();
        showToast(existingIndex >= 0 ? '会话已更新' : '会话已添加');
      }

      function deleteSession() {
        if (!isDM) return;
        if (!currentSessionId) return;
        if (!window.confirm('删除这次会话？')) return;
        const sessionId = currentSessionId;
        const sessions = readSessions().filter((s) => s.id !== sessionId);
        if (!writeSessions(sessions)) return;
        const notes = readNotesStore();
        if (notes.session[sessionId]) {
          delete notes.session[sessionId];
          writeNotesStore(notes);
        }
        const remainingEncounters = readEncounters().filter((e) => e.sessionId !== sessionId);
        writeEncounters(remainingEncounters);
        closeSessionModal();
        renderSessionTimeline();
        showToast('会话已删除');
      }

      function getCampaignSessions() {
        return readSessions()
          .filter((s) => s.campaignId === currentCampaignId)
          .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
      }

      function noteSessionLabel(session, index) {
        return '#' + (index + 1) + ' · ' + (session.title || ('会话 ' + (index + 1))) + ' · ' + formatSessionTime(session.scheduledAt);
      }

      function openNotes(type, sessionId) {
        if (!isDM) {
          showToast('仅主持人可使用跑团笔记');
          return;
        }
        if (!currentCampaignId) {
          showToast('请先进入一个战役');
          return;
        }
        notesActiveType = type === 'instant' ? 'instant' : (type === 'session' ? 'session' : 'global');
        notesSelectedSessionId = notesActiveType === 'session' ? (sessionId || null) : null;
        if (notesActiveType === 'session' && !notesSelectedSessionId) {
          const sessions = getCampaignSessions();
          notesSelectedSessionId = sessions.length ? sessions[0].id : null;
        }
        renderNotesPage();
        setView('notes');
      }

      function noteRecordPreview(record) {
        if (!record) return '还没有内容';
        const text = record.draftContent != null ? record.draftContent : (record.content || '');
        return text.trim() ? text : '还没有内容';
      }

      function noteStatus(record) {
        if (!record) return { label: '未保存', cls: '' };
        if (record.draftContent != null) return { label: '草稿', cls: 'draft' };
        if (record.savedAt || record.content) return { label: '已保存', cls: 'saved' };
        return { label: '未保存', cls: '' };
      }

      function createNoteOverviewCard({ title, meta, record, scope, sessionId }) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'notes-overview-card';
        const active = notesActiveType === scope && (scope !== 'session' || notesSelectedSessionId === sessionId);
        if (active) card.classList.add('active');

        const top = document.createElement('div');
        top.className = 'notes-overview-card-top';
        const titleEl = document.createElement('span');
        titleEl.className = 'notes-overview-card-title';
        titleEl.textContent = title;
        const status = scope === 'instant' ? { label: '临时', cls: 'draft' } : noteStatus(record);
        const badge = document.createElement('span');
        badge.className = 'notes-overview-card-badge' + (status.cls ? ' ' + status.cls : '');
        badge.textContent = status.label;
        top.appendChild(titleEl);
        top.appendChild(badge);

        const metaEl = document.createElement('span');
        metaEl.className = 'notes-overview-card-meta';
        metaEl.textContent = meta;

        const previewEl = document.createElement('span');
        previewEl.className = 'notes-overview-card-preview';
        previewEl.textContent = noteRecordPreview(record);

        card.appendChild(top);
        card.appendChild(metaEl);
        card.appendChild(previewEl);
        card.addEventListener('click', () => {
          notesActiveType = scope;
          notesSelectedSessionId = sessionId;
          renderNotesPage();
        });
        return card;
      }

      function renderNotesOverview(sessions) {
        const store = readNotesStore();
        notesOverviewList.innerHTML = '';
        let total = 0;

        const instantGroup = document.createElement('div');
        instantGroup.className = 'notes-overview-group';
        const instantTitle = document.createElement('div');
        instantTitle.className = 'notes-overview-group-title';
        instantTitle.textContent = '即时（临时）笔记';
        instantGroup.appendChild(instantTitle);
        instantGroup.appendChild(createNoteOverviewCard({
          title: '即时笔记',
          meta: '仅当前页面保留，刷新后清空',
          record: { content: instantNoteDrafts[currentCampaignId] || '' },
          scope: 'instant',
          sessionId: null
        }));
        notesOverviewList.appendChild(instantGroup);
        total += 1;

        const globalGroup = document.createElement('div');
        globalGroup.className = 'notes-overview-group';
        const globalTitle = document.createElement('div');
        globalTitle.className = 'notes-overview-group-title';
        globalTitle.textContent = '全局笔记';
        globalGroup.appendChild(globalTitle);
        const globalRecord = store.global[currentCampaignId];
        globalGroup.appendChild(createNoteOverviewCard({
          title: '全局笔记',
          meta: (globalRecord && (globalRecord.savedAt || globalRecord.updatedAt)) ? ('最近更新 ' + formatTime(globalRecord.savedAt || globalRecord.updatedAt)) : '战役级笔记',
          record: globalRecord,
          scope: 'global',
          sessionId: null
        }));
        notesOverviewList.appendChild(globalGroup);
        total += 1;

        const sessionGroup = document.createElement('div');
        sessionGroup.className = 'notes-overview-group';
        const sessionTitle = document.createElement('div');
        sessionTitle.className = 'notes-overview-group-title';
        sessionTitle.textContent = '会话笔记 · ' + sessions.length + ' 场';
        sessionGroup.appendChild(sessionTitle);
        if (!sessions.length) {
          const empty = document.createElement('div');
          empty.className = 'notes-overview-empty';
          empty.textContent = '还没有会话，先到战役主页添加一场会话。';
          sessionGroup.appendChild(empty);
        } else {
          sessions.forEach((session, index) => {
            const record = store.session[session.id];
            sessionGroup.appendChild(createNoteOverviewCard({
              title: (index + 1) + '. ' + (session.title || ('会话 ' + (index + 1))),
              meta: formatSessionTime(session.scheduledAt) + (session.location ? ' · ' + session.location : ''),
              record,
              scope: 'session',
              sessionId: session.id
            }));
            total += 1;
          });
        }
        notesOverviewList.appendChild(sessionGroup);
        notesOverviewCount.textContent = total + ' 项';
      }

      function renderNotesEditor(sessions) {
        const store = readNotesStore();
        let record;
        if (notesActiveType === 'instant') {
          notesDraftBtn.textContent = '清空';
          notesSaveBtn.hidden = true;
          notesEditor.disabled = false;
          notesPanelKicker.textContent = '即时（临时）笔记';
          notesPanelTitle.textContent = '随手记下此刻的想法';
          notesPanelSub.textContent = '仅保留在当前页面，刷新后清空；不写入战役存档。';
          notesEditor.placeholder = '临时记录：灵感、临场裁定、待确认的规则……';
          notesEditor.value = instantNoteDrafts[currentCampaignId] || '';
          notesStatusBadge.textContent = '临时';
          notesStatusBadge.className = 'notes-status-badge draft';
          notesSaveStatus.textContent = '即时笔记不写入战役存档';
          return;
        }
        notesDraftBtn.textContent = '保存草稿';
        notesSaveBtn.hidden = false;
        if (notesActiveType === 'session') {
          const session = sessions.find((s) => s.id === notesSelectedSessionId);
          if (!session) {
            notesPanelKicker.textContent = '会话笔记';
            notesPanelTitle.textContent = '还没有会话';
            notesPanelSub.textContent = '先到战役主页添加一场会话，再回来写会话笔记。';
            notesEditor.value = '';
            notesEditor.disabled = true;
            notesStatusBadge.textContent = '未保存';
            notesStatusBadge.className = 'notes-status-badge';
            notesSaveStatus.textContent = '请先添加会话';
            return;
          }
          notesEditor.disabled = false;
          const sessionIndex = sessions.findIndex((s) => s.id === session.id);
          notesPanelKicker.textContent = '会话笔记';
          notesPanelTitle.textContent = (sessionIndex + 1) + '. ' + (session.title || ('会话 ' + (sessionIndex + 1)));
          notesPanelSub.textContent = formatSessionTime(session.scheduledAt) + (session.location ? ' · ' + session.location : '') + ' · 每场会话一份笔记';
          notesEditor.placeholder = '本场发生了什么、玩家们的选择、下次要接上的伏笔……';
          record = store.session[notesSelectedSessionId];
        } else {
          notesEditor.disabled = false;
          notesPanelKicker.textContent = '全局笔记';
          notesPanelTitle.textContent = '战役的设定、伏笔与待办';
          notesPanelSub.textContent = '保存在当前战役下，所有会话共用。';
          notesEditor.placeholder = '整场战役的设定、NPC、伏笔、规则裁定……';
          record = store.global[currentCampaignId];
        }
        const draft = record && record.draftContent != null ? record.draftContent : null;
        notesEditor.value = draft != null ? draft : ((record && record.content) || '');
        const status = noteStatus(record);
        notesStatusBadge.textContent = status.label;
        notesStatusBadge.className = 'notes-status-badge' + (status.cls ? ' ' + status.cls : '');
        const stamp = record && (record.draftContent != null ? record.updatedAt : (record.savedAt || record.updatedAt));
        notesSaveStatus.textContent = stamp
          ? ((record.draftContent != null ? '草稿保存于 ' : '已保存于 ') + formatTime(stamp))
          : '尚未保存';
      }

      function renderNotesPage() {
        if (!currentCampaignId) return;
        notesCampaignPill.textContent = (currentCampaign && currentCampaign.name) || '当前战役';
        const sessions = getCampaignSessions();
        if (notesActiveType === 'session') {
          if (!notesSelectedSessionId || !sessions.some((s) => s.id === notesSelectedSessionId)) {
            notesSelectedSessionId = sessions.length ? sessions[0].id : null;
          }
        }
        renderNotesOverview(sessions);
        renderNotesEditor(sessions);
        updateNotesWordCount();
      }

      function updateNotesWordCount() {
        const count = notesEditor.value.replace(/\s/g, '').length;
        notesWordCount.textContent = count + ' 字';
      }

      function saveCurrentNote(mode) {
        if (!currentCampaignId) return;
        const content = notesEditor.value;
        if (notesActiveType === 'instant') {
          instantNoteDrafts[currentCampaignId] = content;
          notesSaveStatus.textContent = '即时笔记不写入战役存档';
          return;
        }
        const store = readNotesStore();
        const now = new Date().toISOString();
        const isDraft = mode === 'draft';
        if (notesActiveType === 'session') {
          if (!notesSelectedSessionId) return;
          const prev = store.session[notesSelectedSessionId] || {};
          const record = Object.assign({}, prev, {
            campaignId: currentCampaignId,
            updatedAt: now
          });
          if (isDraft) {
            record.draftContent = content;
          } else {
            record.content = content;
            record.draftContent = null;
            record.savedAt = now;
          }
          store.session[notesSelectedSessionId] = record;
        } else {
          const prev = store.global[currentCampaignId] || {};
          const record = Object.assign({}, prev, { updatedAt: now });
          if (isDraft) {
            record.draftContent = content;
          } else {
            record.content = content;
            record.draftContent = null;
            record.savedAt = now;
          }
          store.global[currentCampaignId] = record;
        }
        if (!writeNotesStore(store)) return;
        renderNotesPage();
        showToast(isDraft ? '草稿已保存' : '笔记已保存');
      }

      function onNotesInput() {
        updateNotesWordCount();
        if (notesActiveType === 'instant') {
          instantNoteDrafts[currentCampaignId] = notesEditor.value;
          notesStatusBadge.textContent = '临时';
          notesStatusBadge.className = 'notes-status-badge draft';
          notesSaveStatus.textContent = '即时笔记不写入战役存档';
          return;
        }
        notesStatusBadge.textContent = '未保存修改';
        notesStatusBadge.className = 'notes-status-badge';
        notesSaveStatus.textContent = '尚未保存修改';
      }

      function openSessionNotesFromModal() {
        if (!currentSessionId) return;
        const sessionId = currentSessionId;
        closeSessionModal();
        openNotes('session', sessionId);
      }

      function openCombatForSession(session) {
        if (!isDM) {
          showToast('仅主持人可使用遭遇与战斗');
          return;
        }
        if (!session || !session.id) {
          showToast('请先保存会话');
          return;
        }
        currentCombatSessionId = session.id;
        currentEncounterId = null;
        const allEncounters = readEncounters();
        let migrated = false;
        allEncounters.forEach((enc) => {
          if (enc.campaignId === currentCampaignId && !enc.sessionId) {
            enc.sessionId = session.id;
            migrated = true;
          }
        });
        if (migrated) writeEncounters(allEncounters);
        setView('combat');
      }

      function getEncyclopediaEntries() {
        const buwu = Array.isArray(window.ENCYCLOPEDIA_BUWU) ? window.ENCYCLOPEDIA_BUWU : [];
        const buwu2024 = Array.isArray(window.ENCYCLOPEDIA_BUWU_2024) ? window.ENCYCLOPEDIA_BUWU_2024 : [];
        const tools = Array.isArray(window.ENCYCLOPEDIA_TOOLS) ? window.ENCYCLOPEDIA_TOOLS : [];
        return buwu.concat(buwu2024).map((e) => Object.assign({ group: e.categoryGroup || e.category }, e))
          .concat(tools.map((e) => Object.assign({ group: e.category }, e)));
      }

      function editionMatches(entry, edition) {
        if (edition === 'all') return true;
        if (entry.edition === edition) return true;
        return entry.edition === 'both';
      }

      function renderEncyclopediaCategories(entries) {
        const counts = new Map();
        entries.forEach((e) => counts.set(e.group, (counts.get(e.group) || 0) + 1));
        if (encyclopediaCategory !== 'all' && !counts.has(encyclopediaCategory)) encyclopediaCategory = 'all';
        encyclopediaCategoryList.innerHTML = '';
        const addBtn = (value, label, count) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'encyclopedia-category-btn' + (encyclopediaCategory === value ? ' active' : '');
          btn.dataset.category = value;
          const text = document.createElement('span');
          text.textContent = label;
          const num = document.createElement('span');
          num.className = 'encyclopedia-category-count';
          num.textContent = String(count);
          btn.appendChild(text);
          btn.appendChild(num);
          btn.addEventListener('click', () => {
            encyclopediaCategory = value;
            renderRulesPage();
          });
          encyclopediaCategoryList.appendChild(btn);
        };
        addBtn('all', '全部', entries.length);
        [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).forEach(([name, count]) => {
          addBtn(name, name, count);
        });
      }

      function renderEncyclopediaArticle(entry) {
        if (!entry) {
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaArticle.hidden = true;
          return;
        }
        encyclopediaReaderEmpty.hidden = true;
        encyclopediaArticle.hidden = false;
        encyclopediaArticleSource.textContent = entry.sourceLabel || (entry.sourceKey === 'buwu' ? '5E不全书' : '5etools');
        encyclopediaArticleCategory.textContent = entry.group || entry.category || '';
        const editionLabel = entry.edition === 'dnd5e-2024' ? '5E 2024' : (entry.edition === 'dnd5e-2014' ? '5E 2014' : '通用');
        encyclopediaArticleMeta.textContent = [entry.meta, editionLabel].filter(Boolean).join(' · ');
        encyclopediaArticleTitle.textContent = entry.title || '未命名条目';
        encyclopediaArticleExtra.innerHTML = '';
        if (entry.sourceKey === 'tools') {
          encyclopediaRequestId++;
          encyclopediaArticleBody.textContent = entry.content || entry.excerpt || '';
          const extra = document.createElement('span');
          extra.textContent = '数据来源：5etools · 版本标记 ' + (entry.source || '—');
          encyclopediaArticleExtra.appendChild(extra);
          return;
        }
        const cached = encyclopediaPageCache[entry.path];
        if (cached) {
          encyclopediaArticleBody.textContent = cached;
          return;
        }
        encyclopediaArticleBody.textContent = entry.excerpt ? (entry.excerpt + '…') : '正在读取正文…';
        encyclopediaArticleBody.classList.add('encyclopedia-loading');
        const reqId = ++encyclopediaRequestId;
        fetch('/api/buwu/page?path=' + encodeURIComponent(entry.path))
          .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then((data) => {
            if (reqId !== encyclopediaRequestId) return;
            const text = data && data.content ? data.content : (entry.excerpt || '');
            encyclopediaPageCache[entry.path] = text;
            encyclopediaArticleBody.classList.remove('encyclopedia-loading');
            encyclopediaArticleBody.textContent = text;
          })
          .catch(() => {
            if (reqId !== encyclopediaRequestId) return;
            encyclopediaArticleBody.classList.remove('encyclopedia-loading');
            if (window.location.protocol === 'file:') {
              encyclopediaArticleBody.textContent = '';
              const iframe = document.createElement('iframe');
              iframe.src = '../documents/_chm/' + entry.path.split('/').map(encodeURIComponent).join('/');
              iframe.style.cssText = 'width:100%;height:560px;border:0;border-radius:12px;background:#fff;';
              encyclopediaArticleBody.appendChild(iframe);
            } else {
              encyclopediaArticleBody.textContent = entry.excerpt || '无法读取正文。';
            }
            const link = document.createElement('a');
            link.href = '../documents/_chm/' + entry.path.split('/').map(encodeURIComponent).join('/');
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = '在原始页面打开';
            encyclopediaArticleExtra.appendChild(link);
          });
      }

      const ENCYCLOPEDIA_DATA_SCRIPTS = {
        buwu2014: ['data/buwu-index.js', 'data/buwu-tree.js'],
        buwu2024: ['data/buwu2024-index.js', 'data/buwu2024-tree.js'],
        tools: ['data/tools-index.js']
      };
      const encyclopediaLoadedSources = {};
      const encyclopediaScriptPromises = {};
      let encyclopediaRenderSeq = 0;

      function loadEncyclopediaScript(src) {
        return new Promise((resolve, reject) => {
          const existing = document.querySelector('script[data-encyclopedia-src="' + src + '"]');
          if (existing && existing.dataset.loaded === '1') { resolve(); return; }
          const script = existing || document.createElement('script');
          script.src = src;
          script.dataset.encyclopediaSrc = src;
          script.onload = () => { script.dataset.loaded = '1'; resolve(); };
          script.onerror = () => reject(new Error('加载失败：' + src));
          if (!existing) document.head.appendChild(script);
        });
      }

      function ensureEncyclopediaSource(kind) {
        if (encyclopediaLoadedSources[kind]) return Promise.resolve();
        if (encyclopediaScriptPromises[kind]) return encyclopediaScriptPromises[kind];
        const files = ENCYCLOPEDIA_DATA_SCRIPTS[kind] || [];
        encyclopediaScriptPromises[kind] = Promise.all(files.map(loadEncyclopediaScript))
          .then(() => { encyclopediaLoadedSources[kind] = true; })
          .catch((err) => { encyclopediaScriptPromises[kind] = null; throw err; });
        return encyclopediaScriptPromises[kind];
      }

      function renderRulesPage() {
        const seq = ++encyclopediaRenderSeq;
        const needed = [];
        if (encyclopediaSource === 'buwu') needed.push(buwuVersion === 'dnd5e-2024' ? 'buwu2024' : 'buwu2014');
        else if (encyclopediaSource === 'tools') needed.push('tools');
        if (needed.some((k) => !encyclopediaLoadedSources[k])) {
          encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">正在加载资料库数据…</div>';
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaReaderEmpty.textContent = '正在加载资料库数据…';
        }
        return Promise.all(needed.map(ensureEncyclopediaSource)).then(() => {
          if (seq !== encyclopediaRenderSeq) return;
          renderRulesPageNow();
        }).catch(() => {
          if (seq !== encyclopediaRenderSeq) return;
          encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">资料库数据加载失败，请刷新页面重试。</div>';
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaReaderEmpty.textContent = '资料库数据加载失败。';
        });
      }

      function renderRulesPageNow() {
        const all = getEncyclopediaEntries();
        const buwuCount = all.filter((e) => e.sourceKey === 'buwu').length;
        const toolsCount = all.filter((e) => e.sourceKey === 'tools').length;
        const mineCount = Array.isArray(userLibraryNodes) ? userLibraryNodes.filter((n) => n.type === 'file').length : 0;
        const statsParts = [];
        if (Array.isArray(window.ENCYCLOPEDIA_BUWU)) statsParts.push('5E不全书 2014 ' + window.ENCYCLOPEDIA_BUWU.length + ' 条');
        if (Array.isArray(window.ENCYCLOPEDIA_BUWU_2024)) statsParts.push('5E不全书 2024 ' + window.ENCYCLOPEDIA_BUWU_2024.length + ' 条');
        if (Array.isArray(window.ENCYCLOPEDIA_TOOLS)) statsParts.push('5etools ' + window.ENCYCLOPEDIA_TOOLS.length + ' 条');
        statsParts.push('我的资料 ' + mineCount + ' 个文件');
        encyclopediaStats.textContent = statsParts.join(' · ');
        encyclopediaSourceTabs.querySelectorAll('.segmented-btn').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.source === encyclopediaSource);
        });
        encyclopediaShell.className = 'encyclopedia-shell mode-' + encyclopediaSource;
        libraryUserActions.hidden = encyclopediaSource !== 'mine';
        encyclopediaLanguageSelect.hidden = encyclopediaSource !== 'tools';
        encyclopediaLanguageSelect.value = encyclopediaLanguage;
        encyclopediaBuwuVersionSelect.hidden = encyclopediaSource !== 'buwu';
        encyclopediaBuwuVersionSelect.value = buwuVersion;
        rulesSearchInput.placeholder = encyclopediaSource === 'buwu'
          ? '搜索 5E不全书，例如：火球术、野蛮人、优势……'
          : (encyclopediaSource === 'tools'
            ? (encyclopediaLanguage === 'en'
              ? 'Search 5etools, e.g. Fireball, Blinded, Goblin...'
              : '搜索 5etools，例如：火球术、Blinded、地精……')
            : '搜索我的资料（文件 / 文件夹）……');
        if (encyclopediaSource === 'buwu') renderBuwuLibrary(all);
        else if (encyclopediaSource === 'tools') renderToolsLibrary(all);
        else {
          if (Array.isArray(userLibraryNodes)) renderMineLibrary();
          else {
            encyclopediaNavHead.textContent = '文件夹';
            encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">正在读取我的资料…</div>';
            ensureUserLibraryLoaded().then(() => {
              if (encyclopediaSource === 'mine') renderRulesPageNow();
            });
          }
        }
      }

      function escapeHtml(value) {
        return String(value == null ? '' : value)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function toolsEntryView(entry) {
        const en = encyclopediaLanguage === 'en';
        const content = en
          ? (entry.contentEn || entry.content || '')
          : (entry.content || entry.contentEn || '');
        const meta = en
          ? (entry.metaEn || entry.meta || '')
          : (entry.meta || entry.metaEn || '');
        const title = en
          ? (entry.titleEn || entry.title || '')
          : (entry.title || entry.titleEn || '');
        return { title, meta, content, excerpt: content.replace(/\s+/g, ' ').slice(0, 240) };
      }

      function renderFiveToolsHtml(entry) {
        const view = toolsEntryView(entry);
        const lines = String(view.content || '').split('\n');
        let meta = '';
        if (lines.length && /^『.*』$/.test(lines[0].trim())) {
          meta = lines.shift().trim().slice(1, -1);
        }
        let html = '<div class="ft-page">';
        if (meta) html += '<div class="ft-meta">' + escapeHtml(meta) + '</div>';
        lines.forEach((raw) => {
          const line = raw.trim();
          if (!line) return;
          if (/^•\s+/.test(line)) {
            html += '<div class="ft-bullet">' + escapeHtml(line.replace(/^•\s+/, '')) + '</div>';
          } else if (/^[^：]{1,18}：$/.test(line)) {
            html += '<div class="ft-section">' + escapeHtml(line.slice(0, -1)) + '</div>';
          } else if (/^(AC |HP |速度 |豁免：|技能：|STR |属性)/.test(line)) {
            html += '<div class="ft-stat-line">' + escapeHtml(line) + '</div>';
          } else {
            html += '<p>' + escapeHtml(line) + '</p>';
          }
        });
        html += '</div>';
        return html;
      }

      function findFirstBuwuPage(node) {
        if (!node) return null;
        if (node.type === 'page' && node.path) return node.path;
        for (const child of (node.children || [])) {
          const found = findFirstBuwuPage(child);
          if (found) return found;
        }
        return null;
      }

      function renderBuwuTreeInto(container, nodes, depth) {
        (nodes || []).forEach((node) => {
          const hasChildren = Array.isArray(node.children) && node.children.length > 0;
          const row = document.createElement('div');
          row.className = 'lib-tree-row';
          row.style.paddingLeft = (depth * 10) + 'px';
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'lib-tree-toggle' + (hasChildren ? '' : ' placeholder');
          toggle.textContent = hasChildren ? (buwuExpanded[node.id] ? '▾' : '▸') : '·';
          if (hasChildren) {
            toggle.addEventListener('click', (e) => {
              e.stopPropagation();
              buwuExpanded[node.id] = !buwuExpanded[node.id];
              renderRulesPage();
            });
          }
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'encyclopedia-category-btn' + (node.type === 'page' && node.path === buwuSelectedPath ? ' lib-tree-page-active' : '');
          const label = document.createElement('span');
          label.textContent = node.title || '未命名';
          btn.appendChild(label);
          btn.addEventListener('click', () => {
            if (node.type === 'page' && node.path) {
              buwuSelectedPath = node.path;
            } else if (hasChildren) {
              buwuExpanded[node.id] = !buwuExpanded[node.id];
            }
            renderRulesPage();
          });
          row.appendChild(toggle);
          row.appendChild(btn);
          container.appendChild(row);
          if (hasChildren && buwuExpanded[node.id]) {
            const childWrap = document.createElement('div');
            childWrap.className = 'lib-tree-children';
            renderBuwuTreeInto(childWrap, node.children, depth + 1);
            container.appendChild(childWrap);
          }
        });
      }

      function showBuwuFrame(path) {
        encyclopediaReaderEmpty.hidden = true;
        encyclopediaArticle.hidden = true;
        encyclopediaFrame.hidden = false;
        encyclopediaFrame.closest('.encyclopedia-reader').classList.add('has-frame');
        encyclopediaFrame.removeAttribute('srcdoc');
        encyclopediaFrame.removeAttribute('sandbox');
        const base = buwuVersion === 'dnd5e-2024' ? 'library/5e-2024/topics/' : 'library/5e-buwu/';
        const url = base + path.split('/').map(encodeURIComponent).join('/');
        if (encyclopediaFrame.getAttribute('src') !== url) encyclopediaFrame.setAttribute('src', url);
      }

      function filterBuwuTree(node, allowed) {
        if (!node) return null;
        const children = (node.children || []).map((c) => filterBuwuTree(c, allowed)).filter(Boolean);
        if (node.type === 'page') {
          if (allowed.has(node.path)) return Object.assign({}, node, { children });
          if (children.length) return { id: node.id, title: node.title, type: 'folder', children };
          return null;
        }
        if (!children.length) return null;
        return Object.assign({}, node, { children });
      }

      function renderBuwuLibrary(all) {
        encyclopediaNavHead.textContent = 'CHM 目录';
        const allBuwu = all.filter((e) => e.sourceKey === 'buwu');
        const buwuEntries = allBuwu.filter((e) => editionMatches(e, buwuVersion));
        if (!buwuEntries.length) {
          encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">当前内置的 5E不全书暂无 ' + (buwuVersion === 'dnd5e-2024' ? '5E 2024（5R）' : '5E 2014') + ' 内容。</div>';
          encyclopediaFrame.hidden = true;
          encyclopediaArticle.hidden = true;
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaReaderEmpty.textContent = '当前内置的 5E不全书暂无该版本内容。';
          return;
        }
        const q = (rulesQuery || '').trim().toLowerCase();
        encyclopediaCategoryList.innerHTML = '';
        if (q) {
          const matches = buwuEntries.filter((e) => [e.title, e.excerpt || '', e.category || ''].join(' ').toLowerCase().includes(q)).slice(0, 200);
          if (!matches.length) {
            encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">没有匹配的 5E不全书条目。</div>';
          }
          matches.forEach((entry) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'encyclopedia-category-btn' + (entry.path === buwuSelectedPath ? ' lib-tree-page-active' : '');
            const label = document.createElement('span');
            label.textContent = entry.title;
            const count = document.createElement('span');
            count.className = 'encyclopedia-category-count';
            count.textContent = entry.categoryGroup || '';
            btn.appendChild(label);
            btn.appendChild(count);
            btn.addEventListener('click', () => {
              buwuSelectedPath = entry.path;
              renderRulesPage();
            });
            encyclopediaCategoryList.appendChild(btn);
          });
        } else {
          const root = buwuVersion === 'dnd5e-2024'
            ? window.ENCYCLOPEDIA_BUWU_2024_TREE
            : window.ENCYCLOPEDIA_BUWU_TREE;
          if (!root || !Array.isArray(root.children)) {
            encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">5E不全书目录未加载。</div>';
          } else {
            const allowedPaths = new Set(buwuEntries.map((e) => e.path));
            const filteredRoot = filterBuwuTree(root, allowedPaths);
            if (!filteredRoot) encyclopediaCategoryList.innerHTML = '<div class="library-empty-note">当前版本没有可显示的目录。</div>';
            else renderBuwuTreeInto(encyclopediaCategoryList, filteredRoot.children, 0);
          }
        }
        const exists = buwuEntries.some((e) => e.path === buwuSelectedPath);
        if (!exists) {
          buwuSelectedPath = buwuEntries.find((e) => e.path === '写在前面.html')?.path
            || findFirstBuwuPage(buwuVersion === 'dnd5e-2024' ? window.ENCYCLOPEDIA_BUWU_2024_TREE : window.ENCYCLOPEDIA_BUWU_TREE)
            || (buwuEntries[0] && buwuEntries[0].path)
            || null;
        }
        if (buwuSelectedPath) showBuwuFrame(buwuSelectedPath);
        else {
          encyclopediaFrame.hidden = true;
          encyclopediaArticle.hidden = true;
          encyclopediaReaderEmpty.hidden = false;
        }
      }

      function renderToolsArticle(entry) {
        if (!entry) {
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaReaderEmpty.textContent = '从左侧选择一个条目查看正文。';
          encyclopediaArticle.hidden = true;
          encyclopediaFrame.hidden = true;
          return;
        }
        encyclopediaReaderEmpty.hidden = true;
        encyclopediaArticle.hidden = false;
        encyclopediaFrame.hidden = true;
        encyclopediaFrame.removeAttribute('src');
        encyclopediaFrame.removeAttribute('srcdoc');
        encyclopediaFrame.closest('.encyclopedia-reader').classList.remove('has-frame');
        encyclopediaArticleSource.textContent = '5etools';
        encyclopediaArticleCategory.textContent = entry.category || '';
        const view = toolsEntryView(entry);
        const editionLabel = entry.edition === 'dnd5e-2024' ? '5E 2024' : (entry.edition === 'dnd5e-2014' ? '5E 2014' : '通用');
        encyclopediaArticleMeta.textContent = editionLabel + (entry.source ? ' · ' + entry.source : '') + ' · ' + (encyclopediaLanguage === 'en' ? 'English' : '中文');
        encyclopediaArticleTitle.textContent = view.title || '未命名条目';
        encyclopediaArticleBody.classList.add('is-html');
        encyclopediaArticleBody.innerHTML = renderFiveToolsHtml(entry);
        encyclopediaArticleExtra.textContent = 'HTML 资料页 · 数据来源 5etools · ' + (encyclopediaLanguage === 'en' ? 'English' : '中文');
      }

      function renderToolsLibrary(all) {
        encyclopediaNavHead.textContent = '分类';
        const tools = all.filter((e) => e.sourceKey === 'tools' && editionMatches(e, rulesEdition));
        renderEncyclopediaCategories(tools);
        const q = (rulesQuery || '').trim().toLowerCase();
        const filtered = tools.filter((e) => {
          if (encyclopediaCategory !== 'all' && e.group !== encyclopediaCategory) return false;
          if (!q) return true;
          const view = toolsEntryView(e);
          return [view.title, view.meta, view.content, e.title, e.titleEn, e.content, e.contentEn, e.category || ''].join(' ').toLowerCase().includes(q);
        });
        const shown = filtered.slice(0, 140);
        encyclopediaResultCount.textContent = filtered.length > shown.length
          ? ('显示前 ' + shown.length + ' / 共 ' + filtered.length + ' 条')
          : ('共 ' + filtered.length + ' 条');
        rulesList.innerHTML = '';
        rulesEmpty.hidden = filtered.length > 0;
        shown.forEach((entry) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'encyclopedia-result';
          btn.dataset.entryId = entry.id;
          if (entry.id === encyclopediaSelectedId) btn.classList.add('active');
          const top = document.createElement('div');
          top.className = 'encyclopedia-result-top';
          const view = toolsEntryView(entry);
          const title = document.createElement('span');
          title.className = 'encyclopedia-result-title';
          title.textContent = view.title || '未命名条目';
          const source = document.createElement('span');
          source.className = 'encyclopedia-result-source tools';
          source.textContent = '5etools';
          top.appendChild(title);
          top.appendChild(source);
          const preview = document.createElement('div');
          preview.className = 'encyclopedia-result-preview';
          preview.textContent = (view.meta ? view.meta + ' · ' : '') + (view.excerpt || '');
          btn.appendChild(top);
          btn.appendChild(preview);
          btn.addEventListener('click', () => {
            encyclopediaSelectedId = entry.id;
            rulesList.querySelectorAll('.encyclopedia-result').forEach((el) => {
              el.classList.toggle('active', el.dataset.entryId === entry.id);
            });
            renderToolsArticle(entry);
          });
          rulesList.appendChild(btn);
        });
        let selected = shown.find((e) => e.id === encyclopediaSelectedId);
        if (!selected && shown.length) {
          selected = shown[0];
          encyclopediaSelectedId = selected.id;
          rulesList.querySelectorAll('.encyclopedia-result').forEach((el) => {
            el.classList.toggle('active', el.dataset.entryId === selected.id);
          });
        }
        renderToolsArticle(selected || null);
      }

      const USER_LIB_DB = 'dnd_console_library_v1';
      function openUserLibraryDb() {
        if (userLibraryDbPromise) return userLibraryDbPromise;
        userLibraryDbPromise = new Promise((resolve, reject) => {
          if (!window.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
          const req = indexedDB.open(USER_LIB_DB, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('nodes')) db.createObjectStore('nodes', { keyPath: 'id' });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error || new Error('IndexedDB 打开失败'));
        });
        userLibraryDbPromise.catch(() => { userLibraryDbPromise = null; });
        return userLibraryDbPromise;
      }

      function userLibraryTx(mode, action) {
        return openUserLibraryDb().then((db) => new Promise((resolve, reject) => {
          const tx = db.transaction('nodes', mode);
          const req = action(tx.objectStore('nodes'));
          tx.oncomplete = () => resolve(req ? req.result : undefined);
          tx.onerror = () => reject(tx.error || new Error('我的资料存储失败'));
          tx.onabort = () => reject(tx.error || new Error('我的资料存储中止'));
        }));
      }

      function ensureUserLibraryLoaded() {
        if (Array.isArray(userLibraryNodes)) return Promise.resolve();
        return userLibraryTx('readonly', (os) => os.getAll())
          .then((rows) => { userLibraryNodes = Array.isArray(rows) ? rows : []; })
          .catch(() => { userLibraryNodes = []; showToast('我的资料读取失败'); });
      }

      function saveUserLibraryNode(node) {
        return userLibraryTx('readwrite', (os) => os.put(node)).then(() => {
          if (!Array.isArray(userLibraryNodes)) userLibraryNodes = [];
          const idx = userLibraryNodes.findIndex((n) => n.id === node.id);
          if (idx >= 0) userLibraryNodes[idx] = node;
          else userLibraryNodes.push(node);
        });
      }

      function deleteUserLibraryNodes(ids) {
        return openUserLibraryDb().then((db) => new Promise((resolve, reject) => {
          const tx = db.transaction('nodes', 'readwrite');
          const os = tx.objectStore('nodes');
          ids.forEach((id) => os.delete(id));
          tx.oncomplete = () => {
            const set = new Set(ids);
            userLibraryNodes = (userLibraryNodes || []).filter((n) => !set.has(n.id));
            resolve();
          };
          tx.onerror = () => reject(tx.error || new Error('删除失败'));
        }));
      }

      function collectUserLibraryDescendants(id) {
        const ids = [id];
        let changed = true;
        while (changed) {
          changed = false;
          (userLibraryNodes || []).forEach((n) => {
            if (n.parentId && ids.includes(n.parentId) && !ids.includes(n.id)) {
              ids.push(n.id);
              changed = true;
            }
          });
        }
        return ids;
      }

      function renderMineFolderTree(container, parentId, depth) {
        const folders = (userLibraryNodes || [])
          .filter((n) => n.type === 'folder' && (n.parentId || null) === parentId)
          .sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN'));
        folders.forEach((folder) => {
          const row = document.createElement('div');
          row.className = 'lib-tree-row';
          row.style.paddingLeft = (depth * 12) + 'px';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'encyclopedia-category-btn' + (userLibraryFolderId === folder.id ? ' active' : '');
          const label = document.createElement('span');
          label.textContent = '▸ ' + folder.name;
          btn.appendChild(label);
          btn.addEventListener('click', () => {
            userLibraryFolderId = folder.id;
            userLibrarySelectedId = null;
            renderRulesPage();
          });
          row.appendChild(btn);
          container.appendChild(row);
          renderMineFolderTree(container, folder.id, depth + 1);
        });
      }

      function openMineFile(file) {
        encyclopediaReaderEmpty.hidden = true;
        encyclopediaArticle.hidden = false;
        encyclopediaFrame.hidden = true;
        encyclopediaArticleSource.textContent = '我的资料';
        encyclopediaArticleCategory.textContent = '导入文件';
        encyclopediaArticleMeta.textContent = file.kind || 'text';
        encyclopediaArticleTitle.textContent = file.name || '未命名文件';
        encyclopediaArticleExtra.textContent = '';
        encyclopediaArticleBody.classList.remove('is-html');
        if (file.kind === 'html') {
          encyclopediaArticle.hidden = true;
          encyclopediaFrame.hidden = false;
          encyclopediaFrame.closest('.encyclopedia-reader').classList.add('has-frame');
          encyclopediaFrame.removeAttribute('src');
          encyclopediaFrame.setAttribute('sandbox', 'allow-scripts');
          encyclopediaFrame.srcdoc = file.content || '';
        } else {
          encyclopediaFrame.removeAttribute('src');
          encyclopediaFrame.removeAttribute('srcdoc');
          encyclopediaFrame.removeAttribute('sandbox');
          encyclopediaFrame.closest('.encyclopedia-reader').classList.remove('has-frame');
          encyclopediaArticleBody.textContent = file.content || '';
        }
      }

      function renderMineLibrary() {
        encyclopediaNavHead.textContent = '文件夹';
        encyclopediaCategoryList.innerHTML = '';
        const rootBtn = document.createElement('button');
        rootBtn.type = 'button';
        rootBtn.className = 'encyclopedia-category-btn' + (userLibraryFolderId === null ? ' active' : '');
        rootBtn.textContent = '我的资料（根目录）';
        rootBtn.addEventListener('click', () => {
          userLibraryFolderId = null;
          userLibrarySelectedId = null;
          renderRulesPage();
        });
        encyclopediaCategoryList.appendChild(rootBtn);
        renderMineFolderTree(encyclopediaCategoryList, null, 0);
        if (!userLibraryNodes || !userLibraryNodes.length) {
          const note = document.createElement('div');
          note.className = 'library-empty-note';
          note.textContent = '还没有导入资料。点击上方「新建文件夹」或「导入资料」。';
          encyclopediaCategoryList.appendChild(note);
        }

        const q = (rulesQuery || '').trim().toLowerCase();
        const children = (userLibraryNodes || [])
          .filter((n) => (n.parentId || null) === (userLibraryFolderId || null))
          .filter((n) => !q || String(n.name || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q))
          .sort((a, b) => {
            if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
            return String(a.name).localeCompare(String(b.name), 'zh-CN');
          });
        encyclopediaResultCount.textContent = '共 ' + children.length + ' 项';
        rulesList.innerHTML = '';
        rulesEmpty.hidden = children.length > 0;
        children.forEach((node) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'encyclopedia-result' + (node.id === userLibrarySelectedId ? ' active' : '');
          const top = document.createElement('div');
          top.className = 'encyclopedia-result-top';
          const icon = document.createElement('span');
          icon.className = 'encyclopedia-result-icon';
          icon.textContent = node.type === 'folder' ? '▸' : '·';
          const title = document.createElement('span');
          title.className = 'encyclopedia-result-title';
          title.textContent = node.name || '未命名';
          const badge = document.createElement('span');
          badge.className = 'encyclopedia-result-source';
          badge.textContent = node.type === 'folder' ? '文件夹' : (node.kind || 'file').toUpperCase();
          top.appendChild(icon);
          top.appendChild(title);
          top.appendChild(badge);
          const preview = document.createElement('div');
          preview.className = 'encyclopedia-result-preview';
          preview.textContent = node.type === 'folder' ? '文件夹' : (node.content || '').replace(/\s+/g, ' ').slice(0, 80);
          btn.appendChild(top);
          btn.appendChild(preview);
          btn.addEventListener('click', () => {
            userLibrarySelectedId = node.id;
            if (node.type === 'folder') {
              userLibraryFolderId = node.id;
              userLibrarySelectedId = null;
              renderRulesPage();
            } else {
              rulesList.querySelectorAll('.encyclopedia-result').forEach((el) => el.classList.toggle('active', el === btn));
              openMineFile(node);
            }
          });
          rulesList.appendChild(btn);
        });
        if (!children.length) {
          encyclopediaReaderEmpty.hidden = false;
          encyclopediaArticle.hidden = true;
          encyclopediaFrame.hidden = true;
        }
      }

      function createUserLibraryFolder() {
        ensureUserLibraryLoaded().then(() => {
          const name = window.prompt('新建文件夹名称：', '新文件夹');
          if (name === null) return;
          const clean = name.trim();
          if (!clean) { showToast('文件夹名称不能为空'); return; }
          const node = {
            id: 'lib_f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
            type: 'folder',
            name: clean,
            parentId: userLibraryFolderId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          saveUserLibraryNode(node).then(() => {
            showToast('文件夹已创建');
            renderRulesPage();
          }).catch(() => showToast('文件夹创建失败'));
        });
      }

      function importUserLibraryFiles(fileList) {
        const files = Array.from(fileList || []);
        if (!files.length) return;
        ensureUserLibraryLoaded().then(() => Promise.all(files.map((file) => {
          const lower = file.name.toLowerCase();
          let kind = 'text';
          if (lower.endsWith('.html') || lower.endsWith('.htm')) kind = 'html';
          else if (lower.endsWith('.md') || lower.endsWith('.markdown')) kind = 'markdown';
          else if (lower.endsWith('.json')) kind = 'json';
          return file.text().then((text) => ({
            id: 'lib_f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
            type: 'file',
            name: file.name,
            parentId: userLibraryFolderId,
            kind,
            content: text,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }));
        }))).then((nodes) => {
          if (!nodes.length) return;
          return Promise.all(nodes.map(saveUserLibraryNode)).then(() => {
            showToast('已导入 ' + nodes.length + ' 个资料文件');
            userLibrarySelectedId = nodes[0].id;
            renderRulesPage();
            openMineFile(nodes[0]);
          });
        }).catch(() => showToast('导入资料失败'));
      }

      function renameUserLibraryNode() {
        if (!userLibrarySelectedId) { showToast('请先选择一个文件或文件夹'); return; }
        const node = (userLibraryNodes || []).find((n) => n.id === userLibrarySelectedId);
        if (!node) return;
        const name = window.prompt('重命名：', node.name || '');
        if (name === null) return;
        const clean = name.trim();
        if (!clean) { showToast('名称不能为空'); return; }
        node.name = clean;
        node.updatedAt = new Date().toISOString();
        saveUserLibraryNode(node).then(() => {
          showToast('已重命名');
          renderRulesPage();
        }).catch(() => showToast('重命名失败'));
      }

      function deleteUserLibraryNode() {
        if (!userLibrarySelectedId) { showToast('请先选择一个文件或文件夹'); return; }
        const node = (userLibraryNodes || []).find((n) => n.id === userLibrarySelectedId);
        if (!node) return;
        if (!window.confirm('删除「' + (node.name || '未命名') + '」？文件夹内的内容会一起删除。')) return;
        const ids = collectUserLibraryDescendants(node.id);
        deleteUserLibraryNodes(ids).then(() => {
          if (ids.includes(userLibraryFolderId)) userLibraryFolderId = null;
          userLibrarySelectedId = null;
          showToast('已删除');
          renderRulesPage();
        }).catch(() => showToast('删除失败'));
      }

      function getCampaignEncounters() {
        return readEncounters().filter((e) => e.campaignId === currentCampaignId && e.sessionId === currentCombatSessionId);
      }

      function getCurrentEncounter() {
        return getCampaignEncounters().find((e) => e.id === currentEncounterId) || null;
      }

      function saveEncounterRecord(encounter) {
        if (!encounter) return false;
        const all = readEncounters();
        const idx = all.findIndex((e) => e.id === encounter.id);
        encounter.updatedAt = new Date().toISOString();
        if (idx >= 0) all[idx] = encounter;
        else all.push(encounter);
        return writeEncounters(all);
      }

      function addEncounterLog(encounter, text) {
        if (!encounter) return;
        if (!Array.isArray(encounter.log)) encounter.log = [];
        encounter.log.push({ at: new Date().toISOString(), text });
        if (encounter.log.length > 80) encounter.log = encounter.log.slice(-80);
      }

      function sortCombatants(encounter) {
        if (!encounter || !Array.isArray(encounter.combatants)) return [];
        return encounter.combatants.slice().sort((a, b) => {
          const diff = (Number(b.initiative) || 0) - (Number(a.initiative) || 0);
          return diff !== 0 ? diff : String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN');
        });
      }

      function renderCombatPage() {
        if (!currentCampaignId || !currentCombatSessionId) {
          combatCampaignPill.textContent = '请从战役会话进入';
          encounterSelect.innerHTML = '';
          combatantList.innerHTML = '';
          combatantEmpty.hidden = false;
          combatantEmpty.textContent = '请先进入战役，再点击某一场会话上的「遭遇与战斗」。';
          combatRoundInfo.textContent = '未选择遭遇';
          combatLog.innerHTML = '';
          return;
        }
        const session = readSessions().find((s) => s.id === currentCombatSessionId);
        const sessionIndex = getCampaignSessions().findIndex((s) => s.id === currentCombatSessionId);
        const sessionName = session
          ? ((sessionIndex >= 0 ? (sessionIndex + 1) + '. ' : '') + (session.title || '未命名会话'))
          : '未知会话';
        combatCampaignPill.textContent = ((currentCampaign && currentCampaign.name) || '当前战役') + ' · ' + sessionName;
        const list = getCampaignEncounters();
        if (!list.some((e) => e.id === currentEncounterId)) {
          currentEncounterId = list.length ? list[0].id : null;
        }
        encounterSelect.innerHTML = '';
        if (!list.length) {
          const option = document.createElement('option');
          option.value = '';
          option.textContent = '暂无遭遇';
          encounterSelect.appendChild(option);
        } else {
          list.forEach((enc) => {
            const option = document.createElement('option');
            option.value = enc.id;
            option.textContent = enc.name || '未命名遭遇';
            encounterSelect.appendChild(option);
          });
          encounterSelect.value = currentEncounterId;
        }
        renderCombatants();
        renderCombatLog();
      }

      function renderCombatants() {
        const enc = getCurrentEncounter();
        combatantList.innerHTML = '';
        if (!enc) {
          combatantEmpty.hidden = false;
          combatantEmpty.textContent = '还没有遭遇。点击上方「新建遭遇」开始。';
          combatRoundInfo.textContent = '未选择遭遇';
          return;
        }
        if (!Array.isArray(enc.combatants)) enc.combatants = [];
        const sorted = sortCombatants(enc);
        enc.combatants = sorted;
        if (enc.turnIndex == null || enc.turnIndex < 0 || enc.turnIndex >= sorted.length) enc.turnIndex = 0;
        const current = sorted[enc.turnIndex];
        combatRoundInfo.textContent = '第 ' + (enc.round || 1) + ' 轮' + (current ? ' · 当前 ' + current.name : '');
        combatantEmpty.hidden = sorted.length > 0;
        combatantEmpty.textContent = '还没有参战者，先在上方加入。';
        sorted.forEach((c, index) => {
          const row = document.createElement('div');
          row.className = 'combatant-row' + (index === enc.turnIndex ? ' current' : '');

          const init = document.createElement('div');
          init.className = 'combatant-init';
          init.textContent = String(c.initiative ?? c.initMod ?? 0);
          init.title = '先攻总值';

          const name = document.createElement('div');
          name.className = 'combatant-name';
          name.textContent = c.name || '未命名';

          const hp = document.createElement('input');
          hp.type = 'number';
          hp.min = '0';
          hp.max = '9999';
          hp.value = c.hp ?? 0;
          hp.title = '当前 HP';
          hp.addEventListener('change', () => {
            c.hp = Math.max(0, Number.parseInt(hp.value, 10) || 0);
            if (c.maxHp != null && c.hp > c.maxHp) c.maxHp = c.hp;
            addEncounterLog(enc, c.name + ' HP 变为 ' + c.hp);
            saveEncounterRecord(enc);
            renderCombatLog();
          });

          const ac = document.createElement('input');
          ac.type = 'number';
          ac.min = '0';
          ac.max = '99';
          ac.value = c.ac ?? 10;
          ac.title = 'AC';
          ac.addEventListener('change', () => {
            c.ac = Math.max(0, Number.parseInt(ac.value, 10) || 0);
            saveEncounterRecord(enc);
          });

          const status = document.createElement('input');
          status.type = 'text';
          status.maxLength = 40;
          status.value = c.status || '';
          status.placeholder = '状态，例如：倒地 / 中毒';
          status.title = '状态';
          status.addEventListener('change', () => {
            c.status = status.value.trim();
            addEncounterLog(enc, c.name + (c.status ? ' 状态：' + c.status : ' 状态已清除'));
            saveEncounterRecord(enc);
            renderCombatLog();
          });

          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'combatant-remove';
          remove.textContent = '×';
          remove.title = '移除参战者';
          remove.addEventListener('click', () => {
            enc.combatants = enc.combatants.filter((x) => x.id !== c.id);
            if (enc.turnIndex >= enc.combatants.length) enc.turnIndex = 0;
            addEncounterLog(enc, '移除参战者：' + c.name);
            saveEncounterRecord(enc);
            renderCombatants();
            renderCombatLog();
          });

          row.appendChild(init);
          row.appendChild(name);
          row.appendChild(hp);
          row.appendChild(ac);
          row.appendChild(status);
          row.appendChild(remove);
          combatantList.appendChild(row);
        });
      }

      function renderCombatLog() {
        const enc = getCurrentEncounter();
        combatLog.innerHTML = '';
        if (!enc || !Array.isArray(enc.log) || !enc.log.length) {
          const empty = document.createElement('div');
          empty.textContent = '暂无战斗记录。';
          combatLog.appendChild(empty);
          return;
        }
        enc.log.slice(-30).forEach((entry) => {
          const line = document.createElement('div');
          line.textContent = '[' + formatTime(entry.at).slice(6) + '] ' + entry.text;
          combatLog.appendChild(line);
        });
        combatLog.scrollTop = combatLog.scrollHeight;
      }

      function createEncounter() {
        if (!currentCampaignId || !currentCombatSessionId) {
          showToast('请先从战役会话进入');
          return;
        }
        const count = getCampaignEncounters().length + 1;
        const name = window.prompt('遭遇名称：', '遭遇 ' + count);
        if (name === null) return;
        const enc = {
          id: 'enc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          campaignId: currentCampaignId,
          sessionId: currentCombatSessionId,
          name: name.trim() || ('遭遇 ' + count),
          round: 1,
          turnIndex: 0,
          combatants: [],
          log: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        if (!saveEncounterRecord(enc)) return;
        currentEncounterId = enc.id;
        renderCombatPage();
        showToast('遭遇已创建');
      }

      function deleteEncounter() {
        const enc = getCurrentEncounter();
        if (!enc) {
          showToast('没有可删除的遭遇');
          return;
        }
        if (!window.confirm('删除遭遇「' + (enc.name || '未命名') + '」？')) return;
        const all = readEncounters().filter((e) => e.id !== enc.id);
        if (!writeEncounters(all)) return;
        currentEncounterId = null;
        renderCombatPage();
        showToast('遭遇已删除');
      }

      function addCombatant(event) {
        if (event) event.preventDefault();
        const enc = getCurrentEncounter();
        if (!enc) {
          showToast('请先新建一个遭遇');
          return;
        }
        const name = combatantNameInput.value.trim();
        if (!name) {
          showToast('请输入参战者名称');
          combatantNameInput.focus();
          return;
        }
        const initMod = Number.parseInt(combatantInitInput.value, 10) || 0;
        const hp = Math.max(1, Number.parseInt(combatantHpInput.value, 10) || 10);
        const ac = Math.max(0, Number.parseInt(combatantAcInput.value, 10) || 10);
        const c = {
          id: 'cb_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          name,
          initMod,
          initiative: initMod,
          hp,
          maxHp: hp,
          ac,
          status: ''
        };
        if (!Array.isArray(enc.combatants)) enc.combatants = [];
        enc.combatants.push(c);
        addEncounterLog(enc, '加入参战者：' + name + '（先攻调整 ' + signed(initMod) + '，HP ' + hp + '，AC ' + ac + '）');
        if (!saveEncounterRecord(enc)) return;
        combatantForm.reset();
        combatantHpInput.value = '10';
        combatantAcInput.value = '10';
        combatantNameInput.focus();
        renderCombatants();
        renderCombatLog();
      }

      function rollEncounterInitiative() {
        const enc = getCurrentEncounter();
        if (!enc || !Array.isArray(enc.combatants) || !enc.combatants.length) {
          showToast('请先添加参战者');
          return;
        }
        enc.combatants.forEach((c) => {
          const d = Math.floor(Math.random() * 20) + 1;
          c.initiative = d + (Number(c.initMod) || 0);
          c.initRoll = d;
        });
        enc.combatants = sortCombatants(enc);
        enc.turnIndex = 0;
        enc.round = 1;
        addEncounterLog(enc, '掷先攻：' + enc.combatants.map((c) => c.name + ' ' + c.initiative).join('，'));
        saveEncounterRecord(enc);
        renderCombatPage();
        showToast('先攻已排序');
      }

      function nextEncounterTurn() {
        const enc = getCurrentEncounter();
        if (!enc || !Array.isArray(enc.combatants) || !enc.combatants.length) return;
        enc.combatants = sortCombatants(enc);
        enc.turnIndex = (Number(enc.turnIndex) || 0) + 1;
        if (enc.turnIndex >= enc.combatants.length) {
          enc.turnIndex = 0;
          enc.round = (Number(enc.round) || 1) + 1;
          addEncounterLog(enc, '进入第 ' + enc.round + ' 轮');
        }
        const current = enc.combatants[enc.turnIndex];
        if (current) addEncounterLog(enc, '轮到 ' + current.name);
        saveEncounterRecord(enc);
        renderCombatants();
        renderCombatLog();
      }

      function selectDiceSides(sides) {
        currentDiceSides = Number(sides) || 20;
        diceButtons.querySelectorAll('.dice-btn').forEach((btn) => {
          btn.classList.toggle('active', Number(btn.dataset.dice) === currentDiceSides);
        });
        diceResult.textContent = '已选择 d' + currentDiceSides;
      }

      function rollDice() {
        const mod = Number.parseInt(diceModifierInput.value, 10) || 0;
        const roll = Math.floor(Math.random() * currentDiceSides) + 1;
        const total = roll + mod;
        diceResult.textContent = 'd' + currentDiceSides + ' 掷出 ' + roll + (mod ? ' ' + signed(mod) : '') + ' = ' + total;
        const enc = getCurrentEncounter();
        if (enc) {
          addEncounterLog(enc, '掷骰：d' + currentDiceSides + ' = ' + roll + (mod ? ' ' + signed(mod) : '') + '，总计 ' + total);
          saveEncounterRecord(enc);
          renderCombatLog();
        }
      }

      function switchCharacterTab(tabName) {
        document.querySelectorAll('.sheet-tab').forEach((tab) => {
          const active = tab.dataset.tab === tabName;
          tab.classList.toggle('active', active);
          tab.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        document.querySelectorAll('.sheet-tab-panel').forEach((panel) => {
          panel.hidden = panel.dataset.panel !== tabName;
        });
        if (tabName === 'background') {
          setTimeout(autoGrowBackground, 0);
        }
      }

      function openCharacter(character) {
        currentCharacterId = character ? character.id : null;
        characterReadOnly = !isDM && !!character && !canEditCharacter(character);
        populateCharacterForm(character || null);
        if (!isDM && !characterReadOnly) {
          charPlayer.value = getCurrentPlayerName();
        }
        applyCharacterReadOnly();
        switchCharacterTab('basic');
        setView('character');
        window.scrollTo({ top: 0 });
        setTimeout(autoGrowBackground, 30);
        if (!characterReadOnly) setTimeout(() => charName.focus(), 30);
      }

      function applyCharacterReadOnly() {
        views.character.classList.toggle('read-only', characterReadOnly);
        characterSaveBtn.hidden = characterReadOnly;
        charImportBtn.hidden = !isDM;
        const canSeePrivate = !characterReadOnly;
        charTabBackground.hidden = !canSeePrivate;
        charTabNotes.hidden = !canSeePrivate;
        views.character.querySelectorAll('.sheet-shell input, .sheet-shell textarea, .sheet-shell button').forEach((el) => {
          if (el.id === 'charImageInput') return;
          el.disabled = characterReadOnly;
        });
        if (!isDM) {
          if (!characterReadOnly) {
            charPlayer.value = getCurrentPlayerName();
          }
          charPlayer.disabled = true;
        }
        if (characterReadOnly) {
          characterPageTitle.textContent = '查看角色卡';
          characterKicker.textContent = '只读查看' + (currentCampaign ? ' · ' + currentCampaign.name : '');
        } else {
          const isEdit = !!currentCharacterId;
          characterPageTitle.textContent = isEdit ? '编辑角色卡' : '新建角色卡';
          characterKicker.textContent = (isEdit ? '编辑角色卡' : '新建角色卡') +
            (currentCampaign ? ' · ' + currentCampaign.name : '');
        }
      }

      function autosaveCharacterNotes() {
        if (characterReadOnly || !currentCharacterId) return;
        const chars = readCharacters();
        const idx = chars.findIndex((c) => c.id === currentCharacterId);
        if (idx < 0) return;
        if (!isDM && !canEditCharacter(chars[idx])) return;
        chars[idx] = Object.assign({}, chars[idx], {
          notes: charNotes.value,
          updatedAt: new Date().toISOString()
        });
        if (writeCharacters(chars)) {
          if (notesSaveHint) notesSaveHint.textContent = '笔记已自动保存';
        } else if (notesSaveHint) {
          notesSaveHint.textContent = '笔记保存失败';
        }
      }

      function autoGrowBackground() {
        if (!charBackground) return;
        charBackground.style.height = 'auto';
        charBackground.style.height = Math.max(360, charBackground.scrollHeight + 2) + 'px';
      }

      function populateCharacterForm(character) {
        const data = character ? Object.assign(defaultCharacter(), character) : defaultCharacter();
        const abilities = Object.assign(defaultCharacter().abilities, data.abilities || {});
        charName.value = data.name || '';
        charPlayer.value = data.playerName || '';
        charRace.value = data.race || '';
        charGender.value = data.gender || '';
        charAlignment.value = data.alignment || '';
        charClass.value = data.className || '';
        charSubclass.value = data.subclass || '';
        charDeity.value = data.deity || '';
        charLevel.value = data.level || 1;
        currentCharacterImage = data.image || '';
        const asyncImageCharacterId = character && character.id;
        if (!currentCharacterImage && asyncImageCharacterId && data.imageStored) {
          mediaGet(asyncImageCharacterId).then((url) => {
            if (url && currentCharacterId === asyncImageCharacterId) {
              currentCharacterImage = url;
              updateCharacterPortrait();
            }
          }).catch(() => {});
        }
        charStr.value = abilities.str;
        charDex.value = abilities.dex;
        charCon.value = abilities.con;
        charInt.value = abilities.int;
        charWis.value = abilities.wis;
        charCha.value = abilities.cha;
        charAc.value = data.ac ?? 10;
        charSpeed.value = data.speed ?? 30;
        charCurrentHp.value = data.currentHp ?? 10;
        charMaxHp.value = data.maxHp ?? 10;
        charTools.value = data.tools || '';
        charPersonality.value = data.personality || '';
        charIdeals.value = data.ideals || '';
        charBonds.value = data.bonds || '';
        charFlaws.value = data.flaws || '';
        charBackground.value = data.background || '';
        charNotes.value = data.notes || '';
        if (notesSaveHint) notesSaveHint.textContent = '笔记会随角色卡一起保存';
        charFeatures.value = typeof data.features === 'string' ? data.features : '';

        currentSkillState = {};
        SKILL_DEFS.forEach((def) => {
          const raw = data.skills && typeof data.skills === 'object' ? data.skills[def.key] : null;
          currentSkillState[def.key] = {
            proficient: !!(raw && raw.proficient),
            extra: raw && Number.isFinite(Number(raw.extra)) ? Number(raw.extra) : 0
          };
        });
        currentFeatureDetails = Array.isArray(data.featureDetails) ? data.featureDetails : [];
        currentEquipment = Array.isArray(data.equipment) ? data.equipment : [];
        const saves = Object.assign(defaultCharacter().saves, data.saves || {});
        document.querySelectorAll('.save-check').forEach((cb) => {
          cb.checked = !!saves[cb.dataset.save];
        });

        const ruleLabel = currentCampaign
          ? (RULE_LABELS[currentCampaign.rulesVersion] || currentCampaign.rulesVersion)
          : 'D&D 5E';
        characterRulePill.textContent = ruleLabel;
        sheetRuleBadge.textContent = ruleLabel;
        characterPageTitle.textContent = character ? '编辑角色卡' : '新建角色卡';
        characterKicker.textContent = (character ? '编辑角色卡' : '新建角色卡') +
          (currentCampaign ? ' · ' + currentCampaign.name : '');
        renderSkillGroups();
        renderFeatureDetails();
        renderEquipmentTable();
        updateCharacterDerived();
        updateCharacterPortrait();
      }

      function renderEquipmentTable() {
        if (!charEquipmentTable) return;
        charEquipmentTable.innerHTML = '';
        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        ['类别', '名称', '特性 / 说明'].forEach((label) => {
          const th = document.createElement('th');
          th.textContent = label;
          headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        charEquipmentTable.appendChild(thead);

        const tbody = document.createElement('tbody');
        if (!currentEquipment.length) {
          const tr = document.createElement('tr');
          const td = document.createElement('td');
          td.colSpan = 3;
          td.className = 'equipment-empty';
          td.textContent = '暂无装备';
          tr.appendChild(td);
          tbody.appendChild(tr);
        } else {
          currentEquipment.forEach((item) => {
            const tr = document.createElement('tr');
            const category = document.createElement('td');
            category.className = 'equip-category';
            category.textContent = item.category || '—';
            const name = document.createElement('td');
            name.className = 'equip-name';
            name.textContent = item.name || '—';
            const detail = document.createElement('td');
            detail.className = 'equip-detail';
            detail.textContent = item.detail || '';
            tr.appendChild(category);
            tr.appendChild(name);
            tr.appendChild(detail);
            tbody.appendChild(tr);
          });
        }
        charEquipmentTable.appendChild(tbody);
      }

      function getAbilityMods() {
        const fields = { str: charStr, dex: charDex, con: charCon, int: charInt, wis: charWis, cha: charCha };
        const mods = {};
        Object.keys(fields).forEach((key) => {
          const score = clampInt(fields[key].value, 10, 1, 30);
          mods[key] = Core.abilityMod(score);
        });
        return mods;
      }

      function getProficiencyBonus() {
        return Core.proficiencyBonus(charLevel.value);
      }

      function computeSkillTotal(def) {
        return Core.skillTotal(getAbilityMods(), currentSkillState, def, getProficiencyBonus());
      }

      function renderSkillGroups() {
        charSkillGroups.innerHTML = '';
        SKILL_GROUPS.forEach((group) => {
          const defs = SKILL_DEFS.filter((d) => d.group === group);
          const wrap = document.createElement('div');
          wrap.className = 'skill-group';
          const title = document.createElement('div');
          title.className = 'skill-group-title';
          title.textContent = group;
          wrap.appendChild(title);
          const grid = document.createElement('div');
          grid.className = 'skill-grid';
          defs.forEach((def) => {
            const state = currentSkillState[def.key] || { proficient: false, extra: 0 };
            const row = document.createElement('div');
            row.className = 'skill-row';

            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.className = 'skill-check';
            cb.dataset.skill = def.key;
            cb.checked = !!state.proficient;
            cb.title = '熟练加值 ' + signed(getProficiencyBonus());
            cb.addEventListener('change', () => {
              currentSkillState[def.key].proficient = cb.checked;
              updateSkillTotals();
            });

            const name = document.createElement('span');
            name.className = 'skill-name';
            name.textContent = def.name;

            const extraWrap = document.createElement('span');
            extraWrap.className = 'skill-extra-wrap';
            const extraLabel = document.createElement('span');
            extraLabel.textContent = '额外';
            const extraInput = document.createElement('input');
            extraInput.type = 'number';
            extraInput.className = 'skill-extra-input';
            extraInput.dataset.skill = def.key;
            extraInput.value = state.extra ? state.extra : '';
            extraInput.placeholder = '0';
            extraInput.title = '额外加值';
            extraInput.addEventListener('input', () => {
              currentSkillState[def.key].extra = Number(extraInput.value) || 0;
              updateSkillTotals();
            });
            extraWrap.appendChild(extraLabel);
            extraWrap.appendChild(extraInput);

            const total = document.createElement('span');
            total.className = 'skill-total';
            total.dataset.total = def.key;
            total.textContent = signed(computeSkillTotal(def));

            row.appendChild(cb);
            row.appendChild(name);
            row.appendChild(extraWrap);
            row.appendChild(total);
            grid.appendChild(row);
          });
          wrap.appendChild(grid);
          charSkillGroups.appendChild(wrap);
        });
      }

      function updateSkillTotals() {
        document.querySelectorAll('.skill-total').forEach((el) => {
          const def = SKILL_DEFS.find((d) => d.key === el.dataset.total);
          if (def) el.textContent = signed(computeSkillTotal(def));
        });
      }

      function renderFeatureDetails() {
        const containers = {
          race: charRaceFeatures,
          class: charClassFeatures,
          feat: charFeatFeatures
        };
        Object.values(containers).forEach((el) => { el.innerHTML = ''; });

        const buckets = { race: [], class: [], feat: [] };
        currentFeatureDetails.forEach((item) => {
          const group = item.group || '';
          if (group.includes('职业')) buckets.class.push(item);
          else if (group.includes('专长')) buckets.feat.push(item);
          else buckets.race.push(item);
        });

        const renderBucket = (container, items, emptyText) => {
          if (!items.length) {
            const empty = document.createElement('div');
            empty.className = 'feature-empty';
            empty.textContent = emptyText;
            container.appendChild(empty);
            return;
          }
          const groups = new Map();
          items.forEach((item) => {
            const group = item.group || '';
            if (!groups.has(group)) groups.set(group, []);
            groups.get(group).push(item);
          });
          groups.forEach((list, groupName) => {
            const groupEl = document.createElement('div');
            groupEl.className = 'feature-group';
            if (groupName) {
              const title = document.createElement('div');
              title.className = 'feature-group-title';
              title.textContent = groupName;
              groupEl.appendChild(title);
            }
            list.forEach((item) => {
              const entry = document.createElement('div');
              entry.className = 'feature-entry';
              const name = document.createElement('div');
              name.className = 'feature-name';
              name.textContent = item.name || '';
              const desc = document.createElement('p');
              desc.className = 'feature-desc';
              desc.textContent = item.desc || '';
              entry.appendChild(name);
              entry.appendChild(desc);
              groupEl.appendChild(entry);
            });
            container.appendChild(groupEl);
          });
        };

        renderBucket(charRaceFeatures, buckets.race, '暂无种族能力');
        renderBucket(charClassFeatures, buckets.class, '暂无职业能力');
        renderBucket(charFeatFeatures, buckets.feat, '暂无专长');
        charFeatures.hidden = currentFeatureDetails.length > 0;
      }

      function updateCharacterPortrait() {
        if (currentCharacterImage) {
          sheetPortraitImg.src = currentCharacterImage;
          sheetPortraitImg.hidden = false;
          sheetPortraitInitial.hidden = true;
          charImageRemoveBtn.hidden = false;
        } else {
          sheetPortraitImg.removeAttribute('src');
          sheetPortraitImg.hidden = true;
          sheetPortraitInitial.hidden = false;
          charImageRemoveBtn.hidden = true;
        }
        sheetPortraitInitial.textContent = (charName.value.trim().slice(0, 1) || '?');
      }

      function updateCharacterDerived() {
        const fields = [
          ['str', charStr, modStr], ['dex', charDex, modDex], ['con', charCon, modCon],
          ['int', charInt, modInt], ['wis', charWis, modWis], ['cha', charCha, modCha]
        ];
        const mods = {};
        fields.forEach(([key, input, target]) => {
          const score = clampInt(input.value, 10, 1, 30);
          const mod = Core.abilityMod(score);
          mods[key] = mod;
          target.textContent = '检定 ' + signed(mod);
        });
        sheetInitiative.textContent = signed(mods.dex || 0);
        const profBonus = getProficiencyBonus();
        document.querySelectorAll('.save-check').forEach((cb) => {
          const key = cb.dataset.save;
          const total = (mods[key] || 0) + (cb.checked ? profBonus : 0);
          const el = document.querySelector('[data-save-total="' + key + '"]');
          if (el) el.textContent = signed(total);
        });
        const maxHp = clampInt(charMaxHp.value, 1, 1, 9999);
        const curHp = clampInt(charCurrentHp.value, 0, 0, 9999);
        const pct = Math.max(0, Math.min(100, Math.round((curHp / maxHp) * 100)));
        sheetHpBar.style.width = pct + '%';
        if (sheetPortraitInitial) sheetPortraitInitial.textContent = (charName.value.trim().slice(0, 1) || '?');
        updateSkillTotals();
      }

      function getSavingThrowState() {
        const saves = {};
        document.querySelectorAll('.save-check').forEach((cb) => {
          saves[cb.dataset.save] = !!cb.checked;
        });
        return saves;
      }

      function collectCharacterData() {
        return {
          name: charName.value.trim(),
          playerName: charPlayer.value.trim(),
          race: charRace.value.trim(),
          gender: charGender.value.trim(),
          alignment: charAlignment.value.trim(),
          className: charClass.value.trim(),
          subclass: charSubclass.value.trim(),
          deity: charDeity.value.trim(),
          image: currentCharacterImage,
          level: clampInt(charLevel.value, 1, 1, 20),
          abilities: {
            str: clampInt(charStr.value, 10, 1, 30),
            dex: clampInt(charDex.value, 10, 1, 30),
            con: clampInt(charCon.value, 10, 1, 30),
            int: clampInt(charInt.value, 10, 1, 30),
            wis: clampInt(charWis.value, 10, 1, 30),
            cha: clampInt(charCha.value, 10, 1, 30)
          },
          ac: clampInt(charAc.value, 10, 0, 99),
          speed: clampInt(charSpeed.value, 30, 0, 999),
          currentHp: clampInt(charCurrentHp.value, 0, 0, 9999),
          maxHp: clampInt(charMaxHp.value, 1, 1, 9999),
          tools: charTools.value.trim(),
          skills: currentSkillState,
          saves: getSavingThrowState(),
          featureDetails: currentFeatureDetails,
          equipment: currentEquipment,
          personality: charPersonality.value.trim(),
          ideals: charIdeals.value.trim(),
          bonds: charBonds.value.trim(),
          flaws: charFlaws.value.trim(),
          features: charFeatures.value.trim(),
          notes: charNotes.value.trim(),
          background: charBackground.value.trim()
        };
      }

      function handleCharacterImageFile(file) {
        if (!file) return;
        if (!file.type || !file.type.startsWith('image/')) {
          showToast('请选择图片文件');
          return;
        }
        if (file.size > 8 * 1024 * 1024) {
          showToast('图片过大，请选择 8MB 以内的图片');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            try {
              const targetW = 600;
              const targetH = 800;
              const canvas = document.createElement('canvas');
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              const targetRatio = targetW / targetH;
              const srcRatio = img.width / img.height;
              let sx = 0;
              let sy = 0;
              let sw = img.width;
              let sh = img.height;
              if (srcRatio > targetRatio) {
                sw = Math.round(img.height * targetRatio);
                sx = Math.round((img.width - sw) / 2);
              } else {
                sh = Math.round(img.width / targetRatio);
                sy = Math.round((img.height - sh) / 2);
              }
              ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
              currentCharacterImage = canvas.toDataURL('image/jpeg', 0.88);
              updateCharacterPortrait();
              showToast('角色立绘已更新（已裁切为 600×800）');
            } catch (err) {
              showToast('图片处理失败，请换一张图片');
            }
          };
          img.onerror = () => showToast('图片读取失败');
          img.src = reader.result;
        };
        reader.onerror = () => showToast('图片读取失败');
        reader.readAsDataURL(file);
      }

      function saveCharacter() {
        if (characterReadOnly) {
          showToast('当前角色卡为只读');
          return;
        }
        if (!currentCampaignId) {
          showToast('未找到当前的战役，请先返回战役列表');
          return;
        }
        if (!isDM && currentCharacterId) {
          const existingOwn = readCharacters().find((c) => c.id === currentCharacterId);
          if (existingOwn && !canEditCharacter(existingOwn)) {
            showToast('只能修改自己的角色卡');
            return;
          }
        }
        const data = collectCharacterData();
        if (!isDM) data.playerName = getCurrentPlayerName();
        if (!data.name) {
          showToast('请填写角色名称');
          charName.focus();
          return;
        }
        const characters = readCharacters();
        const existingIndex = currentCharacterId
          ? characters.findIndex((ch) => ch.id === currentCharacterId)
          : -1;
        const now = new Date().toISOString();
        const id = existingIndex >= 0
          ? characters[existingIndex].id
          : ('ch_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7));
        const image = currentCharacterImage || '';
        const record = Object.assign({}, data, {
          id,
          campaignId: currentCampaignId,
          createdAt: existingIndex >= 0 ? characters[existingIndex].createdAt : now,
          updatedAt: now
        });
        delete record.image;
        delete record.imageStored;

        const commit = (imageStored, inlineImage) => {
          if (imageStored) record.imageStored = true;
          else if (inlineImage) {
            record.image = inlineImage;
            record.imageStored = false;
          }
          if (existingIndex >= 0) characters[existingIndex] = record;
          else characters.unshift(record);
          if (!writeCharacters(characters)) return;
          showToast('角色卡已保存');
          const freshCampaign = readCampaigns().find((c) => c.id === currentCampaignId) || currentCampaign;
          openCampaign(freshCampaign);
        };

        if (image) {
          // 立绘放进 IndexedDB，避免把 base64 图片塞进 localStorage 配额
          mediaPut(id, image).then(() => commit(true, '')).catch(() => commit(false, image));
        } else {
          mediaDelete(id).catch(() => {});
          commit(false, '');
        }
      }

      function exportCurrentCharacter() {
        if (!currentCharacterId) {
          showToast('请先保存角色卡，再导出');
          return;
        }
        const ch = readCharacters().find((c) => c.id === currentCharacterId);
        if (!ch) {
          showToast('没有找到当前角色卡');
          return;
        }
        const record = Object.assign({}, ch);
        if (currentCharacterImage) record.image = currentCharacterImage;
        delete record.imageStored;
        downloadJsonFile((ch.name || 'character') + '-角色卡.json', {
          app: 'DNDDungeonMasterTool',
          type: 'character',
          version: 1,
          exportedAt: new Date().toISOString(),
          character: record
        });
        showToast('角色卡已导出');
      }

      function importCharacterFile(file) {
        if (!file) return;
        if (!currentCampaignId) {
          showToast('请先进入一个战役');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          let data;
          try {
            data = JSON.parse(String(reader.result || ''));
          } catch (e) {
            showToast('导入失败：文件不是有效的 JSON');
            return;
          }
          let items = [];
          if (Array.isArray(data)) items = data;
          else if (data && data.character && typeof data.character === 'object') items = [data.character];
          else if (data && typeof data === 'object' && (data.name || data.className)) items = [data];
          if (!items.length) {
            showToast('导入失败：没有找到角色卡数据');
            return;
          }
          const characters = readCharacters();
          const now = new Date().toISOString();
          let imported = [];
          items.forEach((item) => {
            if (!item || typeof item !== 'object') return;
            const base = defaultCharacter();
            const record = Object.assign(base, item, {
              id: 'ch_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
              campaignId: currentCampaignId,
              createdAt: now,
              updatedAt: now
            });
            record.abilities = Object.assign(defaultCharacter().abilities, item.abilities || {});
            record.saves = Object.assign(defaultCharacter().saves, item.saves || {});
            record.skills = item.skills && typeof item.skills === 'object' ? item.skills : {};
            record.equipment = Array.isArray(item.equipment) ? item.equipment : [];
            record.featureDetails = Array.isArray(item.featureDetails) ? item.featureDetails : [];
            if (!isDM) record.playerName = getCurrentPlayerName();
            delete record.imageStored;
            characters.unshift(record);
            imported.push(record);
          });
          if (!imported.length) {
            showToast('导入失败：角色卡内容为空');
            return;
          }
          if (!writeCharacters(characters)) return;
          showToast('已导入 ' + imported.length + ' 张角色卡');
          renderPartyGrid();
          openCharacter(imported[0]);
        };
        reader.onerror = () => showToast('导入失败：无法读取文件');
        reader.readAsText(file);
      }

      function migrateCharacterImages() {
        mediaRequest('readonly', (os) => os.count()).then(() => {
          const chars = readCharacters();
          let changed = false;
          let chain = Promise.resolve();
          chars.forEach((ch) => {
            if (ch && typeof ch.image === 'string' && ch.image.indexOf('data:') === 0) {
              chain = chain.then(() => mediaPut(ch.id, ch.image).then(() => {
                delete ch.image;
                ch.imageStored = true;
                changed = true;
              }).catch(() => {}));
            }
          });
          return chain.then(() => {
            if (changed) writeCharacters(chars);
          });
        }).catch(() => {});
      }

      function renderRecent() {
        let campaigns = readCampaigns().filter((c) => !c.archivedAt);
        const invitedCampaignId = new URLSearchParams(window.location.search).get('campaign');
        if (!isDM && invitedCampaignId) {
          campaigns = campaigns.filter((c) => c.id === invitedCampaignId);
        }
        if (plHomeEmpty) plHomeEmpty.hidden = isDM || campaigns.length > 0;
        if (!campaigns.length) {
          recentCampaigns.hidden = true;
          recentGrid.innerHTML = '';
          return;
        }
        recentCampaigns.hidden = false;
        recentGrid.innerHTML = '';
        campaigns.slice(0, 3).forEach((campaign) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'recent-card';
          const top = document.createElement('div');
          top.className = 'recent-card-top';
          const name = document.createElement('span');
          name.className = 'recent-card-name';
          name.textContent = campaign.name;
          const badge = document.createElement('span');
          badge.className = 'rules-badge';
          badge.textContent = RULE_LABELS[campaign.rulesVersion] || campaign.rulesVersion;
          top.appendChild(name);
          top.appendChild(badge);
          const desc = document.createElement('div');
          desc.className = 'recent-card-desc';
          desc.textContent = campaign.createdAt ? ('创建于 ' + formatTime(campaign.createdAt)) : '刚刚创建';
          card.appendChild(top);
          card.appendChild(desc);
          card.addEventListener('click', () => openCampaign(campaign));
          recentGrid.appendChild(card);
        });
      }

      function applyProfile(profile) {
        const name = (profile && profile.name) || (isDM ? '巡天流星' : '巡星');
        accountNameText.textContent = name;
        accountNameInput.value = name;
        const ch = name.trim().slice(0, 1) || '巡';
        avatarInitial.textContent = ch;
        accountAvatarLarge.textContent = ch;
        if (isDM) {
          const dmName = getDmName();
          if (campaignHostName) campaignHostName.textContent = dmName;
          if (campaignHostAvatar) campaignHostAvatar.textContent = dmName.trim().slice(0, 1) || '巡';
        }
      }

      function applyRoleUI() {
        roleBadge.textContent = isDM ? 'DM 端' : 'PL 端';
        roleBadge.classList.toggle('pl', !isDM);
        if (accountRoleText) accountRoleText.textContent = isDM ? 'DM · 本地测试账号' : 'PL · 本地玩家账号';
        document.title = (isDM ? '[DM] ' : '[PL] ') + 'DND 地下城主工具 · 战役原型';
        if (!isDM) {
          navCreate.hidden = true;
          newCampaignBtn.hidden = true;
          detailCreateAnother.hidden = true;
          exportBackupBtn.hidden = true;
          importBackupBtn.hidden = true;
          if (homeTitle) homeTitle.textContent = '我的战役';
          if (detailHeading) detailHeading.textContent = '我的战役';
          if (detailKicker) detailKicker.textContent = 'PL 视角 · 可查看的战役';
        } else {
          navCreate.hidden = false;
          newCampaignBtn.hidden = false;
          detailCreateAnother.hidden = false;
          exportBackupBtn.hidden = false;
          importBackupBtn.hidden = false;
          if (homeTitle) homeTitle.textContent = '开启一场冒险！';
          if (detailHeading) detailHeading.textContent = '已创建的战役';
          if (detailKicker) detailKicker.textContent = '战役已创建 · 测试预览';
        }
      }

      function refreshFromStorage() {
        if (currentView === 'home') {
          renderRecent();
        } else if (currentView === 'detail') {
          renderCampaignCards();
        } else if (currentView === 'campaign' && currentCampaignId) {
          const fresh = readCampaigns().find((c) => c.id === currentCampaignId);
          if (fresh) {
            const scroll = views.campaign.scrollTop;
            openCampaign(fresh);
            views.campaign.scrollTop = scroll;
          }
        }
      }

      window.addEventListener('storage', refreshFromStorage);
      window.addEventListener('focus', refreshFromStorage);

      function updateClock() {
        const now = new Date();
        clockText.textContent = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
      }

      function copyInviteLink() {
        if (!currentCampaignId) {
          showToast('请先进入一个战役');
          return;
        }
        const url = new URL('index.html', window.location.href);
        url.search = '';
        url.searchParams.set('role', 'pl');
        url.searchParams.set('campaign', currentCampaignId);
        const link = url.toString();
        const done = () => showToast('PL 邀请链接已复制');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(done).catch(() => window.prompt('复制邀请链接：', link));
        } else {
          window.prompt('复制邀请链接：', link);
        }
      }

      // 新模块事件绑定
      navRules.addEventListener('click', () => {
        accountPopover.hidden = true;
        encyclopediaSource = 'buwu';
        encyclopediaCategory = 'all';
        encyclopediaSelectedId = null;
        rulesEdition = 'all';
        rulesQuery = '';
        rulesSearchInput.value = '';
        setView('rules');
      });
      combatBackBtn.addEventListener('click', () => {
        currentCombatSessionId = null;
        if (currentCampaign) openCampaign(currentCampaign);
        else {
          renderCampaignCards();
          setView('detail');
        }
      });
      campaignFilterActive.addEventListener('click', () => {
        campaignFilter = 'active';
        renderCampaignCards();
      });
      campaignFilterArchived.addEventListener('click', () => {
        campaignFilter = 'archived';
        renderCampaignCards();
      });
      exportBackupBtn.addEventListener('click', exportBackup);
      importBackupBtn.addEventListener('click', () => importBackupInput.click());
      importBackupInput.addEventListener('change', () => {
        const file = importBackupInput.files && importBackupInput.files[0];
        if (file) importBackupFile(file);
        importBackupInput.value = '';
      });
      campaignSettingsBtn.addEventListener('click', openSettings);
      settingsCloseBtn.addEventListener('click', closeSettings);
      settingsCancelBtn.addEventListener('click', closeSettings);
      settingsSaveBtn.addEventListener('click', saveSettings);
      settingsArchiveBtn.addEventListener('click', toggleArchiveCurrent);
      settingsDeleteBtn.addEventListener('click', deleteCurrentCampaign);
      settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) closeSettings();
      });
      charExportBtn.addEventListener('click', exportCurrentCharacter);
      charImportBtn.addEventListener('click', () => charImportInput.click());
      charImportInput.addEventListener('change', () => {
        const file = charImportInput.files && charImportInput.files[0];
        if (file) importCharacterFile(file);
        charImportInput.value = '';
      });
      rulesSearchInput.addEventListener('input', () => {
        rulesQuery = rulesSearchInput.value;
        renderRulesPage();
      });
      encyclopediaLanguageSelect.addEventListener('change', () => {
        encyclopediaLanguage = encyclopediaLanguageSelect.value === 'en' ? 'en' : 'zh';
        renderRulesPage();
      });
      encyclopediaBuwuVersionSelect.addEventListener('change', () => {
        buwuVersion = encyclopediaBuwuVersionSelect.value === 'dnd5e-2024' ? 'dnd5e-2024' : 'dnd5e-2014';
        encyclopediaSelectedId = null;
        encyclopediaCategory = 'all';
        buwuSelectedPath = null;
        encyclopediaReaderEmpty.textContent = '从左侧选择一个条目查看正文。';
        renderRulesPage();
      });
      encyclopediaSourceTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.segmented-btn');
        if (!btn) return;
        encyclopediaSource = btn.dataset.source || 'buwu';
        encyclopediaCategory = 'all';
        encyclopediaSelectedId = null;
        renderRulesPage();
      });
      libraryNewFolderBtn.addEventListener('click', createUserLibraryFolder);
      libraryImportBtn.addEventListener('click', () => libraryImportInput.click());
      libraryRenameBtn.addEventListener('click', renameUserLibraryNode);
      libraryDeleteBtn.addEventListener('click', deleteUserLibraryNode);
      libraryImportInput.addEventListener('change', () => {
        const files = libraryImportInput.files;
        if (files && files.length) importUserLibraryFiles(files);
        libraryImportInput.value = '';
      });
      encounterSelect.addEventListener('change', () => {
        currentEncounterId = encounterSelect.value || null;
        renderCombatants();
        renderCombatLog();
      });
      encounterNewBtn.addEventListener('click', createEncounter);
      encounterDeleteBtn.addEventListener('click', deleteEncounter);
      encounterRollInitBtn.addEventListener('click', rollEncounterInitiative);
      encounterNextTurnBtn.addEventListener('click', nextEncounterTurn);
      combatantForm.addEventListener('submit', addCombatant);
      diceButtons.addEventListener('click', (e) => {
        const btn = e.target.closest('.dice-btn');
        if (btn) selectDiceSides(btn.dataset.dice);
      });
      diceRollBtn.addEventListener('click', rollDice);

      // 事件绑定
      navHome.addEventListener('click', () => {
        accountPopover.hidden = true;
        setView('home');
      });

      navCreate.addEventListener('click', () => {
        accountPopover.hidden = true;
        openCreate();
      });

      newCampaignBtn.addEventListener('click', openCreate);
      closeCreate.addEventListener('click', () => setView('home'));

      backBtn.addEventListener('click', () => {
        if (step > 1) setStep(step - 1);
      });

      nextBtn.addEventListener('click', () => {
        if (step === 1) {
          if (!campaignName.value.trim()) {
            nameError.classList.add('show');
            campaignName.focus();
            return;
          }
          setStep(2);
        } else if (step === 2) {
          if (!selectedRules) {
            rulesError.classList.add('show');
            return;
          }
          setStep(3);
        } else {
          createCampaign();
        }
      });

      campaignName.addEventListener('input', () => {
        if (campaignName.value.trim()) nameError.classList.remove('show');
        updatePreview();
      });

      campaignBackground.addEventListener('input', updatePreview);

      campaignName.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          nextBtn.click();
        }
      });

      document.querySelectorAll('.rule-option').forEach((btn) => {
        btn.addEventListener('click', () => selectRules(btn.dataset.rules));
      });

      detailBackHome.addEventListener('click', () => setView('home'));
      detailCreateAnother.addEventListener('click', openCreate);
      storyClose.addEventListener('click', closeStory);
      storyModal.addEventListener('click', (e) => {
        if (e.target === storyModal) closeStory();
      });

      campaignBackBtn.addEventListener('click', () => {
        renderCampaignCards();
        setView('detail');
      });
      campaignNewCharacterBtn.addEventListener('click', () => openCharacter(null));
      characterBackBtn.addEventListener('click', () => {
        if (currentCampaign) openCampaign(currentCampaign);
        else {
          renderCampaignCards();
          setView('detail');
        }
      });
      characterSaveBtn.addEventListener('click', saveCharacter);
      views.character.querySelectorAll('input, textarea').forEach((el) => {
        el.addEventListener('input', updateCharacterDerived);
      });
      charBackground.addEventListener('input', autoGrowBackground);
      window.addEventListener('resize', autoGrowBackground);
      document.querySelectorAll('.sheet-tab').forEach((btn) => {
        btn.addEventListener('click', () => switchCharacterTab(btn.dataset.tab));
      });
      charNotes.addEventListener('input', () => {
        if (characterReadOnly) return;
        if (notesSaveHint) {
          notesSaveHint.textContent = currentCharacterId ? '正在保存笔记…' : '保存角色卡后保存笔记';
        }
        clearTimeout(notesAutosaveTimer);
        notesAutosaveTimer = setTimeout(autosaveCharacterNotes, 600);
      });
      charImagePickBtn.addEventListener('click', () => charImageInput.click());
      sheetPortrait.addEventListener('click', () => charImageInput.click());
      charImageInput.addEventListener('change', () => {
        const file = charImageInput.files && charImageInput.files[0];
        if (file) handleCharacterImageFile(file);
        charImageInput.value = '';
      });
      charImageRemoveBtn.addEventListener('click', () => {
        currentCharacterImage = '';
        updateCharacterPortrait();
        showToast('已移除角色立绘');
      });
      campaignInviteBtn.addEventListener('click', copyInviteLink);
      campaignAddLocationBtn.addEventListener('click', openCampaignLocationEditor);
      campaignLocationConfirmBtn.addEventListener('click', saveCampaignLocation);
      campaignLocationCancelBtn.addEventListener('click', closeCampaignLocationEditor);
      campaignLocationInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          saveCampaignLocation();
        }
      });
      sessionCloseBtn.addEventListener('click', closeSessionModal);
      sessionCancelBtn.addEventListener('click', closeSessionModal);
      sessionSaveBtn.addEventListener('click', saveSession);
      sessionDeleteBtn.addEventListener('click', deleteSession);
      sessionOpenNotesBtn.addEventListener('click', openSessionNotesFromModal);
      sessionCombatBtn.addEventListener('click', () => {
        if (!currentSessionId) return;
        const sid = currentSessionId;
        const session = readSessions().find((s) => s.id === sid);
        closeSessionModal();
        if (session) openCombatForSession(session);
      });
      campaignNotesBtn.addEventListener('click', () => openNotes('global', null));
      notesBackBtn.addEventListener('click', () => {
        if (currentCampaign) openCampaign(currentCampaign);
        else {
          renderCampaignCards();
          setView('detail');
        }
      });
      notesDraftBtn.addEventListener('click', () => {
        if (notesActiveType === 'instant') {
          if (!window.confirm('清空即时笔记？')) return;
          instantNoteDrafts[currentCampaignId] = '';
          renderNotesPage();
          showToast('即时笔记已清空');
          return;
        }
        saveCurrentNote('draft');
      });
      notesSaveBtn.addEventListener('click', () => saveCurrentNote('save'));
      notesEditor.addEventListener('input', onNotesInput);
      sessionModal.addEventListener('click', (e) => {
        if (e.target === sessionModal) closeSessionModal();
      });

      accountBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        accountPopover.hidden = !accountPopover.hidden;
        if (!accountPopover.hidden) {
          accountNameInput.focus();
          accountNameInput.select();
        }
      });

      accountSaveBtn.addEventListener('click', () => {
        const name = accountNameInput.value.trim() || '巡天流星';
        const profile = { name };
        writeProfile(profile);
        applyProfile(profile);
        showToast('账号显示名称已保存');
        accountPopover.hidden = true;
      });

      accountNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          accountSaveBtn.click();
        }
      });

      document.addEventListener('click', (e) => {
        if (!accountPopover.hidden && !accountPopover.contains(e.target) && e.target !== accountBtn && !accountBtn.contains(e.target)) {
          accountPopover.hidden = true;
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (!settingsModal.hidden) {
            closeSettings();
            return;
          }
          if (!sessionModal.hidden) {
            closeSessionModal();
            return;
          }
          if (!storyModal.hidden) {
            closeStory();
            return;
          }
          if (!accountPopover.hidden) {
            accountPopover.hidden = true;
            return;
          }
          if (currentView === 'character') {
            characterBackBtn.click();
            return;
          }
          if (currentView === 'notes') {
            notesBackBtn.click();
            return;
          }
          if (currentView === 'campaign') {
            campaignBackBtn.click();
            return;
          }
          if (currentView === 'create') setView('home');
        }
      });

      // 初始化
      applyRoleUI();
      migrateCharacterImages();
      applyProfile(readProfile());
      updateClock();
      setInterval(updateClock, 30000);
      updatePreview();
      renderRecent();
    })();
