// Posição na roda da batata quente: cada pessoa se vê embaixo, com o próximo da roda (índice + 1,
// o "→") à direita na tela e o anterior (o "←") à esquerda. Ângulo em radianos, y para baixo.
export function seatAngle(i: number, me: number, n: number): number {
  const rel = (i - Math.max(0, me) + n) % n;
  return Math.PI / 2 - (2 * Math.PI * rel) / n;
}
