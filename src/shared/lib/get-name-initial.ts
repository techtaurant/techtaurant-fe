export function getNameInitial(name: string): string {
  const [firstCharacter = '?'] = name.trim();

  return firstCharacter.toUpperCase();
}
