import { UseCase } from '../../../../shared/application/index.js';
import { AddSeasonMemberInput } from './add-season-member.input.js';
import { AddSeasonMemberResult } from './add-season-member.result.js';

class AddSeasonMemberUseCase implements UseCase<
  AddSeasonMemberInput,
  AddSeasonMemberResult
> {
  execute(input: AddSeasonMemberInput): AddSeasonMemberResult {
    throw new Error('Method not implemented.');
  }
}

describe('AddSeasonMemberUseCase', () => {
  let useCase: AddSeasonMemberUseCase;
});
