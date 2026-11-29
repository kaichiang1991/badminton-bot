/** 名單上的一個人 */
export interface RosterEntryDto {
  name: string;
  /** 臨打：這週是季的打球週，而且這個人不是季租成員。這週沒有季租時一律 false */
  walkIn: boolean;
}

/** 給人看的名單：報名的人，加上這週請假的季租成員 */
export interface RosterDto {
  /** 季租成員在前、臨打在後，兩群各自依報名時間排序 */
  roster: RosterEntryDto[];
  /** 這週沒在名單上的季租成員的名字，依加入季租的順序；這週沒有季租時是空陣列 */
  absentees: string[];
}
