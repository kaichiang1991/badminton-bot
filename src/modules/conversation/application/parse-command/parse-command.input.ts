/**
 * ParseCommandUseCase 的輸入。只負責把資料帶進 use case，不放處理邏輯
 * （trim 等解析規則屬於 domain 的 Matcher / CommandParser）。
 */
export class ParseCommandInput {
  private constructor(readonly text: string) {}

  static of(text: string): ParseCommandInput {
    return new ParseCommandInput(text);
  }
}
