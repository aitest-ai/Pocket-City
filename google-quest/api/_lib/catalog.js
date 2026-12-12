// 全學期 11 個單元的目錄。levels 的 id 要跟 units/uX.js 裡的關卡 id 一樣。
// ready:false 的單元還在製作中：老師後台看得到，但不能開放給學生。
export const UNITS = [
  {id: 'u1', n: 1, title: '出發！帳號與搜尋入門', app: '小Q搜尋', ready: true, levels: [
    {id: 'l1', title: '虛構帳號報到', kind: 'deep'},
    {id: 'l2', title: '第一次搜尋', kind: 'op'},
    {id: 'l3', title: '看懂搜尋結果', kind: 'op'},
    {id: 'l4', title: '從結果找答案', kind: 'op'},
    {id: 'l5', title: '深度任務：密碼保衛戰', kind: 'deep'}]},
  {id: 'u2', n: 2, title: '搜尋高手', app: '小Q搜尋', ready: true, levels: [
    {id: 'l1', title: '關鍵字瘦身', kind: 'op'},
    {id: 'l2', title: '引號抓整句', kind: 'op'},
    {id: 'l3', title: '減號排除', kind: 'op'},
    {id: 'l4', title: '圖片搜尋', kind: 'op'},
    {id: 'l5', title: '找最新的消息', kind: 'op'},
    {id: 'l6', title: '深度任務：校外教學查開放時間', kind: 'deep'}]},
  {id: 'u3', n: 3, title: '資料判讀偵探', app: '小Q搜尋', levels: []},
  {id: 'u4', n: 4, title: '小Q信箱：寫一封好信', app: '小Q信箱', levels: []},
  {id: 'u5', n: 5, title: '小Q信箱：可疑信件', app: '小Q信箱', levels: []},
  {id: 'u6', n: 6, title: '雲端硬碟大整理', app: '小Q雲端', levels: []},
  {id: 'u7', n: 7, title: '共用與權限', app: '小Q雲端', levels: []},
  {id: 'u8', n: 8, title: '文件協作', app: '小Q文件', levels: []},
  {id: 'u9', n: 9, title: '簡報協作', app: '小Q簡報', levels: []},
  {id: 'u10', n: 10, title: '地圖與路線規劃', app: '小Q地圖', levels: []},
  {id: 'u11', n: 11, title: '總任務：校外教學企劃', app: '全部工具', levels: []},
];
export const unitById = id => UNITS.find(u => u.id === id);
export const levelKey = (u, l) => `${u}.${l}`;
