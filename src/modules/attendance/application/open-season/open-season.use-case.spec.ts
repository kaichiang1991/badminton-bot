import { UseCase } from '../../../../shared/application/index.js';
import { OpenSeasonInput } from './open-season.input.js';
import { OpenSeasonResult } from './open-season.result.js';

class OpenSeasonUseCase implements UseCase<OpenSeasonInput, OpenSeasonResult> {
  execute(input: OpenSeasonInput): OpenSeasonResult {
    throw new Error('Method not implemented.');
  }
}

describe('OpenSeasonUseCase', () => {
  let useCase: OpenSeasonUseCase;
});
