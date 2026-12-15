'use strict';

class Dmitlichess {
  constructor(movesElement) {
    if (!movesElement) { throw new Error('Move list with notation not found'); }

    this.movesElement = movesElement;
    this.options = {};
    this.audioQueue = {};
    this.sounds = {};

    this.intervals = {
      misc: null,
      fill: null,
      long: null
    };

    this.emitters = {
      moves: new MoveEmitter(movesElement, movesElement),
      gameStates: new GameStateEmitter(movesElement, movesElement)
    };
  }

  addListeners = (target) => {
    const push = (notation) => this.audioQueue?.push?.(notation);

    // Moves and game events
    target.addEventListener('move', e => push(e.detail.notation));
    target.addEventListener('capture', e => push(e.detail.notation));
    target.addEventListener('check', () => push('check'));
    target.addEventListener('start', () => push('start'));

    target.addEventListener('state', e => {
      if (e.detail?.isOver) this.gameOver(e.detail.state);
      // TODO: Handle takeback offers?
    });

    // Cleared audio queue when there is too many sounds queued
    target.addEventListener('queueCleared', () => this.resetMiscInterval());

    // Options saved
    browser.storage.onChanged.addListener(async (changes, area) => {
      // Restart dmitlichess when options are saved
      if (area !== 'sync') { return; }

      // Stop to prevent sounds being repeated multiple times
      this.stop();

      // Apply saved dmitlichess options and restart if enabled
      this.options = await UserPrefs.getOptions();
      if (this.options.enabled) {
        await this.start();
      } else {
        this.stop();
      }
    });
  };

  init = async () => {
    const isGameOver = !!document.querySelector('.status');
    this.options = await UserPrefs.getOptions();

    this.addListeners(this.movesElement);
    
    // Start if the extension is enabled and the game is not over
    if (this.options.enabled && !isGameOver) {
      await this.start();
    } else {
      this.stop();
    }
  };

  gameOver = (state = 'resign') => {
    this.stop();
    this.audioQueue?.clear?.(true);
    this.audioQueue?.push?.(state);
    this.audioQueue?.push?.('signoff');
  };

  resetMiscInterval = () => {
    if (this.intervals.misc) {
      clearInterval(this.intervals.misc);
    }

    if (this.options.enabled) {
      this.intervals.misc = setInterval(() => {
        this.audioQueue?.push?.('misc');
      }, this.options.miscInterval);
    }
  };

  start = async () => {
    // Load the sounds for the selected commentator
    const url = chrome.runtime.getURL(`ogg/${this.options.commentator}/meta.json`);
    const res = await fetch(url);
    const { sounds } = await res.json();

    this.sounds[this.options.commentator] = sounds;
    this.audioQueue = new AudioQueue(this.options, this.movesElement, this.sounds);
    this.emitters.gameStates.init();
    this.emitters.moves.init();

    // Play random sound bits
    const randomTimeout = (Math.floor(Math.random() * this.options.longTimeout) + 1) * 1000;
    this.intervals.long = setTimeout(() => { this.audioQueue.push('long'); }, randomTimeout);
    this.intervals.misc = setInterval(() => { this.audioQueue.push('misc'); }, this.options.miscInterval);
    this.intervals.fill = setInterval(() => { this.audioQueue.push('fill'); }, this.options.fillInterval);

    this.options.enabled = true;
  }

  stop = () => {
    this.emitters.moves.disconnect();
    this.emitters.gameStates.disconnect();

    clearInterval(this.intervals.misc);
    clearInterval(this.intervals.fill);
    clearTimeout(this.intervals.long);

    this.intervals.misc = this.intervals.fill = this.intervals.long = null;

    this.options.enabled = false;
  };
}



// Lichess renames the move list's tags every few months (l4x, aPp, DV2X...),
// which silently breaks any selector that names them. Find the list by shape
// instead: its wrapper is the one non-standard element directly under the
// round app, and the list is the non-standard element in it without buttons.
const findMovesElement = () => {
  const isCustom = el => el instanceof HTMLUnknownElement;
  const wrapper = [...document.querySelectorAll('.round__app > *')].find(isCustom);

  return wrapper && [...wrapper.querySelectorAll('*')].find(el => isCustom(el) && !el.querySelector('button'));
};

// Wait for the move list element to be created
// Then initialize the extension
// The move notation should be one of the first element created a lichess page is loaded...
// @TODO figure a more reliable/efficient way to disable the extension on pages without moves notation
const observer = new MutationObserver((mutations, observerInstance) => {
  const movesElement = findMovesElement();

  if (!movesElement) { return; }

  window.dmitli = new Dmitlichess(movesElement);
  window.dmitli.init();

  observerInstance.disconnect();
});

observer.observe(document, {
  childList: true,
  subtree: true,
  attributes: false,
  characterData: false
});
