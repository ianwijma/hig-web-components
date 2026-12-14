/**
 * Invokers through the native `commandfor` and `command` attributes (G12b, D: P6).
 *
 * The platform does the invoking: `<button commandfor="id" command="show-popover">` and its custom
 * `--name` commands need no library code on the button. The browser floor supports it (Q21), so there is no
 * polyfill. This file only adds the two missing pieces: a custom element that receives custom commands,
 * and a way to point a button at a target in another tree scope. Neither fires an event of its own.
 *
 * Nothing here runs at load (D: Q24): the listener is added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** The native `command` event. The TypeScript DOM lib does not have it yet. */
interface CommandEventLike extends Event {
  /** The command string, for example `--open`. */
  readonly command: string;
  /** The button that invoked the target. */
  readonly source: Element | null;
}

/** A button with the invoker properties. The TypeScript DOM lib does not have them yet. */
interface InvokerButton extends HTMLButtonElement {
  commandForElement: Element | null;
  command: string;
}

/** A custom command name. Native commands such as `show-popover` are handled by the browser. */
export type GlassCustomCommand = `--${string}`;

/** Options of {@link CommandController}. */
export interface CommandControllerOptions {
  /**
   * Handlers by custom command, for example `{ '--open': () => (this.open = true) }`. The handler gets the native
   * `command` event: `event.source` is the invoking button. A command with no handler is ignored.
   */
  commands: Partial<Record<GlassCustomCommand, (event: Event) => void>>;
}

/**
 * Makes a custom element a `commandfor` target. It listens to the native `command` event on the host.
 * Create it in the component constructor: `readonly commands = new CommandController(this, { commands })`.
 */
export class CommandController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: CommandControllerOptions;

  constructor(host: ReactiveControllerHost & HTMLElement, options: CommandControllerOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    this.#host.addEventListener('command', this.#onCommand);
  }

  /** Lit lifecycle: removes the listener. */
  hostDisconnected(): void {
    this.#host.removeEventListener('command', this.#onCommand);
  }

  readonly #onCommand = (event: Event): void => {
    const command = (event as CommandEventLike).command;
    if (!command.startsWith('--')) return;
    this.#options.commands[command as GlassCustomCommand]?.(event);
  };
}

/**
 * Points a button at a target and sets its command, through the properties. An id in `commandfor` cannot cross
 * a shadow boundary, the property can, but only in one direction: the button may be in a shadow root while the
 * target is outside it (an ancestor scope, such as the document) or in the same scope. A button in the document
 * cannot reach a target inside a shadow root: the browser ignores `commandForElement` then and nothing happens.
 * Pass `null` as target to clear the invoker.
 */
export function setInvoker(button: HTMLButtonElement, target: Element | null, command: string): void {
  const invoker = button as InvokerButton;
  invoker.commandForElement = target;
  invoker.command = command;
}
