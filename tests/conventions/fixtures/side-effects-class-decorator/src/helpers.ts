// Not a component file, so a class decorator here is fine.
function mark(): (target: unknown) => void {
  return () => {};
}

@mark()
export class Helper {}

export const sealed = mark;
