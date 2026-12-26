// Growing JS number arrays keep spare capacity and can temporarily require
// both old and new backing stores. Allocate in pages, flatten once per layer.
export class Column {
  constructor(Type, pageBits = 14) {
    this.pageSize = 1 << pageBits;
    this.Type = Type;
    this.pages = [];
    this.length = 0;
  }

  push(...values) {
    for (let i = 0; i < values.length; i++) {
      const offset = this.length++ & (this.pageSize - 1);
      if (!offset) this.pages.push(new this.Type(this.pageSize));
      this.pages[this.pages.length - 1][offset] = values[i];
    }
  }

  finish() {
    const array = new this.Type(this.length);
    let start = 0;
    for (const page of this.pages) {
      array.set(page.subarray(0, array.length - start), start);
      start += page.length;
    }
    this.pages.length = this.length = 0;
    return array;
  }
}

// Keep doubles through bridge height tests. Only round to Float32 at upload.
export class Strip {
  constructor() {
    this.pos = new Column(Float64Array);
    this.idx = new Column(Uint32Array);
    this.rid = new Column(Float32Array);
    this.n = 0;
  }
  seal() {
    this.pos = this.pos.finish();
    this.idx = this.idx.finish();
    this.rid = this.rid.finish();
  }
}
