import type { TutorialId } from './logic';

/** Fila dos cartões automáticos. Um cartão só conta como visto quando é mostrado. */
export class TutorialQueue {
  private readonly items: TutorialId[] = [];

  constructor(private readonly seen: Set<TutorialId>, private readonly save: (seen: ReadonlySet<TutorialId>) => void) {}

  isSeen(id: TutorialId): boolean { return this.seen.has(id); }
  seenSet(): ReadonlySet<TutorialId> { return this.seen; }
  pending(): TutorialId[] { return [...this.items]; }

  offer(ids: TutorialId[]): void {
    for (const id of ids) if (!this.seen.has(id) && !this.items.includes(id)) this.items.push(id);
  }

  /** Próximo cartão a mostrar (e marca como visto), ou null se não pode mostrar agora. */
  next(canShow: boolean): TutorialId | null {
    if (!canShow || this.items.length === 0) return null;
    const id = this.items.shift()!;
    this.seen.add(id);
    this.save(this.seen);
    return id;
  }

  /** Um cartão automático foi tirado da tela antes de ser lido: volta a ser o próximo. */
  requeueFront(id: TutorialId): void {
    if (!this.items.includes(id)) this.items.unshift(id);
  }
}
