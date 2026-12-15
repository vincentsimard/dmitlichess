'use strict';

class MoveEmitter {
  constructor(movesElement, dispatchTarget) {
    this.movesElement = movesElement;
    this.dispatchTarget = dispatchTarget;
    this.observers = [];
  }

  handleMutations = (mutations) => {
    const isCapture = notation => notation.includes('x');
    const isCastle = notation => notation.includes('0-0');
    const isCheck = notation => notation.includes('+');
    const trimSymbols = notation => notation.replace(/#|\+|@/g, '');

    mutations.forEach(mutation => {
      if (!MutationUtils.hasAddedNodes(mutation)) { return; }

      let added = mutation.addedNodes[0];
      if (added.classList?.contains('result-wrap')) { return; } // game result, see GameStateEmitter
      const notation = added.textContent;

      if (added.nodeName === 'TURN') {
        added = added.querySelector('MOVE.active');
      }

      if (!notation) { return; }
      // If the node is active, it will have $active-class which is renamed often.
      // As a workaround, just check that it has a class name set.
      // https://github.com/ornicar/lila/blob/master/ui/round/css/_constants.scss#L12
      if (added.classList.length === 0) { return; }

      const notationType = isCapture(notation) ? 'capture' : 'move';
      const eventDetail = {
        detail: { notation: trimSymbols(notation) }
      };

      this.dispatchTarget.dispatchEvent(new CustomEvent(notationType, eventDetail));

      if (isCheck(notation)) {
        this.dispatchTarget.dispatchEvent(new CustomEvent('check'));
      }
    });
  };

  createObserver = () => {
    const el = this.movesElement;
    const observer = new MutationObserver(mutations => this.handleMutations(mutations));
    const config = { childList: true, subtree: true };

    if (el) { observer.observe(el, config); }

    return observer;
  };

  disconnect = () => {
    this.observers.map(o => o.disconnect());
  };

  init = () => {
    this.observers = [];
    this.observers.push(this.createObserver());

    // A move list created with the first move already in it (see GameStateEmitter)
    // never reports that move as a mutation, so announce it here.
    const moves = this.movesElement.children;
    if (moves.length === 2) { this.handleMutations([{ addedNodes: [moves[1]] }]); }
  };
}
