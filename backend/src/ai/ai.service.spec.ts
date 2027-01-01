import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';

/** Without arguments, an application configured without any AI key. */
const createService = (env: Record<string, string> = {}) =>
  new AiService(
    { get: (name: string) => env[name] } as unknown as ConfigService,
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

describe('AiService requests', () => {
  const sentWith = async (env: Record<string, string>) => {
    const service = createService({ AI_API_KEY: 'test-only-key', ...env });
    const create = jest
      .spyOn(service['client']().chat.completions, 'create')
      .mockResolvedValue({ choices: [] } as never);
    await service.chatCompletion([], { maxTokens: 180 });
    return create.mock.calls[0][0];
  };

  // Thinking counts as output: with 180 tokens there could be no answer left.
  it('leaves the default model room to think before answering', async () => {
    const request = await sentWith({});

    expect(request).toMatchObject({
      model: 'openai/gpt-oss-120b',
      reasoning_effort: 'low',
    });
    expect(request.max_tokens).toBeGreaterThan(1000);
  });

  it('sends no reasoning options to other models', async () => {
    const request = await sentWith({ AI_MODEL: 'other-model' });

    expect(request).toMatchObject({ model: 'other-model', max_tokens: 180 });
    expect(request).not.toHaveProperty('reasoning_effort');
  });
});
