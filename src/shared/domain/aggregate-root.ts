import { DomainEvent } from './domain-event.js';
import { Entity } from './entity.js';
import { ValueObject } from './value-object.js';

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
