import { describe, expect, it } from 'vitest';
import { aviso2027Ativo } from './aviso2027';

describe('aviso do regulamento de 2027', () => {
  it('vale até o fim de 28/02/2027 e some em 1º/03', () => {
    expect(aviso2027Ativo(new Date(2026, 11, 29))).toBe(true);
    expect(aviso2027Ativo(new Date(2027, 1, 28, 23, 59, 59))).toBe(true);
    expect(aviso2027Ativo(new Date(2027, 2, 1))).toBe(false);
  });
});
