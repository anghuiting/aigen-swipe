// "rnb" → "AIGEN[RNB]": every playlist this app creates is easy to find (and delete) later.
export function aigenName(input) {
  const name = input.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('empty');
  if (/[[\]]/.test(name)) throw new Error('brackets');
  return `AIGEN[${name.toUpperCase()}]`;
}
