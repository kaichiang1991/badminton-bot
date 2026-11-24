import { ReplyRule } from './reply-rule.js';

/**
 * 寫死在程式的自動回覆規則，由上往下比對，第一條命中的生效。
 * 修改後要重新部署。
 *
 * 範例：
 *   ReplyRule.of(Matcher.keyword('場地'), '場地在 XX 運動中心 3 樓'),
 *   ReplyRule.of(Matcher.regex('^幾點'), '每週三 20:00 開打'),
 */
export const REPLY_RULES: readonly ReplyRule[] = [];
