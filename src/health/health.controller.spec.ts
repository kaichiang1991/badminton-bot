import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('回傳 ok', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' });
  });
});
