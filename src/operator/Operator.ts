import type { CompanionGateway } from '../companion/CompanionGateway';
import type { EventBus, WorldEvents } from '../core/EventBus';
import { parseRequest, type Intent } from './intents';

/**
 * Quinn as operator: takes what the player asked for, in words, and does it through the
 * gateway, or says plainly why not. Every change to the world it makes is one the gateway
 * allows; it has no other way in.
 */
export class Operator {
  /** The most recent request and what it was understood as. For diagnostics. */
  last: { text: string; intent: Intent } | null = null;

  constructor(
    private bus: EventBus<WorldEvents>,
    private gateway: CompanionGateway,
  ) {
    bus.on('request', (r) => this.handle(r.text));
  }

  private say(key: string): void {
    this.bus.emit('companion:cue', { key, interrupt: true, prompted: true });
  }

  handle(text: string): Intent {
    // When a quest has asked the player a question, a full sentence is their answer to it,
    // not a command, whatever words it happens to contain. Short phrases are still requests.
    if (this.gateway.awaitingReflection && text.trim().split(/\s+/).length >= 6) {
      this.last = { text: '(a reflection; not kept)', intent: { type: 'unknown' } };
      this.gateway.submitReflection(text);
      return this.last.intent;
    }
    const intent = parseRequest(text, undefined, undefined, this.gateway.loadedProgram);
    this.last = { text, intent };
    const refuse = (ok: boolean): void => {
      if (!ok) this.say('op-not-now');
    };
    switch (intent.type) {
      case 'lens':
        refuse(this.gateway.toggleLens(intent.on).ok);
        break;
      case 'send':
        refuse(this.gateway.replayRoute(intent.mode).ok);
        break;
      case 'seller':
        refuse(this.gateway.stepBack().ok);
        break;
      case 'connect':
        // Quinn opens the choice. Making it is the player's.
        refuse(this.gateway.previewConnection(intent.entity).ok || this.gateway.inspectEntity(intent.entity).ok);
        break;
      case 'inspect':
        refuse(this.gateway.inspectEntity(intent.entity).ok);
        break;
      // Quinn speaks when the thing is done. If the player is first being asked whether they
      // mean it, the question on screen is enough and Quinn waits for the answer.
      case 'load': {
        const result = this.gateway.loadProgram(intent.program, () => this.say(`load-${intent.program}`));
        if (!result.ok && result.reason !== 'awaiting_confirmation') {
          this.say(result.reason === 'busy' ? 'op-busy' : result.reason === 'already_loaded' ? 'op-already' : 'op-unknown');
        }
        break;
      }
      case 'unload': {
        const result = this.gateway.unloadProgram(() => this.say('clearing'));
        if (!result.ok && result.reason !== 'awaiting_confirmation') this.say(result.reason === 'busy' ? 'op-busy' : 'op-nothing');
        break;
      }
      case 'reset': {
        const result = this.gateway.resetProgram(() => this.say('threads-cleared'));
        if (!result.ok && result.reason !== 'awaiting_confirmation') this.say(result.reason === 'busy' ? 'op-busy' : 'op-nothing-to-reset');
        break;
      }
      case 'list':
        this.say('op-list');
        break;
      case 'hint':
        this.bus.emit('companion:call', {});
        break;
      case 'quiet':
        this.gateway.dismissCompanion();
        break;
      case 'recall':
        this.gateway.recallCompanion();
        break;
      case 'unknown':
        if (this.gateway.awaitingReflection) this.gateway.submitReflection(text);
        else this.say('op-unknown');
        break;
    }
    return intent;
  }
}
