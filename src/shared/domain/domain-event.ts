/** 領域事件：描述「領域裡已經發生的事」，用過去式命名。 */
export interface DomainEvent {
  readonly eventName: string;
  readonly occurredAt: Date;
}
