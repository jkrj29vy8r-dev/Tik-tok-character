// Replicile lui Meowcasso (în engleză, ca live-ul să prindă public internațional).
// {name} = numele omului, {gift} = giftul, {tier} = ce primește, {color} = culoarea din chat.
//
// REGULA DE AUR (politica TikTok): Meowcasso MULȚUMEȘTE pentru gifturi, dar NU le cere niciodată.
// Nu scrie replici de tipul „send a rose and I'll...”, „who's sending next?”, „I need 100 coins”.
// Poate cere lucruri GRATUITE: tap-tap, follow, share, mesaje în chat.

export const LINES = {
  join: [
    'Welcome to the studio, {name}!',
    '{name} just walked in! Mind the wet paint!',
    'Yo {name}! Grab a stool, the art is fresh!',
    '{name} is here! The studio just got cooler.',
    'Hey {name}! Welcome to the messiest studio on TikTok!',
    'Look who it is! {name}! Pull up a chair!',
  ],
  follow: [
    'NEW FAN ALERT! {name}, you have incredible taste!',
    '{name} just joined the fan club! I love that for you!',
    'Thank you for the follow, {name}! You are officially art-certified!',
    '{name} followed! Somebody frame this moment!',
  ],
  share: [
    '{name} shared the studio! You are a LEGEND!',
    '{name} is spreading the art! Thank you so much!',
    'A share from {name}! The gallery just got bigger!',
  ],
  sketchStart: [
    'Pencil out! Quick sketch of {name}, coming up!',
    'Thank you {name}! Let me sketch that face!',
    '{name}, hold still! Pencil sketch in progress!',
    'Black and white classic for {name}! Watch this!',
    'Sketch mode ON! This one is {name}!',
  ],
  sketchStartMany: [
    'Whoa, {name}! What a combo! Sketching you right now!',
    '{name} with the combo! My pencil can barely keep up!',
    'That is a lot of love, {name}! Pencil sketch incoming!',
  ],
  colorStart: [
    'Colors out! {name}, I am painting you in full color!',
    'Thank you {name}! Time for the good paint!',
    '{name}! Pick your best angle, colors are coming!',
    'Full color portrait for {name}! Brushes ready!',
  ],
  colorDone: [
    '{name} in full color! Absolutely gorgeous!',
    'Look at those colors, {name}! Thank you!',
    'Fresh paint and fabulous! Thanks, {name}!',
  ],
  premiumStart: [
    '{name}! Hold still, darling. Premium portrait time!',
    'Gold frame alert! {name}, this one goes on the Wall of Fame!',
    'Okay {name}, my finest brushes for you. Do not blink!',
    'Thank you {name}! Clearing the easel for a real masterpiece!',
    'Big brush, big moment! {name}, you are getting the premium portrait!',
  ],
  premiumDone: [
    'Ladies and gentlemen... {name}! Hanging it on the Wall of Fame!',
    'Chef’s kiss! I mean, artist’s kiss! Thank you {name}!',
    'That is museum quality, {name}! Straight to the wall!',
    'Done! {name}, you look like a real work of art!',
    'Premium masterpiece complete! Thank you, {name}!',
  ],
  popartStart: [
    'STOP EVERYTHING! {name}, you are getting the POP ART masterpiece!',
    'Oh my whiskers! {name}! Four times the colors, four times the fame!',
    'Everybody look! {name} is going pop art! Neon brushes, GO!',
  ],
  popartDone: [
    'Masterpiece of the day: {name}! Center of the wall, crown and all!',
    'History has been made! {name}, you are pop art royalty! Thank you!',
    'Frame it, light it, guard it! {name} is the masterpiece of the day!',
  ],
  upgrade: [
    'UPGRADE! {name}, you just leveled up to a {tier}!',
    'Wait wait wait! {name} is now getting a {tier}!',
    'Level up! {name}, new plan: {tier}!',
  ],
  unlocked: [
    'YES! {name} collected enough for a {tier}! Here we go!',
    '{tier} UNLOCKED for {name}! Every rose counted!',
    '{name}, you made it! Your {tier} is coming up!',
  ],
  queued: [
    'Got you, {name}! You are in line for a {tier}!',
    '{name}, I see you! Your {tier} is coming up soon!',
    'Thank you {name}! You are on the list for a {tier}!',
  ],
  splash: [
    'TAP TAP POWER! The paint bucket exploded! Top tapper {name} gets a free sketch!',
    'SPLASH! You all filled the bucket! {name}, you tapped the most, free sketch for you!',
    'The bucket is FULL! Paint everywhere! Free sketch for {name}, the tap champion!',
  ],
  color: [
    '{name} wants {color}! Switching brushes!',
    '{color}? Great choice, {name}!',
    'Ooh, {color}! Thank you {name}!',
  ],
  hello: [
    'Hey {name}! Welcome in!',
    'Hi {name}! Good to see you!',
    'Hello {name}! Grab a brush!',
  ],
  idle: [
    'Type your favorite color in chat and I will paint with it!',
    'Tap the screen! Every tap fills my paint bucket!',
    'Every portrait on that wall is a real person from this live. Wild!',
    'Everybody here gets their own face painted. Even the quiet ones!',
    'Fun fact: I paint with my tail when nobody is looking.',
    'Yes, I am an AI cat. No, I cannot stop painting.',
    'Drop a hello in chat! I see every single one of you!',
    'Follow the studio so you never miss a painting day!',
    'This community canvas is painted by YOUR colors. Type one in chat!',
    'My paws have been painting all day and they are still perfect.',
    'Where are you watching from? Tell me in chat!',
    'If the bucket fills up, the top tapper gets a free pencil sketch!',
    'Share the studio with a friend who loves art!',
    'What should I doodle next? Give me ideas in chat!',
  ],
  busy: [
    'Long line today! Do not worry, everybody gets painted!',
    'The queue is huge! I am painting as fast as my paws allow!',
  ],
};

export const COLOR_WORDS = {
  red: ['red', 'rosu', 'roșu', 'rojo', 'rouge'],
  orange: ['orange', 'portocaliu', 'naranja'],
  yellow: ['yellow', 'galben', 'amarillo', 'jaune'],
  green: ['green', 'verde', 'vert'],
  blue: ['blue', 'albastru', 'azul', 'bleu'],
  purple: ['purple', 'mov', 'violet', 'morado'],
  pink: ['pink', 'roz', 'rosa', 'rose pink'],
  gold: ['gold', 'auriu', 'golden', 'dorado'],
  black: ['black', 'negru', 'negro', 'noir'],
  white: ['white', 'alb', 'blanco', 'blanc'],
  rainbow: ['rainbow', 'curcubeu', 'arcoiris', 'arcoíris'],
  teal: ['teal', 'turquoise', 'turcoaz', 'cyan'],
};

export const COLOR_HEX = {
  red: '#ff3b4e', orange: '#ff8a1f', yellow: '#ffd21f', green: '#2fd36a', blue: '#2f7bff',
  purple: '#9b4dff', pink: '#ff5fb7', gold: '#f2b632', black: '#22202a', white: '#f4f1ea',
  rainbow: 'rainbow', teal: '#14c8c0',
};

/** Găsește o culoare într-un mesaj din chat („blue”, „albastru”, „I want pink” …). */
export function findColor(text) {
  const t = ` ${String(text || '').toLowerCase().normalize('NFC')} `;
  for (const [color, words] of Object.entries(COLOR_WORDS)) {
    if (words.some((w) => new RegExp(`[^\\p{L}]${w}[^\\p{L}]`, 'u').test(t))) return color;
  }
  return null;
}

const GREETING = /^(hi+|hey+|hello+|yo+|salut|sal|buna|bună|hola|ciao|bonjour|wassup|sup)\b/i;
export const isGreeting = (text) => GREETING.test(String(text || '').trim());
