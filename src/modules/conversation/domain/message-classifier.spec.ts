import { Matcher } from './matcher.js';
import { MessageClassifier } from './message-classifier.js';
import { ReplyRule } from './reply-rule.js';

describe('MessageClassifier', () => {
  const classifier = new MessageClassifier([
    ReplyRule.of(Matcher.keyword('場地'), '在運動中心'),
    ReplyRule.of(Matcher.exact('幾點'), '20:00'),
  ]);

  it.each([
    ['+1', { type: 'register' }],
    ['＋1', { type: 'register' }],
    ['+1 小明', { type: 'register', guestName: '小明' }],
    ['-1', { type: 'cancel' }],
    ['－1  小明 ', { type: 'cancel', guestName: '小明' }],
    ['名單', { type: 'show-roster' }],
  ])('%s 是指令', (text, command) => {
    expect(classifier.classify(text)).toEqual({ kind: 'command', command });
  });

  it('+12、+1小明（沒空白）不是報名指令', () => {
    expect(classifier.classify('+12').kind).toBe('ignored');
    expect(classifier.classify('+1小明').kind).toBe('ignored');
  });

  it('指令優先於規則；規則依序比對', () => {
    expect(classifier.classify('請問場地在哪')).toEqual({
      kind: 'reply',
      text: '在運動中心',
    });
    expect(classifier.classify(' 幾點 ')).toEqual({
      kind: 'reply',
      text: '20:00',
    });
    expect(classifier.classify('幾點開始').kind).toBe('ignored');
  });

  it('空白訊息與一般聊天會被忽略', () => {
    expect(classifier.classify('   ').kind).toBe('ignored');
    expect(classifier.classify('今天好熱').kind).toBe('ignored');
  });
});

describe('Matcher', () => {
  it('regex 語法錯誤在建立時就丟錯', () => {
    expect(() => Matcher.regex('(')).toThrow();
  });

  it('條件不可為空', () => {
    expect(() => Matcher.keyword(' ')).toThrow();
  });

  it('相同條件的 Matcher 相等', () => {
    expect(Matcher.regex('^a', 'i').equals(Matcher.regex('^a', 'i'))).toBe(
      true,
    );
    expect(Matcher.keyword('a').equals(Matcher.exact('a'))).toBe(false);
  });
});
