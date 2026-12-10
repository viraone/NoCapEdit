const CHANGE_TYPE_NAMES = [
  "remove_piece",
  "move_piece",
  "trim_piece",
  "set_text",
  "music_volume",
  "fix_caption",
  "add_title",
  "cut_start",
  "make_captions",
  "cut_words",
  "cut_fillers",
  "tighten_pauses",
  "keep_laughs",
  "fit_length",
  "open_with_laugh",
  "zoom_laugh",
  "caption_size",
] as const;

const PLAIN_WORDS: Record<string, string> = {
  remove_piece: "remove a piece",
  move_piece: "move a piece",
  trim_piece: "trim a piece",
  set_text: "set the text",
  music_volume: "adjust the music volume",
  fix_caption: "fix a caption",
  add_title: "add a title",
  cut_start: "cut the start",
  make_captions: "make captions",
  cut_words: "cut words",
  cut_fillers: "cut fillers",
  tighten_pauses: "tighten pauses",
  keep_laughs: "keep laughs",
  fit_length: "fit the length",
  open_with_laugh: "open with a laugh",
  zoom_laugh: "zoom the laugh",
  caption_size: "adjust the caption size",
};

function capitalizeFirstLetter(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function plainFix(fix: string): string {
  // Rule 1: Handle add_title with specific structure
  // Pattern: add_title [at <time>] with [the] [text|words] '<quoted>' [rest]
  // We need to be careful with quotes: single, double, curly.
  // The spec says: "add_title at 0:00.0 with text 'PC Literature' to clarify..." -> "Add the title 'PC Literature' at the start to clarify..."
  
  // Regex to match add_title command
  // It might be at the start of the string or embedded.
  // "add_title" followed by optional "at <time>", then "with" then optional "the" then "text" or "words" then quoted string.
  
  // Regex to find the start of the add_title command and the opening quote
  const addTitleStartRegex = /add_title\s+(?:at\s+[\d:.]+\s+)?with\s+(?:the\s+)?(?:text|words)\s+(['"‘“])/i;
  
  const startMatch = fix.match(addTitleStartRegex);
  if (startMatch) {
    const openQuote = startMatch[1];
    const quoteStartIndex = startMatch.index! + startMatch[0].length - 1; // Index of the opening quote
    
    // Determine the closing quote character
    let closeQuote = openQuote;
    if (openQuote === '‘') closeQuote = '’';
    else if (openQuote === '“') closeQuote = '”';
    
    // Find the end of the quoted string
    let i = quoteStartIndex + 1;
    let titleContent = "";
    let foundClose = false;
    
    while (i < fix.length) {
      const char = fix[i];
      
      if (char === closeQuote) {
        // Check if it's a single quote/curly single quote followed by a letter
        if ((closeQuote === "'" || closeQuote === '’') && i + 1 < fix.length && /[a-zA-Z]/.test(fix[i + 1])) {
          // It's an apostrophe, not a closing quote
          titleContent += char;
          i++;
          continue;
        }
        
        // It is a closing quote
        foundClose = true;
        i++; // Move past the closing quote
        break;
      }
      
      titleContent += char;
      i++;
    }
    
    if (foundClose) {
      const matchStart = startMatch.index!;
      const matchEnd = i; // Index after the closing quote
      
      // Construct the replacement
      const replacement = `Add the title '${titleContent}' at the start`;
      
      // Replace the matched part with the replacement
      const before = fix.substring(0, matchStart);
      const after = fix.substring(matchEnd);
      
      const result = before + replacement + after;
      
      // Capitalize first letter of the sentence
      return capitalizeFirstLetter(result.trim());
    }
  }

  // Rule 2: Replace other change type names
  let result = fix;
  
  // Sort names by length descending to avoid partial matches (e.g. cut_words vs cut)
  // Although these are snake_case, so word boundaries should handle it mostly.
  const sortedNames = [...CHANGE_TYPE_NAMES].sort((a, b) => b.length - a.length);
  
  for (const name of sortedNames) {
    if (name === "add_title") continue; // Handled above or fallback
    
    // Replace bare words containing underscore
    // \b matches word boundary. Underscore is a word character.
    // So \badd_title\b works.
    const regex = new RegExp(`\\b${name}\\b`, "g");
    if (PLAIN_WORDS[name]) {
      result = result.replace(regex, PLAIN_WORDS[name]);
    }
  }
  
  // If add_title was present but didn't match Rule 1, it should become "add a title"
  // The loop above skipped add_title. Let's handle it here.
  const addTitleRegexGeneric = /\badd_title\b/g;
  if (addTitleRegexGeneric.test(result)) {
     result = result.replace(addTitleRegexGeneric, "add a title");
  }

  // Capitalize first letter
  return capitalizeFirstLetter(result.trim());
}
