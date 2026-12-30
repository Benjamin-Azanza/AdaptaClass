import { assertDisposableDatabase } from './setup/database';

describe('assertDisposableDatabase', () => {
  it.each([
    'postgresql://u:p@db.example.com:5432/adapta_test',
    'postgresql://u:p@127.0.0.1:5432/adapta_class',
    'postgresql://u:p@localhost:5432/adapta_test?host=db.example.com',
  ])('refuses %s', (url) => {
    expect(() => assertDisposableDatabase(url)).toThrow('Refusing');
  });

  it('accepts a local _test database', () => {
    expect(() =>
      assertDisposableDatabase('postgresql://u:p@127.0.0.1:55432/adapta_test'),
    ).not.toThrow();
  });
});
