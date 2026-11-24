/**
 * 值物件：沒有身分，只看值是否相等；建立後不可變。
 * 子類別在 constructor 裡做驗證，確保不會存在不合法的值。
 */
export abstract class ValueObject<T extends object | string | number> {
  protected constructor(protected readonly props: T) {
    if (typeof props === 'object') Object.freeze(props);
  }

  equals(other?: ValueObject<T>): boolean {
    if (!other || other.constructor !== this.constructor) return false;
    return JSON.stringify(this.props) === JSON.stringify(other.props);
  }
}
