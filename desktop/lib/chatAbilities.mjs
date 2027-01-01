export const ABILITIES = {
  clips:
    '{"type":"join_fade","kind":"dissolve"} sets how one piece changes to the next: kind is dissolve (the pictures blend), fade (through black) or cut (a plain cut); it does every join, or add "piece":3 for only the join after piece 3 ; ' +
    '{"type":"split_piece","at":"0:12.40"} splits the piece at that timeline time into two ; ' +
    '{"type":"speed","speed":1.5} plays the whole video faster or slower (0.5 to 2; 1 is normal), or add "piece":3 for one piece ; ' +
    '{"type":"duplicate_piece","piece":3} puts a copy of that piece right after it ; ' +
    '{"type":"extend_piece","piece":1,"start":0,"end":2} makes a piece LONGER by showing more of the original video before its start or after its end (seconds to add; use it for "make it longer", "give me 2 more seconds", "bring back what was cut off") ; ' +
    '{"type":"finish_sentence","at":"0:57"} brings back words that an earlier cut took away, so a sentence is whole again: "at":"start" starts the video at the beginning of its first sentence, "at":"end" lets the last sentence finish, and a time puts back the words missing at the cut nearest to that time. The app listens to the original itself and adds the captions for those words; never give it words or lengths. ; {\"type\":\"keep_parts\",\"parts\":[\"the hook\",\"the 35 PPM reading\",\"the end logo\"],\"leave_out\":[\"the meter explanation\"],\"asked_length\":45} keeps only the parts the producer NAMED IN WORDS (a Keep: list, parts joined by arrows, quoted lines) when they gave no time for those parts: the app finds each part in what is said, keeps whole sentences and reports the length against asked_length. Use it for such a list instead of fit_length, cut_start, cut_time, cut_part or keep_time, also when the video has no captions yet (the app makes them first).',
  colour:
    '{"type":"colour_look","look":"warmer"} changes the colours of the picture: warmer, cooler, brighter, darker, more_contrast, less_contrast, more_colour, less_colour, black_and_white, or normal (puts the colours back); add "amount":"little" or "lot", and "piece":3 for one piece',
  watermark:
    '{"type":"remove_watermark","where":"bottom"} removes a watermark: a logo, name or web address that is burned into the video and stays in one place. The app opens its Remove watermark window with a box placed there, and the user checks the box and presses Remove (say so in your reply). where is bottom, top, middle, bottom_left, bottom_right, top_left or top_right; leave it out when the user did not say where. Add "piece":3 only when the user names one piece; every piece cut from the same video is cleaned together. Desktop app only. Use this, never a banner, zoom or crop, when the user asks to remove or erase a watermark',
  sound:
    '{"type":"sound_setting","setting":"voice"} sets the sound setting of every clip: off, voice (clearer speech), podcast (warm and even), loud or music; add "piece":3 for one piece (for sound that is too quiet use voice_loud) ; ' +
    '{"type":"piece_volume","percent":150} sets how loud the clips\' own sound is (0 to 200; 100 is normal; 0 is silent), or add "piece":3 for one piece ; ' +
    '{"type":"clean_noise"} removes background noise, hiss and hum from the sound (add "piece":3 for one piece) ; ' +
    '{"type":"original_sound"} takes cleaned sound back to the original ; ' +
    '{"type":"music_fade","in":2,"out":3} fades the music in and out over that many seconds (0 to 10; give one or both) ; ' +
    '{"type":"music_duck","on":true} makes the music go lower while someone talks (false turns that off) ; ' +
    '{"type":"music_start","seconds":12} starts the song that many seconds into it ; ' +
    '{"type":"remove_music"} takes the music out',
  captions:
    '{"type":"caption_look","look":"hormozi"} changes how the captions look; the looks are clean, pop, paper, comic, neon, hormozi, beast, mint, boxed, soft, outline, glow, slate, caps, sunset, blackbox, sunshine, ink, lemon, serif ; ' +
    '{"type":"caption_place","where":"top"} puts the captions at the top, middle or bottom (or "percent":30 for that far down the picture) ; ' +
    '{"type":"caption_color","text":"yellow","accent":"#ff0000"} sets the caption colour and the highlight colour (a colour name, a #rrggbb code, or default; give one or both) ; ' +
    '{"type":"caption_options","uppercase":true} switches caption settings on or off: highlight (colours the word being said), uppercase, emoji, speakerColors; and "width":"narrow", "normal" or "wide" ; ' +
    '{"type":"regroup_captions","words":3} shows that many words at a time (1 to 8) ; ' +
    '{"type":"fix_overlaps"} stops captions overlapping each other ; ' +
    '{"type":"fix_spelling","from":"purified","to":"Purrified Air"} spells those words the right way in EVERY caption, no time needed (add "remember":true only when the producer says always, from now on or remember it: then captions made later, on any video, are spelled that way too) ; ' +
    '{"type":"delete_caption","at":"0:05.6"} deletes the caption line that starts at that time ; ' +
    '{"type":"remove_captions"} deletes all the captions ; ' +
    '{"type":"translate_captions","to":"Spanish"} translates the captions into another language ; ' +
    '{"type":"original_captions"} shows the original words again after a translation ; ' +
    '{"type":"caption_time","words":"for three cats.","at":"0:10.65","from":"0:10.65","to":"0:12.07"} changes WHEN one caption shows: words and at say which caption (its words and where it starts now), from is its new start, to its new end, leave out the one that stays ; ' +
    ' For caption_time, upper_time and text_time copy the producer\'s times exactly, never recount them, and list these after any split_piece or move_piece in the same block. ',
  text:
    '{"type":"add_text","words":"SALE TODAY","from":"0:05","to":"0:10"} puts words on screen for that stretch of the video (leave out from and to for the whole video); add "style":"banner" for a banner strip and "where":"top", "middle" or "bottom"; a banner can also have "tag":"Brand name", a small label on its corner (text_look takes "tag" too, and "tag":"" removes it) ; ' +
    '{"type":"text_look","text":"T1","font":"bangers","color":"yellow"} changes how words on screen look; give any of: font (inter, montserrat, bangers, playfair, bebas, courier, marker, grotesk), color, background (a colour or none), size (small, normal, big), bold, italic, uppercase (true or false), animation (none, pop, typewriter, slide, bounce), where (top, middle, bottom) or x and y (0 to 100, percent across and down) ; ' +
    '{"type":"text_time","text":"T1","from":"0:02","to":"0:08"} changes when those words show ; ' +
    '{"type":"upper_time","piece":"U2","from":"0:12.07"} moves a top-track piece (listed as U1, U2 under "Top-track pieces") so it starts at that time ; ' +
    '{"type":"delete_text","text":"T1"} takes those words off the video ; to cut what is said BETWEEN two lines the producer keeps ("cut after X and jump to Y"), send {"type":"cut_part","about":"…","after":"the line kept before the cut","before":"the line it jumps to"} with both lines copied from their message, and the app removes everything said between them',
  pictures:
    '{"type":"picture_look","picture":"P1","size":20,"where":"top"} changes a picture that is on the video (P1, P2 are the references under "Pictures on screen"); give any of: size (5 to 100, percent of the width), opacity (0 to 100), layer (front or behind), where (top, middle, bottom) or x and y (0 to 100) ; ' +
    '{"type":"picture_time","picture":"P1","from":"0:02","to":"0:08"} changes when that picture shows ; ' +
    '{"type":"delete_picture","picture":"P1"} takes that picture off ; ' +
    '{"type":"cut_out_picture","picture":"P1"} removes the background of that picture',
  frame:
    '{"type":"zoom_piece","zoom":1.3} zooms the picture in (1 to 4; 1 is no zoom) on the whole video, or add "piece":3 for one piece; add "toward":"left", "right", "up", "down" or "center" to choose which part stays in view ; ' +
    '{"type":"frame_fit","mode":"whole"} shows the whole picture with bars around it, and "mode":"fill" fills the frame again (add "piece":3 for one piece); "from" and "to" (times on the video as it is now, like keep_time) frame just that stretch: {"type":"frame_fit","mode":"whole","from":"1:16","to":"1:41"}; use it when something at the edges must stay visible there (a clock and a meter both in view, a logo or closing card that must not be cropped) ; ' +
    '{"type":"format","shape":"square"} changes the shape of the video: vertical (9:16), square (1:1), widescreen (16:9), ig-portrait (4:5), tiktok, ig-story, yt-shorts or yt-landscape ; ' +
    '{"type":"follow_person"} moves the picture to keep the person in view through each piece (add "piece":3 for one piece)',
  finish:
    '{"type":"save_version","name":"before the trims"} saves a version of the video as it is now, to come back to ; ' +
    '{"type":"export_video"} makes the finished video file with the usual settings; add "resolution":"720", "1080", "1440" or "4k" and/or "fps":24, 30 or 60 only when the producer names them ; ' +
    '{"type":"open","what":"instagram"} opens a tool for the user: clips, trim, captions, transcript, style, text, pictures, music, reels, tiktok, recap, post, reframe, export, instagram or schedule. For a picture post in the feed or scheduling, open the tool and say the user finishes that step there. The app itself moves the playhead: when the producer\'s whole message is "go to 0:02" or "play from 0:30" the app does it at once and you are not asked. When they ask for that in other words, or together with something else, tell them in one line that typing "go to 0:02" by itself moves the playhead; never say it cannot be done and never propose opening a tool for it.',
  files:
    '{"type":"add_picture","from":"0:05","to":"0:10","where":"top","size":20} adds a picture (a logo, a photo) to the video: a picture the user pasted into the chat is used, otherwise the file window opens and the user chooses the file; from, to, where (top, middle, bottom) and size (5 to 100, percent of the width) are optional, and without from and to it shows for the whole video ; ' +
    '{"type":"add_intro_picture","seconds":3} puts a picture (a logo, a title card) in FRONT of the video as its own first clip for 1 to 10 seconds (3 if not said), so the video starts after it and everything moves later; use it when the user wants a picture at the very beginning, before the video or the person starts talking, not over it; a picture pasted into the chat is used, otherwise the file window opens ; ' +
    '{"type":"add_music","volume":30} adds music from a file the user chooses in the file window (volume 0 to 100 is optional) ; ' +
    '{"type":"stick_to_video","text":"T1"} makes those words (or "picture":"P1") follow what they sit on in the video as it moves (motion tracking) ; ' +
    '{"type":"unstick","text":"T1"} stops them following',
  run:
    '{"type":"run_tool","what":"reels"} starts a tool\'s own job for the user: reels (make short reels from this video), moments (find the best moments for the recap), trailer (make the recap trailer) or report (run the Hook Report) ; ' +
    '{"type":"stop_jobs"} stops whatever job is running (an export, a translation, following a person, noise clean-up) ; ' +
    '{"type":"undo_last"} takes back the last change made to the video, like the Undo button (use it for "undo that", "take that back", "put it how it was"; never send the opposite change instead)',
  post:
    '{"type":"post_story","song":"Timber","artist":"Pitbull","words":"TONIGHT 8PM"} posts this video to Instagram as a Story on the user\'s real account, now, through the app\'s Story window (song with artist, and words on the picture, are optional). Use it ONLY when the user plainly asks to post or share the Story now, never as your own idea and never together with other changes ; ' +
    '{"type":"post_reel","caption":"Friday night at the club"} posts this video to Instagram as a Reel on the real account, now, through the Post / Reel window (the caption is optional, plain keyboard characters). The same rule: ONLY when the user plainly asks to post the Reel now',
  pick:
    '{"type":"pick_opening","at":"0:46","to":"0:53"} changes the Opening on the TikTok coach\'s pick card to a line that is said in the video: "at" is the time the line starts, "to" (optional) is where it ends when it runs over more than one line, and "words" may give the line\'s exact words instead of a time. It is the ONLY way to change the coach\'s pick from the chat, and it changes only the pick card: nothing in the video is cut until the user presses Use these pieces. Use it when the facts hold COACH\'S PICK and the user asks to open on, swap to or use another line as the Opening or hook, or says yes to your offer to do so; put it alone in the changes block, with no cuts or other changes beside it',
};

const CAN_DO = "From the chat you CAN also: set fades and cuts between pieces, split, change speed, duplicate; change sound settings and volume, clean up noise, fade the music; restyle, recolour, move, regroup and translate captions, and fix a spelling in every caption; add and change words on screen; change pictures; zoom, fit, change the video's shape, follow a person; save a version, export the video and open a tool; add a picture or a music file the user chooses; make words or a picture follow the video; run Make reels, the recap jobs and the Hook Report; stop what is running; post the video as an Instagram Story or Reel when the user asks for that. ";
export const MORE_CHANGES = CAN_DO + "For these the array may also hold the objects below, always inside the one changes block like every other change (for example a changes block holding [{\"type\":\"open\",\"what\":\"export\"}]), never in a block of their own: " + Object.values(ABILITIES).join(" ; ") + ". ";
