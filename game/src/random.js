export function seedNumber(seed) {
  let value = 2166136261;
  for (const character of String(seed)) {
    value = Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  return value || 1;
}

export function randomSource(seed) {
  let value = seedNumber(seed);
  return {
    next() {
      value ^= value << 13;
      value ^= value >>> 17;
      value ^= value << 5;
      return (value >>> 0) / 4294967296;
    },
    integer(minimum, maximum) {
      return minimum + Math.floor(this.next() * (maximum - minimum + 1));
    },
    choose(values) {
      return values[this.integer(0, values.length - 1)];
    },
  };
}
