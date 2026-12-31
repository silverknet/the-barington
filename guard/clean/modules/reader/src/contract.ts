import type { ValuesView } from '@clean/store';

export interface ReaderDeps {
  readonly source: ValuesView;
}

export interface Reader {
  total(): number;
  halfTotal(): number;
}
