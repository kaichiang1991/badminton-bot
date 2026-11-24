import { ValueObject } from './value-object.js';

/** 實體：用身分（id）區分，而不是用屬性值。 */
export abstract class Entity<Id extends ValueObject<any>> {
  protected constructor(readonly id: Id) {}

  equals(other?: Entity<Id>): boolean {
    if (!other || other.constructor !== this.constructor) return false;
    return this.id.equals(other.id);
  }
}
