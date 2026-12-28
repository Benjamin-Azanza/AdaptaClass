import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';

/** An application configured without any AI key. */
const createService = () =>
  new AiService(
    { get: () => undefined } as unknown as ConfigService,
    undefined as never,
    undefined as never,
    undefined as never,
  );

describe('AiService without an AI key', () => {
  it('can be created, so the rest of the application starts', () => {
    expect(createService).not.toThrow();
  });

  it('reports generation as unavailable', async () => {
    await expect(
      createService().generateQuestions(
        'x',
        'General',
        1,
        'Basico',
        '',
        'u',
        false,
        'x.txt',
      ),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('reports chat completions as unavailable', async () => {
    await expect(createService().chatCompletion([])).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
