export function stripNumericArtifactSuffix(text) {
  return text.replace(/([。！？.!?][”’」』】）)]*)\d+$/u, '$1');
}
