import { MyEvent as Renamed, AnonEvent } from '../../events/x';
import { LibEvent } from 'some-lib';

class SomethingElse {}
class FooEvent extends SomethingElse {}

/**
 * @fires glass-other - Not the event dispatched through the renamed import.
 */
export class GlassButton extends HTMLElement {
  static tagName = 'glass-button';

  go(): void {
    new Renamed();
    new AnonEvent();
    new LibEvent();
    new FooEvent();
    new MessageEvent('glass-msg');
    new PopStateEvent('foo');
    new CustomEvent('glass-other');
  }
}
