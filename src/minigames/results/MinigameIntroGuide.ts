import type { MinigameId } from '../core/types';

/**
 * 開始前介紹的內容來源：逐款對照 MinigameRegistry 的名稱／按鈕標籤，
 * 以及各場景實際的得分、冷卻與特殊操作（不是只抄 shortControlHint）。
 * 新增小遊戲時，TypeScript 會要求在這裡補上完整介紹。
 */

export type MinigameIntroIcon =
  | 'move'
  | 'action'
  | 'target'
  | 'coin'
  | 'star'
  | 'warning'
  | 'team'
  | 'crown'
  | 'clock'
  | 'heart'
  | 'sparkle'
  | 'music'
  | 'card'
  | 'shield'
  | 'compass'
  | 'trophy';

export interface MinigameIntroStep {
  icon: MinigameIntroIcon;
  title: string;
  text: string;
}

export interface MinigameIntroGuide {
  /** 一句話目的：怎麼得分／怎麼贏。 */
  goal: string;
  /** 控制示意卡標題與補充（搖桿／節奏墊／直接點牌）。 */
  controlTitle: string;
  controlText: string;
  steps: [MinigameIntroStep, MinigameIntroStep, MinigameIntroStep];
  /** 得分方式／注意事項小提示。 */
  scoreTips: [string, string, string];
  /** 2v2 / 1v3 才需要：分隊與王者優勢的專屬說明。 */
  teamNote?: string;
}

type PlayableMinigameId = Exclude<MinigameId, 'spin-platform' | 'pin-pull'>;

export const MINIGAME_INTRO_GUIDES: Record<PlayableMinigameId, MinigameIntroGuide> = {
  'coin-rush': {
    goal: '割草裝滿車，回到自己家卸貨得分！',
    controlTitle: '搖桿開割草車',
    controlText: '推著搖桿按「衝刺」加速，衝刺有冷卻。',
    steps: [
      { icon: 'move', title: '開車割草', text: '搖桿移動，壓過草叢就自動割進車廂。' },
      { icon: 'target', title: '裝滿回家', text: '車廂最多裝 10 份，開到自己顏色的家門口卸貨。' },
      { icon: 'warning', title: '別跑錯家', text: '在別人家卸貨，分數會全部送給屋主！' },
    ],
    scoreTips: ['一般草 +1', '金色草 +3', '沒卸貨的草不算分'],
  },
  'obstacle-dodge': {
    goal: '閃開所有障礙，活得越久、剩越多心分越高！',
    controlTitle: '搖桿移動＋跳躍',
    controlText: '搖桿走位，按「跳躍」跳過旋轉棒與滾木。',
    steps: [
      { icon: 'move', title: '看好落點', text: '搖桿移動，離開隕石的紅色警示圈。' },
      { icon: 'action', title: '抓準時機跳', text: '旋轉棒、滾木掃來時按跳躍，隕石爆炸也能跳開。' },
      { icon: 'heart', title: '守住 3 顆心', text: '被打中扣 1 心並被撞開，掉下平台或 0 心就出局。' },
    ],
    scoreTips: ['生存時間計分', '跳過滾木 +3', '剩心越多加分越多'],
  },
  'rhythm-reaction': {
    goal: '音符到判定線時按對方向，連擊得分最高！',
    controlTitle: '不用搖桿：按自己角落的節奏墊',
    controlText: '四個方向墊的顏色和箭頭，對應畫面四條軌道。',
    steps: [
      { icon: 'music', title: '看音符落下', text: '箭頭音符會沿著同色軌道往判定線移動。' },
      { icon: 'action', title: '到線就按', text: '音符碰到判定線時，按下相同方向的節奏墊。' },
      { icon: 'warning', title: '不要亂按', text: '按錯或太早按會 MISS 並中斷連擊，還會短暫鎖定。' },
    ],
    scoreTips: ['PERFECT +3', 'GREAT +2／GOOD +1', '連擊 4 以上每次再 +1'],
  },
  'memory-flip': {
    goal: '輪流翻出相同圖案，配對越多分越高！',
    controlTitle: '不用搖桿：直接點 3D 卡片',
    controlText: '只有輪到的玩家能翻牌，每回合最多翻兩張。',
    steps: [
      { icon: 'clock', title: '先記 5 秒', text: '開局全部牌面打開 5 秒，記住 10 組圖案的位置。' },
      { icon: 'card', title: '點兩張牌', text: '輪到你時直接點兩張卡，相同就配對成功。' },
      { icon: 'team', title: '每回合換人', text: '配對成功也會換下一位；每回合限時 12 秒。' },
    ],
    scoreTips: ['一般配對 +2', '幸運圖案 +3', '幸運圖案每回合會換'],
  },
  'bump-arena': {
    goal: '把對手撞下平台，自己活得越久分越高！',
    controlTitle: '搖桿瞄準＋衝刺撞',
    controlText: '先用搖桿對準方向，再按「衝刺撞」衝出去。',
    steps: [
      { icon: 'move', title: '靠近對手', text: '搖桿移動，盡量把對手逼到平台邊緣。' },
      { icon: 'action', title: '衝刺撞飛', text: '對準對手按衝刺撞，把他撞出平台。' },
      { icon: 'warning', title: '小心自己掉下去', text: '衝太猛也會衝出平台，掉下去就出局、不會重生。' },
    ],
    scoreTips: ['撞飛對手 +5', '生存秒數也計分', '活到最後再 +5'],
  },
  'candy-kart-rush': {
    goal: '賽車自動前進，跑得越遠、吃越多糖果分越高！',
    controlTitle: '搖桿轉向＋蓄力噴射',
    controlText: '左右轉向漂移蓄力；推上加速、拉下煞車。',
    steps: [
      { icon: 'move', title: '左右漂移', text: '搖桿左右換車道，大角度轉向會累積噴射能量。' },
      { icon: 'action', title: '按鍵噴射', text: '能量夠了按「蓄力噴射」，蓄滿噴得更久。' },
      { icon: 'target', title: '吃糖避甜筒', text: '吃糖果加速得分，撞到甜筒會暈眩並流失能量。' },
    ],
    scoreTips: ['距離計分', '糖果 +4', '踩加速帶免費加速'],
  },
  'balloon-battle': {
    goal: '戳破越多氣球分越高，千萬別碰黑色炸彈！',
    controlTitle: '搖桿移動＋跳戳',
    controlText: '低的氣球直接撞，高處的金／星氣球要按「跳戳」。',
    steps: [
      { icon: 'move', title: '撞粉氣球', text: '搖桿跑向粉紅氣球，碰到就戳破得分。' },
      { icon: 'action', title: '跳戳高氣球', text: '金色和星星氣球比較高，靠近後按跳戳。' },
      { icon: 'warning', title: '避開黑炸彈', text: '黑色炸彈氣球碰到會扣分、暈眩並被炸開。' },
    ],
    scoreTips: ['粉氣球 +1', '金氣球 +3', '星氣球 +5／炸彈 -2'],
  },
  'candy-tower-defense': {
    goal: '打倒史萊姆得分，一起守住中央蛋糕城牆！',
    controlTitle: '搖桿移動＋砲塔／猛擊',
    controlText: '同一個按鈕會依位置自動變成建砲塔或猛擊。',
    steps: [
      { icon: 'target', title: '踩砲台建塔', text: '站在空砲台或自己的砲塔上按鍵，建造／升級到 Lv.3。' },
      { icon: 'action', title: '靠近就猛擊', text: '不在可建塔位置時按鍵，會跳起落地砸周圍史萊姆。' },
      { icon: 'shield', title: '守住城牆', text: '史萊姆撞到中央城牆會扣 HP，城牆倒了比賽立刻結束。' },
    ],
    scoreTips: ['打倒史萊姆得分', '大史萊姆 +6', '守住城牆全員加分'],
  },
  'snow-slide': {
    goal: '自動下滑衝刺，衝得越遠、過越多旗門分越高！',
    controlTitle: '搖桿轉向＋跳躍',
    controlText: '左右轉向；推上俯衝加速、拉下煞車更好轉。',
    steps: [
      { icon: 'move', title: '左右閃避', text: '搖桿左右移動，穿過旗門、吃金鈴、避開樹。' },
      { icon: 'action', title: '跳過雪球', text: '雪球滾到面前時按跳躍，跳過去還能得分。' },
      { icon: 'warning', title: '撞到會暈', text: '撞上雪球或樹會暈眩減速，旗門連擊也會中斷。' },
    ],
    scoreTips: ['距離計分', '旗門 +5／金鈴 +4', '跳過雪球 +2'],
  },
  'rescue-rush': {
    goal: '全隊合作，把小動物送回中央帳篷衝高總分！',
    controlTitle: '搖桿移動＋抱起／放下',
    controlText: '靠近小動物按鍵抱起，再按一次放下交接。',
    steps: [
      { icon: 'move', title: '找到小動物', text: '搖桿移動，小動物會自己亂跑，要靠近牠。' },
      { icon: 'action', title: '按鍵抱起', text: '靠近後按「抱起／放下」，抱著時走得比較慢。' },
      { icon: 'target', title: '送回帳篷', text: '抱到中央帳篷範圍就自動救援成功，不用再按鍵。' },
    ],
    scoreTips: ['一般小動物 +2', '金色小動物 +4', '全隊總分一起結算'],
  },
  'color-splash': {
    goal: '時間結束時，你的顏色格子最多就贏！',
    controlTitle: '搖桿踩地＋大噴漆',
    controlText: '走過的格子自動染色，按鍵一次噴九宮格。',
    steps: [
      { icon: 'move', title: '踩地染色', text: '搖桿移動，腳下格子會變成你的顏色。' },
      { icon: 'action', title: '九宮格大噴漆', text: '走到別人顏色多的地方按「大噴漆」，一次搶九格。' },
      { icon: 'warning', title: '最後一刻才算', text: '你的格子也會被別人蓋掉，結尾要守住領地。' },
    ],
    scoreTips: ['每格 = 1 分', '大噴漆冷卻約 1.8 秒', '噴在非自己顏色處最賺'],
  },
  'memory-maze': {
    goal: '記住藍色安全路，越快衝到終點分越高！',
    controlTitle: '搖桿跑＋衝刺',
    controlText: '先推搖桿選方向，再按「衝刺」加速。',
    steps: [
      { icon: 'clock', title: '先看安全路', text: '每關開始藍色安全格會亮起，倒數結束才可以起跑。' },
      { icon: 'move', title: '照記憶跑', text: '格子變灰後，搖桿沿著記住的路衝向最上排。' },
      { icon: 'warning', title: '踩陷阱回起點', text: '踩到陷阱格會被送回起點；衝刺也躲不過陷阱。' },
    ],
    scoreTips: ['每關第 1 名 +6', '之後 +4／+3／+2', '先踩最上排安全格才能過關'],
  },
  'cooking-rush': {
    goal: '全隊合作做蛋糕送餐，總分越高越好！',
    controlTitle: '搖桿移動＋拿取／料理',
    controlText: '走到攤位、烤箱或餐台旁按鍵，動作會自動判斷。',
    steps: [
      { icon: 'target', title: '拿兩種食材', text: '分別拿草莓和麵糰，一次只能拿一樣東西。' },
      { icon: 'action', title: '放進烤箱', text: '把食材送到中央烤箱；草莓＋麵糰齊了就完成蛋糕。' },
      { icon: 'team', title: '拿蛋糕出餐', text: '空手到烤箱按鍵拿蛋糕，再送到前方餐台。' },
    ],
    scoreTips: ['放食材 +2（排隊 +1）', '出餐成功 +5', '全隊總分一起結算'],
  },
  'treasure-hunt': {
    goal: '挖土堆找寶藏，分數最高的人獲勝！',
    controlTitle: '搖桿移動＋挖掘',
    controlText: '走到土堆旁按「挖掘」，會挖最近的土堆。',
    steps: [
      { icon: 'compass', title: '看閃光圈', text: '金圈是寶箱、藍圈是寶石，優先衝過去。' },
      { icon: 'action', title: '靠近按挖掘', text: '站在土堆旁按鍵挖掘，挖完土堆會再刷新。' },
      { icon: 'warning', title: '普通土堆有風險', text: '沒圈的土堆可能是金幣，也可能挖到螃蟹被夾暈。' },
    ],
    scoreTips: ['寶箱 +6', '寶石 +4／金幣 +2', '螃蟹 -1 並暈眩'],
  },
  'team-soccer': {
    goal: '和隊友傳球進攻，隊伍總分高的那隊獲勝！',
    controlTitle: '搖桿移動＋傳球／射門',
    controlText: '按鍵依持球狀態變成射門、傳球、要球、滑鏟或搶自由球。',
    steps: [
      { icon: 'move', title: '帶球會變慢', text: '開球時球在中間靠自己一邊，隊友都在自己球門前；紅隊攻右、藍隊攻左。' },
      { icon: 'team', title: '傳給隊友', text: '靠近球門時推向球門按鍵射門，其他情況按鍵傳給隊友。' },
      { icon: 'shield', title: '沒球也要幫忙', text: '隊友持球按鍵要球；敵隊持球靠近按鍵滑鏟搶球。' },
    ],
    scoreTips: ['進球 +3', '助攻 +2', '搶斷／攔截／擋射 +1'],
    teamNote: '隊友同分同獎勵；傳球後 4 秒內進球有助攻，合作更賺！',
  },
  'team-carry': {
    goal: '三輪梗圖拼臉！奶蛋、蔥娃娃、皮卡丘梗臉等 14 種目標臉輪替，和隊友合力把零件放到跟示意圖一樣的位置！',
    controlTitle: '一人左右 · 一人上下',
    controlText: '左右的人只有 ◀ ▶ 兩個按鈕，上下的人只有 ▲ ▼ 兩個按鈕，按住移動吊臂，兩人要一起配合。',
    steps: [
      { icon: 'team', title: '分工控制吊臂', text: '紅隊吊左邊的臉、藍隊吊右邊；你只能控制一個方向，另一個方向交給隊友。' },
      { icon: 'target', title: '看示意圖對位置', text: '中間示意圖是本輪目標臉，紅圈標出正在吊的零件；眼睛、眼鏡、腮紅、髮型、奶嘴等都會輪到，影子就是落點。' },
      { icon: 'sparkle', title: '每件 5 秒 · 共三輪', text: '每件只有 5 秒，時間到自動放下不能提早；每輪換一張梗圖目標臉，共三輪比總準確度 %。' },
    ],
    scoreTips: ['每件準確度換分', '總準確度再加分', '越接近正確位置 % 越高'],
    teamNote: '隊友同分同獎勵；一個方向失控整件就歪掉，默契就是一切！',
  },
  'king-hunt': {
    goal: '王者抓人關籠，挑戰者撿金幣救援，總分高獲勝！',
    controlTitle: '搖桿移動＋衝刺',
    controlText: '王者按鍵是撲抓，挑戰者按鍵是翻滾逃跑／偷襲。',
    steps: [
      { icon: 'crown', title: '王者撲抓', text: '王者推搖桿追人，靠近挑戰者按衝刺把他關進籠子。' },
      { icon: 'coin', title: '挑戰者撿金幣', text: '挑戰者撿金幣得分，王者不能撿；金色大金幣更值錢。' },
      { icon: 'team', title: '救援與偷襲', text: '碰籠子救隊友；從王者側面或背後衝刺可以把他暈住。' },
    ],
    scoreTips: ['抓人 +5', '救援 +3／金幣 +2', '金色大金幣 +5'],
    teamNote: '王者更大、更快、衝刺冷卻短且分數 ×2；挑戰者靠合作反擊。',
  },
  'king-stomp': {
    goal: '王者震波震暈挑戰者，挑戰者撿星星踩機關反擊！',
    controlTitle: '搖桿移動＋跳躍踩踏',
    controlText: '王者按鍵跳起落地放震波，挑戰者按鍵跳躍閃避。',
    steps: [
      { icon: 'crown', title: '王者跳踩', text: '王者移動瞄準後按跳躍，落地放出擴散震波。' },
      { icon: 'action', title: '挑戰者跳光圈', text: '震波光圈到面前時按跳躍，站在地上會被震暈。' },
      { icon: 'target', title: '撿星踩機關', text: '挑戰者撿星星，站上亮起的機關蓄力掉鐵砧砸王者。' },
    ],
    scoreTips: ['震暈 +3／直接踩中 +4', '星星 +2／金星 +4', '鐵砧砸中 +6'],
    teamNote: '王者更大、跳更高、震波大且分數 ×2；可跳皇冠反彈得分。',
  },
  'fruit-slice': {
    goal: '水果從下面拋上來，滑刀切開連擊得分！',
    controlTitle: '手指滑動揮刀',
    controlText: '手指在畫面上快速滑動就是揮刀，刀光劃過水果就切成兩半。',
    steps: [
      { icon: 'move', title: '水果拋上來', text: '只看自己的切水果大畫面，其他人只顯示切了幾顆；水果從下方拋起再落下。' },
      { icon: 'action', title: '滑過去切', text: '刀要劃過水果才切得開，慢慢碰到不算。' },
      { icon: 'warning', title: '黑色是炸彈', text: '炸彈切到 -2 分暈眩，看到就閃開不要切。' },
    ],
    scoreTips: ['蘋果／橘子 +1', '西瓜 +2／金水果 +3', '連切 3 次獎勵 +2'],
  },
  'stack-tower': {
    goal: '吊車吊著方塊左右擺，抓準時機疊高高！',
    controlTitle: '抓時機按按鈕落下',
    controlText: '方塊自己在上面左右飛，對準塔頂的瞬間按「放下方塊」。',
    steps: [
      { icon: 'move', title: '看它擺動', text: '只看自己的塔大畫面，鏡頭跟著往上；其他人只顯示層數進度。' },
      { icon: 'action', title: '對準就放', text: '完全對準 PERFECT +3，塔不會變窄。' },
      { icon: 'warning', title: '歪掉會切掉', text: '沒對準的部分會被切掉掉下去，塔越疊越窄。' },
    ],
    scoreTips: ['PERFECT +3', '疊上 +2／好險 +1', '完全沒疊上沒分'],
  },
  'dubai-qmochi': {
    goal: '一步一步製作杜拜巧克力Q餅，做越多顆、越完美分越高！',
    controlTitle: '全觸控手勢製作',
    controlText: '只看自己的製作台大畫面，其他人只顯示進度；每一步看上方提示用手指做。',
    steps: [
      { icon: 'move', title: '拌餡揉麵', text: '手指在畫面上轉圈拌開心果餡，再左右來回搓揉麵團。' },
      { icon: 'target', title: '包餡裹醬', text: '封口指針跑到綠區時點一下畫面；裹巧克力時手指往下拖浸醬，厚度到甜區往上拉起。' },
      { icon: 'sparkle', title: '撒料完成', text: '連點畫面撒開心果碎，完成一顆立刻做下一顆。' },
    ],
    scoreTips: ['每步完成 +2', '封口／裹醬完美 +3', '完美工藝額外 +2'],
  },
};

export function getMinigameIntroGuide(id: MinigameId): MinigameIntroGuide {
  // 舊存檔已移除的遊戲由 registry 對應到替代遊戲，介紹也跟著對應。
  const effectiveId = id === 'spin-platform' ? 'obstacle-dodge'
    : id === 'pin-pull' ? 'fruit-slice' : id;
  return MINIGAME_INTRO_GUIDES[effectiveId];
}
