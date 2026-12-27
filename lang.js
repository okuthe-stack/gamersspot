// Swahili wording for GamersSpot. The English text is the key, and anything missing
// here is shown in English. To fix a word, change only the Swahili on the right.
let lang = 'en';
try { if (localStorage.getItem('lang') === 'sw') lang = 'sw'; } catch {}

const SW = {
  // Tabs and headings
  'Find': 'Tafuta', 'Reels': 'Reels', 'Events': 'Mashindano', 'Chats': 'Gumzo', 'Me': 'Mimi',
  'Back': 'Rudi', 'Notifications': 'Arifa', 'Find players': 'Tafuta wachezaji', 'Search players': 'Tafuta wachezaji',
  'My profile': 'Wasifu wangu', 'Create your profile': 'Tengeneza wasifu wako', 'Tournaments': 'Mashindano',
  'Tournament': 'Mashindano', 'Player': 'Mchezaji', 'Moderation': 'Usimamizi', 'New password': 'Nenosiri jipya',
  'Account suspended': 'Akaunti imesimamishwa',

  // Signing in
  'Find players, form squads and chat.': 'Tafuta wachezaji, unda vikosi na mpige gumzo.',
  'Email': 'Barua pepe', 'Password (8 characters or more)': 'Nenosiri (herufi 8 au zaidi)',
  'Show password': 'Onyesha nenosiri', 'Hide password': 'Ficha nenosiri',
  'Sign in': 'Ingia', 'Create account': 'Fungua akaunti', 'Forgot password?': 'Umesahau nenosiri?',
  'I am 18 or older and I accept the': 'Nina umri wa miaka 18 au zaidi na ninakubali',
  'privacy policy and rules': 'sera ya faragha na kanuni',
  'Choose a new password.': 'Chagua nenosiri jipya.',
  'New password (8 characters or more)': 'Nenosiri jipya (herufi 8 au zaidi)', 'Save password': 'Hifadhi nenosiri',
  'Tick the box to confirm your age and accept the rules.': 'Weka alama kwenye kisanduku kuthibitisha umri wako na kukubali kanuni.',
  'Check your email to confirm your account, then sign in.': 'Angalia barua pepe yako uthibitishe akaunti, kisha uingie.',
  'Type your email in the box first, then tap Forgot password.': 'Andika barua pepe yako kwanza, kisha gusa Umesahau nenosiri.',
  'If that email has an account, a reset link is on its way. Check your spam folder too.': 'Ikiwa barua pepe hiyo ina akaunti, kiungo cha kubadilisha nenosiri kinakuja. Angalia pia folda ya spam.',
  'Password changed.': 'Nenosiri limebadilishwa.',
  'That email link has expired or was already used. Ask for a new one.': 'Kiungo hicho kimeisha muda au kimeshatumika. Omba kingine.',

  // Profile
  'Username (a-z, 0-9, _)': 'Jina la mtumiaji (a-z, 0-9, _)', 'Bio': 'Kuhusu wewe',
  'Add an ID for each game you play.': 'Weka ID kwa kila mchezo unaocheza.', 'No game IDs added yet.': 'Bado hajaweka ID za michezo.',
  'Signed-in players can see your profile and game IDs.': 'Wachezaji walioingia wanaweza kuona wasifu wako na ID zako za michezo.',
  'Start': 'Anza', 'Save': 'Hifadhi', 'Profile saved ✓': 'Wasifu umehifadhiwa ✓', 'That username is taken.': 'Jina hilo limeshachukuliwa.',
  'Your account has been suspended for breaking the community rules.': 'Akaunti yako imesimamishwa kwa kuvunja kanuni za jumuiya.',
  'If you think this is a mistake, use the contact address in the privacy policy.': 'Ukiona ni kosa, tumia anwani ya mawasiliano iliyo kwenye sera ya faragha.',
  'Privacy policy and rules': 'Sera ya faragha na kanuni', 'Sign out': 'Ondoka', 'Delete my account': 'Futa akaunti yangu',
  'Invite friends': 'Alika marafiki', 'View my profile': 'Tazama wasifu wangu', 'Share my profile': 'Shiriki wasifu wangu',
  'Show when I am online or typing': 'Onyesha nikiwa mtandaoni au ninaandika',
  'Blocked players': 'Wachezaji uliowazuia', 'Unblock': 'Ondoa zuio',

  // Posts
  'All games': 'Michezo yote', 'Show posts for': 'Onyesha posti za', 'Whose posts': 'Posti za nani',
  'Posts from everyone': 'Posti za kila mtu', 'Posts from players I follow': 'Posti za wachezaji ninaowafuata',
  'Game for your post': 'Mchezo wa posti yako', 'Looking for a teammate or rival?': 'Unatafuta mwenzako wa timu au mpinzani?',
  'Post': 'Chapisha', 'Game ID': 'ID ya mchezo', 'not added': 'haijawekwa', 'Delete': 'Futa',
  'Invite to play': 'Alika mcheze', 'Message': 'Ujumbe', 'Report or block': 'Ripoti au zuia',
  'No posts from players you follow. Open a profile and tap Follow.': 'Hakuna posti za wachezaji unaowafuata. Fungua wasifu kisha gusa Fuata.',
  'No posts yet. Be the first.': 'Bado hakuna posti. Kuwa wa kwanza.', 'Delete this post?': 'Ufute posti hii?',
  'Invite sent.': 'Mwaliko umetumwa.', 'You already have an invite waiting with this player.': 'Tayari kuna mwaliko unaosubiri kwa mchezaji huyu.',
  'Search players by username': 'Tafuta wachezaji kwa jina', 'Username': 'Jina la mtumiaji',
  'No player found with that username.': 'Hakuna mchezaji mwenye jina hilo.', 'Type part of a username.': 'Andika sehemu ya jina.',

  // Profiles of players
  'This player is no longer on GamersSpot.': 'Mchezaji huyu hayupo tena kwenye GamersSpot.',
  'You blocked this player.': 'Umemzuia mchezaji huyu.',
  '{n} follower': 'Wafuasi {n}', '{n} followers': 'Wafuasi {n}', '{n} following': 'Anafuata {n}',
  'Follow': 'Fuata', 'Following ✓': 'Unafuata ✓', 'Online': 'Mtandaoni', 'Online now': 'Yuko mtandaoni',
  '{game} ID': 'ID ya {game}', 'Copy': 'Nakili', 'Copied ✓': 'Imenakiliwa ✓', 'Copy the ID:': 'Nakili ID:',
  'Invite': 'Alika', 'Share profile': 'Shiriki wasifu', 'No reels yet.': 'Bado hakuna reels.',
  'Join me on GamersSpot to find players for your games:': 'Jiunge nami kwenye GamersSpot upate wachezaji wa michezo unayocheza:',
  'Find me on GamersSpot:': 'Nipate kwenye GamersSpot:', 'Check out @{name} on GamersSpot:': 'Mtazame @{name} kwenye GamersSpot:',
  'Copy this link:': 'Nakili kiungo hiki:', 'That player is no longer on GamersSpot.': 'Mchezaji huyo hayupo tena kwenye GamersSpot.',
  'Report @{name}? Say what happened, or leave empty to skip.': 'Unamripoti @{name}? Eleza kilichotokea, au acha wazi kuruka.',
  'Also block @{name}?': 'Umzuie @{name} pia?',

  // Chats
  'New squad': 'Kikosi kipya', 'Squad name': 'Jina la kikosi', 'Usernames, separated by commas': 'Majina ya watumiaji, tenganisha kwa koma',
  'Create squad': 'Unda kikosi', 'No messages yet': 'Bado hakuna ujumbe',
  'No chats yet. Message someone from Find.': 'Bado hakuna gumzo. Mtumie mtu ujumbe kupitia Tafuta.',
  'Leave': 'Ondoka', 'Leave this squad?': 'Uondoke kwenye kikosi hiki?', 'player': 'mchezaji',
  'Send a photo': 'Tuma picha', 'Send': 'Tuma', 'Delete message': 'Futa ujumbe',
  'Delete this message for everyone in the chat?': 'Ufute ujumbe huu kwa kila mtu kwenye gumzo?',
  '📷 Photo': '📷 Picha', '📷 Photo no longer available': '📷 Picha haipatikani tena', 'Photo': 'Picha',
  'Close': 'Funga', 'Cancel': 'Ghairi', 'Send this photo?': 'Utume picha hii?', 'Chosen photo': 'Picha uliyochagua',
  'Add a caption (optional)': 'Ongeza maelezo (si lazima)', 'Sending…': 'Inatuma…',
  'typing…': 'anaandika…', 'online': 'mtandaoni',

  // Stories
  'Add story': 'Stori mpya', 'Your story': 'Stori yako', 'Add to your story': 'Ongeza kwenye stori yako',
  "What's your status?": 'Unawaza nini?', 'Photo (optional)': 'Picha (si lazima)',
  'Disappears from the app after 24 hours.': 'Inatoweka kwenye programu baada ya saa 24.',
  'Write something or choose a photo.': 'Andika kitu au chagua picha.', 'Delete this story?': 'Ufute stori hii?',
  '{n} h ago': 'saa {n} zilizopita', 'just now': 'sasa hivi', 'Story photo': 'Picha ya stori', 'Reply in chat': 'Jibu kwenye gumzo',
  '📷 Story photo expired': '📷 Picha ya stori imeisha muda', '📷 Story photo no longer available': '📷 Picha ya stori haipatikani tena',
  'Story being replied to': 'Stori inayojibiwa', 'Story reply': 'Jibu la stori', 'Story reply to "{about}"': 'Jibu la stori "{about}"',
  'Reply sent. You will find it in Chats.': 'Jibu limetumwa. Utalipata kwenye Gumzo.',
  'Could not read that photo': 'Imeshindwa kusoma picha hiyo',

  // Reels
  '+ Upload': '+ Pakia', 'Upload': 'Pakia', 'Uploading…': 'Inapakia…', 'No highlights yet. Upload the first one.': 'Bado hakuna video. Pakia ya kwanza.',
  'Like': 'Penda', 'Comments': 'Maoni', 'Sound on or off': 'Washa au zima sauti', 'No comments yet.': 'Bado hakuna maoni.',
  'Add a comment': 'Andika maoni', 'Comment': 'Toa maoni', 'Share a highlight': 'Shiriki video ya mchezo',
  'Game': 'Mchezo', 'Caption': 'Maelezo',
  "MP4 or WebM, up to 10 MB (a short clip). Anyone with the video's link can watch it.": 'MP4 au WebM, hadi MB 10 (klipu fupi). Yeyote aliye na kiungo cha video anaweza kuitazama.',
  'Choose an MP4 or WebM video.': 'Chagua video ya MP4 au WebM.',
  'That video is over 10 MB. Trim it or lower the quality.': 'Video hiyo inazidi MB 10. Ifupishe au punguza ubora.',
  'Delete this clip?': 'Ufute klipu hii?', 'New reels to watch': 'Kuna reels mpya za kutazama', 'Watch': 'Tazama',

  // Tournaments
  'Registration open': 'Usajili umefunguliwa', 'In progress': 'Yanaendelea', 'Finished': 'Yamemalizika',
  '{n}/{max} players': 'Wachezaji {n}/{max}', 'Free entry': 'Kuingia ni bure', 'Host': 'Mwandalizi', 'View': 'Tazama',
  'No tournaments yet. Host the first one.': 'Bado hakuna mashindano. Andaa ya kwanza.', '+ Host': '+ Andaa',
  'To be decided': 'Bado haijaamuliwa', 'Final': 'Fainali', 'Semi-finals': 'Nusu fainali', 'Round {n}': 'Raundi ya {n}',
  'Leave tournament': 'Jitoe kwenye mashindano', 'Register': 'Jisajili', 'Full': 'Nafasi zimejaa',
  'Start tournament': 'Anzisha mashindano', 'Delete tournament': 'Futa mashindano', 'Champion': 'Bingwa',
  'vs': 'dhidi ya', 'no opponent': 'hana mpinzani', 'Winner': 'Mshindi', '{name} won': '{name} ameshinda',
  'Players': 'Wachezaji', 'No one has registered yet.': 'Bado hakuna aliyejisajili.',
  'Host a tournament': 'Andaa mashindano', 'Tournament name': 'Jina la mashindano', 'Date and time': 'Tarehe na saa',
  'Maximum players': 'Idadi ya juu ya wachezaji',
  'Match rules, how long players have, how to report scores': 'Kanuni za mechi, muda walionao wachezaji, namna ya kuripoti matokeo',
  'Knockout format. Free entry only, with no betting or cash prizes.': 'Mtindo wa mtoano. Kuingia ni bure tu, bila kamari wala zawadi za pesa.',
  'Create': 'Unda', 'Close registration and draw the matches?': 'Ufunge usajili na upange mechi?',
  'Record {name} as the winner? This cannot be undone.': 'Umwandike {name} kuwa mshindi? Hili haliwezi kutenduliwa.',
  'Delete this tournament for everyone?': 'Ufute mashindano haya kwa kila mtu?',

  // Notifications
  'Phone notifications': 'Arifa za simu',
  'On iPhone, first use Share, then Add to Home Screen, and open GamersSpot from there.': 'Kwenye iPhone, kwanza gusa Share, kisha Add to Home Screen, halafu ufungue GamersSpot kutoka hapo.',
  'This browser cannot show notifications.': 'Kivinjari hiki hakiwezi kuonyesha arifa.',
  'Blocked. Allow notifications for this site in your browser or phone settings.': 'Zimezuiwa. Ruhusu arifa za tovuti hii kwenye mipangilio ya kivinjari au simu.',
  'On for this device ✓': 'Zimewashwa kwenye kifaa hiki ✓', 'Turn off': 'Zima',
  'Get an alert for new messages and invites, even when the app is closed.': 'Pata arifa za ujumbe na mialiko mipya, hata programu ikiwa imefungwa.',
  'Turn on': 'Washa',
  'Notifications are not set up yet. Try again in a moment.': 'Arifa bado hazijawa tayari. Jaribu tena baada ya muda mfupi.',
  'Nothing yet.': 'Bado hakuna kitu.', 'View profile': 'Tazama wasifu', 'Open moderation': 'Fungua usimamizi',
  'Open chat': 'Fungua gumzo', 'See reel': 'Tazama reel', 'View tournament': 'Tazama mashindano',
  'Accept': 'Kubali', 'Decline': 'Kataa', 'accepted': 'umekubaliwa', 'declined': 'umekataliwa',
  'sent you a message': 'amekutumia ujumbe', 'added you to a squad': 'amekuongeza kwenye kikosi', 'liked your reel': 'amependa reel yako',
  'commented on your reel': 'ametoa maoni kwenye reel yako', 'updated a tournament you joined': 'amesasisha mashindano uliyojiunga nayo',
  'reported a player': 'ameripoti mchezaji', 'started following you': 'ameanza kukufuata', 'shared a new post': 'amechapisha posti mpya',
  'shared a new reel': 'amechapisha reel mpya', 'invited you to play': 'amekualika mcheze', 'accepted your invite': 'amekubali mwaliko wako',

  // Deleting an account
  'Delete your account?': 'Ufute akaunti yako?',
  'This permanently removes your profile, posts, reels, stories, messages, one-to-one chats and tournaments you host. It cannot be undone.': 'Hii itaondoa kabisa wasifu wako, posti, reels, stori, ujumbe, gumzo za watu wawili na mashindano unayoandaa. Haiwezi kutenduliwa.',
  'Enter your password to confirm': 'Weka nenosiri lako kuthibitisha', 'That password is not right.': 'Nenosiri hilo si sahihi.',
  'Your account has been deleted.': 'Akaunti yako imefutwa.',

  // Moderation
  'reported': 'ameripoti', 'suspended': 'amesimamishwa', 'See their content': 'Tazama alichochapisha', 'Suspend': 'Simamisha',
  'Done': 'Imekamilika', 'No reports waiting.': 'Hakuna ripoti zinazosubiri.', 'Suspended players': 'Wachezaji waliosimamishwa', 'Lift': 'Mruhusu',
  'Shared by @{name}': 'Alichochapisha @{name}', 'See photo': 'Tazama picha', 'Nothing shared.': 'Hakuna alichochapisha.',
  'post': 'posti', 'reel': 'reel', 'story': 'stori', 'comment': 'maoni', 'Delete this {kind}?': 'Ufute {kind} hii?',
  'Suspend @{name}? Their posts, reels, stories and comments will be deleted.': 'Umsimamishe @{name}? Posti, reels, stori na maoni yake yatafutwa.',

  // Leaderboard and badges
  'Leaderboard': 'Msimamo', 'Counts finished tournaments with 4 or more players.': 'Inahesabu mashindano yaliyomalizika yenye wachezaji 4 au zaidi.',
  'Match wins: {n}': 'Ushindi wa mechi: {n}', 'No results yet. Finish a tournament to get on the board.': 'Bado hakuna matokeo. Maliza mashindano ili uingie kwenye msimamo.',
  'Triple champion': 'Bingwa mara tatu', 'Fighter': 'Mpiganaji', 'Organiser': 'Mwandalizi', 'Creator': 'Mbunifu', 'Popular': 'Maarufu',
  'Won a tournament': 'Ameshinda mashindano', 'Won 3 tournaments': 'Ameshinda mashindano 3', 'Won 5 matches': 'Ameshinda mechi 5',
  'Hosted a finished tournament': 'Ameandaa mashindano yaliyokamilika', 'Shared a reel': 'Ameshiriki reel', 'Has 10 followers': 'Ana wafuasi 10',

  // Installing
  'Install app': 'Sakinisha programu', 'Add GamersSpot to your home screen': 'Weka GamersSpot kwenye skrini ya mwanzo',
  'Open it like any other app.': 'Ifungue kama programu nyingine yoyote.', 'Not now': 'Si sasa',
  'Open this page in Safari.': 'Fungua ukurasa huu kwenye Safari.', 'Tap the Share button.': 'Gusa kitufe cha Share.',
  'Tap Add to Home Screen, then Add.': 'Gusa Add to Home Screen, kisha Add.',
  'Open this page in Chrome.': 'Fungua ukurasa huu kwenye Chrome.', 'Tap the ⋮ menu.': 'Gusa menyu ya ⋮.',
  'Tap Add to Home screen or Install app.': 'Gusa Add to Home screen au Install app.',
  'Already installed? Open it from your home screen.': 'Tayari umeisakinisha? Ifungue kutoka kwenye skrini ya mwanzo.',

  // Editing
  'Edit': 'Hariri', 'Edit post': 'Hariri posti', 'Edit caption': 'Hariri maelezo', 'edited': 'imehaririwa',
  'Write something first.': 'Andika kitu kwanza.',

  // Profile photos
  'Add photo': 'Weka picha', 'Change photo': 'Badilisha picha', 'Remove photo': 'Ondoa picha', 'Remove your photo?': 'Uondoe picha yako?',
  'photo': 'picha', 'The photo could not be saved. Try again.': 'Picha haikuhifadhiwa. Jaribu tena.',

  // Limits
  'You are going too fast. Please wait a while and try again.': 'Unaenda kasi mno. Tafadhali subiri kidogo kisha ujaribu tena.',
  'You can keep up to 5 reels.': 'Unaweza kuweka hadi reels 5.',
  'You can keep up to 5 reels. Delete one to upload another.': 'Unaweza kuweka hadi reels 5. Futa moja ili upakie nyingine.',
  'You have too many story photos. Delete one or try again later.': 'Una picha nyingi mno za stori. Futa moja au ujaribu tena baadaye.',
  'The photo could not be sent. The limit is 60 chat photos and voice notes a day.': 'Picha haikutumwa. Kikomo ni picha na jumbe za sauti 60 kwa siku.',

  // Voice notes
  'Record a voice note': 'Rekodi ujumbe wa sauti', 'Recording…': 'Inarekodi…', 'Slide to cancel': 'Telezesha ili kughairi', 'Hold the mic to record, release to send.': 'Shikilia maikrofoni kurekodi, achilia ili kutuma.',
  'Send this voice note?': 'Utume ujumbe huu wa sauti?', 'Voice note no longer available': 'Ujumbe wa sauti haupatikani tena',
  'This browser cannot record audio.': 'Kivinjari hiki hakiwezi kurekodi sauti.',
  'Allow the microphone to record a voice note.': 'Ruhusu maikrofoni ili urekodi ujumbe wa sauti.',
  'The voice note could not be sent. The limit is 60 chat photos and voice notes a day.': 'Ujumbe wa sauti haukutumwa. Kikomo ni picha na jumbe za sauti 60 kwa siku.',
  'You cannot send messages in this chat.': 'Huwezi kutuma ujumbe kwenye gumzo hili.',

  // Errors, including the ones the database and sign-in service send
  'Something went wrong. Check your connection.': 'Hitilafu imetokea. Angalia mtandao wako.',
  'Failed to fetch': 'Hakuna mtandao. Jaribu tena.',
  'Invalid login credentials': 'Barua pepe au nenosiri si sahihi.',
  'User already registered': 'Barua pepe hiyo tayari ina akaunti.',
  'Email not confirmed': 'Bado hujathibitisha barua pepe yako.',
  'New password should be different from the old password.': 'Nenosiri jipya lazima liwe tofauti na la zamani.',
  'Could not remove their files. Try again.': 'Imeshindwa kuondoa faili zao. Jaribu tena.',
  'A squad can have 20 players at most': 'Kikosi kinaweza kuwa na wachezaji 20 tu',
  'Add your {game} ID under Me first': 'Kwanza weka ID yako ya {game} chini ya Mimi',
  'Admins only': 'Wasimamizi tu', 'Give the squad a name': 'Kipe kikosi jina', 'It has already started': 'Tayari imeanza',
  'No players found with those usernames': 'Hakuna wachezaji wenye majina hayo', 'Not allowed': 'Hairuhusiwi',
  'Only the host can record results': 'Mwandalizi pekee ndiye anaweza kurekodi matokeo',
  'Only the host can start it': 'Mwandalizi pekee ndiye anaweza kuanzisha', 'Registration is closed': 'Usajili umefungwa',
  'Sign in first': 'Ingia kwanza',
  'Some of your files could not be removed. Please try again.': 'Baadhi ya faili zako hazikuondolewa. Tafadhali jaribu tena.',
  'Some of your photos could not be removed. Please try again.': 'Baadhi ya picha zako hazikuondolewa. Tafadhali jaribu tena.',
  'That match is not ready': 'Mechi hiyo bado haijawa tayari', 'This result is already recorded': 'Matokeo haya tayari yamerekodiwa',
  'This tournament is full': 'Mashindano haya yamejaa', 'Tournament not found': 'Mashindano hayakupatikana',
  'You cannot chat with this player': 'Huwezi kupiga gumzo na mchezaji huyu', 'You cannot suspend an admin': 'Huwezi kumsimamisha msimamizi',
  'You need at least 2 players': 'Unahitaji angalau wachezaji 2', 'Your account is suspended': 'Akaunti yako imesimamishwa',
  'Your account is suspended. Email us to have it deleted.': 'Akaunti yako imesimamishwa. Tutumie barua pepe ili ifutwe.',
};

const t = (text, values = {}) => ((lang === 'sw' && SW[text]) || text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);
const locale = () => lang === 'sw' ? 'sw-KE' : undefined;

// The phone notification worker cannot read the setting above, so it gets its own copy.
function saveLanguage() {
  document.documentElement.lang = lang;
  try { localStorage.setItem('lang', lang); } catch {}
  if (typeof caches !== 'undefined') caches.open('gs-lang').then(c => c.put('lang', new Response(lang))).catch(() => {});
}
saveLanguage();
