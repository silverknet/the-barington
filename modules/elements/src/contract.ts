/** Adds an element at the end of another one, with its style and its text, and hands it over. */
export type AddElement = <Name extends keyof HTMLElementTagNameMap>(to: HTMLElement, name: Name, style: string, text?: string) => HTMLElementTagNameMap[Name];

/** Lets a button say something for a moment, such as that it is done. Then its own text comes back. */
export type SayFor = (button: HTMLButtonElement, text: string) => void;
