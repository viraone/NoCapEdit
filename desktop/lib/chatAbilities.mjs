export const ABILITIES = {
  clips:
    '{"type":"join_fade","kind":"dissolve"} sets how one piece changes to the next: kind is dissolve (the pictures blend), fade (through black) or cut (a plain cut); it does every join, or add "piece":3 for only the join after piece 3 ; ' +
    '{"type":"split_piece","at":"0:12.40"} splits the piece at that timeline time into two ; ' +
    '{"type":"speed","speed":1.5} plays the whole video faster or slower (0.5 to 2; 1 is normal), or add "piece":3 for one piece ; ' +
    '{"type":"duplicate_piece","piece":3} puts a copy of that piece right after it',
};

export const MORE_CHANGES = "The array may also hold these objects: " + Object.values(ABILITIES).join(" ; ") + ". ";
