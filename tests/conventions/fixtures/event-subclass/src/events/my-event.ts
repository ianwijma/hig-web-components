export class MyEvent extends CustomEvent<void> {
  constructor() {
    super('glass-thing');
  }
}

export class SubEvent extends MyEvent {}

export class ClickyEvent extends CustomEvent<void> {
  constructor() {
    super('click');
  }
}

export class DynEvent extends Event {
  constructor(name: string) {
    super(name);
  }
}

export class BadNameEvent extends UIEvent {
  constructor() {
    super('nope');
  }
}
