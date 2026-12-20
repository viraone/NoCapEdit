export const ABILITIES = {
  clips:
    '{"type":"join_fade","kind":"dissolve"} sets how one piece changes to the next: kind is dissolve (the pictures blend), fade (through black) or cut (a plain cut); it does every join, or add "piece":3 for only the join after piece 3 ; ' +
    '{"type":"split_piece","at":"0:12.40"} splits the piece at that timeline time into two ; ' +
    '{"type":"speed","speed":1.5} plays the whole video faster or slower (0.5 to 2; 1 is normal), or add "piece":3 for one piece ; ' +
    '{"type":"duplicate_piece","piece":3} puts a copy of that piece right after it',
  sound:
    '{"type":"sound_setting","setting":"voice"} sets the sound setting of every clip: off, voice (clearer speech), podcast (warm and even), loud or music; add "piece":3 for one piece (for sound that is too quiet use voice_loud) ; ' +
    '{"type":"piece_volume","percent":150} sets how loud the clips\' own sound is (0 to 200; 100 is normal; 0 is silent), or add "piece":3 for one piece ; ' +
    '{"type":"clean_noise"} removes background noise, hiss and hum from the sound (add "piece":3 for one piece) ; ' +
    '{"type":"original_sound"} takes cleaned sound back to the original ; ' +
    '{"type":"music_fade","in":2,"out":3} fades the music in and out over that many seconds (0 to 10; give one or both) ; ' +
    '{"type":"music_duck","on":true} makes the music go lower while someone talks (false turns that off) ; ' +
    '{"type":"music_start","seconds":12} starts the song that many seconds into it ; ' +
    '{"type":"remove_music"} takes the music out',
};

export const MORE_CHANGES = "The array may also hold these objects: " + Object.values(ABILITIES).join(" ; ") + ". ";
