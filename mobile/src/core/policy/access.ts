export type Entry = 'triage' | 'attached';
export type Tree = 'public' | 'patient';

export function treeFor(phase: string, role: string | undefined, entry: Entry): Tree {
  if (phase !== 'active') return 'public';
  if (entry === 'attached' && role === 'PATIENT') return 'patient';
  return 'public';
}

export function permits(tree: Tree, id: 'HOME' | 'J' | 'H' | 'N' | 'A') {
  if (tree === 'patient') return id === 'HOME' || id === 'J' || id === 'H' || id === 'N' || id === 'A';
  return false;
}
