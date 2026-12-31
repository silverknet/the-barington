export interface Item {
  readonly name: string;
  readonly weight: number;
}

export interface Items {
  readonly bigStone: Item;
  readonly stone: Item;
}
