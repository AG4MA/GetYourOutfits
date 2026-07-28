import { acquireThenCommitReplacement } from './deferredReplacement';

describe('acquireThenCommitReplacement', () => {
  it('conserva il capo esistente quando il chooser viene annullato', async () => {
    const prepare = jest.fn(async (input: string) => input);
    const commitReplacement = jest.fn();

    await expect(
      acquireThenCommitReplacement(async () => null, prepare, commitReplacement),
    ).resolves.toBeNull();

    expect(prepare).not.toHaveBeenCalled();
    expect(commitReplacement).not.toHaveBeenCalled();
  });

  it('conserva il capo esistente se la preparazione del nuovo input fallisce', async () => {
    const commitReplacement = jest.fn();

    await expect(
      acquireThenCommitReplacement(
        async () => 'file:///new.jpg',
        async () => {
          throw new Error('decode failed');
        },
        commitReplacement,
      ),
    ).rejects.toThrow('decode failed');

    expect(commitReplacement).not.toHaveBeenCalled();
  });

  it('sostituisce il capo soltanto dopo che il nuovo input è pronto', async () => {
    const events: string[] = [];

    await expect(
      acquireThenCommitReplacement(
        async () => {
          events.push('acquired');
          return 'file:///new.jpg';
        },
        async (uri) => {
          events.push('prepared');
          return { uri };
        },
        () => events.push('committed'),
      ),
    ).resolves.toEqual({ uri: 'file:///new.jpg' });

    expect(events).toEqual(['acquired', 'prepared', 'committed']);
  });
});
