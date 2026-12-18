import { describe, expect, it } from 'vitest';
import { AppError, validateGuess } from '@sss/shared';
import { isRightGuess, normalizeName } from '../../src/services/guess';

describe('normalizeName', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(normalizeName('  Ánya   O’Neil ')).toBe('anya o’neil');
    expect(normalizeName("Anya O'Neil")).toBe('anya o neil');
    expect(normalizeName('Jean-Luc  P.')).toBe('jean luc p');
    expect(normalizeName('RIYA SHARMA')).toBe('riya sharma');
  });
});

describe('isRightGuess', () => {
  const others = ['Riya Sharma', 'Kabir Mehta', 'Meera Iyer'];

  it('accepts the full real name, however it is typed', () => {
    expect(isRightGuess('Riya Sharma', 'Riya Sharma', others)).toBe(true);
    expect(isRightGuess('  riya   SHARMA ', 'Riya Sharma', others)).toBe(true);
    expect(isRightGuess('Ríya Sharma', 'Riya Sharma', others)).toBe(true);
    expect(isRightGuess("D'Souza", "D'Souza", ["D'Souza"])).toBe(true);
  });

  it('accepts the first name alone when nobody else shares it', () => {
    expect(isRightGuess('riya', 'Riya Sharma', others)).toBe(true);
  });

  it('refuses a first name alone when someone else in the event shares it', () => {
    expect(isRightGuess('Riya', 'Riya Sharma', [...others, 'Riya Kapoor'])).toBe(false);
    expect(isRightGuess('Riya Sharma', 'Riya Sharma', [...others, 'Riya Kapoor'])).toBe(true);
  });

  it('refuses other people, surnames alone, partial and wrong names', () => {
    expect(isRightGuess('Kabir Mehta', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('Kabir', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('Sharma', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('Riy', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('Riya Sharm', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('Riya Sharma Junior', 'Riya Sharma', others)).toBe(false);
    expect(isRightGuess('...', 'Riya Sharma', others)).toBe(false);
  });
});

describe('validateGuess', () => {
  const code = (body: unknown) => {
    try {
      validateGuess(body);
      return 'ok';
    } catch (err) {
      return err instanceof AppError ? err.code : 'other';
    }
  };

  it('accepts a real-looking name and trims it', () => {
    expect(validateGuess({ name: '  Riya Sharma ' })).toBe('Riya Sharma');
    expect(validateGuess({ name: "Anya O'Neil-Ríos Jr." })).toBe("Anya O'Neil-Ríos Jr.");
    expect(validateGuess({ name: 'अनन्या' })).toBe('अनन्या');
  });

  it('rejects anything else', () => {
    for (const body of [
      {},
      { name: '' },
      { name: 'R' },
      { name: '   ' },
      { name: '...' },
      { name: 42 },
      { name: 'x'.repeat(81) },
      { name: 'Riya <script>' },
      { name: '123 456' },
      { name: 'riya@example.com' },
      { name: 'Riya', hint: 'extra' },
      [],
      null,
    ]) {
      expect(code(body), JSON.stringify(body)).toBe('VALIDATION_ERROR');
    }
  });
});
