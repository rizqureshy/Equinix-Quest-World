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
    const intent = parseRequest(text);
    this.last = { text, intent };
    switch (intent.type) {
      case 'load': {
        const result = this.gateway.loadProgram(intent.program);
        if (result.ok) this.say(`load-${intent.program}`);
        else this.say(result.reason === 'busy' ? 'op-busy' : result.reason === 'already_loaded' ? 'op-already' : 'op-unknown');
        break;
      }
      case 'unload': {
        const result = this.gateway.unloadProgram();
        if (result.ok) this.say('clearing');
        else this.say(result.reason === 'busy' ? 'op-busy' : 'op-nothing');
        break;
      }
      case 'reset': {
        const result = this.gateway.resetProgram();
        if (result.ok) this.say('threads-cleared');
        else this.say(result.reason === 'busy' ? 'op-busy' : 'op-nothing-to-reset');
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
        this.say('op-unknown');
        break;
    }
    return intent;
  }
}
