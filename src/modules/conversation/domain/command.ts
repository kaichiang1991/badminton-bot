/** `name` 有值代表代報（幫別人報名 / 取消），沒有就是本人 */
export type Command =
  | { type: 'register'; name?: string }
  | { type: 'cancel'; name?: string }
  | { type: 'ping' };
