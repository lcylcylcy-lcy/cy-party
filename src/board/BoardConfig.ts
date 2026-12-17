import type { BoardEnvironmentConfig } from './types';

export const BOARD_CONFIGS: Record<string, BoardEnvironmentConfig> = {
  'sunny-candy-island': {
    id: 'sunny-candy-island',
    name: '陽光糖果島',
    subtitle: '甜蜜環島冒險 · 雙分岔路線',
    difficulty: 'easy',
    difficultyLabel: '簡單',
    themeColor: '#FF2E54',
    accentColor: '#FFD21F',
    tileCount: 30,
    description:
      '經典陽光糖果島嶼！融合糖果城堡、立體木橋、雙瀑布、移動星星商店與豐富事件。',
    mechanicSummary: '雙分岔橋樑 · 移動星星商店 · 經典糖果事件',
    mechanicHints: ['威化雲橋高報酬捷徑', '海灣彩虹傳送門', '隨輪次變化的日夜島嶼氛圍', '糖果怪每輪巡邏：踩中紅圈格被搶 6 金幣並彈飛退 2 格'],
    features: [
      { icon: 'star', label: '移動星星' },
      { icon: 'shop', label: '糖果商店' },
      { icon: 'bridge', label: '雙分岔橋' },
      { icon: 'duel', label: '對戰決鬥' },
    ],
    unlockCondition: {
      id: 'starter-island',
      unlockedByDefault: true,
      requirementLabel: '初始即解鎖',
    },
    audioProfile: {
      bgmTempoBpm: 112,
      scaleNotesHz: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5],
      bassNotesHz: [130.81, 146.83, 164.81, 196.0],
      leadWave: 'triangle',
      ambientKind: 'breeze',
    },
    overviewCamera: {
      target: [-0.2, 0.7, 0.4],
      position: [-0.2, 17.6, 22.2],
    },
    previewPresets: [
      { id: 'overview', label: '全景島嶼', target: [-0.2, 0.7, 0.4], position: [-0.2, 17.6, 22.2] },
      { id: 'landmark', label: '糖果城堡', target: [-1.5, 1.6, -8.5], position: [4.5, 6.8, 2.5] },
      { id: 'aerial', label: '高空俯瞰', target: [0, 0.5, 0], position: [0, 23.5, 8.0] },
    ],
  },
  'dreamy-cloud-kingdom': {
    id: 'dreamy-cloud-kingdom',
    name: '夢幻雲端王國',
    subtitle: '浮空雲島 · 時序雲橋與彈跳雲朵',
    difficulty: 'normal',
    difficultyLabel: '普通',
    themeColor: '#38BDF8',
    accentColor: '#F472B6',
    tileCount: 32,
    description:
      '飄浮於星光高空的夢幻雲島，連結多層次浮島、天界瀑布與隨回合開關的彩虹橋樑。',
    mechanicSummary: '奇偶輪開關雲橋 · 彈跳雲額外步數 · 多層立體路線',
    mechanicHints: [
      '高空彩虹橋依單雙輪次交替開啟',
      '踩中彈跳雲朵格可額外推進 +2 步',
      '星際長程虹橋直通雲端近道',
      '雷雲精靈每輪漂移巡邏：踩中紅圈格被強風吹退 3 格',
    ],
    features: [
      { icon: 'cloud', label: '彈跳雲推進' },
      { icon: 'bridge', label: '時序開關橋' },
      { icon: 'portal', label: '虹橋長跳' },
      { icon: 'star', label: '雲端聖殿' },
    ],
    unlockCondition: {
      id: 'starter-cloud',
      unlockedByDefault: true,
      requirementLabel: '初始即解鎖',
    },
    audioProfile: {
      bgmTempoBpm: 100,
      scaleNotesHz: [587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66],
      bassNotesHz: [146.83, 196.0, 220.0, 164.81],
      leadWave: 'sine',
      ambientKind: 'chime',
    },
    overviewCamera: {
      target: [-0.4, 1.7, 0.0],
      position: [-0.4, 21.8, 26.8],
    },
    previewPresets: [
      { id: 'overview', label: '全景雲島', target: [-0.4, 1.7, 0.0], position: [-0.4, 21.8, 26.8] },
      { id: 'landmark', label: '彩虹雲橋', target: [3.2, 2.8, -2.2], position: [12.5, 8.2, 8.0] },
      { id: 'aerial', label: '星海高空', target: [-0.5, 1.4, -0.5], position: [-2.0, 27.0, 8.5] },
    ],
  },
  'mystery-candy-factory': {
    id: 'mystery-candy-factory',
    name: '神秘糖果工廠',
    subtitle: '巧克力河 · 輸送帶與齒輪變換格',
    difficulty: 'hard',
    difficultyLabel: '進階',
    themeColor: '#F59E0B',
    accentColor: '#EC4899',
    tileCount: 34,
    description:
      '巨型發條齒輪與滾滾巧克力河交織的糖果工廠，充滿輸送帶加速與高風險焦糖管線。',
    mechanicSummary: '輸送帶推進 · 齒輪輪替變格 · 高壓風險管線',
    mechanicHints: [
      '糖果輸送帶會自動推動玩家前進並附帶糖霜紅利',
      '齒輪格每輪切換效果（金幣 / 道具 / 陷阱）',
      '高壓焦糖閥可選擇穩拿金幣或拼高報酬賭注',
      '機械手怪每輪巡邏產線：踩中紅圈格被抓起與隨機對手交換位置',
    ],
    features: [
      { icon: 'gear', label: '齒輪變換格' },
      { icon: 'bridge', label: '高速輸送帶' },
      { icon: 'duel', label: '高壓風險閥' },
      { icon: 'shop', label: '員工販賣部' },
    ],
    unlockCondition: {
      id: 'unlock-factory',
      unlockedByDefault: false,
      requirementLabel: '完成 1 場派對對局 或 贏得 1 次小遊戲',
      minMatchesCompleted: 1,
      minMinigameWins: 1,
    },
    audioProfile: {
      bgmTempoBpm: 124,
      scaleNotesHz: [440.0, 523.25, 587.33, 659.25, 783.99, 880.0],
      bassNotesHz: [110.0, 130.81, 146.83, 164.81],
      leadWave: 'square',
      ambientKind: 'steam',
    },
    overviewCamera: {
      target: [-0.4, 1.0, 0.4],
      position: [-0.4, 21.2, 25.8],
    },
    previewPresets: [
      { id: 'overview', label: '工廠全景', target: [-0.4, 1.0, 0.4], position: [-0.4, 21.2, 25.8] },
      { id: 'landmark', label: '發條主機', target: [-0.8, 1.6, -9.2], position: [6.5, 7.8, 3.2] },
      { id: 'aerial', label: '軌道俯瞰', target: [0, 0.8, 0], position: [0, 26.8, 9.2] },
    ],
  },
  'undersea-pearl-kingdom': {
    id: 'undersea-pearl-kingdom',
    name: '海底珍珠王國',
    subtitle: '珊瑚礁宮殿 · 海流推進與珍珠獎勵格',
    difficulty: 'normal',
    difficultyLabel: '普通',
    themeColor: '#06B6D4',
    accentColor: '#A855F7',
    tileCount: 34,
    description:
      '發光珊瑚礁與人魚珍珠宮殿閃耀於深海之中，乘著洋流滑行並收集海珍珠累積倍率。',
    mechanicSummary: '海流推進 · 珍珠貝疊加金幣 · 珊瑚雙向傳送門',
    mechanicHints: [
      '踩上海流格會順流推前 +2 步並領取水花金幣',
      '收集海珍珠貝越多次，單次珍珠獎勵越高',
      '海底珊瑚傳送陣可跨越礁谷與水晶洞窟',
      '章魚怪每輪游動巡邏：踩中紅圈格被觸手纏住，停一回合',
    ],
    features: [
      { icon: 'pearl', label: '珍珠貝疊加' },
      { icon: 'portal', label: '珊瑚傳送門' },
      { icon: 'cloud', label: '洋流推前' },
      { icon: 'star', label: '人魚宮殿' },
    ],
    unlockCondition: {
      id: 'unlock-undersea',
      unlockedByDefault: false,
      requirementLabel: '累積獲得 2 顆星星 或 完成 2 場派對對局',
      minTotalStars: 2,
      minMatchesCompleted: 2,
    },
    audioProfile: {
      bgmTempoBpm: 96,
      scaleNotesHz: [493.88, 587.33, 659.25, 739.99, 880.0, 987.77],
      bassNotesHz: [123.47, 146.83, 164.81, 185.0],
      leadWave: 'sine',
      ambientKind: 'bubbles',
    },
    overviewCamera: {
      target: [-0.4, 0.9, 0.0],
      position: [-0.4, 21.6, 26.2],
    },
    previewPresets: [
      { id: 'overview', label: '海宮全景', target: [-0.4, 0.9, 0.0], position: [-0.4, 21.6, 26.2] },
      { id: 'landmark', label: '珍珠殿堂', target: [-3.4, 1.6, -10.2], position: [5.5, 7.2, 3.5] },
      { id: 'aerial', label: '珊瑚海溝', target: [0, 0.6, 0], position: [0, 27.0, 8.8] },
    ],
  },
};

export const BOARD_ORDER: string[] = [
  'sunny-candy-island',
  'dreamy-cloud-kingdom',
  'mystery-candy-factory',
  'undersea-pearl-kingdom',
];
