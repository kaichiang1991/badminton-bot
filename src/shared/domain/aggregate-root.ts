import { DomainEvent } from './domain-event.js';
import { Entity } from './entity.js';
import { ValueObject } from './value-object.js';

/**
 * 聚合根：一致性邊界的入口，外部只能透過它修改聚合內的狀態。
 * 狀態改變時記錄領域事件，由 application 層在儲存後取出發佈。
 */
export abstract class AggregateRoot<
  Id extends ValueObject<any>,
> extends Entity<Id> {
  #events: DomainEvent[] = [];

  protected record(event: DomainEvent): void {
    this.#events.push(event);
  }

  pullEvents(): DomainEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }
}
