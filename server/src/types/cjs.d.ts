declare module '*.cjs' {
  export function assertTestDatabase(url: string | undefined, label: string): void;
}
