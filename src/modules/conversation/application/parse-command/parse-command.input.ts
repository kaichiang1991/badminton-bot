/**
 * ParseCommandUseCase 的輸入。只負責把資料帶進 use case，不放處理邏輯
 * （trim 等解析規則屬於 domain 的 Matcher / CommandParser）。
 */
export class ParseCommandInput {
  private constructor(
    readonly text: string,
    /** 訊息裡 mention 到的人的 LINE userId（bot 自己、`@All` 由呼叫端先濾掉） */
    readonly mentionedUserIds: string[],
  ) {}

  static of(text: string, mentionedUserIds: string[] = []): ParseCommandInput {
    return new ParseCommandInput(text, mentionedUserIds);
  }
}
