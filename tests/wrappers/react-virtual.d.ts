// Types of the test-only modules of react-synthetic.ts.
declare module 'virtual:test-wrapper' {
  import type { FunctionComponent, Ref } from 'react';
  type El = HTMLElement & { level: number; fire(name: string, detail?: unknown): void };
  export const GlassTestEvents: FunctionComponent<{
    id?: string;
    level?: number;
    ref?: Ref<El>;
    onClick?: () => void;
    onGlassFoo?: (event: CustomEvent<number>) => void;
    onGlassBarBaz?: (event: CustomEvent<{ a: number }>) => void;
  }>;
  export const GlassTestField: FunctionComponent<{
    id?: string;
    value?: string;
    defaultValue?: string;
    ref?: Ref<HTMLElement & { value: string; writes: string[] }>;
    onInput?: (event: import('react').FormEvent<HTMLElement & { value: string }>) => void;
  }>;
}
