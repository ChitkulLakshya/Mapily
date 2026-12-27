export interface ZipEntry {
  name: string;
  size: number;
  text(): Promise<string>;
}

/** What a zip holds. Reads only its index and the files asked for, since an export can be gigabytes. */
export async function readZip(file: Blob): Promise<ZipEntry[]> {
  const view = async (from: number, to: number) => new DataView(await file.slice(from, to).arrayBuffer());
  // The index's own address is in the last bytes, after which only a comment of up to 64 KB may follow.
  const tailAt = Math.max(0, file.size - 22 - 0xffff);
  const tail = await view(tailAt, file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const count = tail.getUint16(end + 10, true);
  const indexSize = tail.getUint32(end + 12, true);
  const indexAt = tail.getUint32(end + 16, true);
  if (count === 0xffff || indexAt === 0xffffffff) throw new Error("zip file too large");

  const index = await view(indexAt, indexAt + indexSize);
  const entries: ZipEntry[] = [];
  for (let at = 0, i = 0; i < count; i++) {
    if (index.getUint32(at, true) !== 0x02014b50) throw new Error("damaged zip file");
    const method = index.getUint16(at + 10, true);
    const packed = index.getUint32(at + 20, true);
    const nameLength = index.getUint16(at + 28, true);
    const start = index.getUint32(at + 42, true);
    entries.push({
      name: new TextDecoder().decode(new Uint8Array(index.buffer, at + 46, nameLength)),
      size: index.getUint32(at + 24, true),
      async text() {
        const head = await view(start, start + 30);
        const from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
        const data = file.slice(from, from + packed);
        if (method === 0) return data.text();
        if (method !== 8) throw new Error("unknown zip compression");
        return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
      },
    });
    at += 46 + nameLength + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
  }
  return entries;
}
