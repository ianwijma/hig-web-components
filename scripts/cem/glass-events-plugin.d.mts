export declare const CUSTOM_EVENT_PREFIX: 'glass-';
export declare function eventKind(name: string): 'native' | 'custom';
export declare function glassEventsPlugin(): {
  name: string;
  packageLinkPhase(args: { customElementsManifest: unknown }): void;
};
