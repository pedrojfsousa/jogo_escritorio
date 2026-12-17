/** Estado de interface compartilhado entre a cena e as telas HTML. */
export const uiState = {
  typing: false, // input do chat aberto
  modal: false, // painel (quadro, menu do host) aberto
};
export const inputBlocked = () => uiState.typing || uiState.modal;
