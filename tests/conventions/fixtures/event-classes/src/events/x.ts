export class MyEvent extends CustomEvent<void> {
  constructor() {
    super('glass-thing');
  }
}

export const AnonEvent = class extends CustomEvent<void> {
  constructor() {
    super('nope-anon');
  }
};
