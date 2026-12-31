export interface ValuesView {
  readonly count: number;
  readonly values: ArrayLike<number>;
}

export interface Store {
  add(value: number): void;
  step(dt: number): void;
  readonly view: ValuesView;
}
