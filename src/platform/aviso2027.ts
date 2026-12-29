/**
 * Aviso do regulamento de 2027 (decisão 112): abre a cada vez que o programa
 * é aberto, até 28/02/2027, no relógio do aparelho. Depois some sozinho.
 */
const FIM = new Date(2027, 2, 1);

export const aviso2027Ativo = (agora: Date = new Date()): boolean => agora < FIM;
