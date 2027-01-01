/** Bytes written and read as varints: 7 bits per byte, low bits first. */

/** Zigzag: 0, -1, 1, -2, … become 0, 1, 2, 3, …, so small negative numbers stay short. */
const zigzag = (value: number) => (value >= 0 ? 2 * value : -2 * value - 1);
const unzigzag = (value: number) => (value % 2 === 0 ? value / 2 : -(value + 1) / 2);

export class ByteWriter {
  private readonly written: number[];

  constructor(format: number) {
    this.written = [format];
  }

  varint(value: number): void {
    let rest = value;
    while (rest >= 0x80) {
      this.written.push((rest % 0x80) | 0x80);
      rest = Math.floor(rest / 0x80);
    }
    this.written.push(rest);
  }

  /** A number that may be negative. */
  signed(value: number): void {
    this.varint(zigzag(value));
  }

  bytes(): Uint8Array {
    return Uint8Array.from(this.written);
  }
}

export class ByteReader {
  constructor(
    private readonly source: Uint8Array,
    private at: number,
  ) {}

  varint(): number {
    let value = 0;
    let scale = 1;
    for (;;) {
      if (this.at >= this.source.length) {
        throw new Error("Travel row ends in the middle of a number");
      }
      const byte = this.source[this.at++] ?? 0;
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) {
        return value;
      }
      scale *= 0x80;
    }
  }

  signed(): number {
    return unzigzag(this.varint());
  }
}
