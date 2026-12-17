import Phaser from 'phaser';
import { AVATAR_COUNT, NAME_MAX } from '../../shared/constants';
import type { JoinError } from '../../shared/types';
import { generateTextures } from '../art';
import { join, savedJoin } from '../net';

const ERRORS: Record<JoinError, string> = {
  codigo: 'Código da sala errado',
  cheio: 'A sala já tem 5 pessoas',
  'nome-em-uso': 'Já tem alguém com esse nome',
  'nome-invalido': `Digite um nome de 1 a ${NAME_MAX} letras`,
};

export class TitleScene extends Phaser.Scene {
  private root?: HTMLDivElement;
  constructor() { super('Title'); }

  async create() {
    generateTextures(this);
    const saved = savedJoin();
    if (saved) {
      const r = await join(saved, 5);
      if (r.ok) return this.enter();
    }
    this.showForm(saved?.avatar ?? 0, saved?.name ?? '', saved?.code ?? '');
  }

  private enter() {
    this.root?.remove();
    this.scene.start('World');
  }

  private showForm(avatar: number, name: string, code: string) {
    const ui = document.getElementById('ui')!;
    const root = document.createElement('div');
    root.className = 'panel title-screen center';
    root.innerHTML = `
      <h1>🌾 Vale dos Dados</h1>
      <p class="tagline">Onde os dashboards crescem e ninguém abre.</p>
      <label for="code">Código da sala</label>
      <input id="code" class="field" autocomplete="off" />
      <label for="name">Seu nome</label>
      <input id="name" class="field" maxlength="${NAME_MAX}" autocomplete="off" />
      <label>Seu boneco</label>
      <div class="avatars"></div>
      <p class="error"></p>
      <button class="btn" id="enter">Entrar no expediente</button>`;
    ui.appendChild(root);
    this.root = root;

    const codeEl = root.querySelector<HTMLInputElement>('#code')!;
    const nameEl = root.querySelector<HTMLInputElement>('#name')!;
    const errEl = root.querySelector<HTMLParagraphElement>('.error')!;
    const btn = root.querySelector<HTMLButtonElement>('#enter')!;
    codeEl.value = code;
    nameEl.value = name;
    let chosen = avatar;

    const grid = root.querySelector<HTMLDivElement>('.avatars')!;
    for (let i = 0; i < AVATAR_COUNT; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = `Boneco ${i + 1}`;
      b.innerHTML = `<img alt="Boneco ${i + 1}" src="${this.textures.getBase64(`avatar-${i}-down`)}">`;
      b.classList.toggle('sel', i === chosen);
      b.onclick = () => {
        chosen = i;
        grid.querySelectorAll('button').forEach((el, k) => el.classList.toggle('sel', k === i));
      };
      grid.appendChild(b);
    }

    const submit = async () => {
      btn.disabled = true;
      errEl.textContent = '';
      const r = await join({ code: codeEl.value, name: nameEl.value, avatar: chosen });
      btn.disabled = false;
      if (r.ok) this.enter();
      else errEl.textContent = ERRORS[r.error];
    };
    btn.onclick = submit;
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter') void submit(); });
    (code ? nameEl : codeEl).focus();
  }
}
