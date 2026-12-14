export declare const CUSTOM_EVENT_PREFIX: 'glass-';
export declare function eventKind(name: string): 'native' | 'custom';
export declare function glassEventsPlugin(): {
  name: string;
  collectPhase(args: { ts: unknown; node: unknown }): void;
  analyzePhase(args: { ts: unknown; node: unknown; moduleDoc: unknown }): void;
  packageLinkPhase(args: { customElementsManifest: unknown }): void;
};
