import { UseCase } from '../../../../shared/application/index.js';
import { GetSeasonDetailInput } from './get-season-detail.input.js';
import { GetSeasonDetailResult } from './get-season-detail.result.js';

class GetSeasonDetailUseCase implements UseCase<
  GetSeasonDetailInput,
  GetSeasonDetailResult
> {
  execute(input: GetSeasonDetailInput): GetSeasonDetailResult {
    return { status: 'no-season' };
  }
}

const input = (p: { groupId: string } = { groupId: 'G1' }) =>
  GetSeasonDetailInput.of(p.groupId);

describe('GetSeasonDetailUseCase', () => {
  let useCase: GetSeasonDetailUseCase;

  it('no season found in the group', () => {
    useCase = new GetSeasonDetailUseCase();
    const result = useCase.execute(input());

    expect(result).toStrictEqual({
      status: 'no-season',
    });
  });
});
