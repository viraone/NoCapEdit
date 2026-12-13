export function agreeFixes(fixes: string[], tooLong: boolean, tiktok = false): string[] {
  const productOpenRe = /\b(product|purifier)\b/i;
  const openStartRe = /\b(open|opens|opening|start|starts|begin|begins)\b/i;
  const trimRe = /\b(trim|shorten|reduce the total length|cut the start|cut the end|cut the video|begin at|start at|under 30 seconds|under 15 seconds)\b/i;
  const musicRe = /\b(music|song|soundtrack)\b/i;
  const addRe = /\b(add|include|use|insert|layer)\b/i;

  return fixes.filter((fix) => {
    if (productOpenRe.test(fix) && openStartRe.test(fix)) {
      return false;
    }
    if (tooLong && trimRe.test(fix)) {
      return false;
    }
    if (tiktok && musicRe.test(fix) && addRe.test(fix)) {
      return false;
    }
    return true;
  });
}
