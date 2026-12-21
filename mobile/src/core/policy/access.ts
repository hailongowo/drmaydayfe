export type Entry = 'triage' | 'staff' | 'attached';
export type Tree = 'public' | 'doctor' | 'patient';

export function treeFor(phase: string, role: string | undefined, entry: Entry): Tree {
  if (phase !== 'active') return 'public';
  if (entry === 'staff' && role === 'DOCTOR') return 'doctor';
  if (entry === 'attached' && role === 'PATIENT') return 'patient';
  return 'public';
}

export function permits(tree: Tree, id: 'J' | 'H' | 'D' | 'N' | 'A') {
  if (tree === 'doctor') return id === 'D' || id === 'N' || id === 'A';
  if (tree === 'patient') return id === 'J' || id === 'H' || id === 'N' || id === 'A';
  return false;
}
