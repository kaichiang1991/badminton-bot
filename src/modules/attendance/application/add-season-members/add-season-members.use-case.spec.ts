import { UseCase } from '../../../../shared/application/index.js';
import { AddSeasonMembersInput } from './add-season-members.input.js';
import { AddSeasonMembersResult } from './add-season-members.result.js';

class AddSeasonMembersUseCase implements UseCase<
  AddSeasonMembersInput,
  AddSeasonMembersResult
> {
  execute(input: AddSeasonMembersInput): AddSeasonMembersResult {
    throw new Error('Method not implemented.');
  }
}

describe('AddSeasonMembersUseCase', () => {
  let useCase: AddSeasonMembersUseCase;
});
