import type { Simulation } from '../src/index.ts';

/** Hashes the exact bits of every position and phase, so a difference of one bit shows up. */
export class TraceHash {
  readonly #view = new DataView(new ArrayBuffer(8));
  #hash = 0x811c9dc5;

  add(simulation: Simulation): void {
    this.#addNumber(simulation.position.x);
    this.#addNumber(simulation.position.y);
    this.#addNumber(simulation.nextPlatform.left);
    this.#addNumber(simulation.nextPlatform.top);
    this.#addNumber(simulation.nextPlatformOffset);
    this.#addNumber(simulation.nextPlatform.wind);
    this.#addNumber(simulation.score.points);
    this.#addNumber(simulation.marker);
    for (const char of simulation.phase) this.#addByte(char.charCodeAt(0));
  }

  get value(): string {
    return (this.#hash >>> 0).toString(16).padStart(8, '0');
  }

  #addNumber(value: number): void {
    this.#view.setFloat64(0, value);
    for (let i = 0; i < 8; i++) this.#addByte(this.#view.getUint8(i));
  }

  #addByte(byte: number): void {
    this.#hash = Math.imul(this.#hash ^ byte, 0x01000193);
  }
}
